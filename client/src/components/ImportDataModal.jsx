import React, { useState, useRef } from 'react';
import { FaUpload, FaTable } from 'react-icons/fa';
import axios from 'axios';

const STEPS = { UPLOAD: 'upload', PREVIEW: 'preview', RESULT: 'result' };

const ImportDataModal = ({ sessionId, schema, table, onClose, onSuccess }) => {
  const [step, setStep] = useState(STEPS.UPLOAD);

  // File / type options
  const [fileType, setFileType] = useState('csv');
  const [delimiter, setDelimiter] = useState(',');
  const [hasHeader, setHasHeader] = useState(true);
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  // Parsed data
  const [parsedRows, setParsedRows] = useState([]);
  const [columns, setColumns] = useState([]);

  // Import options
  const [truncateFirst, setTruncateFirst] = useState(false);

  // Status
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);

  const fileInputRef = useRef(null);

  // ---- Parsing ----

  const parseCsv = (text, delim, header) => {
    const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
    if (lines.length === 0) return { columns: [], rows: [] };

    const splitLine = (line) => {
      const result = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === delim && !inQuotes) {
          result.push(current);
          current = '';
        } else {
          current += ch;
        }
      }
      result.push(current);
      return result;
    };

    let cols;
    let dataLines;

    if (header) {
      cols = splitLine(lines[0]).map((c) => c.trim());
      dataLines = lines.slice(1);
    } else {
      const firstRow = splitLine(lines[0]);
      cols = firstRow.map((_, i) => `col_${i + 1}`);
      dataLines = lines;
    }

    const rows = dataLines.map((line) => {
      const values = splitLine(line);
      const row = {};
      cols.forEach((col, i) => {
        row[col] = values[i] !== undefined ? values[i] : '';
      });
      return row;
    });

    return { columns: cols, rows };
  };

  const parseJson = (text) => {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Invalid JSON: ' + text.substring(0, 80));
    }

    let rows;
    if (Array.isArray(parsed)) {
      rows = parsed;
    } else if (parsed && Array.isArray(parsed.data)) {
      rows = parsed.data;
    } else {
      throw new Error('JSON must be an array or an object with a "data" array.');
    }

    if (rows.length === 0) return { columns: [], rows: [] };

    const cols = Object.keys(rows[0]);
    return { columns: cols, rows };
  };

  const handleParseFile = () => {
    if (!selectedFile) {
      setError('Please select a file first.');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target.result;
        let cols, rows;
        if (fileType === 'csv') {
          const res = parseCsv(text, delimiter, hasHeader);
          cols = res.columns;
          rows = res.rows;
        } else {
          const res = parseJson(text);
          cols = res.columns;
          rows = res.rows;
        }
        if (rows.length === 0) {
          setError('No data rows found in file.');
          return;
        }
        setColumns(cols);
        setParsedRows(rows);
        setStep(STEPS.PREVIEW);
      } catch (err) {
        setError(err.message || 'Failed to parse file.');
      }
    };
    reader.onerror = () => setError('Failed to read file.');
    reader.readAsText(selectedFile);
  };

  const handleFileSelect = (file) => {
    if (!file) return;
    setSelectedFile(file);
    setError('');
    // Auto-detect type
    if (file.name.endsWith('.json')) setFileType('json');
    else setFileType('csv');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  };

  const handleImport = async () => {
    setImporting(true);
    setError('');
    try {
      const res = await axios.post('/api/import', {
        sessionId,
        schema,
        table,
        columns,
        rows: parsedRows,
        truncateFirst,
      });
      setResult(res.data);
      setStep(STEPS.RESULT);
      if (onSuccess) onSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const previewRows = parsedRows.slice(0, 5);

  // ---- Styles ----

  const overlayStyle = {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  };

  const dialogStyle = {
    backgroundColor: '#fff',
    borderRadius: '8px',
    width: '600px',
    maxWidth: '95vw',
    maxHeight: '90vh',
    overflow: 'auto',
    boxShadow: '0 8px 32px rgba(0,0,0,0.25)',
    display: 'flex',
    flexDirection: 'column',
  };

  const headerStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 20px',
    borderBottom: '1px solid #e5e7eb',
    backgroundColor: '#1e293b',
    borderRadius: '8px 8px 0 0',
  };

  const bodyStyle = {
    padding: '20px',
    flex: 1,
  };

  const labelStyle = {
    display: 'block',
    fontSize: '13px',
    fontWeight: '500',
    color: '#374151',
    marginBottom: '4px',
  };

  const btnPrimaryStyle = {
    padding: '8px 18px',
    backgroundColor: '#2563eb',
    color: '#fff',
    border: 'none',
    borderRadius: '5px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '500',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
  };

  const btnSecondaryStyle = {
    padding: '8px 18px',
    backgroundColor: '#f1f5f9',
    color: '#334155',
    border: '1px solid #cbd5e1',
    borderRadius: '5px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '500',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
  };

  const btnSuccessStyle = {
    padding: '8px 18px',
    backgroundColor: '#16a34a',
    color: '#fff',
    border: 'none',
    borderRadius: '5px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '500',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
  };

  const errorBoxStyle = {
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: '5px',
    padding: '10px 14px',
    color: '#dc2626',
    fontSize: '13px',
    marginTop: '12px',
  };

  const spinnerStyle = {
    display: 'inline-block',
    width: '16px',
    height: '16px',
    border: '2px solid rgba(255,255,255,0.4)',
    borderTop: '2px solid #fff',
    borderRadius: '50%',
    animation: 'spin 0.7s linear infinite',
  };

  const dropZoneStyle = {
    border: `2px dashed ${dragOver ? '#2563eb' : '#cbd5e1'}`,
    borderRadius: '8px',
    padding: '28px 20px',
    textAlign: 'center',
    backgroundColor: dragOver ? '#eff6ff' : '#f8fafc',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    marginBottom: '16px',
  };

  const tableStyle = {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '12px',
    marginTop: '8px',
  };

  const thStyle = {
    backgroundColor: '#f1f5f9',
    padding: '6px 10px',
    textAlign: 'left',
    fontWeight: '600',
    color: '#374151',
    border: '1px solid #e5e7eb',
    whiteSpace: 'nowrap',
  };

  const tdStyle = {
    padding: '5px 10px',
    border: '1px solid #e5e7eb',
    color: '#4b5563',
    maxWidth: '120px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  };

  const stepIndicatorStyle = (active, done) => ({
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '24px',
    height: '24px',
    borderRadius: '50%',
    backgroundColor: done ? '#16a34a' : active ? '#2563eb' : '#e5e7eb',
    color: done || active ? '#fff' : '#94a3b8',
    fontSize: '12px',
    fontWeight: '600',
    flexShrink: 0,
  });

  const renderStepBar = () => {
    const steps = [
      { label: 'Upload', key: STEPS.UPLOAD },
      { label: 'Preview', key: STEPS.PREVIEW },
      { label: 'Result', key: STEPS.RESULT },
    ];
    const currentIdx = steps.findIndex((s) => s.key === step);
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 20px', borderBottom: '1px solid #e5e7eb', backgroundColor: '#f8fafc' }}>
        {steps.map((s, i) => (
          <React.Fragment key={s.key}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={stepIndicatorStyle(i === currentIdx, i < currentIdx)}>
                {i < currentIdx ? '✓' : i + 1}
              </span>
              <span style={{ fontSize: '13px', fontWeight: i === currentIdx ? '600' : '400', color: i === currentIdx ? '#1e293b' : '#94a3b8' }}>
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div style={{ flex: 1, height: '1px', backgroundColor: i < currentIdx ? '#16a34a' : '#e5e7eb' }} />
            )}
          </React.Fragment>
        ))}
      </div>
    );
  };

  return (
    <div style={overlayStyle} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={dialogStyle}>
        {/* Header */}
        <div style={headerStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FaTable style={{ color: '#60a5fa', fontSize: '18px' }} />
            <span style={{ color: '#f1f5f9', fontWeight: '600', fontSize: '16px' }}>
              Import Data
            </span>
            {table && (
              <span style={{ color: '#94a3b8', fontSize: '13px' }}>
                — {schema ? `${schema}.` : ''}{table}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '20px', cursor: 'pointer', lineHeight: 1 }}
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        {/* Step bar */}
        {renderStepBar()}

        {/* Body */}
        <div style={bodyStyle}>

          {/* STEP 1: UPLOAD */}
          {step === STEPS.UPLOAD && (
            <div>
              {/* File type */}
              <div style={{ marginBottom: '16px' }}>
                <span style={labelStyle}>File type</span>
                <div style={{ display: 'flex', gap: '20px', marginTop: '6px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13px' }}>
                    <input type="radio" name="fileType" value="csv" checked={fileType === 'csv'} onChange={() => setFileType('csv')} />
                    CSV
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13px' }}>
                    <input type="radio" name="fileType" value="json" checked={fileType === 'json'} onChange={() => setFileType('json')} />
                    JSON
                  </label>
                </div>
              </div>

              {/* CSV options */}
              {fileType === 'csv' && (
                <div style={{ display: 'flex', gap: '20px', marginBottom: '16px', flexWrap: 'wrap' }}>
                  <div>
                    <label style={labelStyle}>Delimiter</label>
                    <select
                      value={delimiter}
                      onChange={(e) => setDelimiter(e.target.value)}
                      style={{ padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: '5px', fontSize: '13px' }}
                    >
                      <option value=",">Comma (,)</option>
                      <option value=";">Semicolon (;)</option>
                      <option value={'\t'}>Tab (\t)</option>
                    </select>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: '6px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13px' }}>
                      <input
                        type="checkbox"
                        checked={hasHeader}
                        onChange={(e) => setHasHeader(e.target.checked)}
                      />
                      First row is header
                    </label>
                  </div>
                </div>
              )}

              {/* Drop zone */}
              <div
                style={dropZoneStyle}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current && fileInputRef.current.click()}
              >
                <FaUpload style={{ fontSize: '28px', color: '#94a3b8', marginBottom: '8px' }} />
                <div style={{ fontSize: '14px', color: '#475569', fontWeight: '500' }}>
                  Drag &amp; drop a file here, or click to browse
                </div>
                <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>
                  Accepted: .csv, .json
                </div>
                {selectedFile && (
                  <div style={{ marginTop: '10px', fontSize: '13px', color: '#2563eb', fontWeight: '500' }}>
                    {selectedFile.name}
                  </div>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.json"
                style={{ display: 'none' }}
                onChange={(e) => handleFileSelect(e.target.files[0])}
              />

              {error && <div style={errorBoxStyle}>{error}</div>}

              <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
                <button style={btnPrimaryStyle} onClick={handleParseFile} disabled={!selectedFile}>
                  <FaUpload />
                  Parse File
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: PREVIEW */}
          {step === STEPS.PREVIEW && (
            <div>
              <div style={{ display: 'flex', gap: '16px', marginBottom: '14px', flexWrap: 'wrap' }}>
                <div style={{ backgroundColor: '#f1f5f9', borderRadius: '6px', padding: '8px 14px', fontSize: '13px' }}>
                  <strong>{parsedRows.length}</strong> rows detected
                </div>
                <div style={{ backgroundColor: '#f1f5f9', borderRadius: '6px', padding: '8px 14px', fontSize: '13px' }}>
                  <strong>{columns.length}</strong> columns
                </div>
              </div>

              <label style={labelStyle}>Preview (first 5 rows)</label>
              <div style={{ overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: '5px' }}>
                <table style={tableStyle}>
                  <thead>
                    <tr>
                      {columns.map((col) => (
                        <th key={col} style={thStyle}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, ri) => (
                      <tr key={ri} style={{ backgroundColor: ri % 2 === 0 ? '#fff' : '#f9fafb' }}>
                        {columns.map((col) => (
                          <td key={col} style={tdStyle} title={String(row[col] ?? '')}>
                            {String(row[col] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Columns list */}
              <div style={{ marginTop: '12px', marginBottom: '14px' }}>
                <label style={labelStyle}>Detected columns</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                  {columns.map((col) => (
                    <span key={col} style={{ backgroundColor: '#e0e7ff', color: '#3730a3', padding: '2px 8px', borderRadius: '10px', fontSize: '12px' }}>
                      {col}
                    </span>
                  ))}
                </div>
              </div>

              {/* Truncate option */}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px' }}>
                  <input
                    type="checkbox"
                    checked={truncateFirst}
                    onChange={(e) => setTruncateFirst(e.target.checked)}
                  />
                  <span>
                    <strong>TRUNCATE</strong> table before import
                    <span style={{ color: '#ef4444', marginLeft: '4px', fontSize: '12px' }}>(destructive)</span>
                  </span>
                </label>
              </div>

              {error && <div style={errorBoxStyle}>{error}</div>}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
                <button style={btnSecondaryStyle} onClick={() => { setStep(STEPS.UPLOAD); setError(''); }}>
                  Back
                </button>
                <button
                  style={importing ? { ...btnSuccessStyle, opacity: 0.7, cursor: 'not-allowed' } : btnSuccessStyle}
                  onClick={handleImport}
                  disabled={importing}
                >
                  {importing ? (
                    <>
                      <span style={spinnerStyle} />
                      Importing...
                    </>
                  ) : (
                    <>
                      <FaUpload />
                      Import {parsedRows.length} rows
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: RESULT */}
          {step === STEPS.RESULT && (
            <div style={{ textAlign: 'center', padding: '30px 20px' }}>
              <div style={{ fontSize: '48px', marginBottom: '16px' }}>✅</div>
              <div style={{ fontSize: '18px', fontWeight: '600', color: '#16a34a', marginBottom: '8px' }}>
                Import Successful
              </div>
              {result && result.insertedCount !== undefined && (
                <div style={{ fontSize: '15px', color: '#475569', marginBottom: '20px' }}>
                  <strong>{result.insertedCount}</strong> rows imported successfully into{' '}
                  <strong>{schema ? `${schema}.` : ''}{table}</strong>.
                </div>
              )}
              <button style={btnSecondaryStyle} onClick={onClose}>
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImportDataModal;
