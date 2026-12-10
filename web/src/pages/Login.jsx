import React, { useState } from 'react';
import { ShieldLockIcon, AlertCircleIcon } from '../components/Icons';
import { ActionSpinner } from '../components/UIPrimitives';
import { DataService } from '../lib/supabaseClient';
import { ROLES, ROLE_LABELS } from '../lib/permissions';

export default function Login({ onLoginSuccess }) {
  const [role, setRole] = useState(ROLES.SUPERADMIN);
  const [email, setEmail] = useState('chrisrey91@arcontrolinteligente.com');
  const [password, setPassword] = useState('arcontrol2026');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password.trim()) {
      setError('Por favor complete todos los campos de acceso.');
      return;
    }

    setLoading(true);
    try {
      const result = await DataService.signInWithSupabase(email, password, role);
      setLoading(false);
      if (result.success && onLoginSuccess) {
        onLoginSuccess(result.user, result.source);
      } else {
        setError(result.error || 'No fue posible validar sus credenciales.');
      }
    } catch (err) {
      setLoading(false);
      setError(err.message || 'Error de conexión al iniciar sesión.');
    }
  };

  const handleQuickFill = (selectedRole) => {
    setRole(selectedRole);
    const map = {
      [ROLES.SUPERADMIN]: ['chrisrey91@arcontrolinteligente.com', 'arcontrol2026'],
      [ROLES.ADMINISTRADOR]: ['admin@arcontrolinteligente.com', 'admin2026master'],
      [ROLES.GERENTE]: ['laura.gomez@arcontrolinteligente.com', 'gerente2026'],
      [ROLES.CAJA]: ['caja@arcontrolinteligente.com', 'caja2026'],
      [ROLES.ASESOR]: ['carlos.venegas@arcontrolinteligente.com', 'asesor2026']
    };
    const [e, p] = map[selectedRole] || map[ROLES.ASESOR];
    setEmail(e);
    setPassword(p);
    setError('');
  };

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'var(--bg-pitch)',
      backgroundImage: 'radial-gradient(ellipse at 50% 15%, rgba(0, 245, 255, 0.09) 0%, transparent 60%), radial-gradient(ellipse at 85% 85%, rgba(176, 38, 255, 0.07) 0%, transparent 50%)',
      padding: '20px 16px',
      position: 'relative',
      overflowY: 'auto'
    }}>
      <div style={{
        width: '100%',
        maxWidth: '480px',
        backgroundColor: 'var(--bg-card)',
        borderRadius: '24px',
        border: '1px solid var(--border-subtle)',
        boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.75), 0 0 35px var(--border-glow)',
        padding: '28px 24px',
        position: 'relative',
        zIndex: 1
      }}>
        {/* Header Branding */}
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{ display: 'inline-flex', marginBottom: '12px', position: 'relative' }}>
            <img
              src="/ar_control_lotes_logo.png"
              alt="AR Control Lotes Logo"
              style={{
                width: '80px',
                height: '80px',
                objectFit: 'contain',
                borderRadius: '16px',
                boxShadow: '0 0 25px rgba(0, 245, 255, 0.25)'
              }}
            />
            <span style={{
              position: 'absolute',
              top: '-4px',
              right: '-6px',
              width: '12px',
              height: '12px',
              borderRadius: '50%',
              backgroundColor: 'var(--accent-green)',
              boxShadow: '0 0 10px var(--accent-green)',
              border: '2px solid var(--bg-card)'
            }} />
          </div>

          <div style={{
            fontSize: '11px',
            textTransform: 'uppercase',
            letterSpacing: '2px',
            fontWeight: 800,
            color: 'var(--accent-cyan)',
            marginBottom: '4px'
          }}>
            AR CONTROL INTELIGENTE
          </div>

          <h1 style={{
            fontSize: '25px',
            fontWeight: 800,
            letterSpacing: '-0.5px',
            color: 'var(--text-main)',
            margin: '0 0 6px 0'
          }}>
            AR CONTROL LOTES
          </h1>

          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
            ERP Inmobiliario y Control Comercial Conectado a Supabase
          </p>
        </div>

        {/* Role Selector */}
        <div style={{ marginBottom: '18px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
            Perfil de Acceso / Rol RBAC
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {Object.values(ROLES).map(r => {
              const active = role === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => handleQuickFill(r)}
                  className={`ar-btn ar-btn-sm ${active ? 'ar-btn-outline-cyan' : 'ar-btn-secondary'}`}
                  style={{ flex: '1 1 auto', fontSize: '11px' }}
                >
                  {r}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            backgroundColor: 'rgba(255, 51, 102, 0.1)',
            border: '1px solid var(--accent-rose)',
            color: 'var(--accent-rose)',
            fontSize: '12px',
            padding: '10px 14px',
            borderRadius: '10px',
            marginBottom: '16px'
          }}>
            <AlertCircleIcon size={16} color="var(--accent-rose)" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
              Correo Electrónico Corporativo
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usuario@arcontrolinteligente.com"
              className="ar-input"
              style={{ width: '100%' }}
              required
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                Contraseña de Seguridad
              </label>
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{ background: 'none', border: 'none', color: 'var(--accent-cyan)', fontSize: '11px', cursor: 'pointer', fontWeight: 600 }}
              >
                {showPassword ? 'Ocultar' : 'Ver'}
              </button>
            </div>
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="ar-input"
              style={{ width: '100%' }}
              required
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                style={{ accentColor: 'var(--accent-cyan)' }}
              />
              Recordar sesión
            </label>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--accent-green)' }}>
              <ShieldLockIcon size={12} color="var(--accent-green)" />
              Supabase Auth + RBAC
            </span>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`ar-btn ${role === ROLES.SUPERADMIN || role === ROLES.ADMINISTRADOR ? 'ar-btn-purple' : 'ar-btn-primary'}`}
            style={{ width: '100%', padding: '13px', minHeight: '46px', letterSpacing: '0.5px', marginBottom: '12px' }}
          >
            {loading && <ActionSpinner />}
            {loading ? 'VERIFICANDO PERMISOS...' : `ENTRAR COMO ${ROLE_LABELS[role]?.toUpperCase() || role}`}
          </button>
        </form>

        <div style={{ marginTop: '20px', textAlign: 'center', fontSize: '11px', color: 'var(--text-subtle)' }}>
          <span>Desarrollado por </span>
          <strong style={{ color: 'var(--accent-cyan)' }}>ChrisRey91</strong>
          <span> • </span>
          <a
            href="https://www.arcontrolinteligente.com"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--text-muted)', textDecoration: 'none' }}
          >
            www.arcontrolinteligente.com
          </a>
        </div>
      </div>
    </div>
  );
}
