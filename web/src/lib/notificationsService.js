import { getClientOsInfo } from './pwaInstall.js';

const NOTIF_STORAGE_KEY = 'ar_notifications_feed_v1';
const NOTIF_PREFS_KEY = 'ar_notification_prefs_v1';

const DEFAULT_PREFS = {
  sound: true,
  chatAlerts: true,
  emailAlerts: true,
  collectionAlerts: true,
  reservationAlerts: true,
  reminders: true
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event('ar_notifications_updated'));
  } catch { /* ignore */ }
}

function playSubtleChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.23);
  } catch { /* ignore audio block */ }
}

export const NotificationsService = {
  getPreferences: () => {
    return { ...DEFAULT_PREFS, ...readJson(NOTIF_PREFS_KEY, {}) };
  },

  savePreferences: (prefs) => {
    const merged = { ...DEFAULT_PREFS, ...(prefs || {}) };
    writeJson(NOTIF_PREFS_KEY, merged);
    return merged;
  },

  getPushSupportInfo: () => {
    const os = getClientOsInfo();
    const supported = typeof window !== 'undefined' && 'Notification' in window;
    const permission = supported ? Notification.permission : 'unsupported';
    let help = '';
    if (!supported) {
      help = os.isIOS
        ? 'En iPhone/iPad (iOS 16.4+), instala primero "AR CONTROL LOTES" en la Pantalla de Inicio desde Safari para habilitar notificaciones Push.'
        : 'Tu navegador actual no soporta notificaciones nativas; seguirás recibiendo todas las alertas en la campana del sistema.';
    } else if (permission === 'denied') {
      help = os.isAndroid
        ? 'Notificaciones bloqueadas: abre Ajustes del navegador > Notificaciones > permitir para este sitio.'
        : 'Notificaciones bloqueadas: haz clic en el ícono del candado junto a la barra de dirección y habilita "Notificaciones".';
    }
    return { supported, permission, os, help };
  },

  requestPushPermission: async () => {
    const info = NotificationsService.getPushSupportInfo();
    if (!info.supported) {
      return { granted: false, state: 'unsupported', help: info.help };
    }
    try {
      const result = await Notification.requestPermission();
      window.dispatchEvent(new Event('ar_notifications_updated'));
      return {
        granted: result === 'granted',
        state: result,
        help: result === 'granted'
          ? 'Notificaciones Push activadas correctamente.'
          : NotificationsService.getPushSupportInfo().help
      };
    } catch {
      return { granted: false, state: 'denied', help: info.help };
    }
  },

  getNotifications: () => {
    return readJson(NOTIF_STORAGE_KEY, []);
  },

  getUnreadCount: () => {
    const list = readJson(NOTIF_STORAGE_KEY, []);
    return list.filter(n => !n.read).length;
  },

  markAsRead: (id) => {
    const list = readJson(NOTIF_STORAGE_KEY, []);
    const next = list.map(n => n.id === id ? { ...n, read: true } : n);
    writeJson(NOTIF_STORAGE_KEY, next);
    return next;
  },

  markAllRead: () => {
    const list = readJson(NOTIF_STORAGE_KEY, []);
    const next = list.map(n => ({ ...n, read: true }));
    writeJson(NOTIF_STORAGE_KEY, next);
    return next;
  },

  clearAll: () => {
    writeJson(NOTIF_STORAGE_KEY, []);
    return [];
  },

  pushNotification: async ({
    title,
    body,
    category = 'SISTEMA',
    linkView = 'dashboard',
    referenceKey = null,
    severity = 'info',
    silent = false
  }) => {
    const prefs = NotificationsService.getPreferences();
    if (category === 'CHAT' && !prefs.chatAlerts) return null;
    if (category === 'CORREO' && !prefs.emailAlerts) return null;
    if (category === 'COBRANZA' && !prefs.collectionAlerts) return null;
    if (category === 'APARTADO' && !prefs.reservationAlerts) return null;
    if (category === 'RECORDATORIO' && !prefs.reminders) return null;

    const current = readJson(NOTIF_STORAGE_KEY, []);
    if (referenceKey && current.some(n => n.referenceKey === referenceKey)) {
      return null;
    }

    const item = {
      id: `NTF-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 4)}`,
      title: String(title || 'AR CONTROL LOTES'),
      body: String(body || ''),
      category,
      linkView,
      referenceKey,
      severity,
      read: false,
      created_at: new Date().toISOString()
    };

    const next = [item, ...current].slice(0, 120);
    writeJson(NOTIF_STORAGE_KEY, next);

    if (!silent && prefs.sound) {
      playSubtleChime();
    }

    if (!silent && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
          const reg = await navigator.serviceWorker.ready;
          await reg.showNotification(item.title, {
            body: item.body,
            icon: '/app_logo_action.png',
            badge: '/app_logo_action.png',
            tag: item.referenceKey || item.id
          });
        } else {
          new Notification(item.title, { body: item.body, icon: '/app_logo_action.png' });
        }
      } catch { /* silent fallback */ }
    }
    return item;
  },

  evaluateOperationalAlerts: async ({
    reservations = [],
    installments = [],
    approvals = [],
    reminders = [],
    user = null
  }) => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const nowMs = Date.now();
    const role = String(user?.role || '').toUpperCase();
    const isApprover = ['SUPERADMIN', 'ADMINISTRADOR', 'GERENTE'].includes(role);

    // 1. Apartados próximos a vencer (<= 3 días) o vencidos
    for (const r of reservations) {
      if (r.status !== 'ACTIVA' || !r.expires_at) continue;
      const diffDays = Math.ceil((new Date(r.expires_at).getTime() - nowMs) / 86400000);
      if (diffDays <= 0) {
        await NotificationsService.pushNotification({
          title: `Apartado Vencido: ${r.folio}`,
          body: `${r.lot_label || r.lot_id} (${r.client_name}) venció. Revisa para liberar o formalizar venta.`,
          category: 'APARTADO',
          linkView: 'reservations',
          referenceKey: `res-exp-${r.id}-${todayStr}`,
          severity: 'error',
          silent: true
        });
      } else if (diffDays <= 3) {
        await NotificationsService.pushNotification({
          title: `Apartado por vencer (${diffDays}d): ${r.folio}`,
          body: `${r.lot_label || r.lot_id} de ${r.client_name} vence en ${diffDays} día(s).`,
          category: 'APARTADO',
          linkView: 'reservations',
          referenceKey: `res-soon-${r.id}-${todayStr}`,
          severity: 'warning',
          silent: true
        });
      }
    }

    // 2. Cuotas vencidas o próximas a vencer (<= 5 días)
    const overdueInsts = installments.filter(i => i.status !== 'PAGADO' && Number(i.balance) > 0 && (i.due_date || '') < todayStr);
    if (overdueInsts.length > 0) {
      await NotificationsService.pushNotification({
        title: `Cartera Vencida (${overdueInsts.length} cuotas)`,
        body: `Hay ${overdueInsts.length} cuota(s) vencidas con cálculo moratorio activo.`,
        category: 'COBRANZA',
        linkView: 'finance',
        referenceKey: `overdue-summary-${todayStr}-${overdueInsts.length}`,
        severity: 'error',
        silent: true
      });
    }

    const soonInsts = installments.filter(i => {
      if (i.status === 'PAGADO' || !(Number(i.balance) > 0) || !i.due_date) return false;
      const diff = Math.ceil((new Date(i.due_date).getTime() - nowMs) / 86400000);
      return diff >= 0 && diff <= 5;
    });
    if (soonInsts.length > 0) {
      await NotificationsService.pushNotification({
        title: `Mensualidades Próximas (${soonInsts.length})`,
        body: `${soonInsts[0].client_name || 'Cliente'} tiene cuota próxima a vencer el ${soonInsts[0].due_date}.`,
        category: 'COBRANZA',
        linkView: 'finance',
        referenceKey: `upcoming-insts-${todayStr}-${soonInsts.length}`,
        severity: 'warning',
        silent: true
      });
    }

    // 3. Solicitudes de descuento / cancelación pendientes (para Gerencia/Admin)
    if (isApprover) {
      const pendingApprovals = approvals.filter(a => a.status === 'PENDIENTE');
      if (pendingApprovals.length > 0) {
        await NotificationsService.pushNotification({
          title: `${pendingApprovals.length} Aprobación(es) Pendiente(s)`,
          body: `Solicitudes de descuento o cancelación esperando autorización.`,
          category: 'SISTEMA',
          linkView: 'sales',
          referenceKey: `approvals-pending-${todayStr}-${pendingApprovals.length}`,
          severity: 'warning',
          silent: true
        });
      }
    }

    // 4. Recordatorios del día
    const dueReminders = reminders.filter(r => r.status === 'PENDIENTE' && (r.due_date || '').slice(0, 10) <= todayStr);
    if (dueReminders.length > 0) {
      await NotificationsService.pushNotification({
        title: `${dueReminders.length} Recordatorio(s) para Hoy`,
        body: dueReminders[0].title || 'Revisa tu agenda operativa.',
        category: 'RECORDATORIO',
        linkView: 'chat',
        referenceKey: `reminders-due-${todayStr}-${dueReminders.length}`,
        severity: 'info',
        silent: true
      });
    }
  },

  notifyProspectAssigned: async ({ clientName, lotInterest = '', advisorName = '' }) => {
    return NotificationsService.pushNotification({
      title: `Nuevo Prospecto Asignado: ${clientName}`,
      body: `${advisorName ? `Asesor: ${advisorName} · ` : ''}${lotInterest ? `Interés en ${lotInterest}` : 'Seguimiento comercial requerido.'}`,
      category: 'SISTEMA',
      linkView: 'crm',
      referenceKey: `prospect-${clientName}-${Date.now()}`,
      severity: 'info'
    });
  },

  notifyApprovalDecision: async ({ requestType, targetLabel, decision, advisorName = '' }) => {
    const approved = decision === 'APROBADA';
    return NotificationsService.pushNotification({
      title: `${requestType} ${approved ? 'Autorizado' : 'Rechazado'}`,
      body: `${targetLabel}${advisorName ? ` · Solicitó: ${advisorName}` : ''}`,
      category: 'SISTEMA',
      linkView: 'sales',
      referenceKey: `apr-decision-${targetLabel}-${Date.now()}`,
      severity: approved ? 'success' : 'warning'
    });
  }
};

