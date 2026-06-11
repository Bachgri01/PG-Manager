import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Split from 'react-split';
import Sidebar from './components/Sidebar';
import QueryPanel from './components/QueryPanel';
import SchemaModal from './components/SchemaModal';
import TableActionModal from './components/TableActionModal';
import Dashboard from './components/Dashboard';
import ERDPanel from './components/ERDPanel';
import ToastProvider, { useToast } from './components/Toast';
import Breadcrumb from './components/Breadcrumb';
import RolesPanel from './components/RolesPanel';
import BackupRestoreModal from './components/BackupRestoreModal';
import ImportDataModal from './components/ImportDataModal';
import CreateTableWizard from './components/CreateTableWizard';
import AlterTableModal from './components/AlterTableModal';
import 'react-data-grid/lib/styles.css';

function App() {
  const [sessionId, setSessionId] = useState(null);
  const [connectionParams, setConnectionParams] = useState({
    user: 'postgres',
    host: 'localhost',
    database: '',
    password: '',
    port: 5432,
    ssl: false,
    sslmode: 'require',
  });

  // Saved connections
  const [savedConnections, setSavedConnections] = useState(() => {
    try { return JSON.parse(localStorage.getItem('pgSavedConnections') || '[]'); }
    catch { return []; }
  });

  const [databases, setDatabases] = useState([]);
  const [activeDatabase, setActiveDatabase] = useState('postgres');
  const [schemas, setSchemas] = useState([]);
  const [activeSchema, setActiveSchema] = useState('public');
  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [completionItems, setCompletionItems] = useState(null);

  // pendingQuery: set by handleMenuAction, consumed by QueryPanel via initialQuery prop
  // Shape: { sql: string, ts: number } — ts ensures repeated identical SQL still triggers the effect
  const [pendingQuery, setPendingQuery] = useState(null);

  // Connection-level error (shown on login screen only)
  const [connectError, setConnectError] = useState(null);

  // Modals & UI state
  const [schemaModal, setSchemaModal] = useState(null);
  const [tableModal, setTableModal] = useState(null);
  const [showDashboard, setShowDashboard] = useState(false);
  const [showERD, setShowERD] = useState(false);
  const [showRoles, setShowRoles] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const [importModal, setImportModal] = useState(null);      // { schema, table }
  const [createTableModal, setCreateTableModal] = useState(null); // { schema }
  const [alterTableModal, setAlterTableModal] = useState(null);   // { schema, table, columns }
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('pgDarkMode') === 'true');

  // Apply dark mode class to root
  React.useEffect(() => {
    document.body.classList.toggle('dark-mode', darkMode);
    localStorage.setItem('pgDarkMode', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const interceptor = axios.interceptors.response.use(
      response => response,
      error => {
        if (error.response && error.response.status === 401) {
          setSessionId(null);
          setConnectError('Session expired. Please reconnect.');
        }
        return Promise.reject(error);
      }
    );
    return () => axios.interceptors.response.eject(interceptor);
  }, []);

  const saveConnection = () => {
    const name = window.prompt('Connection name:', `${connectionParams.user}@${connectionParams.host}/${connectionParams.database}`);
    if (!name) return;
    const conn = { ...connectionParams, name, id: Date.now() };
    const updated = [conn, ...savedConnections.filter(c => c.name !== name)].slice(0, 20);
    setSavedConnections(updated);
    localStorage.setItem('pgSavedConnections', JSON.stringify(updated));
  };

  const deleteSavedConnection = (id) => {
    const updated = savedConnections.filter(c => c.id !== id);
    setSavedConnections(updated);
    localStorage.setItem('pgSavedConnections', JSON.stringify(updated));
  };

  const handleConnect = async (e) => {
    e.preventDefault();
    setConnectError(null);
    try {
      const res = await axios.post('/api/connect', connectionParams);
      if (res.data.success) {
        const sid = res.data.sessionId;
        const db = res.data.database;
        setSessionId(sid);
        setActiveDatabase(db);
        setConnectionParams(p => ({ ...p, database: db }));
        loadDatabases(sid);
        loadSchemas(sid);
        loadCompletionItems(sid);
      }
    } catch (err) {
      setConnectError('Connection failed: ' + (err.response?.data?.error || err.message));
    }
  };

  const loadDatabases = async (sid) => {
    try {
      const res = await axios.get('/api/databases', { params: { sessionId: sid || sessionId } });
      setDatabases(res.data);
    } catch (err) { console.error(err); }
  };

  const handleSwitchDatabase = async (dbName) => {
    if (dbName === activeDatabase) return;
    try {
      await axios.post('/api/database/switch', { sessionId, database: dbName });
      setActiveDatabase(dbName);
      setConnectionParams(p => ({ ...p, database: dbName }));
      setSchemas([]);
      setTables([]);
      setSelectedTable(null);
      setActiveSchema('public');
      loadSchemas(sessionId);
      loadCompletionItems(sessionId);
    } catch (err) {
      console.error('Erreur de switch : ' + (err.response?.data?.error || err.message));
    }
  };

  const loadSchemas = async (sid) => {
    try {
      const res = await axios.get('/api/schemas', { params: { sessionId: sid || sessionId } });
      setSchemas(res.data);
    } catch (err) { console.error(err); }
  };

  const loadTables = async (schema) => {
    setActiveSchema(schema);
    try {
      const res = await axios.get('/api/tables', { params: { sessionId, schema } });
      setTables(res.data);
    } catch (err) { console.error(err); }
  };

  const loadColumns = async (table) => {
    try {
      const res = await axios.get('/api/columns', { params: { sessionId, schema: activeSchema, table } });
      return res.data;
    } catch (err) { console.error(err); return []; }
  };

  const loadViews = async (schema) => {
    try {
      const res = await axios.get('/api/views', { params: { sessionId, schema } });
      return res.data;
    } catch (err) { console.error(err); return []; }
  };

  const loadFunctions = async (schema) => {
    try {
      const res = await axios.get('/api/functions', { params: { sessionId, schema } });
      return res.data;
    } catch (err) { console.error(err); return []; }
  };

  const loadSequences = async (schema) => {
    try {
      const res = await axios.get('/api/sequences', { params: { sessionId, schema } });
      return res.data;
    } catch (err) { console.error(err); return []; }
  };

  const loadIndexes = async (schema, table) => {
    try {
      const res = await axios.get('/api/indexes', { params: { sessionId, schema, table } });
      return res.data;
    } catch (err) { console.error(err); return []; }
  };

  const loadTriggers = async (schema, table) => {
    try {
      const res = await axios.get('/api/triggers', { params: { sessionId, schema, table } });
      return res.data;
    } catch (err) { console.error(err); return []; }
  };

  const loadConstraints = async (schema, table) => {
    try {
      const res = await axios.get('/api/constraints', { params: { sessionId, schema, table } });
      return res.data;
    } catch (err) { console.error(err); return []; }
  };

  const loadMatViews = async (schema) => {
    try {
      const res = await axios.get('/api/matviews', { params: { sessionId, schema } });
      return res.data;
    } catch (err) { console.error(err); return []; }
  };

  const loadExtensions = async () => {
    try {
      const res = await axios.get('/api/extensions', { params: { sessionId } });
      return res.data;
    } catch (err) { console.error(err); return []; }
  };

  const loadTablespaces = async () => {
    try {
      const res = await axios.get('/api/tablespaces', { params: { sessionId } });
      return res.data;
    } catch (err) { console.error(err); return []; }
  };

  const loadCompletionItems = async (sid) => {
    try {
      const res = await axios.get('/api/completion', { params: { sessionId: sid || sessionId } });
      setCompletionItems(res.data);
    } catch (err) { console.error(err); }
  };

  const getObjectDDL = async (type, schema, name) => {
    try {
      const res = await axios.get('/api/ddl', { params: { sessionId, type, schema, name } });
      return res.data.ddl;
    } catch (err) { console.error(err); return ''; }
  };

  const handleSchemaAction = async ({ name, cascade }) => {
    try {
      if (schemaModal.mode === 'create') {
        await axios.post('/api/schema/create', { sessionId, name });
      } else {
        await axios.post('/api/schema/drop', { sessionId, name, cascade });
      }
      setSchemaModal(null);
      loadSchemas(sessionId);
    } catch (err) {
      console.error('Schema action failed: ' + (err.response?.data?.error || err.message));
      setSchemaModal(null);
    }
  };

  const handleTableAction = async ({ schema, table, cascade }) => {
    try {
      if (tableModal.mode === 'drop') {
        await axios.post('/api/table/drop', { sessionId, schema, table, cascade });
        loadTables(schema);
      } else {
        await axios.post('/api/table/truncate', { sessionId, schema, table });
      }
      setTableModal(null);
    } catch (err) {
      console.error('Table action failed: ' + (err.response?.data?.error || err.message));
      setTableModal(null);
    }
  };

  const handleMenuAction = async (action, data) => {
    let sql = '';

    if (action === 'count_rows') {
      sql = `SELECT count(*) FROM ${activeSchema}.${data}`;
    } else if (action === 'query_tool') {
      sql = `SELECT * FROM ${activeSchema}.${data} LIMIT 100`;
    } else if (action === 'create_select_all') {
      sql = `SELECT * FROM ${activeSchema}.${data} ORDER BY 1 ASC`;
    } else if (action === 'view_ddl') {
      const ddl = await getObjectDDL(data.type, activeSchema, data.name);
      setPendingQuery({ sql: ddl, ts: Date.now() });
      return;
    } else if (action === 'drop_table') {
      setTableModal({ mode: 'drop', schema: activeSchema, table: data });
      return;
    } else if (action === 'truncate_table') {
      setTableModal({ mode: 'truncate', schema: activeSchema, table: data });
      return;
    } else if (action === 'create_schema') {
      setSchemaModal({ mode: 'create' });
      return;
    } else if (action === 'drop_schema') {
      setSchemaModal({ mode: 'drop', schemaName: data });
      return;
    } else if (action === 'create_table') {
      setCreateTableModal({ schema: activeSchema });
      return;
    } else if (action === 'alter_table') {
      const cols = await loadColumns(data);
      setAlterTableModal({ schema: activeSchema, table: data, columns: cols });
      return;
    } else if (action === 'import_data') {
      setImportModal({ schema: activeSchema, table: data });
      return;
    } else if (action === 'refresh_matview') {
      try {
        await axios.post('/api/matview/refresh', { sessionId, schema: activeSchema, name: data });
      } catch (err) { console.error(err); }
      return;
    }

    if (sql) {
      // Stamp with timestamp so repeated identical SQL still triggers the effect in QueryPanel
      setPendingQuery({ sql, ts: Date.now() });
    }
  };

  if (!sessionId) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#1e3a5f' }}>
        <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', width: '100%', maxWidth: 780, padding: '0 20px' }}>

          {/* Saved Connections */}
          {savedConnections.length > 0 && (
            <div style={{ background: 'white', borderRadius: 6, boxShadow: '0 4px 16px rgba(0,0,0,.2)', width: 260, padding: '16px', flexShrink: 0 }}>
              <h4 style={{ margin: '0 0 12px', fontSize: 12, color: '#555', textTransform: 'uppercase', letterSpacing: 1 }}>Saved Connections</h4>
              {savedConnections.map(conn => (
                <div key={conn.id}
                  style={{ display: 'flex', alignItems: 'center', padding: '6px 8px', borderRadius: 4, cursor: 'pointer', gap: 8, marginBottom: 4 }}
                  onMouseEnter={e => e.currentTarget.style.background = '#f0f6ff'}
                  onMouseLeave={e => e.currentTarget.style.background = ''}
                >
                  <div style={{ flex: 1 }} onClick={() => setConnectionParams({ ...conn })}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#333' }}>{conn.name}</div>
                    <div style={{ fontSize: 10, color: '#888' }}>{conn.user}@{conn.host}:{conn.port}/{conn.database}</div>
                  </div>
                  <button onClick={() => deleteSavedConnection(conn.id)}
                    style={{ background: 'none', border: 'none', color: '#ccc', cursor: 'pointer', fontSize: 14, padding: 0 }}
                    title="Delete">✕</button>
                </div>
              ))}
            </div>
          )}

          {/* Connect Form */}
          <div style={{ background: 'white', padding: '24px', borderRadius: 6, boxShadow: '0 4px 16px rgba(0,0,0,.2)', flex: 1 }}>
            <h2 style={{ marginTop: 0, color: '#1e3a5f', fontSize: 16 }}>🔌 Connect to PostgreSQL</h2>
            {connectError && <div style={{ color: 'red', fontSize: '12px', marginBottom: '1rem', padding: '8px', background: '#fff5f5', borderRadius: 4 }}>{connectError}</div>}
            <form onSubmit={handleConnect} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#555', display: 'block', marginBottom: 3 }}>Host</label>
                  <input style={{ padding: '6px 8px', fontSize: 12, border: '1px solid #ccc', borderRadius: 4, width: '100%', boxSizing: 'border-box' }} value={connectionParams.host} onChange={e => setConnectionParams({ ...connectionParams, host: e.target.value })} />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#555', display: 'block', marginBottom: 3 }}>Port</label>
                  <input style={{ padding: '6px 8px', fontSize: 12, border: '1px solid #ccc', borderRadius: 4, width: '100%', boxSizing: 'border-box' }} value={connectionParams.port} onChange={e => setConnectionParams({ ...connectionParams, port: e.target.value })} />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#555', display: 'block', marginBottom: 3 }}>User</label>
                  <input style={{ padding: '6px 8px', fontSize: 12, border: '1px solid #ccc', borderRadius: 4, width: '100%', boxSizing: 'border-box' }} value={connectionParams.user} onChange={e => setConnectionParams({ ...connectionParams, user: e.target.value })} />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#555', display: 'block', marginBottom: 3 }}>
                    Database <span style={{ fontWeight: 'normal', color: '#aaa' }}>(optionnel)</span>
                  </label>
                  <input
                    placeholder="Laisser vide = toutes les bases"
                    style={{ padding: '6px 8px', fontSize: 12, border: '1px solid #ccc', borderRadius: 4, width: '100%', boxSizing: 'border-box' }}
                    value={connectionParams.database}
                    onChange={e => setConnectionParams({ ...connectionParams, database: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#555', display: 'block', marginBottom: 3 }}>Password</label>
                <input style={{ padding: '6px 8px', fontSize: 12, border: '1px solid #ccc', borderRadius: 4, width: '100%', boxSizing: 'border-box' }} type="password" value={connectionParams.password} onChange={e => setConnectionParams({ ...connectionParams, password: e.target.value })} />
              </div>
              {/* SSL Options */}
              <div style={{ padding: '8px 10px', background: '#f9f9f9', borderRadius: 4, border: '1px solid #eee' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 11 }}>
                  <input type="checkbox" checked={connectionParams.ssl} onChange={e => setConnectionParams({ ...connectionParams, ssl: e.target.checked })} />
                  <span style={{ fontWeight: 'bold', color: '#555' }}>SSL Connection</span>
                </label>
                {connectionParams.ssl && (
                  <div style={{ marginTop: 6 }}>
                    <label style={{ fontSize: '11px', color: '#555', display: 'block', marginBottom: 3 }}>SSL Mode</label>
                    <select
                      value={connectionParams.sslmode}
                      onChange={e => setConnectionParams({ ...connectionParams, sslmode: e.target.value })}
                      style={{ padding: '4px 6px', fontSize: 11, border: '1px solid #ccc', borderRadius: 3, width: '100%' }}
                    >
                      <option value="require">require (accept invalid certs)</option>
                      <option value="verify-ca">verify-ca</option>
                      <option value="verify-full">verify-full</option>
                    </select>
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="submit" style={{ flex: 1, padding: '8px', background: '#0066cc', color: 'white', border: 'none', borderRadius: '4px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                  Connect
                </button>
                <button type="button" onClick={saveConnection} style={{ padding: '8px 14px', background: '#f5f5f5', border: '1px solid #ccc', borderRadius: '4px', fontSize: 12, cursor: 'pointer' }} title="Save this connection">
                  💾 Save
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ToastProvider>
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header style={{ height: '30px', background: '#1e3a5f', color: 'white', display: 'flex', alignItems: 'center', padding: '0 10px', fontSize: '13px', gap: 10 }}>
        <strong>pgAdmin Clone</strong>
        <Breadcrumb
          server={connectionParams.host}
          database={activeDatabase}
          schema={activeSchema}
          table={selectedTable}
          onSelectDatabase={() => setActiveSchema('public')}
          onSelectSchema={(s) => loadTables(s)}
          onSelectTable={(t) => setSelectedTable(t)}
        />
        <div style={{ flex: 1 }}></div>
        <button onClick={() => setShowDashboard(true)} style={{ background: 'rgba(255,255,255,.15)', border: 'none', color: 'white', cursor: 'pointer', padding: '3px 10px', borderRadius: 4, fontSize: 11 }}>
          📊 Dashboard
        </button>
        {tables.length > 0 && (
          <button onClick={() => setShowERD(true)} style={{ background: 'rgba(255,255,255,.15)', border: 'none', color: 'white', cursor: 'pointer', padding: '3px 10px', borderRadius: 4, fontSize: 11 }}>
            ◈ ERD
          </button>
        )}
        <button onClick={() => setShowRoles(true)} style={{ background: 'rgba(255,255,255,.15)', border: 'none', color: 'white', cursor: 'pointer', padding: '3px 10px', borderRadius: 4, fontSize: 11 }}>
          👥 Roles
        </button>
        <button onClick={() => setShowBackup(true)} style={{ background: 'rgba(255,255,255,.15)', border: 'none', color: 'white', cursor: 'pointer', padding: '3px 10px', borderRadius: 4, fontSize: 11 }}>
          💾 Backup
        </button>
        <button onClick={() => setDarkMode(d => !d)} style={{ background: 'rgba(255,255,255,.15)', border: 'none', color: 'white', cursor: 'pointer', padding: '3px 10px', borderRadius: 4, fontSize: 11 }} title="Toggle dark mode">
          {darkMode ? '☀ Light' : '🌙 Dark'}
        </button>
        <button onClick={() => setSessionId(null)} style={{ background: 'transparent', border: 'none', color: '#ccc', cursor: 'pointer', fontSize: 11 }}>⏏ Disconnect</button>
      </header>
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <Split className="split" sizes={[20, 80]} minSize={150} gutterSize={5} snapOffset={10} style={{ height: '100%' }}>
          <Sidebar
            databases={databases}
            activeDatabase={activeDatabase}
            onSwitchDatabase={handleSwitchDatabase}
            schemas={schemas}
            tables={tables}
            loadTables={loadTables}
            loadSchemas={loadSchemas}
            loadViews={loadViews}
            loadFunctions={loadFunctions}
            loadSequences={loadSequences}
            loadMatViews={loadMatViews}
            loadExtensions={loadExtensions}
            loadTablespaces={loadTablespaces}
            loadColumns={loadColumns}
            loadIndexes={loadIndexes}
            loadTriggers={loadTriggers}
            loadConstraints={loadConstraints}
            activeSchema={activeSchema}
            selectedTable={selectedTable}
            onSelectTable={(t) => setSelectedTable(t)}
            onMenuAction={handleMenuAction}
            connectionInfo={{ user: connectionParams.user, server: connectionParams.host, database: activeDatabase }}
          />
          <QueryPanel
            sessionId={sessionId}
            connectionInfo={{ user: connectionParams.user, server: connectionParams.host, database: activeDatabase }}
            completionItems={completionItems}
            activeSchema={activeSchema}
            initialQuery={pendingQuery}
          />
        </Split>
      </div>

      {/* Dashboard */}
      {showDashboard && (
        <Dashboard sessionId={sessionId} onClose={() => setShowDashboard(false)} />
      )}

      {/* ERD */}
      {showERD && (
        <ERDPanel
          sessionId={sessionId}
          schema={activeSchema}
          tables={tables}
          loadColumns={loadColumns}
          onClose={() => setShowERD(false)}
        />
      )}

      {/* Modals */}
      {schemaModal && (
        <SchemaModal
          mode={schemaModal.mode}
          schemaName={schemaModal.schemaName}
          onConfirm={handleSchemaAction}
          onClose={() => setSchemaModal(null)}
        />
      )}
      {tableModal && (
        <TableActionModal
          mode={tableModal.mode}
          schema={tableModal.schema}
          table={tableModal.table}
          onConfirm={handleTableAction}
          onClose={() => setTableModal(null)}
        />
      )}

      {/* Roles Panel */}
      {showRoles && (
        <RolesPanel sessionId={sessionId} onClose={() => setShowRoles(false)} />
      )}

      {/* Backup / Restore */}
      {showBackup && (
        <BackupRestoreModal
          sessionId={sessionId}
          database={activeDatabase}
          schema={activeSchema}
          onClose={() => setShowBackup(false)}
        />
      )}

      {/* Import Data */}
      {importModal && (
        <ImportDataModal
          sessionId={sessionId}
          schema={importModal.schema}
          table={importModal.table}
          onClose={() => setImportModal(null)}
          onSuccess={() => { setImportModal(null); loadTables(activeSchema); }}
        />
      )}

      {/* Create Table Wizard */}
      {createTableModal && (
        <CreateTableWizard
          schema={createTableModal.schema}
          onClose={() => setCreateTableModal(null)}
          onConfirm={async ({ name, columns, constraints }) => {
            const cols = columns.map(c => {
              let def = `"${c.name}" ${c.type}${c.length ? `(${c.length})` : ''}`;
              if (c.notNull) def += ' NOT NULL';
              if (c.default) def += ` DEFAULT ${c.default}`;
              if (c.primaryKey) def += ' PRIMARY KEY';
              return def;
            }).join(',\n  ');
            const sql = `CREATE TABLE "${createTableModal.schema}"."${name}" (\n  ${cols}\n);`;
            try {
              await axios.post('/api/query', { sessionId, query: sql });
              setCreateTableModal(null);
              loadTables(createTableModal.schema);
            } catch (err) { alert(err.response?.data?.error || err.message); }
          }}
        />
      )}

      {/* Alter Table */}
      {alterTableModal && (
        <AlterTableModal
          schema={alterTableModal.schema}
          table={alterTableModal.table}
          columns={alterTableModal.columns}
          onClose={() => setAlterTableModal(null)}
          onExecute={async (sql) => {
            try {
              await axios.post('/api/query', { sessionId, query: sql });
              setAlterTableModal(null);
              loadTables(activeSchema);
            } catch (err) { alert(err.response?.data?.error || err.message); }
          }}
        />
      )}
    </div>
    </ToastProvider>
  );
}

export default App;
