import React, { useState } from 'react';
import { CameraIcon, UsersIcon, ShieldLockIcon, SparklesIcon, CheckIcon, XIcon, CompassIcon } from '../components/Icons';

export function PermissionsStep({ onComplete }) {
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
        navigator.geolocation.getCurrentPosition(
          () => setPermissionsStatus(prev => ({ ...prev, location: 'granted' })),
          () => setPermissionsStatus(prev => ({ ...prev, location: 'denied' })),
          { timeout: 5000 }
        );
      } else {
        // For storage, bluetooth or simulated fallback in browser environment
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
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712] p-4 text-slate-100 font-sans">
      <div className="w-full max-w-xl rounded-2xl border border-cyan-500/30 bg-slate-900/90 p-6 md:p-8 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <ShieldLockIcon className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">Permisos del Dispositivo</h2>
            <p className="text-xs text-slate-400">AR Control Lotes requiere acceso seguro para funciones clave (GPS, Cámara y Voz).</p>
          </div>
        </div>

        <div className="space-y-3 my-6">
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/50">
            <div className="flex items-center gap-3">
              <CameraIcon className="h-5 w-5 text-cyan-400" />
              <div>
                <p className="text-sm font-medium text-white">Cámara y Galería</p>
                <p className="text-xs text-slate-400">Adjuntar fotos de lotes, clientes y avatares.</p>
              </div>
            </div>
            {permissionsStatus.camera === 'granted' ? (
              <span className="flex items-center gap-1 text-xs text-emerald-400 font-semibold bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                <CheckIcon className="h-3.5 w-3.5" /> Concedido
              </span>
            ) : (
              <button
                onClick={() => requestPermission('camera')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 border border-cyan-500/30 transition-all"
              >
                Permitir
              </button>
            )}
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/50">
            <div className="flex items-center gap-3">
              <CompassIcon className="h-5 w-5 text-purple-400" />
              <div>
                <p className="text-sm font-medium text-white">Ubicación y GPS</p>
                <p className="text-xs text-slate-400">Georreferenciación de desarrollos y lotes.</p>
              </div>
            </div>
            {permissionsStatus.location === 'granted' ? (
              <span className="flex items-center gap-1 text-xs text-emerald-400 font-semibold bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                <CheckIcon className="h-3.5 w-3.5" /> Concedido
              </span>
            ) : (
              <button
                onClick={() => requestPermission('location')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 border border-cyan-500/30 transition-all"
              >
                Permitir
              </button>
            )}
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/50">
            <div className="flex items-center gap-3">
              <SparklesIcon className="h-5 w-5 text-amber-400" />
              <div>
                <p className="text-sm font-medium text-white">Micrófono y Dictado de Voz</p>
                <p className="text-xs text-slate-400">Búsqueda por voz inteligente en español (es-MX).</p>
              </div>
            </div>
            {permissionsStatus.microphone === 'granted' ? (
              <span className="flex items-center gap-1 text-xs text-emerald-400 font-semibold bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                <CheckIcon className="h-3.5 w-3.5" /> Concedido
              </span>
            ) : (
              <button
                onClick={() => requestPermission('microphone')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 border border-cyan-500/30 transition-all"
              >
                Permitir
              </button>
            )}
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/50">
            <div className="flex items-center gap-3">
              <FileTextIcon className="h-5 w-5 text-emerald-400" />
              <div>
                <p className="text-sm font-medium text-white">Almacenamiento y Bluetooth</p>
                <p className="text-xs text-slate-400">Descarga de contratos PDF y tickets de caja térmicos.</p>
              </div>
            </div>
            {permissionsStatus.storage === 'granted' ? (
              <span className="flex items-center gap-1 text-xs text-emerald-400 font-semibold bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                <CheckIcon className="h-3.5 w-3.5" /> Concedido
              </span>
            ) : (
              <button
                onClick={() => {
                  requestPermission('storage');
                  requestPermission('bluetooth');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 border border-cyan-500/30 transition-all"
              >
                Permitir
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-2">
          <button
            onClick={onComplete}
            className="px-4 py-2.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
          >
            Omitir por ahora
          </button>
          <div className="flex gap-3">
            <button
              onClick={handleGrantAll}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20 hover:opacity-90 transition-all"
            >
              <CheckIcon className="h-4 w-4" /> Conceder Todo y Continuar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
