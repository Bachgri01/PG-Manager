import React, { useEffect, useRef } from 'react';
import { FaChevronRight } from 'react-icons/fa';

const ContextMenu = ({ x, y, items, onClose }) => {
    const menuRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                onClose();
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [onClose]);

    return (
        <div
            ref={menuRef}
            style={{
                position: 'fixed',
                top: y,
                left: x,
                background: 'white',
                border: '1px solid #ccc',
                boxShadow: '2px 2px 5px rgba(0,0,0,0.2)',
                zIndex: 1000,
                minWidth: '200px',
                padding: '2px 0',
                borderRadius: '2px',
                fontSize: '12px'
            }}
        >
            {items.map((item, index) => {
                if (item.separator) {
                    return <div key={index} style={{ borderBottom: '1px solid #e0e0e0', margin: '2px 0' }}></div>;
                }

                return (
                    <div
                        key={index}
                        className="context-menu-item"
                        onClick={() => {
                            item.action();
                            onClose();
                        }}
                        style={{
                            padding: '6px 12px 6px 8px', // Increased padding for better hit area
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            position: 'relative' // For submenus if we add them later
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#0078d7'}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent';
                            e.currentTarget.style.color = '#333';
                        }}
                    >
                        <style jsx="true">{`
              .context-menu-item:hover {
                color: white !important;
              }
            `}</style>
                        <span>{item.label}</span>
                        {item.hasSubmenu && <FaChevronRight size={10} />}
                    </div>
                );
            })}
        </div>
    );
};

export default ContextMenu;
