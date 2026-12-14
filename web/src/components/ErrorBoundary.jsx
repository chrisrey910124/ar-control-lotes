import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Ocurrió un error inesperado al renderizar la interfaz.'
    };
  }

  componentDidCatch(error, info) {
    try {
      console.error('AR Control ErrorBoundary:', error, info);
    } catch (_) {}
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetCache = () => {
    try {
      localStorage.removeItem('ar_current_user');
      sessionStorage.removeItem('ar_current_user');
    } catch (_) {}
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            backgroundColor: '#030712',
            color: '#F8FAFC',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            fontFamily: 'system-ui, -apple-system, sans-serif'
          }}
        >
          <div
            style={{
              maxWidth: '480px',
              width: '100%',
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              border: '1px solid rgba(0, 245, 255, 0.35)',
              borderRadius: '20px',
              padding: '28px',
              boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
              textAlign: 'center'
            }}
          >
            <img
              src="/app_logo_action.png"
              alt="AR CONTROL LOTES"
              style={{ width: '58px', height: '58px', borderRadius: '14px', objectFit: 'contain', marginBottom: '14px' }}
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
            <h1 style={{ fontSize: '20px', fontWeight: 900, margin: '0 0 8px 0', color: '#00F5FF' }}>
              Recuperación Segura de AR CONTROL LOTES
            </h1>
            <p style={{ fontSize: '13px', color: '#CBD5E1', lineHeight: 1.5, margin: '0 0 14px 0' }}>
              Detectamos una interrupción temporal en la vista actual. Tu información operativa permanece resguardada.
            </p>
            <div
              style={{
                fontSize: '11px',
                fontFamily: 'monospace',
                color: '#FDA4AF',
                backgroundColor: 'rgba(244, 63, 94, 0.1)',
                border: '1px solid rgba(244, 63, 94, 0.3)',
                borderRadius: '10px',
                padding: '10px',
                marginBottom: '18px',
                wordBreak: 'break-word'
              }}
            >
              {this.state.errorMessage}
            </div>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={this.handleReload}
                style={{
                  padding: '12px 18px',
                  borderRadius: '14px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #00F5FF, #0EA5E9)',
                  color: '#030712',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Reintentar Carga
              </button>
              <button
                type="button"
                onClick={this.handleResetCache}
                style={{
                  padding: '12px 18px',
                  borderRadius: '14px',
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  backgroundColor: 'transparent',
                  color: '#E2E8F0',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Reiniciar Sesión Local
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
