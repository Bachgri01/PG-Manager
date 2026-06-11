import React, { useState, useEffect } from 'react';
import { FaPlus, FaTrash, FaEdit } from 'react-icons/fa';

const DATA_TYPES = [
  'integer', 'bigint', 'smallint', 'serial', 'bigserial',
  'text', 'varchar', 'char', 'boolean', 'numeric', 'decimal',
  'real', 'double precision', 'date', 'timestamp', 'timestamptz',
  'time', 'uuid', 'json', 'jsonb', 'bytea', 'array'
];

const TABS = [
  { id: 'add', label: 'Add Column', icon: <FaPlus size={12} /> },
  { id: 'rename_col', label: 'Rename Column', icon: <FaEdit size={12} /> },
  { id: 'drop', label: 'Drop Column', icon: <FaTrash size={12} /> },
  { id: 'rename_table', label: 'Rename Table', icon: <FaEdit size={12} /> },
];

const AlterTableModal = ({ schema, table, columns = [], onClose, onExecute }) => {
  const [activeTab, setActiveTab] = useState('add');

  // Add Column state
  const [addName, setAddName] = useState('');
  const [addType, setAddType] = useState('text');
  const [addLength, setAddLength] = useState('');
  const [addNotNull, setAddNotNull] = useState(false);
  const [addDefault, setAddDefault] = useState('');

  // Rename Column state
  const [renameOldCol, setRenameOldCol] = useState('');
  const [renameNewCol, setRenameNewCol] = useState('');

  // Drop Column state
  const [dropCol, setDropCol] = useState('');
  const [dropCascade, setDropCascade] = useState(false);

  // Rename Table state
  const [renameTableName, setRenameTableName] = useState('');

  // Initialize selects when columns change
  useEffect(() => {
    if (columns.length > 0) {
      const firstName = typeof columns[0] === 'string' ? columns[0] : columns[0].name;
      if (!renameOldCol) setRenameOldCol(firstName);
      if (!dropCol) setDropCol(firstName);
    }
  }, [columns]);

  const getColName = (col) => (typeof col === 'string' ? col : col.name);

  const tableRef = schema
    ? `"${schema}"."${table}"`
    : `"${table}"`;

  // --- SQL generators ---
  const generateAddSQL = () => {
    if (!addName.trim()) return '-- Column name is required';
    let typeDef = addType;
    if ((addType === 'varchar' || addType === 'char' || addType === 'numeric' || addType === 'decimal') && addLength) {
      typeDef += `(${addLength})`;
    }
    let sql = `ALTER TABLE ${tableRef}\n  ADD COLUMN "${addName}" ${typeDef}`;
    if (addNotNull) sql += ' NOT NULL';
    if (addDefault !== '') sql += ` DEFAULT ${addDefault}`;
    sql += ';';
    return sql;
  };

  const generateRenameColSQL = () => {
    if (!renameOldCol || !renameNewCol.trim()) return '-- Select a column and enter a new name';
    return `ALTER TABLE ${tableRef}\n  RENAME COLUMN "${renameOldCol}" TO "${renameNewCol}";`;
  };

  const generateDropSQL = () => {
    if (!dropCol) return '-- Select a column to drop';
    let sql = `ALTER TABLE ${tableRef}\n  DROP COLUMN "${dropCol}"`;
    if (dropCascade) sql += ' CASCADE';
    sql += ';';
    return sql;
  };

  const generateRenameTableSQL = () => {
    if (!renameTableName.trim()) return '-- Enter a new table name';
    return `ALTER TABLE ${tableRef}\n  RENAME TO "${renameTableName}";`;
  };

  const currentSQL = () => {
    switch (activeTab) {
      case 'add': return generateAddSQL();
      case 'rename_col': return generateRenameColSQL();
      case 'drop': return generateDropSQL();
      case 'rename_table': return generateRenameTableSQL();
      default: return '';
    }
  };

  const canExecute = () => {
    const sql = currentSQL();
    return sql && !sql.startsWith('--');
  };

  const handleExecute = () => {
    if (canExecute()) onExecute(currentSQL());
  };

  // --- Styles ---
  const styles = {
    overlay: {
      position: 'fixed',
      top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
    },
    dialog: {
      background: '#fff',
      borderRadius: 8,
      width: 550,
      maxHeight: '85vh',
      overflowY: 'auto',
      boxShadow: '0 8px 32px rgba(0,0,0,0.25)',
      display: 'flex',
      flexDirection: 'column',
    },
    header: {
      padding: '16px 20px',
      borderBottom: '1px solid #e5e7eb',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: 700,
      color: '#111827',
      margin: 0,
    },
    headerSubtitle: {
      fontSize: 12,
      color: '#6b7280',
      marginTop: 2,
    },
    closeBtn: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      fontSize: 20,
      color: '#6b7280',
      lineHeight: 1,
      padding: 4,
    },
    tabsBar: {
      display: 'flex',
      borderBottom: '1px solid #e5e7eb',
      padding: '0 20px',
      overflowX: 'auto',
    },
    tab: (isActive) => ({
      padding: '10px 16px',
      border: 'none',
      borderBottom: isActive ? '2px solid #2563eb' : '2px solid transparent',
      background: 'none',
      cursor: 'pointer',
      fontWeight: isActive ? 600 : 400,
      fontSize: 13,
      color: isActive ? '#2563eb' : '#6b7280',
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      whiteSpace: 'nowrap',
      marginBottom: -1,
      transition: 'color 0.15s',
    }),
    body: {
      padding: 20,
      flex: 1,
    },
    formGroup: {
      marginBottom: 14,
    },
    label: {
      display: 'block',
      fontSize: 13,
      fontWeight: 600,
      color: '#374151',
      marginBottom: 5,
    },
    input: {
      width: '100%',
      padding: '8px 10px',
      border: '1px solid #d1d5db',
      borderRadius: 6,
      fontSize: 14,
      color: '#111827',
      background: '#fff',
      boxSizing: 'border-box',
    },
    select: {
      width: '100%',
      padding: '8px 10px',
      border: '1px solid #d1d5db',
      borderRadius: 6,
      fontSize: 14,
      color: '#111827',
      background: '#fff',
      cursor: 'pointer',
      boxSizing: 'border-box',
    },
    checkboxRow: {
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      marginBottom: 10,
    },
    checkboxLabel: {
      fontSize: 13,
      color: '#374151',
      cursor: 'pointer',
    },
    warningBox: {
      background: '#fef2f2',
      border: '1px solid #fca5a5',
      borderRadius: 6,
      padding: '10px 14px',
      marginBottom: 14,
      display: 'flex',
      alignItems: 'flex-start',
      gap: 8,
    },
    warningIcon: {
      fontSize: 16,
      color: '#dc2626',
      flexShrink: 0,
      marginTop: 1,
    },
    warningText: {
      fontSize: 13,
      color: '#b91c1c',
      fontWeight: 500,
    },
    sqlPreviewSection: {
      borderTop: '1px solid #e5e7eb',
      padding: '14px 20px',
    },
    sqlPreviewLabel: {
      fontSize: 12,
      fontWeight: 600,
      color: '#6b7280',
      textTransform: 'uppercase',
      letterSpacing: '0.05em',
      marginBottom: 8,
    },
    sqlBlock: {
      background: '#1e293b',
      borderRadius: 6,
      padding: '12px 14px',
      fontFamily: '"Fira Mono", "Consolas", monospace',
      fontSize: 13,
      color: '#e2e8f0',
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-all',
      minHeight: 52,
      border: '1px solid #334155',
    },
    footer: {
      padding: '14px 20px',
      borderTop: '1px solid #e5e7eb',
      display: 'flex',
      justifyContent: 'flex-end',
      gap: 10,
    },
    btnCancel: {
      padding: '8px 20px',
      background: '#f3f4f6',
      color: '#374151',
      border: '1px solid #d1d5db',
      borderRadius: 6,
      cursor: 'pointer',
      fontWeight: 500,
      fontSize: 14,
    },
    btnExecute: (enabled) => ({
      padding: '8px 20px',
      background: enabled ? '#2563eb' : '#93c5fd',
      color: '#fff',
      border: 'none',
      borderRadius: 6,
      cursor: enabled ? 'pointer' : 'not-allowed',
      fontWeight: 600,
      fontSize: 14,
    }),
    inlineRow: {
      display: 'grid',
      gridTemplateColumns: '1fr 120px',
      gap: 10,
    },
  };

  // --- Tab content renderers ---
  const renderAddColumn = () => (
    <div>
      <div style={styles.formGroup}>
        <label style={styles.label}>Column Name <span style={{ color: '#dc2626' }}>*</span></label>
        <input
          style={styles.input}
          value={addName}
          onChange={e => setAddName(e.target.value)}
          placeholder="new_column"
          autoFocus
        />
      </div>
      <div style={styles.inlineRow}>
        <div style={styles.formGroup}>
          <label style={styles.label}>Data Type</label>
          <select
            style={styles.select}
            value={addType}
            onChange={e => setAddType(e.target.value)}
          >
            {DATA_TYPES.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div style={styles.formGroup}>
          <label style={styles.label}>Length</label>
          <input
            style={styles.input}
            value={addLength}
            onChange={e => setAddLength(e.target.value)}
            placeholder="255"
            disabled={!['varchar', 'char', 'numeric', 'decimal'].includes(addType)}
          />
        </div>
      </div>
      <div style={styles.formGroup}>
        <label style={styles.label}>Default Value</label>
        <input
          style={styles.input}
          value={addDefault}
          onChange={e => setAddDefault(e.target.value)}
          placeholder="NULL"
        />
      </div>
      <div style={styles.checkboxRow}>
        <input
          type="checkbox"
          id="addNotNull"
          checked={addNotNull}
          onChange={e => setAddNotNull(e.target.checked)}
        />
        <label htmlFor="addNotNull" style={styles.checkboxLabel}>NOT NULL</label>
      </div>
    </div>
  );

  const renderRenameColumn = () => (
    <div>
      {columns.length === 0 ? (
        <p style={{ color: '#9ca3af', fontSize: 13 }}>No columns available.</p>
      ) : (
        <>
          <div style={styles.formGroup}>
            <label style={styles.label}>Existing Column <span style={{ color: '#dc2626' }}>*</span></label>
            <select
              style={styles.select}
              value={renameOldCol}
              onChange={e => setRenameOldCol(e.target.value)}
            >
              {columns.map((col, i) => {
                const name = getColName(col);
                return <option key={i} value={name}>{name}</option>;
              })}
            </select>
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>New Column Name <span style={{ color: '#dc2626' }}>*</span></label>
            <input
              style={styles.input}
              value={renameNewCol}
              onChange={e => setRenameNewCol(e.target.value)}
              placeholder="new_column_name"
              autoFocus
            />
          </div>
        </>
      )}
    </div>
  );

  const renderDropColumn = () => (
    <div>
      <div style={styles.warningBox}>
        <span style={styles.warningIcon}>⚠</span>
        <span style={styles.warningText}>
          This will permanently delete the column and all its data. This action cannot be undone.
        </span>
      </div>
      {columns.length === 0 ? (
        <p style={{ color: '#9ca3af', fontSize: 13 }}>No columns available.</p>
      ) : (
        <>
          <div style={styles.formGroup}>
            <label style={styles.label}>Column to Drop <span style={{ color: '#dc2626' }}>*</span></label>
            <select
              style={{ ...styles.select, borderColor: '#fca5a5', background: '#fff7f7' }}
              value={dropCol}
              onChange={e => setDropCol(e.target.value)}
            >
              {columns.map((col, i) => {
                const name = getColName(col);
                return <option key={i} value={name}>{name}</option>;
              })}
            </select>
          </div>
          <div style={styles.checkboxRow}>
            <input
              type="checkbox"
              id="dropCascade"
              checked={dropCascade}
              onChange={e => setDropCascade(e.target.checked)}
            />
            <label htmlFor="dropCascade" style={{ ...styles.checkboxLabel, color: '#b91c1c' }}>
              CASCADE — also drop dependent objects
            </label>
          </div>
        </>
      )}
    </div>
  );

  const renderRenameTable = () => (
    <div>
      <div style={styles.formGroup}>
        <label style={styles.label}>Current Table Name</label>
        <input
          style={{ ...styles.input, background: '#f3f4f6', color: '#6b7280' }}
          value={table || ''}
          readOnly
        />
      </div>
      <div style={styles.formGroup}>
        <label style={styles.label}>New Table Name <span style={{ color: '#dc2626' }}>*</span></label>
        <input
          style={styles.input}
          value={renameTableName}
          onChange={e => setRenameTableName(e.target.value)}
          placeholder="new_table_name"
          autoFocus
        />
      </div>
    </div>
  );

  const tabRenderers = {
    add: renderAddColumn,
    rename_col: renderRenameColumn,
    drop: renderDropColumn,
    rename_table: renderRenameTable,
  };

  return (
    <div style={styles.overlay} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={styles.dialog}>
        {/* Header */}
        <div style={styles.header}>
          <div>
            <h2 style={styles.headerTitle}>Alter Table</h2>
            <div style={styles.headerSubtitle}>
              {schema ? `${schema}.${table}` : table}
            </div>
          </div>
          <button style={styles.closeBtn} onClick={onClose} title="Close">×</button>
        </div>

        {/* Tabs */}
        <div style={styles.tabsBar}>
          {TABS.map(t => (
            <button
              key={t.id}
              style={styles.tab(activeTab === t.id)}
              onClick={() => setActiveTab(t.id)}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab body */}
        <div style={styles.body}>
          {tabRenderers[activeTab]()}
        </div>

        {/* SQL Preview */}
        <div style={styles.sqlPreviewSection}>
          <div style={styles.sqlPreviewLabel}>SQL Preview</div>
          <pre style={styles.sqlBlock}>{currentSQL()}</pre>
        </div>

        {/* Footer */}
        <div style={styles.footer}>
          <button style={styles.btnCancel} onClick={onClose}>Cancel</button>
          <button
            style={styles.btnExecute(canExecute())}
            onClick={handleExecute}
            disabled={!canExecute()}
          >
            Execute
          </button>
        </div>
      </div>
    </div>
  );
};

export default AlterTableModal;
