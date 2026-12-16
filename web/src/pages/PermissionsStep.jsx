import React, { useState } from 'react';
import {
  CameraIcon,
  ShieldLockIcon,
  MicIcon,
  CheckIcon,
  CompassIcon,
  FileTextIcon
} from '../components/Icons';
import { detectClientOsName } from '../lib/erpService';

export function PermissionsStep({ onComplete }) {
  const osName = detectClientOsName();
  const [permissionsStatus, setPermissionsStatus] = useState({
    camera: 'pending',
    storage: 'pending',
    location: 'pending',
    microphone: 'pending',
    bluetooth: 'pending'
  });

  const requestPermission = async (type) => {
    try {
      if (type === 'camera' && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach(track => track.stop());
        setPermissionsStatus(prev => ({ ...prev, camera: 'granted' }));
      } else if (type === 'microphone' && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(track => track.stop());
        setPermissionsStatus(prev => ({ ...prev, microphone: 'granted' }));
      } else if (type === 'location' && navigator.geolocation) {
        await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            () => {
              setPermissionsStatus(prev => ({ ...prev, location: 'granted' }));
              resolve();
            },
            () => {
              setPermissionsStatus(prev => ({ ...prev, location: 'denied' }));
              resolve();
            },
            { timeout: 5000 }
          );
        });
      } else {
        setPermissionsStatus(prev => ({ ...prev, [type]: 'granted' }));
      }
    } catch {
      setPermissionsStatus(prev => ({ ...prev, [type]: 'denied' }));
    }
  };

  const handleGrantAll = async () => {
    await requestPermission('camera');
    await requestPermission('storage');
    await requestPermission('location');
    await requestPermission('microphone');
    await requestPermission('bluetooth');
    setTimeout(() => {
      onComplete();
    }, 350);
  };

  const items = [
    {
      key: 'camera',
      title: 'Cámara y Galería',
      desc: 'Adjuntar fotos de lotes, clientes, logos y avatares.',
      icon: <CameraIcon size={20} color="#00F5FF" />,
      onAllow: () => requestPermission('camera')
    },
    {
      key: 'location',
      title: 'Ubicación y GPS',
      desc: 'Georreferenciación real de desarrollos y lotificación.',
      icon: <CompassIcon size={20} color="#B026FF" />,
      onAllow: () => requestPermission('location')
    },
    {
      key: 'microphone',
      title: 'Micrófono y Dictado de Voz',
      desc: 'Búsqueda y captura por voz inteligente en español (es-MX).',
      icon: <MicIcon size={20} color="#FFB800" />,
      onAllow: () => requestPermission('microphone')
    },
    {
      key: 'storage',
      title: 'Archivos, Contratos y Bluetooth',
      desc: 'Descarga de contratos PDF, Excel e impresión térmica 58/80mm.',
      icon: <FileTextIcon size={20} color="#00FF7F" />,
      onAllow: () => {
        requestPermission('storage');
        requestPermission('bluetooth');
      }
    }
  ];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 5000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#030712',
        padding: '16px',
        overflowY: 'auto'
      }}
    >
      <div
        className="ar-card"
        style={{
          width: '100%',
          maxWidth: '580px',
          padding: '24px',
          borderRadius: '22px',
          border: '1px solid rgba(0, 245, 255, 0.35)',
          backgroundColor: 'rgba(11, 15, 25, 0.96)',
          boxShadow: '0 24px 56px rgba(0, 0, 0, 0.72)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              backgroundColor: 'rgba(0, 245, 255, 0.12)',
              border: '1px solid rgba(0, 245, 255, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <ShieldLockIcon size={24} color="#00F5FF" />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#F9FAFB' }}>
              Permisos del Dispositivo ({osName})
            </h2>
            <p style={{ margin: '3px 0 0 0', fontSize: '12px', color: '#9CA3AF' }}>
              Puedes conceder acceso ahora o continuar sin bloquear la aplicación.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
          {items.map((item) => {
            const st = permissionsStatus[item.key];
            return (
              <div
                key={item.key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '14px',
                  backgroundColor: 'rgba(15, 23, 42, 0.75)',
                  border: '1px solid rgba(255, 255, 255, 0.08)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <div style={{ flexShrink: 0 }}>{item.icon}</div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#F9FAFB' }}>{item.title}</div>
                    <div style={{ fontSize: '11.5px', color: '#9CA3AF' }}>{item.desc}</div>
                  </div>
                </div>
                {st === 'granted' ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#00FF7F',
                      backgroundColor: 'rgba(0, 255, 127, 0.12)',
                      border: '1px solid rgba(0, 255, 127, 0.35)',
                      flexShrink: 0
                    }}
                  >
                    <CheckIcon size={13} color="#00FF7F" /> Concedido
                  </span>
                ) : st === 'denied' ? (
                  <span
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#FFB800',
                      backgroundColor: 'rgba(255, 184, 0, 0.12)',
                      border: '1px solid rgba(255, 184, 0, 0.35)',
                      flexShrink: 0
                    }}
                  >
                    Omitido
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={item.onAllow}
                    className="ar-btn ar-btn-sm ar-btn-outline-cyan"
                    style={{ flexShrink: 0 }}
                  >
                    Permitir
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            onClick={onComplete}
            className="ar-btn ar-btn-sm ar-btn-secondary"
          >
            Continuar al Login
          </button>
          <button
            type="button"
            onClick={handleGrantAll}
            className="ar-btn ar-btn-primary"
          >
            <CheckIcon size={16} /> Conceder Todo y Continuar
          </button>
        </div>
      </div>
    </div>
  );
}
