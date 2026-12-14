import React, { useState, useEffect, useRef } from 'react';
import { NotificationsService } from '../lib/notificationsService';
import { BellIcon, CheckIcon, TrashIcon, XIcon } from './Icons';

export function NotificationCenterPopover({ onNavigate, onToast }) {
  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState('alerts'); // 'alerts' | 'prefs'
  const [feed, setFeed] = useState(() => NotificationsService.getNotifications());
  const [prefs, setPrefs] = useState(() => NotificationsService.getPreferences());
  const [pushInfo, setPushInfo] = useState(() => NotificationsService.getPushSupportInfo());
  const boxRef = useRef(null);

  const refresh = () => {
    setFeed(NotificationsService.getNotifications());
    setPrefs(NotificationsService.getPreferences());
    setPushInfo(NotificationsService.getPushSupportInfo());
  };

  useEffect(() => {
    window.addEventListener('ar_notifications_updated', refresh);
    return () => window.removeEventListener('ar_notifications_updated', refresh);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const unreadCount = feed.filter(n => !n.read).length;

  const handleTogglePref = (key, value) => {
    const next = NotificationsService.savePreferences({ ...prefs, [key]: value });
    setPrefs(next);
  };

  const handleRequestPush = async () => {
    const res = await NotificationsService.requestPushPermission();
    setPushInfo(NotificationsService.getPushSupportInfo());
    onToast && onToast(res.help, res.granted ? 'success' : 'info');
  };

  const categoryColor = (cat) => {
    if (cat === 'CHAT') return 'var(--accent-green)';
    if (cat === 'CORREO') return 'var(--accent-purple)';
    if (cat === 'COBRANZA') return 'var(--accent-rose)';
    if (cat === 'APARTADO') return 'var(--accent-amber)';
    return 'var(--accent-cyan)';
  };

  return (
    <div ref={boxRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        onClick={() => {
          setIsOpen(prev => !prev);
          refresh();
        }}
        title="Centro de Notificaciones y Push"
        aria-label="Centro de Notificaciones"
        className="ar-btn ar-btn-sm ar-btn-secondary"
        style={{
          position: 'relative',
          minHeight: '38px',
          width: '38px',
          padding: 0,
          borderColor: unreadCount > 0 ? 'var(--accent-cyan)' : undefined
        }}
      >
        <BellIcon size={17} color={unreadCount > 0 ? 'var(--accent-cyan)' : 'var(--text-main)'} />
        {unreadCount > 0 && (
          <span
            className="tabular-nums"
            style={{
              position: 'absolute',
              top: '-4px',
              right: '-4px',
              minWidth: '17px',
              height: '17px',
              padding: '0 4px',
              borderRadius: '999px',
              backgroundColor: 'var(--accent-rose)',
              color: '#FFFFFF',
              fontSize: '10px',
              fontWeight: 900,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 8px rgba(244,63,94,0.6)'
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="ar-card"
          style={{
            position: 'fixed',
            top: '64px',
            right: '14px',
            width: 'min(390px, calc(100vw - 28px))',
            maxHeight: 'calc(100dvh - 140px)',
            zIndex: 2500,
            padding: '14px',
            borderColor: 'var(--accent-cyan)',
            boxShadow: '0 18px 44px rgba(0, 0, 0, 0.55)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <BellIcon size={17} color="var(--accent-cyan)" />
              <strong style={{ fontSize: '14px' }}>Notificaciones ({unreadCount} sin leer)</strong>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Cerrar notificaciones"
              className="ar-btn ar-btn-sm ar-btn-secondary"
              style={{ width: '30px', minHeight: '30px', padding: 0 }}
            >
              <XIcon size={15} />
            </button>
          </div>

          <div className="ar-toolbar" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setTab('alerts')}
                className={`ar-btn ar-btn-sm ${tab === 'alerts' ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
              >
                Alertas
              </button>
              <button
                type="button"
                onClick={() => setTab('prefs')}
                className={`ar-btn ar-btn-sm ${tab === 'prefs' ? 'ar-btn-purple' : 'ar-btn-secondary'}`}
              >
                Preferencias Push
              </button>
            </div>
            {tab === 'alerts' && feed.length > 0 && (
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  title="Marcar todas como leídas"
                  onClick={() => { NotificationsService.markAllRead(); refresh(); }}
                  className="ar-btn ar-btn-sm ar-btn-outline-green"
                  style={{ padding: '0 8px' }}
                >
                  <CheckIcon size={13} /> Leídas
                </button>
                <button
                  type="button"
                  title="Limpiar bandeja"
                  onClick={() => { NotificationsService.clearAll(); refresh(); }}
                  className="ar-btn ar-btn-sm ar-btn-danger"
                  style={{ width: '32px', padding: 0 }}
                >
                  <TrashIcon size={13} />
                </button>
              </div>
            )}
          </div>

          {tab === 'alerts' ? (
            <div style={{ overflowY: 'auto', maxHeight: '360px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {feed.length === 0 ? (
                <div style={{ padding: '24px 12px', textAlign: 'center', fontSize: '12.5px', color: 'var(--text-muted)' }}>
                  No hay alertas registradas en este momento.
                </div>
              ) : (
                feed.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      NotificationsService.markAsRead(item.id);
                      refresh();
                      if (item.linkView && onNavigate) {
                        onNavigate(item.linkView);
                        setIsOpen(false);
                      }
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      backgroundColor: item.read ? 'var(--bg-surface)' : 'rgba(0, 245, 255, 0.08)',
                      border: `1px solid ${item.read ? 'var(--border-subtle)' : categoryColor(item.category)}`,
                      color: 'var(--text-main)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '10px', fontWeight: 800, color: categoryColor(item.category) }}>
                        {item.category} {!item.read ? '• NUEVA' : ''}
                      </span>
                      <span style={{ fontSize: '10px', color: 'var(--text-subtle)' }}>
                        {new Date(item.created_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div style={{ fontSize: '12.5px', fontWeight: 800 }}>{item.title}</div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.4 }}>{item.body}</div>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12px' }}>
              <div style={{ padding: '10px 12px', borderRadius: '12px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontWeight: 800, marginBottom: '4px', color: 'var(--accent-cyan)' }}>
                  Push en este Dispositivo ({pushInfo.os?.label || 'Web'})
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  Estado: <strong>{pushInfo.permission === 'granted' ? 'ACTIVAS' : pushInfo.permission === 'denied' ? 'BLOQUEADAS' : pushInfo.permission === 'unsupported' ? 'NO DISPONIBLE EN ESTE NAVEGADOR' : 'PENDIENTE DE AUTORIZAR'}</strong>
                  {pushInfo.help ? ` — ${pushInfo.help}` : ''}
                </div>
                {pushInfo.supported && pushInfo.permission !== 'granted' && (
                  <button type="button" onClick={handleRequestPush} className="ar-btn ar-btn-sm ar-btn-primary">
                    Activar Notificaciones Push
                  </button>
                )}
              </div>

              {[
                { key: 'sound', label: 'Sonido sutil en nuevas alertas' },
                { key: 'chatAlerts', label: 'Mensajes y archivos en Chat Interno' },
                { key: 'emailAlerts', label: 'Confirmación de envíos de Correo Institucional' },
                { key: 'collectionAlerts', label: 'Pagos próximos y cartera vencida' },
                { key: 'reservationAlerts', label: 'Vencimiento de apartados de lotes' },
                { key: 'reminders', label: 'Recordatorios personales y agenda CRM' }
              ].map(opt => (
                <label key={opt.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '6px 10px', borderRadius: '10px', backgroundColor: 'var(--bg-input)', cursor: 'pointer' }}>
                  <span>{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[opt.key])}
                    onChange={e => handleTogglePref(opt.key, e.target.checked)}
                    style={{ accentColor: 'var(--accent-cyan)', width: '16px', height: '16px' }}
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
