import React, { useState } from 'react';
import { FaDownload, FaUpload, FaDatabase } from 'react-icons/fa';
import axios from 'axios';

const BackupRestoreModal = ({ sessionId, database, schema, onClose }) => {
  const [activeTab, setActiveTab] = useState('backup');

  // Backup state
  const [backupFormat, setBackupFormat] = useState('plain');
  const [schemaOnly, setSchemaOnly] = useState(false);
  const [includeData, setIncludeData] = useState(true);
  const [schemaFilter, setSchemaFilter] = useState('');
  const [tableFilter, setTableFilter] = useState('');
  const [backupSql, setBackupSql] = useState('');
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupError, setBackupError] = useState('');

  // Restore state
  const [restoreFile, setRestoreFile] = useState(null);
  const [restoreSqlText, setRestoreSqlText] = useState('');
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [restoreResult, setRestoreResult] = useState(null);

  const handleGenerateBackup = async () => {
    setBackupLoading(true);
    setBackupError('');
    setBackupSql('');
    try {
      const payload = {
        sessionId,
        database,
        schema: schemaFilter || schema,
        table: tableFilter || undefined,
        format: backupFormat,
        schemaOnly,
        includeData,
      };
      const res = await axios.post('/api/backup', payload);
      setBackupSql(res.data.sql || '');
    } catch (err) {
      setBackupError(
        err.response?.data?.error || err.message || 'Backup failed'
      );
    } finally {
      setBackupLoading(false);
    }
  };

  const handleDownloadSql = () => {
    const blob = new Blob([backupSql], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${database || 'backup'}_${Date.now()}.sql`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setRestoreFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setRestoreSqlText(ev.target.result);
    };
    reader.readAsText(file);
  };

  const handleExecuteRestore = async () => {
    const sql = restoreSqlText.trim();
    if (!sql) {
      setRestoreError('No SQL to execute. Upload a file or paste SQL.');
      return;
    }
    setRestoreLoading(true);
    setRestoreError('');
    setRestoreResult(null);
    try {
      const res = await axios.post('/api/restore', {
        sql,
        database,
        sessionId,
      });
      setRestoreResult(res.data);
    } catch (err) {
      setRestoreError(
        err.response?.data?.error || err.message || 'Restore failed'
      );
    } finally {
      setRestoreLoading(false);
    }
  };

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
    width: '650px',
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

  const tabBarStyle = {
    display: 'flex',
    borderBottom: '1px solid #e5e7eb',
    backgroundColor: '#f8fafc',
  };

  const tabStyle = (active) => ({
    padding: '10px 24px',
    cursor: 'pointer',
    fontWeight: active ? '600' : '400',
    color: active ? '#2563eb' : '#64748b',
    borderBottom: active ? '2px solid #2563eb' : '2px solid transparent',
    backgroundColor: 'transparent',
    border: 'none',
    fontSize: '14px',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
  });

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

  const inputStyle = {
    width: '100%',
    padding: '7px 10px',
    border: '1px solid #d1d5db',
    borderRadius: '5px',
    fontSize: '13px',
    boxSizing: 'border-box',
    outline: 'none',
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

  const errorBoxStyle = {
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: '5px',
    padding: '10px 14px',
    color: '#dc2626',
    fontSize: '13px',
    marginTop: '12px',
  };

  const successBoxStyle = {
    backgroundColor: '#f0fdf4',
    border: '1px solid #bbf7d0',
    borderRadius: '5px',
    padding: '10px 14px',
    color: '#16a34a',
    fontSize: '13px',
    marginTop: '12px',
  };

  const spinnerStyle = {
    display: 'inline-block',
    width: '16px',
    height: '16px',
    border: '2px solid #e5e7eb',
    borderTop: '2px solid #2563eb',
    borderRadius: '50%',
    animation: 'spin 0.7s linear infinite',
  };

  return (
    <div style={overlayStyle} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={dialogStyle}>
        {/* Header */}
        <div style={headerStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FaDatabase style={{ color: '#60a5fa', fontSize: '18px' }} />
            <span style={{ color: '#f1f5f9', fontWeight: '600', fontSize: '16px' }}>
              Backup &amp; Restore
            </span>
            {database && (
              <span style={{ color: '#94a3b8', fontSize: '13px' }}>— {database}</span>
            )}
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#94a3b8',
              fontSize: '20px',
              cursor: 'pointer',
              lineHeight: 1,
            }}
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        {/* Tab bar */}
        <div style={tabBarStyle}>
          <button style={tabStyle(activeTab === 'backup')} onClick={() => setActiveTab('backup')}>
            <FaDownload />
            Backup
          </button>
          <button style={tabStyle(activeTab === 'restore')} onClick={() => setActiveTab('restore')}>
            <FaUpload />
            Restore
          </button>
        </div>

        {/* Body */}
        <div style={bodyStyle}>
          {activeTab === 'backup' && (
            <div>
              {/* Format */}
              <div style={{ marginBottom: '16px' }}>
                <span style={labelStyle}>Format</span>
                <div style={{ display: 'flex', gap: '20px', marginTop: '6px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13px' }}>
                    <input
                      type="radio"
                      name="backupFormat"
                      value="plain"
                      checked={backupFormat === 'plain'}
                      onChange={() => setBackupFormat('plain')}
                    />
                    Plain SQL
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13px' }}>
                    <input
                      type="radio"
                      name="backupFormat"
                      value="custom"
                      checked={backupFormat === 'custom'}
                      onChange={() => setBackupFormat('custom')}
                    />
                    Custom (pg_dump)
                  </label>
                </div>
              </div>

              {/* Options */}
              <div style={{ display: 'flex', gap: '24px', marginBottom: '16px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13px' }}>
                  <input
                    type="checkbox"
                    checked={schemaOnly}
                    onChange={(e) => {
                      setSchemaOnly(e.target.checked);
                      if (e.target.checked) setIncludeData(false);
                    }}
                  />
                  Schema only
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13px' }}>
                  <input
                    type="checkbox"
                    checked={includeData}
                    onChange={(e) => {
                      setIncludeData(e.target.checked);
                      if (e.target.checked) setSchemaOnly(false);
                    }}
                  />
                  Include data
                </label>
              </div>

              {/* Filters */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '18px' }}>
                <div>
                  <label style={labelStyle}>Schema filter (optional)</label>
                  <input
                    style={inputStyle}
                    type="text"
                    placeholder={schema || 'public'}
                    value={schemaFilter}
                    onChange={(e) => setSchemaFilter(e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Table filter (optional)</label>
                  <input
                    style={inputStyle}
                    type="text"
                    placeholder="e.g. users"
                    value={tableFilter}
                    onChange={(e) => setTableFilter(e.target.value)}
                  />
                </div>
              </div>

              {/* Generate button */}
              <div style={{ marginBottom: '14px' }}>
                <button
                  style={backupLoading ? { ...btnPrimaryStyle, opacity: 0.7, cursor: 'not-allowed' } : btnPrimaryStyle}
                  onClick={handleGenerateBackup}
                  disabled={backupLoading}
                >
                  {backupLoading ? (
                    <>
                      <span style={spinnerStyle} />
                      Generating...
                    </>
                  ) : (
                    <>
                      <FaDownload />
                      Generate Backup
                    </>
                  )}
                </button>
              </div>

              {/* Error */}
              {backupError && <div style={errorBoxStyle}>{backupError}</div>}

              {/* SQL output */}
              {backupSql && (
                <div style={{ marginTop: '14px' }}>
                  <label style={labelStyle}>Generated SQL</label>
                  <textarea
                    readOnly
                    value={backupSql}
                    style={{
                      width: '100%',
                      height: '300px',
                      fontFamily: 'monospace',
                      fontSize: '12px',
                      padding: '10px',
                      border: '1px solid #d1d5db',
                      borderRadius: '5px',
                      backgroundColor: '#f8fafc',
                      resize: 'vertical',
                      boxSizing: 'border-box',
                    }}
                  />
                  <div style={{ marginTop: '10px' }}>
                    <button style={btnSecondaryStyle} onClick={handleDownloadSql}>
                      <FaDownload />
                      Download SQL
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'restore' && (
            <div>
              {/* File upload */}
              <div style={{ marginBottom: '16px' }}>
                <label style={labelStyle}>Upload SQL file (.sql, .txt)</label>
                <input
                  type="file"
                  accept=".sql,.txt"
                  onChange={handleFileChange}
                  style={{
                    display: 'block',
                    marginTop: '4px',
                    fontSize: '13px',
                  }}
                />
                {restoreFile && (
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                    Selected: {restoreFile.name}
                  </div>
                )}
              </div>

              {/* Or paste SQL */}
              <div style={{ marginBottom: '16px' }}>
                <label style={labelStyle}>Or paste SQL manually</label>
                <textarea
                  value={restoreSqlText}
                  onChange={(e) => setRestoreSqlText(e.target.value)}
                  placeholder="Paste your SQL here..."
                  style={{
                    width: '100%',
                    height: '220px',
                    fontFamily: 'monospace',
                    fontSize: '12px',
                    padding: '10px',
                    border: '1px solid #d1d5db',
                    borderRadius: '5px',
                    resize: 'vertical',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Execute button */}
              <div style={{ marginBottom: '14px' }}>
                <button
                  style={restoreLoading ? { ...btnPrimaryStyle, backgroundColor: '#16a34a', opacity: 0.7, cursor: 'not-allowed' } : { ...btnPrimaryStyle, backgroundColor: '#16a34a' }}
                  onClick={handleExecuteRestore}
                  disabled={restoreLoading}
                >
                  {restoreLoading ? (
                    <>
                      <span style={spinnerStyle} />
                      Restoring...
                    </>
                  ) : (
                    <>
                      <FaUpload />
                      Execute Restore
                    </>
                  )}
                </button>
              </div>

              {/* Error */}
              {restoreError && <div style={errorBoxStyle}>{restoreError}</div>}

              {/* Result */}
              {restoreResult && (
                <div style={successBoxStyle}>
                  Restore completed.{' '}
                  {restoreResult.executedCount !== undefined && (
                    <strong>{restoreResult.executedCount} statement(s) executed.</strong>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '12px 20px', borderTop: '1px solid #e5e7eb', display: 'flex', justifyContent: 'flex-end' }}>
          <button style={btnSecondaryStyle} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default BackupRestoreModal;
