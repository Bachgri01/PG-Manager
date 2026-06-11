import React from 'react';
import TreeItem from './TreeItem';
import { VscDatabase } from 'react-icons/vsc';

// Props: { view, schema, onContextMenu }
// Icône: VscDatabase en couleur #9370db (violet)
// Badge: "populated" si ispopulated, "stale" sinon

const MaterializedViewNode = ({ view, schema, onContextMenu, ispopulated }) => {
    const badge = ispopulated
        ? { label: 'populated', color: '#2e7d32', bg: '#e8f5e9' }
        : { label: 'stale', color: '#c62828', bg: '#ffebee' };

    return (
        <TreeItem
            label={
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>{view}</span>
                    <span style={{
                        fontSize: 9,
                        padding: '1px 5px',
                        borderRadius: 8,
                        background: badge.bg,
                        color: badge.color,
                        fontWeight: 600,
                        letterSpacing: '0.02em',
                    }}>
                        {badge.label}
                    </span>
                </span>
            }
            icon={<VscDatabase color="#9370db" size={14} />}
            level={7}
            onContextMenu={onContextMenu}
        />
    );
};

export default MaterializedViewNode;
