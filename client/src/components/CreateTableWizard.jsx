import React, { useState } from 'react';
import { FaPlus, FaTrash, FaKey } from 'react-icons/fa';

const DATA_TYPES = [
  'integer', 'bigint', 'smallint', 'serial', 'bigserial',
  'text', 'varchar', 'char', 'boolean', 'numeric', 'decimal',
  'real', 'double precision', 'date', 'timestamp', 'timestamptz',
  'time', 'uuid', 'json', 'jsonb', 'bytea', 'array'
];

const STEPS = ['General', 'Columns', 'Constraints', 'Preview SQL'];

let colIdCounter = 1;
let conIdCounter = 1;

const newColumn = () => ({
  id: colIdCounter++,
  name: '',
  type: 'integer',
  length: '',
  notNull: false,
  default: '',
  primaryKey: false,
  unique: false,
});

const newConstraint = () => ({
  id: conIdCounter++,
  type: 'FK',
  name: '',
  columns: '',
  refTable: '',
  refColumns: '',
  expression: '',
});

const CreateTableWizard = ({ schema, onConfirm, onClose }) => {
  const [activeStep, setActiveStep] = useState(0);
  const [tableName, setTableName] = useState('');
  const [tableComment, setTableComment] = useState('');
  const [columns, setColumns] = useState([newColumn()]);
  const [constraints, setConstraints] = useState([]);

  // --- Column helpers ---
  const addColumn = () => setColumns(prev => [...prev, newColumn()]);

  const removeColumn = (id) => setColumns(prev => prev.filter(c => c.id !== id));

  const updateColumn = (id, field, value) => {
    setColumns(prev => prev.map(c => c.id === id ? { ...c, [field]: value } : c));
  };

  // --- Constraint helpers ---
  const addConstraint = () => setConstraints(prev => [...prev, newConstraint()]);

  const removeConstraint = (id) => setConstraints(prev => prev.filter(c => c.id !== id));

  const updateConstraint = (id, field, value) => {
    setConstraints(prev => prev.map(c => c.id === id ? { ...c, [field]: value } : c));
  };

  // --- SQL generation ---
  const generateSQL = () => {
    if (!tableName.trim()) return '-- Table name is required';

    const schemaPrefix = schema ? `"${schema}".` : '';
    const lines = [];

    // Column definitions
    const colDefs = columns
      .filter(c => c.name.trim())
      .map(c => {
        let def = `  "${c.name}" ${c.type}`;
        if ((c.type === 'varchar' || c.type === 'char') && c.length) {
          def += `(${c.length})`;
        }
        if (c.notNull) def += ' NOT NULL';
        if (c.default !== '') def += ` DEFAULT ${c.default}`;
        if (c.primaryKey) def += ' PRIMARY KEY';
        if (c.unique && !c.primaryKey) def += ' UNIQUE';
        return def;
      });

    // Constraint definitions
    const conDefs = constraints
      .filter(c => c.name.trim())
      .map(c => {
        if (c.type === 'FK') {
          const cols = c.columns ? c.columns.split(',').map(s => `"${s.trim()}"`).join(', ') : '';
          const refCols = c.refColumns ? c.refColumns.split(',').map(s => `"${s.trim()}"`).join(', ') : '';
          return `  CONSTRAINT "${c.name}" FOREIGN KEY (${cols}) REFERENCES "${c.refTable}" (${refCols})`;
        }
        if (c.type === 'UNIQUE') {
          const cols = c.columns ? c.columns.split(',').map(s => `"${s.trim()}"`).join(', ') : '';
          return `  CONSTRAINT "${c.name}" UNIQUE (${cols})`;
        }
        if (c.type === 'CHECK') {
          return `  CONSTRAINT "${c.name}" CHECK (${c.expression})`;
        }
        return '';
      })
      .filter(Boolean);

    const allDefs = [...colDefs, ...conDefs];

    lines.push(`CREATE TABLE ${schemaPrefix}"${tableName}" (`);
    lines.push(allDefs.join(',\n'));
    lines.push(');');

    if (tableComment) {
      lines.push('');
      lines.push(`COMMENT ON TABLE ${schemaPrefix}"${tableName}" IS '${tableComment.replace(/'/g, "''")}';`);
    }

    return lines.join('\n');
  };

  // --- Navigation ---
  const canGoNext = () => {
    if (activeStep === 0) return tableName.trim().length > 0;
    return true;
  };

  const handleNext = () => {
    if (activeStep < STEPS.length - 1) setActiveStep(s => s + 1);
  };

  const handlePrev = () => {
    if (activeStep > 0) setActiveStep(s => s - 1);
  };

  const handleCreate = () => {
    onConfirm({
      schema,
      name: tableName,
      comment: tableComment,
      columns,
      constraints,
      sql: generateSQL(),
    });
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
      width: 700,
      maxHeight: '80vh',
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
      fontSize: 18,
      fontWeight: 700,
      color: '#111827',
      margin: 0,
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
    stepsBar: {
      display: 'flex',
      alignItems: 'center',
      padding: '16px 20px',
      borderBottom: '1px solid #e5e7eb',
      gap: 0,
    },
    stepItem: {
      display: 'flex',
      alignItems: 'center',
      flex: 1,
    },
    stepCircle: (isActive, isDone) => ({
      width: 28,
      height: 28,
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 13,
      fontWeight: 700,
      background: isActive ? '#2563eb' : isDone ? '#16a34a' : '#e5e7eb',
      color: isActive || isDone ? '#fff' : '#6b7280',
      flexShrink: 0,
    }),
    stepLabel: (isActive) => ({
      marginLeft: 8,
      fontSize: 13,
      fontWeight: isActive ? 600 : 400,
      color: isActive ? '#2563eb' : '#6b7280',
      whiteSpace: 'nowrap',
    }),
    stepConnector: {
      flex: 1,
      height: 2,
      background: '#e5e7eb',
      margin: '0 8px',
    },
    body: {
      padding: 20,
      flex: 1,
    },
    footer: {
      padding: '14px 20px',
      borderTop: '1px solid #e5e7eb',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    btnPrimary: {
      padding: '8px 20px',
      background: '#2563eb',
      color: '#fff',
      border: 'none',
      borderRadius: 6,
      cursor: 'pointer',
      fontWeight: 600,
      fontSize: 14,
    },
    btnSecondary: {
      padding: '8px 20px',
      background: '#f3f4f6',
      color: '#374151',
      border: '1px solid #d1d5db',
      borderRadius: 6,
      cursor: 'pointer',
      fontWeight: 500,
      fontSize: 14,
    },
    btnSuccess: {
      padding: '8px 20px',
      background: '#16a34a',
      color: '#fff',
      border: 'none',
      borderRadius: 6,
      cursor: 'pointer',
      fontWeight: 600,
      fontSize: 14,
    },
    btnDanger: {
      padding: '6px 10px',
      background: '#fee2e2',
      color: '#dc2626',
      border: '1px solid #fca5a5',
      borderRadius: 4,
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      gap: 4,
      fontSize: 12,
    },
    btnAdd: {
      padding: '7px 14px',
      background: '#eff6ff',
      color: '#2563eb',
      border: '1px solid #bfdbfe',
      borderRadius: 6,
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      fontSize: 13,
      fontWeight: 500,
      marginBottom: 12,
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
      padding: '7px 10px',
      border: '1px solid #d1d5db',
      borderRadius: 6,
      fontSize: 13,
      color: '#111827',
      background: '#fff',
      cursor: 'pointer',
    },
    formGroup: {
      marginBottom: 16,
    },
    table: {
      width: '100%',
      borderCollapse: 'collapse',
      fontSize: 13,
    },
    th: {
      background: '#f9fafb',
      padding: '8px 10px',
      textAlign: 'left',
      fontWeight: 600,
      color: '#374151',
      borderBottom: '2px solid #e5e7eb',
      whiteSpace: 'nowrap',
    },
    td: {
      padding: '6px 6px',
      borderBottom: '1px solid #f3f4f6',
      verticalAlign: 'middle',
    },
    tdInput: {
      padding: '5px 7px',
      border: '1px solid #d1d5db',
      borderRadius: 4,
      fontSize: 13,
      width: '100%',
      boxSizing: 'border-box',
    },
    tdSelect: {
      padding: '5px 7px',
      border: '1px solid #d1d5db',
      borderRadius: 4,
      fontSize: 13,
      background: '#fff',
      width: '100%',
    },
    sqlTextarea: {
      width: '100%',
      minHeight: 280,
      fontFamily: '"Fira Mono", "Consolas", monospace',
      fontSize: 13,
      padding: 14,
      background: '#1e293b',
      color: '#e2e8f0',
      border: '1px solid #334155',
      borderRadius: 6,
      resize: 'vertical',
      boxSizing: 'border-box',
      outline: 'none',
    },
    constraintCard: {
      border: '1px solid #e5e7eb',
      borderRadius: 6,
      padding: 14,
      marginBottom: 12,
      background: '#fafafa',
    },
    constraintHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    constraintGrid: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: 10,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: 700,
      color: '#111827',
      marginBottom: 16,
    },
    hintText: {
      fontSize: 12,
      color: '#6b7280',
      marginTop: 4,
    },
  };

  // --- Step renderers ---
  const renderGeneral = () => (
    <div>
      <p style={styles.sectionTitle}>General Information</p>
      <div style={styles.formGroup}>
        <label style={styles.label}>Schema</label>
        <input
          style={{ ...styles.input, background: '#f3f4f6', color: '#6b7280' }}
          value={schema || ''}
          readOnly
        />
      </div>
      <div style={styles.formGroup}>
        <label style={styles.label}>Table Name <span style={{ color: '#dc2626' }}>*</span></label>
        <input
          style={styles.input}
          value={tableName}
          onChange={e => setTableName(e.target.value)}
          placeholder="e.g. users"
          autoFocus
        />
      </div>
      <div style={styles.formGroup}>
        <label style={styles.label}>Comment (optional)</label>
        <textarea
          style={{ ...styles.input, minHeight: 70, resize: 'vertical' }}
          value={tableComment}
          onChange={e => setTableComment(e.target.value)}
          placeholder="Table description..."
        />
      </div>
    </div>
  );

  const renderColumns = () => (
    <div>
      <p style={styles.sectionTitle}>Column Definitions</p>
      <button style={styles.btnAdd} onClick={addColumn}>
        <FaPlus size={12} /> Add Column
      </button>
      <div style={{ overflowX: 'auto' }}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Name</th>
              <th style={styles.th}>Type</th>
              <th style={styles.th}>Length</th>
              <th style={{ ...styles.th, textAlign: 'center' }}>Not Null</th>
              <th style={styles.th}>Default</th>
              <th style={{ ...styles.th, textAlign: 'center' }}>
                <FaKey size={11} style={{ marginRight: 4 }} />PK
              </th>
              <th style={{ ...styles.th, textAlign: 'center' }}>Unique</th>
              <th style={styles.th}></th>
            </tr>
          </thead>
          <tbody>
            {columns.map(col => (
              <tr key={col.id}>
                <td style={styles.td}>
                  <input
                    style={styles.tdInput}
                    value={col.name}
                    onChange={e => updateColumn(col.id, 'name', e.target.value)}
                    placeholder="column_name"
                  />
                </td>
                <td style={styles.td}>
                  <select
                    style={styles.tdSelect}
                    value={col.type}
                    onChange={e => updateColumn(col.id, 'type', e.target.value)}
                  >
                    {DATA_TYPES.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </td>
                <td style={{ ...styles.td, width: 70 }}>
                  {(col.type === 'varchar' || col.type === 'char' || col.type === 'numeric' || col.type === 'decimal') ? (
                    <input
                      style={styles.tdInput}
                      value={col.length}
                      onChange={e => updateColumn(col.id, 'length', e.target.value)}
                      placeholder="255"
                    />
                  ) : (
                    <span style={{ color: '#9ca3af', fontSize: 12 }}>—</span>
                  )}
                </td>
                <td style={{ ...styles.td, textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    checked={col.notNull}
                    onChange={e => updateColumn(col.id, 'notNull', e.target.checked)}
                  />
                </td>
                <td style={styles.td}>
                  <input
                    style={styles.tdInput}
                    value={col.default}
                    onChange={e => updateColumn(col.id, 'default', e.target.value)}
                    placeholder="NULL"
                  />
                </td>
                <td style={{ ...styles.td, textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    checked={col.primaryKey}
                    onChange={e => updateColumn(col.id, 'primaryKey', e.target.checked)}
                  />
                </td>
                <td style={{ ...styles.td, textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    checked={col.unique}
                    disabled={col.primaryKey}
                    onChange={e => updateColumn(col.id, 'unique', e.target.checked)}
                  />
                </td>
                <td style={styles.td}>
                  <button
                    style={styles.btnDanger}
                    onClick={() => removeColumn(col.id)}
                    title="Remove column"
                  >
                    <FaTrash size={11} />
                  </button>
                </td>
              </tr>
            ))}
            {columns.length === 0 && (
              <tr>
                <td colSpan={8} style={{ ...styles.td, textAlign: 'center', color: '#9ca3af', padding: 20 }}>
                  No columns defined. Click "+ Add Column" to add one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderConstraints = () => (
    <div>
      <p style={styles.sectionTitle}>Table Constraints</p>
      <button style={styles.btnAdd} onClick={addConstraint}>
        <FaPlus size={12} /> Add Constraint
      </button>
      {constraints.length === 0 && (
        <p style={{ color: '#9ca3af', fontSize: 13, textAlign: 'center', padding: 20 }}>
          No constraints defined. Click "+ Add Constraint" to add one.
        </p>
      )}
      {constraints.map(con => (
        <div key={con.id} style={styles.constraintCard}>
          <div style={styles.constraintHeader}>
            <select
              style={{ ...styles.select, fontWeight: 600 }}
              value={con.type}
              onChange={e => updateConstraint(con.id, 'type', e.target.value)}
            >
              <option value="FK">Foreign Key (FK)</option>
              <option value="UNIQUE">Unique</option>
              <option value="CHECK">Check</option>
            </select>
            <button style={styles.btnDanger} onClick={() => removeConstraint(con.id)}>
              <FaTrash size={11} /> Remove
            </button>
          </div>
          <div style={styles.constraintGrid}>
            <div>
              <label style={styles.label}>Constraint Name</label>
              <input
                style={styles.input}
                value={con.name}
                onChange={e => updateConstraint(con.id, 'name', e.target.value)}
                placeholder="fk_users_role_id"
              />
            </div>
            <div>
              <label style={styles.label}>Columns (comma-separated)</label>
              <input
                style={styles.input}
                value={con.columns}
                onChange={e => updateConstraint(con.id, 'columns', e.target.value)}
                placeholder="col1, col2"
              />
            </div>
            {con.type === 'FK' && (
              <>
                <div>
                  <label style={styles.label}>Referenced Table</label>
                  <input
                    style={styles.input}
                    value={con.refTable}
                    onChange={e => updateConstraint(con.id, 'refTable', e.target.value)}
                    placeholder="roles"
                  />
                </div>
                <div>
                  <label style={styles.label}>Referenced Columns</label>
                  <input
                    style={styles.input}
                    value={con.refColumns}
                    onChange={e => updateConstraint(con.id, 'refColumns', e.target.value)}
                    placeholder="id"
                  />
                </div>
              </>
            )}
            {con.type === 'CHECK' && (
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={styles.label}>Check Expression</label>
                <input
                  style={styles.input}
                  value={con.expression}
                  onChange={e => updateConstraint(con.id, 'expression', e.target.value)}
                  placeholder="age > 0 AND age < 150"
                />
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );

  const renderPreview = () => (
    <div>
      <p style={styles.sectionTitle}>SQL Preview</p>
      <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 12 }}>
        The following SQL will be executed to create the table. Review before confirming.
      </p>
      <textarea
        style={styles.sqlTextarea}
        value={generateSQL()}
        readOnly
        spellCheck={false}
      />
    </div>
  );

  const stepRenderers = [renderGeneral, renderColumns, renderConstraints, renderPreview];

  return (
    <div style={styles.overlay} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={styles.dialog}>
        {/* Header */}
        <div style={styles.header}>
          <h2 style={styles.headerTitle}>Create New Table</h2>
          <button style={styles.closeBtn} onClick={onClose} title="Close">×</button>
        </div>

        {/* Steps bar */}
        <div style={styles.stepsBar}>
          {STEPS.map((step, i) => (
            <React.Fragment key={step}>
              <div style={styles.stepItem}>
                <div style={styles.stepCircle(i === activeStep, i < activeStep)}>
                  {i < activeStep ? '✓' : i + 1}
                </div>
                <span style={styles.stepLabel(i === activeStep)}>{step}</span>
              </div>
              {i < STEPS.length - 1 && <div style={styles.stepConnector} />}
            </React.Fragment>
          ))}
        </div>

        {/* Body */}
        <div style={styles.body}>
          {stepRenderers[activeStep]()}
        </div>

        {/* Footer */}
        <div style={styles.footer}>
          <button style={styles.btnSecondary} onClick={onClose}>Cancel</button>
          <div style={{ display: 'flex', gap: 10 }}>
            {activeStep > 0 && (
              <button style={styles.btnSecondary} onClick={handlePrev}>
                ← Previous
              </button>
            )}
            {activeStep < STEPS.length - 1 ? (
              <button
                style={{ ...styles.btnPrimary, opacity: canGoNext() ? 1 : 0.5 }}
                onClick={handleNext}
                disabled={!canGoNext()}
              >
                Next →
              </button>
            ) : (
              <button style={styles.btnSuccess} onClick={handleCreate}>
                Create Table
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateTableWizard;
