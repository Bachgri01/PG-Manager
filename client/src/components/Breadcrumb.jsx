import React from 'react';

const containerStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  padding: '2px 8px',
  fontSize: '11px',
  background: 'rgba(0,0,0,0.2)',
  borderRadius: '3px',
  overflow: 'hidden',
  maxWidth: '500px',
};

const separatorStyle = {
  color: 'rgba(255,255,255,0.3)',
  margin: '0 2px',
  userSelect: 'none',
};

function BreadcrumbItem({ label, icon, onClick, isLast }) {
  const baseStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: '3px',
    cursor: onClick ? 'pointer' : 'default',
    color: isLast ? 'white' : 'rgba(255,255,255,0.7)',
    fontWeight: isLast ? 600 : 400,
    whiteSpace: 'nowrap',
    transition: 'color 0.15s',
  };

  const handleMouseEnter = (e) => {
    if (onClick) e.currentTarget.style.color = 'white';
  };
  const handleMouseLeave = (e) => {
    if (onClick && !isLast) e.currentTarget.style.color = 'rgba(255,255,255,0.7)';
  };

  return (
    <span
      style={baseStyle}
      onClick={onClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      title={label}
    >
      {icon && <span style={{ fontSize: '10px' }}>{icon}</span>}
      {label}
    </span>
  );
}

const Breadcrumb = ({
  server,
  database,
  schema,
  table,
  onSelectDatabase,
  onSelectSchema,
  onSelectTable,
}) => {
  const items = [];

  if (server) {
    items.push({ label: server, icon: '🖥', onClick: null });
  }
  if (database) {
    items.push({ label: database, icon: '🗄', onClick: onSelectDatabase || null });
  }
  if (schema) {
    items.push({ label: schema, icon: '📁', onClick: onSelectSchema ? () => onSelectSchema(schema) : null });
  }
  if (table) {
    items.push({ label: table, icon: '⬛', onClick: onSelectTable ? () => onSelectTable(table) : null });
  }

  if (items.length === 0) return null;

  return (
    <div style={containerStyle}>
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <React.Fragment key={index}>
            {index > 0 && <span style={separatorStyle}>›</span>}
            <BreadcrumbItem
              label={item.label}
              icon={item.icon}
              onClick={item.onClick}
              isLast={isLast}
            />
          </React.Fragment>
        );
      })}
    </div>
  );
};

export default Breadcrumb;
