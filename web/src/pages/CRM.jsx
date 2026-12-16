import React, { useState, useEffect, useRef } from 'react';
import { DataService } from '../lib/supabaseClient';
import { ErpService } from '../lib/erpService';
import { NotificationsService } from '../lib/notificationsService';
import { canPerformAction, hasGerenteScope, isAdminOrSuper, MODULES, normalizeRoleCode, ROLES } from '../lib/permissions';
import { calculateAmortization, formatMXN } from '../lib/financialEngine';
import { ActionSpinner, SkeletonTable, EmptyState } from '../components/UIPrimitives';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { DocumentOutputCenterModal } from '../components/DocumentOutputCenterModal';
import { buildClientExpedientePdf } from '../lib/pdfGenerator';
import { VoiceMicButton } from '../components/VoiceMicButton';
import {
  UsersIcon,
  SearchIcon,
  PlusIcon,
  RefreshIcon,
  CheckCircleIcon,
  PhoneIcon,
  EyeIcon,
  XIcon,
  CameraIcon,
  MapPinIcon,
  MailIcon,
  ReceiptIcon,
  FileTextIcon
} from '../components/Icons';

export default function CRM({ viewId = 'clients', user, lots: propLots = [], projects = [], companySettings, onNavigate, onOpenReceipt, onToast }) {
  const savedCrm = (() => {
    try { return JSON.parse(sessionStorage.getItem('ar_crm_state') || '{}'); } catch { return {}; }
  })();

  const [clients, setClients] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [lots, setLots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingClient, setSavingClient] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [searchTerm, setSearchTerm] = useState(savedCrm.searchTerm || '');
  const [filterStatus, setFilterStatus] = useState(savedCrm.filterStatus || 'ALL');
  const [filterAdvisor, setFilterAdvisor] = useState(savedCrm.filterAdvisor || 'ALL');
  const [toastMessage, setToastMessage] = useState(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedClientForView, setSelectedClientForView] = useState(null);
  const [clientDocs, setClientDocs] = useState([]);
  const [clientSales, setClientSales] = useState([]);
  const [clientQuotes, setClientQuotes] = useState([]);
  const [showExpedientePdf, setShowExpedientePdf] = useState(false);
  const [docType, setDocType] = useState('INE / Identificación');
  const [previewDoc, setPreviewDoc] = useState(null);
  const [newFollowupNote, setNewFollowupNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // CRM Embudo & Gestión de Personal + Cotizaciones embebidas
  const [crmSection, setCrmSection] = useState(viewId === 'crm' ? 'pipeline' : 'directory');
  const [staffList, setStaffList] = useState([]);
  const [payrollList, setPayrollList] = useState([]);
  const [staffForm, setStaffForm] = useState({ full_name: '', role_title: 'Asesor Comercial', department: 'Ventas', phone: '', email: '', base_salary: 8000, pay_frequency: 'Quincenal', notes: '' });
  const [savingStaff, setSavingStaff] = useState(false);
  const [payTargetStaff, setPayTargetStaff] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('TRANSFERENCIA');
  const [payNotes, setPayNotes] = useState('');

  const [quoteLotId, setQuoteLotId] = useState('');
  const [quoteDownPct, setQuoteDownPct] = useState(20);
  const [quoteTerm, setQuoteTerm] = useState(36);
  const [quoteRate, setQuoteRate] = useState(12);
  const [savingQuote, setSavingQuote] = useState(false);

  // Hardware: Cámara y GPS (Dictado por voz delega en VoiceMicButton)
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [capturingGps, setCapturingGps] = useState(false);

  const canCreateClient = canPerformAction(user, MODULES.CLIENTS, 'create');
  const canEditClient = canPerformAction(user, MODULES.CLIENTS, 'edit');
  const canReassignAdvisor = isAdminOrSuper(user) || hasGerenteScope(user, 'reassign_clients');
  const roleCode = normalizeRoleCode(user?.role);

  const emptyForm = {
    full_name: '',
    phone: '',
    email: '',
    advisor_name: user?.name || '',
    status: 'Prospecto',
    interested_lot: '',
    budget: '',
    source: '',
    next_followup_at: '',
    gps_lat: null,
    gps_lng: null,
    gps_accuracy: null,
    notes: ''
  };

  const [formData, setFormData] = useState(savedCrm.formData || emptyForm);

  useEffect(() => {
    try {
      sessionStorage.setItem('ar_crm_state', JSON.stringify({
        searchTerm,
        filterStatus,
        filterAdvisor,
        formData
      }));
    } catch { /* ignore */ }
  }, [searchTerm, filterStatus, filterAdvisor, formData]);

  useEffect(() => {
    if (selectedClientForView) {
      Promise.all([
        ErpService.getRecordDocuments({ entityType: 'cliente', entityId: selectedClientForView.id }),
        ErpService.getSales(),
        ErpService.getQuotations()
      ]).then(([docs, allSales, allQuotes]) => {
        setClientDocs(Array.isArray(docs) ? docs : []);
        const cName = String(selectedClientForView.full_name || '').toLowerCase();
        setClientSales((allSales || []).filter(s =>
          s.client_id === selectedClientForView.id ||
          (cName && String(s.client_name || '').toLowerCase() === cName)
        ));
        setClientQuotes((allQuotes || []).filter(q =>
          q.client_id === selectedClientForView.id ||
          (cName && String(q.client_name || '').toLowerCase() === cName)
        ));
      });
    } else {
      setClientDocs([]);
      setClientSales([]);
      setClientQuotes([]);
    }
  }, [selectedClientForView]);

  useEffect(() => {
    setCrmSection(viewId === 'crm' ? 'pipeline' : 'directory');
  }, [viewId]);

  useEffect(() => {
    loadClients();
    return () => {
      stopCameraStream();
    };
  }, []);

  const showNotification = (msg, type = 'success') => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3600);
    if (onToast) onToast(msg, type);
  };

  const loadClients = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const [clientsData, usersData, lotsData, stf, pay] = await Promise.all([
        DataService.getClients(),
        DataService.getUsersWithPermissions(),
        propLots.length > 0 ? Promise.resolve(propLots) : DataService.getLots(),
        ErpService.getStaffMembers(),
        ErpService.getStaffPayroll()
      ]);
      setClients(clientsData || []);
      setAdvisors(usersData || []);
      setLots(lotsData || []);
      setStaffList(Array.isArray(stf) ? stf : []);
      setPayrollList(Array.isArray(pay) ? pay : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ---------------- HARDWARE 1: GPS / GEOLOCALIZACIÓN REAL ----------------
  const handleCaptureGps = (target = 'add') => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showNotification('Este navegador/dispositivo no soporta geolocalización GPS.', 'error');
      return;
    }
    setCapturingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy || 0);
        setCapturingGps(false);
        if (target === 'add') {
          setFormData(prev => ({ ...prev, gps_lat: lat, gps_lng: lng, gps_accuracy: acc }));
        } else if (selectedClientForView) {
          const updated = await DataService.updateClient(selectedClientForView.id, {
            gps_lat: lat,
            gps_lng: lng,
            gps_accuracy: acc
          });
          setClients(updated);
          const fresh = updated.find(c => c.id === selectedClientForView.id);
          if (fresh) setSelectedClientForView(fresh);
          await ErpService.logAuditAction({
            user,
            action: 'CAPTURA_GPS_CLIENTE',
            module: 'CRM y Clientes',
            details: `Ubicación GPS (${lat}, ${lng}, ±${acc}m) vinculada a ${selectedClientForView.full_name}.`
          });
        }
        showNotification(`📍 Ubicación GPS capturada (${lat}, ${lng} ±${acc}m).`);
      },
      (err) => {
        setCapturingGps(false);
        showNotification(`Permiso GPS no disponible: ${err.message || 'Denegado por el usuario'}. Puedes continuar sin ubicación.`, 'info');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    if (!staffForm.full_name.trim() || savingStaff) return;
    setSavingStaff(true);
    try {
      const updated = await ErpService.saveStaffMember(staffForm, user);
      setStaffList(updated);
      setStaffForm({ full_name: '', role_title: 'Asesor Comercial', department: 'Ventas', phone: '', email: '', base_salary: 8000, pay_frequency: 'Quincenal', notes: '' });
      showNotification('✅ Personal registrado en plantilla CRM.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handlePayStaff = async (e) => {
    e.preventDefault();
    if (!payTargetStaff || !Number(payAmount)) return;
    const res = await ErpService.payStaffMember({
      staff: payTargetStaff,
      amount: Number(payAmount),
      method: payMethod,
      notes: payNotes,
      user
    });
    setPayrollList(res.list || []);
    setPayTargetStaff(null);
    setPayAmount('');
    setPayNotes('');
    showNotification(`✅ Pago de nómina ${res.payment?.folio} emitido.`);
    if (onOpenReceipt && res.payment) {
      onOpenReceipt({
        folio: res.payment.folio,
        date: new Date().toLocaleString('es-MX'),
        clientName: res.payment.staff_name,
        lotNumber: `Nómina · ${res.payment.department}`,
        projectName: companySettings?.name || 'Administración Interna',
        amount: res.payment.amount,
        previousBalance: res.payment.amount,
        balanceRemaining: 0,
        method: res.payment.payment_method,
        concept: `Pago de Nómina (${payTargetStaff.pay_frequency || 'Quincenal'})`,
        reference: res.payment.notes || res.payment.folio,
        cashierName: user?.name || 'Administración'
      });
    }
  };

  const handleSaveClientQuote = async (client) => {
    const lot = lots.find(l => l.id === quoteLotId) || lots[0];
    if (!lot || savingQuote) return;
    setSavingQuote(true);
    try {
      const calc = calculateAmortization({
        areaM2: lot.area || lot.area_m2 || 0,
        pricePerM2: lot.price_per_m2 || 0,
        listPrice: lot.total_price || 0,
        downPaymentPercent: Number(quoteDownPct) || 20,
        termCount: Number(quoteTerm) || 36,
        annualRate: Number(quoteRate) || 0,
        frequency: 'MENSUAL'
      });
      await ErpService.saveQuotation({ lot, client, calc, user });
      showNotification(`✅ Cotización para ${client.full_name} guardada (${lot.block} Lote ${lot.lot_number}).`);
    } finally {
      setSavingQuote(false);
    }
  };

  // ---------------- HARDWARE 3: CÁMARA REAL PARA EXPEDIENTE ----------------
  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  const openCameraScanner = async () => {
    setCameraError('');
    setCapturedPhotoUrl('');
    setShowCameraModal(true);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Tu navegador no permite acceso directo a la cámara. Usa el botón "+ Adjuntar Archivo" para seleccionar o tomar foto.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      streamRef.current = stream;
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch (err) {
      setCameraError(`Acceso a cámara denegado o no disponible (${err.message}). Puedes adjuntar el archivo manualmente sin bloqueo.`);
    }
  };

  const closeCameraScanner = () => {
    stopCameraStream();
    setShowCameraModal(false);
    setCapturedPhotoUrl('');
    setCameraError('');
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setCapturedPhotoUrl(canvas.toDataURL('image/jpeg', 0.88));
  };

  const handleSaveCapturedPhoto = async () => {
    if (!capturedPhotoUrl || !selectedClientForView || uploadingDoc) return;
    setUploadingDoc(true);
    try {
      const resp = await fetch(capturedPhotoUrl);
      const blob = await resp.blob();
      const safeName = `${docType.replace(/[^a-z0-9]/gi, '_')}_${Date.now()}.jpg`;
      const file = new File([blob], safeName, { type: 'image/jpeg' });
      await ErpService.uploadRecordDocument({
        entityType: 'cliente',
        entityId: selectedClientForView.id,
        entityLabel: selectedClientForView.full_name,
        category: docType,
        title: docType,
        fileName: safeName,
        fileType: 'IMAGEN',
        dataUrl: capturedPhotoUrl,
        fileBlob: file,
        user
      });
      const docs = await ErpService.getRecordDocuments({ entityType: 'cliente', entityId: selectedClientForView.id });
      setClientDocs(docs);
      showNotification(`📸 Captura de cámara "${safeName}" guardada en expediente.`);
      closeCameraScanner();
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleAttachClientDoc = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedClientForView || uploadingDoc) return;
    setUploadingDoc(true);
    try {
      await ErpService.uploadRecordDocument({
        entityType: 'cliente',
        entityId: selectedClientForView.id,
        entityLabel: selectedClientForView.full_name,
        category: docType,
        file,
        user
      });
      const docs = await ErpService.getRecordDocuments({ entityType: 'cliente', entityId: selectedClientForView.id });
      setClientDocs(docs);
      showNotification(`Documento "${file.name}" adjuntado al expediente de ${selectedClientForView.full_name}.`);
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleCreateClient = async (e) => {
    e.preventDefault();
    if (!canCreateClient) {
      showNotification('Sin permiso para dar de alta clientes o prospectos.', 'error');
      return;
    }
    if (!formData.full_name.trim() || savingClient) return;

    setSavingClient(true);
    try {
      const payload = {
        ...formData,
        full_name: formData.full_name.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim(),
        advisor_name: formData.advisor_name || user?.name || '',
        budget: formData.budget.trim()
      };
      const updatedList = await DataService.addClient(payload);
      setClients(updatedList);
      await ErpService.logAuditAction({
        user,
        action: 'ALTA_CLIENTE_CRM',
        module: 'CRM y Clientes',
        details: `Nuevo prospecto/cliente "${payload.full_name}" (${payload.status}) registrado.`
      });
      NotificationsService.notifyProspectAssigned({
        clientName: payload.full_name,
        lotInterest: payload.interested_lot,
        advisorName: payload.advisor_name || user?.name
      });
      setShowAddModal(false);
      setFormData(emptyForm);
      showNotification(`Prospecto "${payload.full_name}" registrado exitosamente en CRM.`);
    } finally {
      setSavingClient(false);
    }
  };

  const handleUpdateStatus = async (clientId, newStatus) => {
    if (!canEditClient) {
      showNotification('Sin permiso para modificar el estatus del cliente.', 'error');
      return;
    }
    const target = clients.find(c => c.id === clientId);
    const updatedList = await DataService.updateClient(clientId, { status: newStatus });
    setClients(updatedList);
    if (selectedClientForView?.id === clientId) {
      setSelectedClientForView(updatedList.find(c => c.id === clientId) || null);
    }
    await ErpService.logAuditAction({
      user,
      action: 'CAMBIO_ESTATUS_CLIENTE',
      module: 'CRM y Clientes',
      beforeData: { status: target?.status || null },
      afterData: { status: newStatus },
      details: `Cliente "${target?.full_name || clientId}" cambió de "${target?.status || 'N/A'}" a "${newStatus}".`
    });
    showNotification(`Estatus del cliente actualizado a "${newStatus}".`);
  };

  const handleReassignAdvisor = async (clientId, nextAdvisorName) => {
    if (!canReassignAdvisor) {
      showNotification('Permiso requerido: solo Administración o Gerencia habilitada puede reasignar clientes.', 'error');
      return;
    }
    const target = clients.find(c => c.id === clientId);
    const updatedList = await DataService.updateClient(clientId, { advisor_name: nextAdvisorName });
    setClients(updatedList);
    if (selectedClientForView?.id === clientId) {
      setSelectedClientForView(updatedList.find(c => c.id === clientId) || null);
    }
    await ErpService.logAuditAction({
      user,
      action: 'REASIGNACION_ASESOR_CRM',
      module: 'CRM y Clientes',
      beforeData: { advisor_name: target?.advisor_name || '' },
      afterData: { advisor_name: nextAdvisorName },
      details: `Cliente "${target?.full_name || clientId}" reasignado de "${target?.advisor_name || 'Sin asignar'}" a "${nextAdvisorName}".`
    });
    NotificationsService.notifyProspectAssigned({
      clientName: target?.full_name || clientId,
      lotInterest: target?.interested_lot || '',
      advisorName: nextAdvisorName
    });
    showNotification(`Cliente reasignado a ${nextAdvisorName}.`);
  };

  const handleSaveFollowupNote = async (e) => {
    e.preventDefault();
    if (!selectedClientForView || !newFollowupNote.trim() || savingNote) return;
    setSavingNote(true);
    try {
      const stamp = new Date().toLocaleString('es-MX');
      const entry = `[${stamp} · ${user?.name || 'Usuario'}]: ${newFollowupNote.trim()}`;
      const combined = selectedClientForView.notes ? `${entry}\n${selectedClientForView.notes}` : entry;
      const updated = await DataService.updateClient(selectedClientForView.id, { notes: combined });
      setClients(updated);
      setSelectedClientForView(updated.find(c => c.id === selectedClientForView.id) || null);
      setNewFollowupNote('');
      await ErpService.logAuditAction({
        user,
        action: 'SEGUIMIENTO_BITACORA_CRM',
        module: 'CRM y Clientes',
        details: `Nota de seguimiento registrada para ${selectedClientForView.full_name}.`
      });
      showNotification('✅ Nota guardada en bitácora del cliente.');
    } finally {
      setSavingNote(false);
    }
  };

  const scopedClients = roleCode === ROLES.ASESOR
    ? clients.filter(c => !c.advisor_name || c.advisor_name.toLowerCase() === (user?.name || '').toLowerCase())
    : clients;

  const advisorNames = Array.from(new Set([
    ...advisors.map(u => u.name).filter(Boolean),
    ...scopedClients.map(c => c.advisor_name).filter(Boolean)
  ]));

  const totalCount = scopedClients.length;
  const prospectsCount = scopedClients.filter(c => c.status === 'Prospecto' || c.status === 'Interesado').length;
  const visitsCount = scopedClients.filter(c => c.status === 'Visita Agendada' || c.status === 'En Negociación').length;
  const reservedCount = scopedClients.filter(c => c.status === 'Apartado').length;
  const closedCount = scopedClients.filter(c => c.status === 'Cerrado').length;

  const filteredClients = scopedClients.filter(client => {
    const matchesSearch =
      !searchTerm.trim() ||
      (client.full_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (client.phone || '').includes(searchTerm) ||
      (client.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (client.interested_lot && client.interested_lot.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = filterStatus === 'ALL' || client.status === filterStatus;
    const matchesAdvisor = filterAdvisor === 'ALL' || client.advisor_name === filterAdvisor;
    return matchesSearch && matchesStatus && matchesAdvisor;
  });

  const getStatusBadgeStyle = (status) => {
    switch (status) {
      case 'Cerrado':
        return { bg: 'rgba(0, 255, 127, 0.15)', text: 'var(--accent-green)', border: 'rgba(0, 255, 127, 0.4)' };
      case 'Apartado':
        return { bg: 'rgba(255, 184, 0, 0.15)', text: 'var(--accent-amber)', border: 'rgba(255, 184, 0, 0.4)' };
      case 'En Negociación':
        return { bg: 'rgba(176, 38, 255, 0.15)', text: 'var(--accent-purple)', border: 'rgba(176, 38, 255, 0.4)' };
      case 'Visita Agendada':
        return { bg: 'rgba(0, 245, 255, 0.15)', text: 'var(--accent-cyan)', border: 'rgba(0, 245, 255, 0.4)' };
      case 'Interesado':
        return { bg: 'rgba(59, 130, 246, 0.15)', text: 'var(--accent-blue)', border: 'rgba(59, 130, 246, 0.4)' };
      default:
        return { bg: 'rgba(156, 163, 175, 0.15)', text: 'var(--text-muted)', border: 'var(--border-subtle)' };
    }
  };

  if (loading) {
    return (
      <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '24px 20px' }}>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '24px 20px', color: 'var(--text-main)' }}>
      {toastMessage && (
        <div style={{
          position: 'fixed', top: '76px', right: '20px', zIndex: 10000,
          backgroundColor: 'var(--bg-card)', border: '1px solid var(--accent-cyan)',
          boxShadow: '0 0 25px rgba(0, 245, 255, 0.35)', borderRadius: '12px',
          padding: '12px 18px', color: 'var(--accent-cyan)', fontSize: '13px', fontWeight: 700,
          display: 'flex', alignItems: 'center', gap: '10px', maxWidth: 'min(420px, calc(100vw - 32px))'
        }}>
          <CheckCircleIcon size={18} color="var(--accent-green)" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="ar-section-header" style={{
        display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px', marginBottom: '20px'
      }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', padding: '6px', backgroundColor: 'rgba(176, 38, 255, 0.15)', borderRadius: '8px', color: 'var(--accent-purple)' }}>
              <UsersIcon size={22} />
            </span>
            <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.5px' }}>
              CRM Comercial & Expedientes
            </h1>
            <span style={{
              backgroundColor: 'rgba(176, 38, 255, 0.15)', color: 'var(--accent-purple)',
              border: '1px solid rgba(176, 38, 255, 0.4)', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 800
            }}>
              CÁMARA · VOZ · GPS
            </span>
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
            Cartera real en Supabase • Sesión activa: <strong style={{ color: 'var(--accent-cyan)' }}>{user?.name || 'Usuario'} ({roleCode})</strong>
          </p>
        </div>

        <div className="ar-toolbar">
          {viewId === 'crm' && (
            <>
              <button
                type="button"
                onClick={() => setCrmSection('pipeline')}
                className={`ar-btn ar-btn-sm ${crmSection === 'pipeline' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
              >
                Embudo Comercial
              </button>
              <button
                type="button"
                onClick={() => setCrmSection('staff')}
                className={`ar-btn ar-btn-sm ${crmSection === 'staff' ? 'ar-btn-purple' : 'ar-btn-secondary'}`}
              >
                Personal y Nómina ({staffList.length})
              </button>
            </>
          )}
          <button onClick={() => loadClients(true)} disabled={refreshing} className="ar-btn ar-btn-sm ar-btn-secondary">
            {refreshing ? <ActionSpinner size={13} /> : <RefreshIcon size={15} />}
            {refreshing ? 'Actualizando...' : 'Actualizar'}
          </button>

          <button onClick={() => onNavigate('map')} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
            Ir al Plano Comercial →
          </button>

          {canCreateClient && (
            <button onClick={() => setShowAddModal(true)} className="ar-btn ar-btn-primary">
              <PlusIcon size={16} color="#030712" />
              Nuevo Prospecto
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px', marginBottom: '16px' }}>
        <div className="ar-card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Total Cartera</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)', marginTop: '2px' }}>
            {totalCount} <span style={{ fontSize: '12px', color: 'var(--text-subtle)', fontWeight: 500 }}>contactos</span>
          </div>
        </div>
        <div className="ar-card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', color: 'var(--accent-blue)', textTransform: 'uppercase', fontWeight: 700 }}>Prospectos Activos</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-blue)', marginTop: '2px' }}>{prospectsCount}</div>
        </div>
        <div className="ar-card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', color: 'var(--accent-cyan)', textTransform: 'uppercase', fontWeight: 700 }}>Visitas / Negociación</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-cyan)', marginTop: '2px' }}>{visitsCount}</div>
        </div>
        <div className="ar-card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', color: 'var(--accent-amber)', textTransform: 'uppercase', fontWeight: 700 }}>Apartados Vigentes</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-amber)', marginTop: '2px' }}>{reservedCount}</div>
        </div>
        <div className="ar-card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', color: 'var(--accent-green)', textTransform: 'uppercase', fontWeight: 700 }}>Ventas Cerradas</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-green)', marginTop: '2px' }}>{closedCount}</div>
        </div>
      </div>

      {/* Pipeline & Visits Conversion Bar */}
      <div className="ar-card" style={{ padding: '14px 18px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px', fontSize: '12px' }}>
          <strong style={{ color: 'var(--accent-cyan)' }}>Conversión de Embudo y Visitas Agendadas</strong>
          <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Conversión a Cierre/Apartado: <strong>{totalCount > 0 ? Math.round(((reservedCount + closedCount) / totalCount) * 100) : 0}%</strong> ({reservedCount + closedCount} de {totalCount})
          </span>
        </div>
        <div style={{ height: '8px', borderRadius: '999px', backgroundColor: 'var(--bg-surface)', overflow: 'hidden', display: 'flex' }}>
          <div style={{ width: `${totalCount ? (prospectsCount / totalCount) * 100 : 0}%`, backgroundColor: 'var(--accent-blue)' }} />
          <div style={{ width: `${totalCount ? (visitsCount / totalCount) * 100 : 0}%`, backgroundColor: 'var(--accent-cyan)' }} />
          <div style={{ width: `${totalCount ? (reservedCount / totalCount) * 100 : 0}%`, backgroundColor: 'var(--accent-amber)' }} />
          <div style={{ width: `${totalCount ? (closedCount / totalCount) * 100 : 0}%`, backgroundColor: 'var(--accent-green)' }} />
        </div>
      </div>

      {/* Staff & Payroll Section (CRM Embudo -> Personal y Nómina) */}
      {viewId === 'crm' && crmSection === 'staff' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '22px' }}>
          <form onSubmit={handleSaveStaff} className="ar-card" style={{ padding: '18px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--accent-purple)', margin: '0 0 12px 0' }}>
              Alta de Personal, Asignación de Área y Salario Base
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginBottom: '12px' }}>
              <input className="ar-input" required placeholder="Nombre completo *" value={staffForm.full_name} onChange={e => setStaffForm({ ...staffForm, full_name: e.target.value })} />
              <input className="ar-input" placeholder="Puesto / Rol operativo" value={staffForm.role_title} onChange={e => setStaffForm({ ...staffForm, role_title: e.target.value })} />
              <select className="ar-input" value={staffForm.department} onChange={e => setStaffForm({ ...staffForm, department: e.target.value })}>
                <option value="Ventas">Ventas y Asesoría</option>
                <option value="Cobranza">Caja y Cobranza</option>
                <option value="Obra">Obra y Urbanización</option>
                <option value="Marketing">Marketing</option>
                <option value="Administración">Administración</option>
              </select>
              <input className="ar-input" type="tel" placeholder="Teléfono" value={staffForm.phone} onChange={e => setStaffForm({ ...staffForm, phone: e.target.value })} />
              <input className="ar-input" type="email" placeholder="Correo" value={staffForm.email} onChange={e => setStaffForm({ ...staffForm, email: e.target.value })} />
              <input className="ar-input tabular-nums" type="number" min="0" placeholder="Salario base MXN" value={staffForm.base_salary} onChange={e => setStaffForm({ ...staffForm, base_salary: Number(e.target.value) || 0 })} />
              <select className="ar-input" value={staffForm.pay_frequency} onChange={e => setStaffForm({ ...staffForm, pay_frequency: e.target.value })}>
                <option value="Semanal">Semanal</option>
                <option value="Quincenal">Quincenal</option>
                <option value="Mensual">Mensual</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <div className="ar-input-mic-row" style={{ flex: '1 1 260px' }}>
                <input className="ar-input" placeholder="Observaciones del colaborador..." value={staffForm.notes} onChange={e => setStaffForm({ ...staffForm, notes: e.target.value })} style={{ flex: 1, minWidth: 0 }} />
                <VoiceMicButton onTranscript={(t) => setStaffForm(prev => ({ ...prev, notes: prev.notes ? `${prev.notes} ${t}` : t }))} />
              </div>
              <button type="submit" disabled={savingStaff} className="ar-btn ar-btn-primary">
                {savingStaff ? <ActionSpinner size={13} /> : <PlusIcon size={15} color="#030712" />}
                Registrar Personal
              </button>
            </div>
          </form>

          <div className="ar-card ar-table-scroll" style={{ padding: '16px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 800, margin: '0 0 10px 0' }}>Plantilla de Personal y Pagos de Nómina ({staffList.length})</h3>
            {staffList.length === 0 ? (
              <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Sin colaboradores registrados aún.</div>
            ) : (
              <table className="tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '8px' }}>Colaborador</th>
                    <th style={{ padding: '8px' }}>Área / Puesto</th>
                    <th style={{ padding: '8px' }}>Contacto</th>
                    <th style={{ padding: '8px' }}>Salario ({staffList[0]?.pay_frequency || 'Quincenal'})</th>
                    <th style={{ padding: '8px' }}>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {staffList.map(st => (
                    <tr key={st.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '8px', fontWeight: 700 }}>{st.full_name}</td>
                      <td style={{ padding: '8px' }}>{st.department} · {st.role_title}</td>
                      <td style={{ padding: '8px' }}>
                        {st.phone && <a href={`tel:${st.phone}`} style={{ color: 'var(--accent-cyan)', marginRight: '8px', textDecoration: 'none' }}>{st.phone}</a>}
                        {st.email && <a href={`mailto:${st.email}`} style={{ color: 'var(--accent-purple)', textDecoration: 'none' }}>{st.email}</a>}
                      </td>
                      <td style={{ padding: '8px', fontWeight: 800, color: 'var(--accent-green)' }}>${formatMXN(st.base_salary)} MXN</td>
                      <td style={{ padding: '8px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setPayTargetStaff(st);
                            setPayAmount(String(st.base_salary || ''));
                            setPayNotes('');
                          }}
                          className="ar-btn ar-btn-sm ar-btn-outline-green"
                        >
                          <ReceiptIcon size={13} /> Pagar Nómina
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {payrollList.length > 0 && (
              <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-cyan)', marginBottom: '6px' }}>Últimos Recibos de Nómina Emitidos ({payrollList.length})</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {payrollList.slice(0, 6).map(p => (
                    <span key={p.id} style={{ fontSize: '11.5px', padding: '4px 10px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                      <strong>{p.folio}</strong> · {p.staff_name} · <strong style={{ color: 'var(--accent-green)' }}>${formatMXN(p.amount)}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filters & Search */}
      <div className="ar-card" style={{ padding: '14px 18px', marginBottom: '20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <div className="ar-input-mic-row" style={{ minWidth: '240px', flex: '1 1 300px' }}>
          <SearchIcon size={16} color="var(--text-subtle)" style={{ flexShrink: 0 }} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nombre, teléfono, correo o lote..."
            className="ar-input"
            style={{ flex: 1, minWidth: 0 }}
          />
          <VoiceMicButton onTranscript={(t) => setSearchTerm(prev => (prev ? `${prev} ${t}` : t))} />
        </div>

        <div className="ar-toolbar">
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 700 }}>Estatus:</span>
          {['ALL', 'Prospecto', 'Visita Agendada', 'Apartado', 'Cerrado'].map(st => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`ar-btn ar-btn-sm ${filterStatus === st ? 'ar-btn-outline-cyan' : 'ar-btn-secondary'}`}
            >
              {st === 'ALL' ? 'Todos' : st}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 700 }}>Asesor:</span>
          <select value={filterAdvisor} onChange={(e) => setFilterAdvisor(e.target.value)} className="ar-input">
            <option value="ALL">Todos los asesores</option>
            {advisorNames.map(name => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Clients Table or Clean Empty State */}
      {scopedClients.length === 0 ? (
        <EmptyState
          title="Sin clientes ni prospectos registrados"
          description="Tu cartera inicia limpia en cero. Registra el primer prospecto real para abrir su expediente digital con cámara, dictado por voz y GPS."
          actionLabel={canCreateClient ? 'Registrar Primer Prospecto' : undefined}
          onAction={canCreateClient ? () => setShowAddModal(true) : undefined}
        />
      ) : (
        <div className="ar-card" style={{ overflow: 'hidden' }}>
          <div className="ar-table-scroll">
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Cliente / Prospecto</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Contacto Directo</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Asesor Asignado</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Lote de Interés</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Presupuesto / Seguimiento</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Estatus</th>
                  <th style={{ padding: '14px 18px', color: 'var(--text-muted)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((client, idx) => {
                  const badgeStyle = getStatusBadgeStyle(client.status);
                  const isEven = idx % 2 === 0;
                  return (
                    <tr
                      key={client.id}
                      style={{
                        backgroundColor: isEven ? 'var(--bg-card)' : 'var(--bg-surface)',
                        borderBottom: '1px solid var(--border-subtle)'
                      }}
                    >
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{
                            width: '34px', height: '34px', borderRadius: '8px', flexShrink: 0,
                            backgroundColor: 'rgba(0, 245, 255, 0.14)', border: '1px solid var(--accent-cyan)',
                            color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 800, fontSize: '13px'
                          }}>
                            {(client.full_name || 'C').charAt(0)}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{client.full_name}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-subtle)' }}>
                              {client.id}{client.source ? ` • ${client.source}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ fontWeight: 600 }}>
                          {client.phone ? (
                            <a href={`tel:${client.phone}`} style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}>{client.phone}</a>
                          ) : '—'}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {client.email ? (
                            <a href={`mailto:${client.email}`} style={{ color: 'var(--accent-purple)', textDecoration: 'none' }}>{client.email}</a>
                          ) : 'Sin correo'}
                        </div>
                      </td>

                      <td style={{ padding: '14px 18px' }}>
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', padding: '3px 8px', borderRadius: '6px',
                          backgroundColor: 'rgba(176, 38, 255, 0.1)', color: 'var(--accent-purple)',
                          border: '1px solid rgba(176, 38, 255, 0.35)', fontSize: '11px', fontWeight: 700, whiteSpace: 'nowrap'
                        }}>
                          {client.advisor_name || 'Sin asignar'}
                        </span>
                      </td>

                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>
                          {client.interested_lot || 'Por definir'}
                        </div>
                      </td>

                      <td className="tabular-nums" style={{ padding: '14px 18px', color: 'var(--text-main)' }}>
                        <div>{client.budget || '—'}</div>
                        {client.next_followup_at && (
                          <div style={{ fontSize: '11px', color: 'var(--accent-amber)' }}>Seguimiento: {client.next_followup_at}</div>
                        )}
                      </td>

                      <td style={{ padding: '14px 18px' }}>
                        <select
                          value={client.status}
                          disabled={!canEditClient}
                          onChange={(e) => handleUpdateStatus(client.id, e.target.value)}
                          style={{
                            backgroundColor: badgeStyle.bg, color: badgeStyle.text, border: `1px solid ${badgeStyle.border}`,
                            borderRadius: '8px', padding: '6px 10px', fontSize: '11px', fontWeight: 800, outline: 'none',
                            cursor: canEditClient ? 'pointer' : 'not-allowed'
                          }}
                        >
                          <option value="Prospecto">Prospecto</option>
                          <option value="Interesado">Interesado</option>
                          <option value="Visita Agendada">Visita Agendada</option>
                          <option value="En Negociación">En Negociación</option>
                          <option value="Apartado">Apartado</option>
                          <option value="Cerrado">Cerrado</option>
                        </select>
                      </td>

                      <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                        <div className="ar-toolbar" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                          <button
                            onClick={() => setSelectedClientForView(client)}
                            title="Ver Expediente Completo"
                            className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                          >
                            Expediente
                          </button>
                          {client.phone && (
                            <a
                              href={`https://wa.me/${client.phone.replace(/[^0-9]/g, '')}?text=Hola%20${encodeURIComponent(client.full_name)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Enviar WhatsApp"
                              className="ar-btn ar-btn-sm ar-btn-outline-green"
                            >
                              <PhoneIcon size={12} />
                              WhatsApp
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredClients.length === 0 && (
            <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
              <UsersIcon size={36} color="var(--text-subtle)" />
              <div style={{ fontSize: '14px', color: 'var(--text-main)', marginTop: '8px', fontWeight: 700 }}>
                No se encontraron clientes con los filtros aplicados.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Add Client */}
      {showAddModal && (
        <div className="ar-modal-backdrop">
          <div className="ar-card ar-modal-panel" style={{ border: '1px solid var(--accent-cyan)', maxWidth: '600px', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 800, textTransform: 'uppercase' }}>
                  MOD-05 CRM ASESORES
                </span>
                <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)', margin: '2px 0 0 0' }}>
                  Alta de Prospecto / Cliente
                </h3>
              </div>
              <button onClick={() => setShowAddModal(false)} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '34px', padding: 0 }} aria-label="Cerrar">
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateClient}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Nombre Completo *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Nombre completo del cliente o prospecto"
                    value={formData.full_name}
                    onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Teléfono Móvil *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+52 ..."
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Correo Electrónico
                  </label>
                  <input
                    type="email"
                    placeholder="correo@ejemplo.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Asesor Asignado
                  </label>
                  <select
                    value={formData.advisor_name}
                    onChange={(e) => setFormData({ ...formData, advisor_name: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  >
                    {advisorNames.length === 0 && <option value={user?.name || ''}>{user?.name || 'Asesor actual'}</option>}
                    {advisorNames.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Lote de Interés
                  </label>
                  {lots.length > 0 ? (
                    <select
                      value={formData.interested_lot}
                      onChange={(e) => setFormData({ ...formData, interested_lot: e.target.value })}
                      className="ar-input"
                      style={{ width: '100%' }}
                    >
                      <option value="">-- Seleccionar lote o dejar pendiente --</option>
                      {lots.map(l => (
                        <option key={l.id} value={`${l.block} Lote ${l.lot_number}`}>{l.block} Lote {l.lot_number} ({l.status})</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder="Clave de lote o preferencia"
                      value={formData.interested_lot}
                      onChange={(e) => setFormData({ ...formData, interested_lot: e.target.value })}
                      className="ar-input"
                      style={{ width: '100%' }}
                    />
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Estatus Inicial
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  >
                    <option value="Prospecto">Prospecto</option>
                    <option value="Interesado">Interesado</option>
                    <option value="Visita Agendada">Visita Agendada</option>
                    <option value="En Negociación">En Negociación</option>
                    <option value="Apartado">Apartado</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Presupuesto (MXN)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. $350,000 MXN"
                    value={formData.budget}
                    onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Próximo Seguimiento
                  </label>
                  <input
                    type="date"
                    value={formData.next_followup_at}
                    onChange={(e) => setFormData({ ...formData, next_followup_at: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Origen del Prospecto
                  </label>
                  <input
                    type="text"
                    placeholder="Stand, Referido, Portal, Llamada..."
                    value={formData.source}
                    onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                    className="ar-input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {formData.gps_lat != null
                      ? `📍 GPS: ${formData.gps_lat}, ${formData.gps_lng} (±${formData.gps_accuracy || 0}m)`
                      : 'Ubicación GPS opcional del contacto o visita'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCaptureGps('add')}
                    disabled={capturingGps}
                    className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                  >
                    {capturingGps ? <ActionSpinner size={12} /> : <MapPinIcon size={14} />}
                    {capturingGps ? 'Ubicando...' : 'Capturar GPS'}
                  </button>
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                    Notas Iniciales y Bitácora
                  </label>
                  <div className="ar-input-mic-row" style={{ alignItems: 'flex-start' }}>
                    <textarea
                      rows={3}
                      placeholder="Detalles de la conversación, preferencias de enganche o dictado por voz..."
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      className="ar-input"
                      style={{ flex: 1, minWidth: 0, resize: 'vertical' }}
                    />
                    <VoiceMicButton
                      onTranscript={(t) => setFormData(prev => ({ ...prev, notes: prev.notes ? `${prev.notes} ${t}` : t }))}
                    />
                  </div>
                </div>
              </div>

              <div className="ar-toolbar" style={{ justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setShowAddModal(false)} className="ar-btn ar-btn-secondary">
                  Cancelar
                </button>
                <button type="submit" disabled={savingClient} className="ar-btn ar-btn-primary">
                  {savingClient && <ActionSpinner />}
                  {savingClient ? 'Guardando...' : 'Registrar en CRM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Client Detail & Documents */}
      {selectedClientForView && (
        <div className="ar-modal-backdrop">
          <div className="ar-card ar-modal-panel" style={{ border: '1px solid var(--accent-purple)', maxWidth: '640px', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <div>
                <span style={{ fontSize: '11px', color: 'var(--accent-purple)', fontWeight: 800, textTransform: 'uppercase' }}>
                  Expediente Comercial Oficial
                </span>
                <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)', margin: '2px 0 0 0' }}>
                  {selectedClientForView.full_name}
                </h3>
              </div>
              <button onClick={() => setSelectedClientForView(null)} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '34px', padding: 0 }} aria-label="Cerrar">
                <XIcon size={18} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px', marginBottom: '16px' }}>
              <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Teléfono</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)' }}>{selectedClientForView.phone || '—'}</div>
              </div>
              <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Correo</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedClientForView.email || '—'}</div>
              </div>
              <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Lote Asignado</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-cyan)' }}>{selectedClientForView.interested_lot || 'Por definir'}</div>
              </div>
              <div style={{ backgroundColor: 'var(--bg-surface)', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Asesor Comercial</div>
                {canReassignAdvisor ? (
                  <select
                    className="ar-input"
                    value={selectedClientForView.advisor_name || ''}
                    onChange={(e) => handleReassignAdvisor(selectedClientForView.id, e.target.value)}
                    style={{ width: '100%', minHeight: '32px', padding: '4px 8px', fontSize: '12px', marginTop: '4px' }}
                  >
                    <option value="">Sin asignar</option>
                    {advisorNames.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                ) : (
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--accent-purple)' }}>{selectedClientForView.advisor_name || 'Sin asignar'}</div>
                )}
              </div>
            </div>

            {/* GPS bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '10px 14px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', marginBottom: '14px', fontSize: '12px' }}>
              <div>
                {selectedClientForView.gps_lat != null ? (
                  <a
                    href={`https://www.google.com/maps?q=${selectedClientForView.gps_lat},${selectedClientForView.gps_lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--accent-cyan)', fontWeight: 700, textDecoration: 'none' }}
                  >
                    📍 Ver en Google Maps ({selectedClientForView.gps_lat}, {selectedClientForView.gps_lng})
                  </a>
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>Sin coordenadas GPS registradas en el expediente.</span>
                )}
              </div>
              <button type="button" onClick={() => handleCaptureGps('expediente')} disabled={capturingGps} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
                {capturingGps ? <ActionSpinner size={12} /> : <MapPinIcon size={13} />}
                Actualizar GPS
              </button>
            </div>

            {/* Follow-up notes & Voice Dictation */}
            <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '14px', marginBottom: '16px' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px', fontWeight: 700 }}>
                Bitácora de Seguimiento
              </div>
              <p style={{ margin: '0 0 10px 0', fontSize: '13px', color: 'var(--text-main)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                {selectedClientForView.notes || 'Sin notas registradas aún.'}
              </p>
              <form onSubmit={handleSaveFollowupNote} className="ar-input-mic-row" style={{ flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="ar-input"
                  placeholder="Agregar seguimiento o usar micrófono..."
                  value={newFollowupNote}
                  onChange={e => setNewFollowupNote(e.target.value)}
                  style={{ flex: '1 1 200px', minWidth: 0, minHeight: '38px' }}
                />
                <VoiceMicButton
                  onTranscript={(t) => setNewFollowupNote(prev => (prev ? `${prev} ${t}` : t))}
                />
                <button type="submit" disabled={savingNote || !newFollowupNote.trim()} className="ar-btn ar-btn-sm ar-btn-primary">
                  {savingNote ? <ActionSpinner size={12} /> : 'Guardar Nota'}
                </button>
              </form>
            </div>

            {/* Cotizador Embebido en Expediente de Cliente */}
            {lots.length > 0 && (
              <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '14px', marginBottom: '16px' }}>
                <div style={{ fontSize: '11px', color: 'var(--accent-green)', textTransform: 'uppercase', marginBottom: '8px', fontWeight: 800 }}>
                  Cotización Rápida para {selectedClientForView.full_name}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px', marginBottom: '10px' }}>
                  <select className="ar-input" value={quoteLotId || lots[0]?.id || ''} onChange={e => setQuoteLotId(e.target.value)} style={{ gridColumn: 'span 2' }}>
                    {lots.map(l => <option key={l.id} value={l.id}>{l.block} Lote {l.lot_number} (${formatMXN(l.total_price)})</option>)}
                  </select>
                  <input type="number" className="ar-input tabular-nums" value={quoteDownPct} onChange={e => setQuoteDownPct(Number(e.target.value) || 0)} placeholder="Enganche %" />
                  <input type="number" className="ar-input tabular-nums" value={quoteTerm} onChange={e => setQuoteTerm(Number(e.target.value) || 1)} placeholder="Meses" />
                  <input type="number" className="ar-input tabular-nums" value={quoteRate} onChange={e => setQuoteRate(Number(e.target.value) || 0)} placeholder="Tasa %" />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    {selectedClientForView.phone && (
                      <a href={`tel:${selectedClientForView.phone}`} className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ textDecoration: 'none' }}>
                        <PhoneIcon size={13} /> Llamar
                      </a>
                    )}
                    {selectedClientForView.email && (
                      <a href={`mailto:${selectedClientForView.email}`} className="ar-btn ar-btn-sm ar-btn-outline-purple" style={{ textDecoration: 'none' }}>
                        <MailIcon size={13} /> Correo
                      </a>
                    )}
                  </div>
                  <button type="button" disabled={savingQuote} onClick={() => handleSaveClientQuote(selectedClientForView)} className="ar-btn ar-btn-sm ar-btn-success">
                    {savingQuote ? <ActionSpinner size={12} /> : 'Guardar Cotización'}
                  </button>
                </div>
              </div>
            )}

            {/* Documents + Camera Capture */}
            <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '14px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11px', color: 'var(--accent-cyan)', fontWeight: 800, textTransform: 'uppercase' }}>
                  Documentos del Expediente ({clientDocs.length})
                </span>
                <div className="ar-toolbar" style={{ gap: '6px' }}>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="ar-input"
                    style={{ padding: '4px 8px', minHeight: '32px', fontSize: '11px' }}
                  >
                    <option value="INE / Identificación">INE / Identificación</option>
                    <option value="Comprobante de Domicilio">Comprobante de Domicilio</option>
                    <option value="Constancia Fiscal RFC">Constancia Fiscal RFC</option>
                    <option value="Comprobante de Pago">Comprobante de Pago</option>
                    <option value="Contrato Firmado">Contrato Firmado</option>
                  </select>
                  <button
                    type="button"
                    onClick={openCameraScanner}
                    className="ar-btn ar-btn-sm ar-btn-outline-purple"
                  >
                    <CameraIcon size={13} /> Cámara
                  </button>
                  <label className="ar-btn ar-btn-sm ar-btn-outline-cyan" style={{ pointerEvents: uploadingDoc ? 'none' : 'auto', opacity: uploadingDoc ? 0.6 : 1 }}>
                    {uploadingDoc && <ActionSpinner size={12} />}
                    {uploadingDoc ? 'Subiendo...' : '+ Archivo'}
                    <input type="file" onChange={handleAttachClientDoc} disabled={uploadingDoc} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>
              {clientDocs.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Sin archivos adjuntos. Usa la cámara o adjunta INE, comprobante de domicilio o RFC.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '180px', overflowY: 'auto' }}>
                  {clientDocs.map(doc => (
                    <div key={doc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '12px', padding: '7px 10px', backgroundColor: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                      <div style={{ minWidth: 0 }}>
                        <span style={{ color: 'var(--text-main)', fontWeight: 700 }}>{doc.file_name}</span>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                          {doc.category || doc.file_type} • <strong style={{ color: 'var(--accent-cyan)' }}>{doc.version_label || `v${doc.version || 1}`}</strong> • {doc.uploaded_by || 'Sistema'}
                        </div>
                      </div>
                      <button type="button" onClick={() => setPreviewDoc(doc)} className="ar-btn ar-btn-sm ar-btn-outline-purple">
                        <EyeIcon size={13} /> Abrir / Formato
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="ar-toolbar" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                onClick={() => setShowExpedientePdf(true)}
                className="ar-btn ar-btn-outline-cyan"
              >
                <FileTextIcon size={15} /> Expediente PDF (Carta / Oficio)
              </button>
              <button onClick={() => setSelectedClientForView(null)} className="ar-btn ar-btn-purple">
                Cerrar Expediente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cámara Real */}
      {showCameraModal && (
        <div className="ar-modal-backdrop" style={{ zIndex: 10200 }}>
          <div className="ar-card ar-modal-panel" style={{ maxWidth: '520px', padding: '20px', border: '1px solid var(--accent-cyan)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CameraIcon size={18} color="var(--accent-cyan)" /> Escáner de Cámara ({docType})
              </h3>
              <button type="button" onClick={closeCameraScanner} className="ar-btn ar-btn-sm ar-btn-secondary" style={{ width: '34px', padding: 0 }}>
                <XIcon size={17} />
              </button>
            </div>

            {cameraError ? (
              <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: 'rgba(255,184,0,0.1)', border: '1px solid var(--accent-amber)', fontSize: '13px', color: 'var(--accent-amber)', marginBottom: '14px' }}>
                {cameraError}
              </div>
            ) : capturedPhotoUrl ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <img src={capturedPhotoUrl} alt="Captura de documento" style={{ width: '100%', maxHeight: '340px', objectFit: 'contain', borderRadius: '10px', border: '1px solid var(--border-subtle)' }} />
                <div className="ar-toolbar" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setCapturedPhotoUrl('')} className="ar-btn ar-btn-sm ar-btn-secondary">
                    Tomar Otra
                  </button>
                  <button type="button" onClick={handleSaveCapturedPhoto} disabled={uploadingDoc} className="ar-btn ar-btn-sm ar-btn-success">
                    {uploadingDoc && <ActionSpinner size={12} />}
                    Guardar en Expediente
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  style={{ width: '100%', maxHeight: '340px', backgroundColor: '#000', borderRadius: '10px', objectFit: 'cover' }}
                />
                <div className="ar-toolbar" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" onClick={closeCameraScanner} className="ar-btn ar-btn-sm ar-btn-secondary">
                    Cancelar
                  </button>
                  <button type="button" onClick={handleCapturePhoto} className="ar-btn ar-btn-sm ar-btn-primary">
                    <CameraIcon size={15} /> Capturar Foto
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {payTargetStaff && (
        <div className="ar-modal-backdrop" style={{ zIndex: 10250 }} onClick={() => setPayTargetStaff(null)}>
          <form onSubmit={handlePayStaff} onClick={e => e.stopPropagation()} className="ar-card ar-modal-panel" style={{ maxWidth: '440px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--accent-green)' }}>Pago de Nómina · {payTargetStaff.full_name}</h3>
            <input type="number" step="0.01" required className="ar-input tabular-nums" value={payAmount} onChange={e => setPayAmount(e.target.value)} placeholder="Importe MXN" />
            <select className="ar-input" value={payMethod} onChange={e => setPayMethod(e.target.value)}>
              <option value="TRANSFERENCIA">Transferencia SPEI</option>
              <option value="EFECTIVO">Efectivo en Caja</option>
              <option value="CHEQUE">Cheque</option>
            </select>
            <div className="ar-input-mic-row">
              <input className="ar-input" placeholder="Periodo / Observación" value={payNotes} onChange={e => setPayNotes(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
              <VoiceMicButton onTranscript={(t) => setPayNotes(prev => (prev ? `${prev} ${t}` : t))} />
            </div>
            <div className="ar-toolbar" style={{ justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setPayTargetStaff(null)} className="ar-btn ar-btn-sm ar-btn-secondary">Cancelar</button>
              <button type="submit" className="ar-btn ar-btn-sm ar-btn-success">Emitir Pago y Recibo</button>
            </div>
          </form>
        </div>
      )}

      <DocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        doc={previewDoc}
        user={user}
        allVersions={previewDoc ? clientDocs.filter(d => (d.doc_group || d.title || d.category) === (previewDoc.doc_group || previewDoc.title || previewDoc.category)) : []}
        onSelectVersion={(v) => setPreviewDoc(v)}
      />

      <DocumentOutputCenterModal
        isOpen={showExpedientePdf && Boolean(selectedClientForView)}
        onClose={() => setShowExpedientePdf(false)}
        title={selectedClientForView ? `Expediente de Cliente — ${selectedClientForView.full_name}` : 'Expediente de Cliente'}
        docType="EXPEDIENTE_CLIENTE"
        folio={selectedClientForView ? `EXP-${selectedClientForView.id}` : 'EXP-CLI'}
        allowPaperFormats={true}
        pdfFileName={selectedClientForView ? `Expediente_${selectedClientForView.full_name.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf` : 'Expediente_Cliente.pdf'}
        user={user}
        onToast={onToast}
        buildPdfBlob={({ format, notes, signature }) => buildClientExpedientePdf({
          client: selectedClientForView,
          docs: clientDocs,
          quotes: clientQuotes,
          sales: clientSales,
          format,
          companySettings,
          notes,
          signature
        })}
        renderPreview={({ format }) => selectedClientForView ? (
          <div style={{ fontSize: '12px', color: '#0F172A' }}>
            <div style={{ borderBottom: '2px solid #0284C7', paddingBottom: '8px', marginBottom: '10px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <strong style={{ fontSize: '15px', color: '#0284C7' }}>{companySettings?.name || 'AR CONTROL INTELIGENTE'}</strong>
                <div style={{ fontSize: '11px', color: '#475569' }}>Expediente Integral de Cliente · Papel {format === 'oficio' ? 'Oficio' : 'Carta'}</div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '11px' }}>
                <strong>EXP-{selectedClientForView.id}</strong>
                <div>{new Date().toLocaleDateString('es-MX')}</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '6px', marginBottom: '10px' }}>
              <div><strong>Titular:</strong> {selectedClientForView.full_name}</div>
              <div><strong>Estatus:</strong> {selectedClientForView.status}</div>
              <div><strong>Teléfono:</strong> {selectedClientForView.phone || '—'}</div>
              <div><strong>Correo:</strong> {selectedClientForView.email || '—'}</div>
              <div><strong>Asesor:</strong> {selectedClientForView.advisor_name || '—'}</div>
              <div><strong>Lote Interés:</strong> {selectedClientForView.interested_lot || 'Por definir'}</div>
            </div>
            <div style={{ fontSize: '11px', color: '#475569' }}>
              Incluye {clientSales.length} venta(s), {clientQuotes.length} cotización(es) y {clientDocs.length} documento(s) adjunto(s) al expediente.
            </div>
          </div>
        ) : null}
      />
    </div>
  );
}
