import React, { useState, useEffect } from 'react';

const CHAT_STORAGE_KEY = 'ar_team_chat_messages';

export const TeamChat = ({ user }) => {
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return [
      { id: 1, sender: 'Laura Gómez (GERENTE)', text: 'Equipo, recuerden subir el INE al expediente digital antes de formalizar ventas.', time: '09:30', isMe: false },
      { id: 2, sender: 'Chris Reynaldo (SUPERADMIN)', text: 'Confirmado. Caja y Apartados atómicos activos con Supabase.', time: '09:35', isMe: false }
    ];
  });
  const [inputText, setInputText] = useState('');

  useEffect(() => {
    try { localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages)); } catch { /* ignore */ }
  }, [messages]);

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    const newMsg = {
      id: Date.now(),
      sender: `${user?.name || 'Usuario'} (${user?.role || 'ASESOR'})`,
      text: inputText.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isMe: true
    };
    setMessages(prev => [...prev, newMsg]);
    setInputText('');
  };

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '20px', height: 'calc(100dvh - 180px)', minHeight: '360px', display: 'flex', flexDirection: 'column', color: 'var(--text-main)' }}>
      <div className="ar-card" style={{ borderRadius: '16px 16px 0 0', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: 'rgba(0,245,255,0.14)', border: '1px solid var(--accent-cyan)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>💬</div>
        <div>
          <h1 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>Chat Interno de Equipo Comercial y Caja</h1>
          <p style={{ fontSize: '12px', color: 'var(--accent-green)', margin: '2px 0 0 0' }}>● Canal Corporativo Activo</p>
        </div>
      </div>

      <div style={{ flex: 1, backgroundColor: 'var(--bg-surface)', borderLeft: '1px solid var(--border-subtle)', borderRight: '1px solid var(--border-subtle)', padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {messages.map(msg => (
          <div key={msg.id} style={{
            alignSelf: msg.isMe ? 'flex-end' : 'flex-start',
            maxWidth: '580px',
            backgroundColor: msg.isMe ? 'rgba(0, 245, 255, 0.12)' : 'var(--bg-card)',
            border: `1px solid ${msg.isMe ? 'var(--accent-cyan)' : 'var(--border-subtle)'}`,
            borderRadius: '14px',
            padding: '12px 16px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', marginBottom: '4px', fontSize: '11px' }}>
              <span style={{ fontWeight: 700, color: msg.isMe ? 'var(--accent-cyan)' : 'var(--accent-purple)' }}>{msg.sender}</span>
              <span style={{ color: 'var(--text-subtle)' }}>{msg.time}</span>
            </div>
            <div style={{ fontSize: '13px', lineHeight: 1.5 }}>{msg.text}</div>
          </div>
        ))}
      </div>

      <form onSubmit={handleSendMessage} className="ar-card" style={{ borderRadius: '0 0 16px 16px', padding: '14px 20px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <input
          type="text"
          className="ar-input"
          value={inputText}
          onChange={e => setInputText(e.target.value)}
          placeholder="Escribe un mensaje para el equipo..."
          style={{ flex: '1 1 200px' }}
        />
        <button type="submit" className="ar-btn ar-btn-primary">
          Enviar
        </button>
      </form>
    </div>
  );
};
