import React, { useState } from 'react';

const SchemaModal = ({ mode, schemaName = '', onConfirm, onClose }) => {
    const [name, setName] = useState(schemaName);
    const [cascade, setCascade] = useState(false);

    const isCreate = mode === 'create';
    const isDrop = mode === 'drop';

    const handleSubmit = (e) => {
        e.preventDefault();
        if (isCreate && !name.trim()) return;
        onConfirm({ name: name.trim(), cascade });
    };

    return (
        <div style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999,
        }}>
            <div style={{ background: 'white', borderRadius: 6, boxShadow: '0 8px 32px rgba(0,0,0,.2)', width: 380, padding: '20px 24px' }}>
                <h3 style={{ margin: '0 0 16px', fontSize: 14, color: '#333' }}>
                    {isCreate ? '➕ Create Schema' : `🗑 Drop Schema "${schemaName}"`}
                </h3>

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {isCreate && (
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 'bold', display: 'block', marginBottom: 4 }}>Schema name</label>
                            <input
                                value={name}
                                onChange={e => setName(e.target.value)}
                                placeholder="my_schema"
                                autoFocus
                                style={{ width: '100%', padding: '6px 8px', fontSize: 12, border: '1px solid #ccc', borderRadius: 4, boxSizing: 'border-box' }}
                            />
                        </div>
                    )}

                    {isDrop && (
                        <div>
                            <p style={{ margin: '0 0 10px', fontSize: 12, color: '#c00' }}>
                                ⚠ This will permanently delete the schema <strong>{schemaName}</strong>.
                            </p>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                                <input type="checkbox" checked={cascade} onChange={e => setCascade(e.target.checked)} />
                                CASCADE (drop all objects inside)
                            </label>
                        </div>
                    )}

                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
                        <button type="button" onClick={onClose}
                            style={{ padding: '6px 16px', fontSize: 12, border: '1px solid #ccc', borderRadius: 4, background: 'white', cursor: 'pointer' }}>
                            Cancel
                        </button>
                        <button type="submit"
                            style={{ padding: '6px 16px', fontSize: 12, border: 'none', borderRadius: 4, background: isDrop ? '#c00' : '#0066cc', color: 'white', cursor: 'pointer' }}>
                            {isCreate ? 'Create' : 'Drop'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default SchemaModal;
