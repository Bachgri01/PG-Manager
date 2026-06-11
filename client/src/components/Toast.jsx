import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';

const ToastContext = createContext(null);

const TOAST_COLORS = {
  success: { background: '#2d6a2d', color: 'white' },
  error:   { background: '#8b1a1a', color: 'white' },
  warning: { background: '#7a5200', color: 'white' },
  info:    { background: '#1a3a6a', color: 'white' },
};

const TOAST_ICONS = {
  success: '✓',
  error:   '✕',
  warning: '⚠',
  info:    'ℹ',
};

const DEFAULT_DURATION = {
  success: 4000,
  error:   6000,
  warning: 4000,
  info:    4000,
};

function ToastItem({ toast, onRemove }) {
  const colors = TOAST_COLORS[toast.type] || TOAST_COLORS.info;

  const style = {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 16px',
    borderRadius: '6px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
    minWidth: '280px',
    maxWidth: '400px',
    fontSize: '13px',
    animation: 'toastSlideIn 0.25s ease-out forwards',
    ...colors,
  };

  const iconStyle = {
    fontSize: '15px',
    flexShrink: 0,
    fontWeight: 'bold',
  };

  const messageStyle = {
    flex: 1,
    lineHeight: '1.4',
  };

  const closeStyle = {
    background: 'none',
    border: 'none',
    color: 'rgba(255,255,255,0.7)',
    cursor: 'pointer',
    marginLeft: 'auto',
    fontSize: '16px',
    padding: '0 0 0 4px',
    lineHeight: 1,
    flexShrink: 0,
  };

  return (
    <div style={style} role="alert">
      <span style={iconStyle}>{TOAST_ICONS[toast.type] || 'ℹ'}</span>
      <span style={messageStyle}>{toast.message}</span>
      <button
        style={closeStyle}
        onClick={() => onRemove(toast.id)}
        aria-label="Fermer"
        onMouseEnter={e => (e.currentTarget.style.color = 'white')}
        onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.7)')}
      >
        ×
      </button>
    </div>
  );
}

function ToastContainer({ toasts, onRemove }) {
  const containerStyle = {
    position: 'fixed',
    bottom: '20px',
    right: '20px',
    zIndex: 9999,
    display: 'flex',
    flexDirection: 'column-reverse',
    gap: '8px',
    pointerEvents: 'none',
  };

  const itemWrapStyle = {
    pointerEvents: 'auto',
  };

  return (
    <div style={containerStyle}>
      <style>{`
        @keyframes toastSlideIn {
          from { transform: translateX(110%); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
      `}</style>
      {toasts.map(toast => (
        <div key={toast.id} style={itemWrapStyle}>
          <ToastItem toast={toast} onRemove={onRemove} />
        </div>
      ))}
    </div>
  );
}

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const addToast = useCallback((message, type = 'info', duration) => {
    const id = Date.now() + Math.random();
    const resolvedDuration = duration !== undefined ? duration : (DEFAULT_DURATION[type] ?? 4000);

    setToasts(prev => {
      const next = [...prev, { id, type, message, duration: resolvedDuration }];
      // Keep max 5 visible (drop oldest if over limit)
      return next.length > 5 ? next.slice(next.length - 5) : next;
    });

    if (resolvedDuration > 0) {
      setTimeout(() => removeToast(id), resolvedDuration);
    }
  }, [removeToast]);

  return (
    <ToastContext.Provider value={{ addToast, removeToast }}>
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
};

export default ToastProvider;
