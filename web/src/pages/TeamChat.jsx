import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ErpService } from '../lib/erpService';
import { DataService } from '../lib/supabaseClient';
import { VoiceMicButton } from '../components/VoiceMicButton';
import {
  UsersIcon,
  FileTextIcon,
  MessageCircleIcon,
  PlusIcon,
  DownloadIcon,
  CheckIcon,
  TrashIcon,
  SparklesIcon,
  PaperclipIcon,
  SendIcon,
  SearchIcon,
  XIcon,
  ShareIcon
} from '../components/Icons';

const WORKSPACE_TABS = [
  { id: 'CONTACTO', label: 'Contactos', desc: 'Directorio propio y de clientes con teléfono, correo y referencia.' },
  { id: 'NOTA', label: 'Notas', desc: 'Apuntes rápidos de seguimiento, visitas y acuerdos.' },
  { id: 'RECORDATORIO', label: 'Recordatorios', desc: 'Tareas con fecha límite, prioridad y estado completado.' },
  { id: 'PROPUESTA', label: 'Propuestas', desc: 'Propuestas comerciales, mejoras o sugerencias de equipo.' },
  { id: 'QUEJA_DUDA', label: 'Quejas y Dudas', desc: 'Incidencias de clientes o dudas internas para seguimiento.' },
  { id: 'CHAT', label: 'Chat en Tiempo Real', desc: 'Canales por proyecto/área y mensajes directos 1 a 1 con envío de archivos.' }
];

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(2)} MB`;
}

export const TeamChat = ({ user, currentProject, projectsList = [], onToast }) => {
  const [activeTab, setActiveTab] = useState('CONTACTO');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Form states for workspace records (aligned with ErpService item schema)
  const [title, setTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [relatedClient, setRelatedClient] = useState('');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueTime, setDueTime] = useState('10:00');
  const [priority, setPriority] = useState('MEDIA');
  const [visibility, setVisibility] = useState('PRIVADO');
  const [issueKind, setIssueKind] = useState('DUDA');
  const [content, setContent] = useState('');

  // Real-time chat state
  const [channels, setChannels] = useState([]);
  const [teamUsers, setTeamUsers] = useState([]);
  const [activeChannelId, setActiveChannelId] = useState('CH-GENERAL');
  const [messages, setMessages] = useState([]);
  const [unreadSummary, setUnreadSummary] = useState({ total: 0, byChannel: {} });
  const [chatSearch, setChatSearch] = useState('');
  const [inputText, setInputText] = useState('');
  const [selectedMentions, setSelectedMentions] = useState([]);
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [sendingChat, setSendingChat] = useState(false);
  const chatEndRef = useRef(null);

  const notify = (msg, type = 'success') => onToast && onToast(msg, type);

  const loadWorkspace = async () => {
    setLoading(true);
    const list = await ErpService.getWorkspaceItems({ user });
    setItems(Array.isArray(list) ? list : []);
    setLoading(false);
  };

  const loadChatData = async (channelOverride = activeChannelId) => {
    const [chList, usrList, msgs] = await Promise.all([
      ErpService.getChatChannels(user, projectsList),
      DataService.getUsersWithPermissions(),
      ErpService.getChatMessages(channelOverride)
    ]);
    setChannels(Array.isArray(chList) ? chList : []);
    setTeamUsers(Array.isArray(usrList) ? usrList : []);
    setMessages(Array.isArray(msgs) ? msgs : []);
    setUnreadSummary(ErpService.getChatUnreadSummary(user));
  };

  useEffect(() => {
    loadWorkspace();
    loadChatData(activeChannelId);
  }, [user?.email, projectsList.length]);

  useEffect(() => {
    const unsub = ErpService.subscribeToChatRealtime(() => {
      ErpService.getChatMessages(activeChannelId).then(msgs => setMessages(Array.isArray(msgs) ? msgs : []));
      setUnreadSummary(ErpService.getChatUnreadSummary(user));
    });
    return () => unsub && unsub();
  }, [activeChannelId, user?.email]);

  useEffect(() => {
    if (activeTab === 'CHAT') {
      ErpService.markChatChannelRead(activeChannelId, user);
      setUnreadSummary(ErpService.getChatUnreadSummary(user));
      ErpService.getChatMessages(activeChannelId).then(msgs => setMessages(Array.isArray(msgs) ? msgs : []));
    }
  }, [activeTab, activeChannelId]);

  useEffect(() => {
    if (activeTab === 'CHAT' && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, activeTab]);

  const handleSaveWorkspaceRecord = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      notify('Captura un título o nombre antes de guardar.', 'error');
      return;
    }
    const type = activeTab === 'QUEJA_DUDA' ? issueKind : activeTab;
    const res = await ErpService.saveWorkspaceItem({
      item: {
        type,
        title: title.trim(),
        phone: phone.trim(),
        email: email.trim(),
        related_client: relatedClient.trim(),
        project_name: currentProject && currentProject !== '__ALL__' ? currentProject : '',
        due_date: activeTab === 'RECORDATORIO' ? dueDate : '',
        due_time: activeTab === 'RECORDATORIO' ? dueTime : '',
        priority: activeTab === 'RECORDATORIO' ? priority : 'NORMAL',
        visibility,
        content: content.trim(),
        status: activeTab === 'RECORDATORIO' ? 'PENDIENTE' : 'ACTIVO'
      },
      user
    });
    setItems(Array.isArray(res?.list) ? res.list : []);
    setTitle('');
    setPhone('');
    setEmail('');
    setRelatedClient('');
    setContent('');
    notify(`✅ Registro guardado en ${WORKSPACE_TABS.find(t => t.id === activeTab)?.label || type}.`);
  };

  const handleToggleDone = async (item) => {
    const nextStatus = item.status === 'COMPLETADO' ? 'PENDIENTE' : 'COMPLETADO';
    const res = await ErpService.saveWorkspaceItem({ item: { ...item, status: nextStatus }, user });
    setItems(Array.isArray(res?.list) ? res.list : []);
    notify(nextStatus === 'COMPLETADO' ? '✅ Recordatorio completado.' : 'Recordatorio reabierto.', 'info');
  };

  const handleDeleteRecord = async (itemId) => {
    const updated = await ErpService.deleteWorkspaceItem(itemId, user);
    setItems(Array.isArray(updated) ? updated : []);
    notify('Registro eliminado del espacio.', 'info');
  };

  const handleAttachChatFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      notify('El archivo excede el límite de 10 MB por envío.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const ext = file.name.split('.').pop()?.toUpperCase() || 'ARCHIVO';
      setPendingAttachment({
        fileName: file.name,
        fileSize: file.size,
        fileType: ext,
        mimeType: file.type || 'application/octet-stream',
        dataUrl: typeof reader.result === 'string' ? reader.result : '',
        fileBlob: file
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if ((!inputText.trim() && !pendingAttachment) || sendingChat) return;
    setSendingChat(true);
    try {
      const activeChannel = channels.find(c => c.id === activeChannelId);
      const res = await ErpService.sendChatMessage({
        channelId: activeChannelId,
        channelName: activeChannel?.name || activeChannelId,
        text: inputText.trim(),
        attachment: pendingAttachment,
        mentions: selectedMentions,
        user
      });
      if (!res.success) {
        notify(res.error || 'No se pudo enviar el mensaje.', 'error');
        return;
      }
      setMessages(res.messages || []);
      setInputText('');
      setPendingAttachment(null);
      setSelectedMentions([]);
    } finally {
      setSendingChat(false);
    }
  };

  const handleInsertMention = (member) => {
    const tag = `@${member.name.split(' ')[0]}`;
    setInputText(prev => (prev ? `${prev} ${tag} ` : `${tag} `));
    if (!selectedMentions.includes(member.email)) {
      setSelectedMentions(prev => [...prev, member.email]);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Categoria', 'Titulo', 'Cliente_Ref', 'Telefono', 'Correo', 'Fecha', 'Estatus', 'Detalles'];
    const rows = filteredItems.map(i => [
      i.type, i.title, i.related_client || '', i.phone || '', i.email || '', i.due_date || i.created_at?.slice(0, 10) || '', i.status || '', (i.content || '').replace(/\n/g, ' ')
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Espacio_Usuario_${activeTab}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('✅ Bitácora exportada a CSV.');
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(item => {
      if (activeTab === 'QUEJA_DUDA') {
        if (!['QUEJA', 'DUDA'].includes(item.type)) return false;
      } else if (activeTab !== 'CHAT') {
        if (item.type !== activeTab) return false;
      }
      if (!q) return true;
      return [item.title, item.content, item.related_client, item.phone, item.email]
        .some(f => String(f || '').toLowerCase().includes(q));
    });
  }, [items, activeTab, search]);

  const filteredMessages = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(m =>
      [m.text, m.sender_name, m.file_name, m.sender_role]
        .some(v => String(v || '').toLowerCase().includes(q))
    );
  }, [messages, chatSearch]);

  const tabMeta = WORKSPACE_TABS.find(t => t.id === activeTab) || WORKSPACE_TABS[0];
  const activeChannel = channels.find(c => c.id === activeChannelId) || { name: 'General Corporativo', kind: 'GRUPO' };
  const myEmail = String(user?.email || '').toLowerCase();

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '18px 16px', display: 'flex', flexDirection: 'column', gap: '16px', color: 'var(--text-main)' }}>
      {/* Header & Tabs */}
      <div className="ar-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <UsersIcon size={22} color="var(--accent-cyan)" /> Espacio de Trabajo y Chat Corporativo
            </h1>
            <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
              Disponible para todos los roles: guarda contactos, notas, recordatorios, propuestas, quejas/dudas y comunícate en tiempo real con envío de archivos.
            </p>
          </div>
          {activeTab !== 'CHAT' && (
            <button type="button" onClick={handleExportCsv} className="ar-btn ar-btn-sm ar-btn-outline-cyan">
              <DownloadIcon size={14} /> Exportar CSV
            </button>
          )}
        </div>

        <div className="ar-toolbar" style={{ flexWrap: 'wrap' }}>
          {WORKSPACE_TABS.map(tab => {
            const count = tab.id === 'CHAT'
              ? unreadSummary.total || messages.length
              : tab.id === 'QUEJA_DUDA'
                ? items.filter(x => ['QUEJA', 'DUDA'].includes(x.type)).length
                : items.filter(x => x.type === tab.id).length;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`ar-btn ar-btn-sm ${active ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
              >
                <span>{tab.label}</span>
                <span style={{
                  fontSize: '10px',
                  fontWeight: 900,
                  padding: '1px 6px',
                  borderRadius: '999px',
                  backgroundColor: tab.id === 'CHAT' && unreadSummary.total > 0 ? 'var(--accent-rose)' : active ? 'rgba(3,7,18,0.25)' : 'var(--bg-surface)',
                  color: tab.id === 'CHAT' && unreadSummary.total > 0 ? '#FFF' : 'inherit'
                }}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <div style={{ fontSize: '12px', color: 'var(--accent-cyan)' }}>{tabMeta.desc}</div>
      </div>

      {/* Real-Time Chat View */}
      {activeTab === 'CHAT' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', alignItems: 'stretch' }}>
          {/* Channels & Direct Messages Sidebar */}
          <div className="ar-card" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '560px', overflowY: 'auto' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-cyan)', textTransform: 'uppercase' }}>
              Canales por Área / Proyecto
            </div>
            {channels.filter(c => c.kind !== 'DIRECTO').map(ch => {
              const unread = unreadSummary.byChannel[ch.id] || 0;
              const isAct = activeChannelId === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChannelId(ch.id)}
                  className={`ar-btn ar-btn-sm ${isAct ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
                  style={{ justifyContent: 'space-between', textAlign: 'left', padding: '8px 12px' }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}># {ch.name}</span>
                  {unread > 0 && (
                    <span style={{ backgroundColor: 'var(--accent-rose)', color: '#FFF', borderRadius: '999px', padding: '1px 6px', fontSize: '10px', fontWeight: 900 }}>
                      {unread}
                    </span>
                  )}
                </button>
              );
            })}

            <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-purple)', textTransform: 'uppercase', marginTop: '6px' }}>
              Chats Directos (1 a 1)
            </div>
            {channels.filter(c => c.kind === 'DIRECTO').length === 0 ? (
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Registra otros usuarios en Usuarios y RBAC para iniciar chats 1 a 1.
              </div>
            ) : (
              channels.filter(c => c.kind === 'DIRECTO').map(ch => {
                const unread = unreadSummary.byChannel[ch.id] || 0;
                const isAct = activeChannelId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setActiveChannelId(ch.id)}
                    className={`ar-btn ar-btn-sm ${isAct ? 'ar-btn-purple' : 'ar-btn-secondary'}`}
                    style={{ justifyContent: 'space-between', textAlign: 'left', padding: '8px 12px' }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {ch.isSupervision ? '👁️ ' : ''}{ch.name} <small style={{ opacity: 0.75 }}>({ch.isSupervision ? `Supervisión DM · ${ch.peer_role}` : ch.peer_role})</small>
                    </span>
                    {unread > 0 && (
                      <span style={{ backgroundColor: 'var(--accent-rose)', color: '#FFF', borderRadius: '999px', padding: '1px 6px', fontSize: '10px', fontWeight: 900 }}>
                        {unread}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Active Conversation Thread */}
          <div className="ar-card" style={{ gridColumn: 'span 2', display: 'flex', flexDirection: 'column', height: '560px', overflow: 'hidden', minWidth: 0 }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MessageCircleIcon size={18} color="var(--accent-green)" />
                <div>
                  <div style={{ fontWeight: 800, fontSize: '14px' }}>{activeChannel.name}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {activeChannel.area || 'Tiempo Real'} · Historial auditado
                  </div>
                </div>
              </div>
              <div className="ar-input-mic-row" style={{ gap: '6px' }}>
                <SearchIcon size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                <input
                  type="text"
                  className="ar-input"
                  placeholder="Buscar en mensajes o archivos..."
                  value={chatSearch}
                  onChange={e => setChatSearch(e.target.value)}
                  style={{ minHeight: '34px', padding: '4px 10px', width: '175px', minWidth: 0, fontSize: '12px' }}
                />
                <VoiceMicButton onTranscript={(t) => setChatSearch(prev => (prev ? `${prev} ${t}` : t))} />
              </div>
            </div>

            <div style={{ flex: 1, padding: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', backgroundColor: 'var(--bg-surface)' }}>
              {filteredMessages.length === 0 ? (
                <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--text-muted)', maxWidth: '400px' }}>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '4px' }}>
                    {chatSearch ? 'Sin coincidencias en el historial' : 'Canal listo para operar'}
                  </div>
                  <p style={{ fontSize: '12.5px', margin: 0 }}>
                    Envía mensajes, menciona compañeros con @ o comparte PDFs, planos CAD, cotizaciones e imágenes.
                  </p>
                </div>
              ) : (
                filteredMessages.map(msg => {
                  const isMe = String(msg.sender_email || '').toLowerCase() === myEmail;
                  const downloadHref = msg.file_url || msg.data_url;
                  const isImage = (msg.mime_type || '').startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(msg.file_name || '');
                  const isPdf = (msg.mime_type || '').includes('pdf') || /\.pdf$/i.test(msg.file_name || '');
                  return (
                    <div key={msg.id} style={{
                      alignSelf: isMe ? 'flex-end' : 'flex-start',
                      maxWidth: 'min(540px, 90%)',
                      backgroundColor: isMe ? 'rgba(0, 245, 255, 0.12)' : 'var(--bg-card)',
                      border: `1px solid ${isMe ? 'var(--accent-cyan)' : 'var(--border-subtle)'}`,
                      borderRadius: '14px',
                      padding: '10px 14px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px', marginBottom: '4px', fontSize: '11px' }}>
                        <span style={{ fontWeight: 800, color: isMe ? 'var(--accent-cyan)' : 'var(--accent-purple)' }}>
                          {msg.sender_name} ({msg.sender_role})
                        </span>
                        <span style={{ color: 'var(--text-subtle)' }}>
                          {new Date(msg.created_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })} {isMe ? '✓✓' : ''}
                        </span>
                      </div>
                      {msg.text && <div style={{ fontSize: '13px', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>{msg.text}</div>}

                      {msg.file_name && (
                        <div style={{ marginTop: '8px', padding: '8px 10px', borderRadius: '10px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {isImage && downloadHref && (
                            <img src={downloadHref} alt={msg.file_name} style={{ maxHeight: '180px', maxWidth: '100%', borderRadius: '8px', objectFit: 'contain' }} />
                          )}
                          {isPdf && downloadHref && (
                            <div style={{ fontSize: '11px', color: 'var(--accent-amber)', fontWeight: 700 }}>📄 Documento PDF listo para descarga</div>
                          )}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <div style={{ fontSize: '11.5px', minWidth: 0 }}>
                              <strong style={{ wordBreak: 'break-all' }}>{msg.file_name}</strong>
                              <div style={{ color: 'var(--text-muted)', fontSize: '10.5px' }}>
                                {msg.file_type || 'ARCHIVO'} {msg.file_size ? `· ${formatBytes(msg.file_size)}` : ''}
                              </div>
                            </div>
                            {downloadHref && (
                              <a
                                href={downloadHref}
                                download={msg.file_name}
                                target="_blank"
                                rel="noreferrer"
                                className="ar-btn ar-btn-sm ar-btn-outline-green"
                                style={{ textDecoration: 'none' }}
                              >
                                <DownloadIcon size={13} /> Descargar
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Mentions & Pending Attachment Bar */}
            {(teamUsers.length > 0 || pendingAttachment) && (
              <div style={{ padding: '8px 14px', borderTop: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', backgroundColor: 'var(--bg-input)' }}>
                {pendingAttachment && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '999px', backgroundColor: 'rgba(176,38,255,0.16)', border: '1px solid var(--accent-purple)', fontSize: '11px', fontWeight: 700 }}>
                    📎 {pendingAttachment.fileName} ({formatBytes(pendingAttachment.fileSize)})
                    <button type="button" onClick={() => setPendingAttachment(null)} style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer', padding: 0 }}>
                      <XIcon size={12} />
                    </button>
                  </span>
                )}
                {teamUsers.slice(0, 6).map(m => (
                  <button
                    key={m.id || m.email}
                    type="button"
                    onClick={() => handleInsertMention(m)}
                    className="ar-btn ar-btn-sm ar-btn-secondary"
                    style={{ minHeight: '26px', padding: '2px 8px', fontSize: '11px', borderRadius: '999px' }}
                  >
                    @{m.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleSendMessage} className="ar-input-mic-row" style={{ padding: '10px 14px', borderTop: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
              <label className="ar-btn ar-btn-sm ar-btn-outline-purple" title="Adjuntar PDF, CAD, Excel, Word, Imagen, Audio o ZIP" style={{ cursor: 'pointer', minHeight: '40px', flexShrink: 0 }}>
                <PaperclipIcon size={16} />
                <input
                  type="file"
                  accept=".pdf,.dxf,.dwg,.xlsx,.xls,.csv,.docx,.doc,.png,.jpg,.jpeg,.webp,.zip,.mp3,.wav,.ogg,image/*,audio/*"
                  onChange={handleAttachChatFile}
                  style={{ display: 'none' }}
                />
              </label>
              <input
                type="text"
                className="ar-input"
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                placeholder={`Escribe en ${activeChannel.name} (usa @ para mencionar)...`}
                style={{ flex: '1 1 180px', minWidth: 0 }}
              />
              <VoiceMicButton onTranscript={(t) => setInputText(prev => (prev ? `${prev} ${t}` : t))} />
              <button type="submit" disabled={sendingChat} className="ar-btn ar-btn-primary">
                <SendIcon size={15} /> {sendingChat ? 'Enviando...' : 'Enviar'}
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* Workspace Forms + Records Grid */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px', alignItems: 'start' }}>
          <form onSubmit={handleSaveWorkspaceRecord} className="ar-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-cyan)' }}>
              <PlusIcon size={16} /> Nuevo Registro ({tabMeta.label})
            </h3>

            {activeTab === 'QUEJA_DUDA' && (
              <select className="ar-input" value={issueKind} onChange={e => setIssueKind(e.target.value)}>
                <option value="DUDA">Duda / Consulta</option>
                <option value="QUEJA">Queja / Incidencia</option>
              </select>
            )}

            <input
              className="ar-input"
              required
              placeholder={activeTab === 'CONTACTO' ? 'Nombre completo del contacto o cliente' : 'Título o asunto breve'}
              value={title}
              onChange={e => setTitle(e.target.value)}
            />

            {activeTab === 'CONTACTO' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <input className="ar-input" placeholder="Teléfono / WhatsApp" value={phone} onChange={e => setPhone(e.target.value)} />
                <input className="ar-input" type="email" placeholder="Correo electrónico" value={email} onChange={e => setEmail(e.target.value)} />
              </div>
            )}

            <input
              className="ar-input"
              placeholder="Cliente o Lote relacionado (Opcional)"
              value={relatedClient}
              onChange={e => setRelatedClient(e.target.value)}
            />

            {activeTab === 'RECORDATORIO' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                <input className="ar-input" type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
                <input className="ar-input" type="time" value={dueTime} onChange={e => setDueTime(e.target.value)} />
                <select className="ar-input" value={priority} onChange={e => setPriority(e.target.value)}>
                  <option value="ALTA">Alta</option>
                  <option value="MEDIA">Media</option>
                  <option value="BAJA">Baja</option>
                </select>
              </div>
            )}

            <select className="ar-input" value={visibility} onChange={e => setVisibility(e.target.value)}>
              <option value="PRIVADO">Solo mi espacio personal (Privado)</option>
              <option value="EQUIPO">Visible para el Equipo</option>
            </select>

            <div className="ar-input-mic-row" style={{ alignItems: 'flex-start' }}>
              <textarea
                rows={3}
                className="ar-input"
                placeholder="Detalles, observaciones, seguimiento o propuesta..."
                value={content}
                onChange={e => setContent(e.target.value)}
                style={{ flex: 1, minWidth: 0 }}
              />
              <VoiceMicButton onTranscript={(t) => setContent(prev => (prev ? `${prev} ${t}` : t))} />
            </div>

            <button type="submit" className="ar-btn ar-btn-primary">
              <CheckIcon size={15} /> Guardar en {tabMeta.label}
            </button>
          </form>

          <div className="ar-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FileTextIcon size={16} color="var(--accent-purple)" /> {tabMeta.label} ({filteredItems.length})
              </h3>
              <div className="ar-input-mic-row">
                <input
                  className="ar-input"
                  placeholder="Filtrar..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  style={{ minHeight: '34px', padding: '4px 10px', width: '165px', minWidth: 0 }}
                />
                <VoiceMicButton onTranscript={(t) => setSearch(prev => (prev ? `${prev} ${t}` : t))} />
              </div>
            </div>

            {loading ? (
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>Cargando registros...</div>
            ) : filteredItems.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)' }}>
                <SparklesIcon size={24} color="var(--accent-cyan)" />
                <div style={{ marginTop: '6px', fontWeight: 700, color: 'var(--text-main)' }}>Sin registros en {tabMeta.label}</div>
                <p style={{ margin: '4px 0 0 0', fontSize: '12px' }}>Usa el formulario para guardar información propia o de clientes.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '460px', overflowY: 'auto' }}>
                {filteredItems.map(item => (
                  <div key={item.id} style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--bg-surface)',
                    border: `1px solid ${item.status === 'COMPLETADO' ? 'rgba(0,255,127,0.35)' : 'var(--border-subtle)'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, fontSize: '13.5px', textDecoration: item.status === 'COMPLETADO' ? 'line-through' : 'none' }}>
                            {item.title}
                          </span>
                          <span style={{ fontSize: '10px', fontWeight: 800, padding: '1px 6px', borderRadius: '999px', backgroundColor: 'rgba(0,245,255,0.12)', color: 'var(--accent-cyan)' }}>
                            {item.type}
                          </span>
                          {item.priority && item.priority !== 'NORMAL' && (
                            <span style={{ fontSize: '10px', fontWeight: 800, padding: '1px 6px', borderRadius: '999px', backgroundColor: item.priority === 'ALTA' ? 'rgba(244,63,94,0.16)' : 'rgba(245,158,11,0.16)', color: item.priority === 'ALTA' ? 'var(--accent-rose)' : 'var(--accent-amber)' }}>
                              {item.priority}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          {item.related_client ? `Ref: ${item.related_client} · ` : ''}
                          {item.phone ? `Tel: ${item.phone} · ` : ''}
                          {item.email ? `${item.email} · ` : ''}
                          {item.due_date ? `Vence: ${item.due_date} ${item.due_time || ''} · ` : ''}
                          Por: {item.owner_name || 'Usuario'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={async () => {
                            await ErpService.shareWorkspaceItemToTeam({
                              itemType: item.type,
                              title: item.title,
                              content: item.content || item.related_client || '',
                              channelId: activeChannelId,
                              channelName: activeChannel?.name || 'General Corporativo',
                              user
                            });
                            await loadChatData(activeChannelId);
                            notify(`✅ "${item.title}" compartido en ${activeChannel?.name || 'Chat General'}.`);
                          }}
                          className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                          title="Compartir en Chat del Equipo"
                        >
                          <ShareIcon size={13} />
                        </button>
                        {item.type === 'RECORDATORIO' && (
                          <button type="button" onClick={() => handleToggleDone(item)} className="ar-btn ar-btn-sm ar-btn-outline-green" title="Marcar completado/pendiente">
                            <CheckIcon size={13} />
                          </button>
                        )}
                        <button type="button" onClick={() => handleDeleteRecord(item.id)} className="ar-btn ar-btn-sm ar-btn-danger" title="Eliminar registro">
                          <TrashIcon size={13} />
                        </button>
                      </div>
                    </div>
                    {item.content && (
                      <div style={{ fontSize: '12.5px', color: 'var(--text-main)', whiteSpace: 'pre-wrap' }}>{item.content}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
