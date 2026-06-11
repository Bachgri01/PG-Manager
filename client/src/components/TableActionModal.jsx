import React, { useState } from 'react';

/**
 * Modale pour les actions destructives sur une table :
 * - mode = 'drop'     → DROP TABLE
 * - mode = 'truncate' → TRUNCATE TABLE
 */
const TableActionModal = ({ mode, schema, table, onConfirm, onClose }) => {
    const [cascade, setCascade] = useState(false);
    const [confirmed, setConfirmed] = useState('');

    const isDrop = mode === 'drop';
    const fullName = `${schema}.${table}`;

    const handleSubmit = (e) => {
        e.preventDefault();
        onConfirm({ schema, table, cascade });
    };

    const isValid = isDrop ? confirmed === table : true;

    return (
        <div style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999,
        }}>
            <div style={{ background: 'white', borderRadius: 6, boxShadow: '0 8px 32px rgba(0,0,0,.2)', width: 420, padding: '20px 24px' }}>
                <h3 style={{ margin: '0 0 14px', fontSize: 14, color: '#c00' }}>
                    {isDrop ? `🗑 Drop Table` : `⚡ Truncate Table`}
                </h3>
                <p style={{ fontSize: 12, color: '#555', margin: '0 0 12px' }}>
                    {isDrop
                        ? <>This will <strong>permanently delete</strong> the table <strong>{fullName}</strong> and all its data.</>
                        : <>This will <strong>delete all rows</strong> from <strong>{fullName}</strong>. The table structure will remain.</>
                    }
                </p>

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {isDrop && (
                        <>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                                <input type="checkbox" checked={cascade} onChange={e => setCascade(e.target.checked)} />
                                CASCADE (also drop dependent objects)
                            </label>
                            <div>
                                <label style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                                    Type <strong>{table}</strong> to confirm:
                                </label>
                                <input
                                    value={confirmed}
                                    onChange={e => setConfirmed(e.target.value)}
                                    placeholder={table}
                                    autoFocus
                                    style={{ width: '100%', padding: '6px 8px', fontSize: 12, border: '1px solid #ccc', borderRadius: 4, boxSizing: 'border-box' }}
                                />
                            </div>
                        </>
                    )}

                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
                        <button type="button" onClick={onClose}
                            style={{ padding: '6px 16px', fontSize: 12, border: '1px solid #ccc', borderRadius: 4, background: 'white', cursor: 'pointer' }}>
                            Cancel
                        </button>
                        <button type="submit" disabled={!isValid}
                            style={{ padding: '6px 16px', fontSize: 12, border: 'none', borderRadius: 4, background: isValid ? '#c00' : '#ccc', color: 'white', cursor: isValid ? 'pointer' : 'not-allowed' }}>
                            {isDrop ? 'Drop Table' : 'Truncate'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default TableActionModal;
