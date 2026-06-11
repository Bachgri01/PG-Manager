import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { FaSync, FaStop, FaDatabase, FaTable, FaLock, FaSort, FaSortUp, FaSortDown } from 'react-icons/fa';
import { VscServerEnvironment } from 'react-icons/vsc';

const STATE_COLORS = {
    active: '#2e8b57',
    idle: '#aaa',
    'idle in transaction': '#e07b39',
    'idle in transaction (aborted)': '#c00',
    fastpath: '#9370db',
};

const Stat = ({ label, value, unit = '', color }) => (
    <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: 6, padding: '10px 14px', minWidth: 120, flex: 1 }}>
        <div style={{ fontSize: 10, color: '#888', marginBottom: 4 }}>{label}</div>
        <div style={{ fontSize: 20, fontWeight: 700, color: color || '#333' }}>{value ?? '—'}<span style={{ fontSize: 11, fontWeight: 400, color: '#888', marginLeft: 3 }}>{unit}</span></div>
    </div>
);

// ── Mini SVG chart for activity history ─────────────────────────────────────
const MiniChart = ({ data, width = 600, height = 80 }) => {
    if (!data || data.length < 2) return null;
    const max = Math.max(1, ...data.map(d => d.activeCount + d.waitingCount + d.idleCount));
    const toX = (i) => (i / (data.length - 1)) * width;
    const toY = (v) => height - (v / max) * (height - 10) - 5;
    const pts = (getter) => data.map((d, i) => `${toX(i)},${toY(getter(d))}`).join(' ');
    return (
        <div style={{ marginBottom: 10 }}>
            <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ display: 'block', background: '#1a1a2e', borderRadius: 4 }}>
                <polyline points={pts(d => d.activeCount)} fill="none" stroke="#2ecc71" strokeWidth="1.5" />
                <polyline points={pts(d => d.waitingCount)} fill="none" stroke="#e74c3c" strokeWidth="1.5" />
                <polyline points={pts(d => d.idleCount)} fill="none" stroke="#3498db" strokeWidth="1" strokeDasharray="3,3" />
            </svg>
            <div style={{ display: 'flex', gap: 16, fontSize: 10, color: '#555', marginTop: 4 }}>
                <span><span style={{ color: '#2ecc71', fontWeight: 700 }}>—</span> Active</span>
                <span><span style={{ color: '#e74c3c', fontWeight: 700 }}>—</span> Waiting</span>
                <span><span style={{ color: '#3498db', fontWeight: 700 }}>- -</span> Idle in transaction</span>
            </div>
        </div>
    );
};

// ── Server info bar ──────────────────────────────────────────────────────────
const ServerInfoBar = ({ info }) => {
    if (!info) return null;
    return (
        <div style={{ background: '#0d1b2e', color: '#c8d8e8', fontSize: 11, padding: '5px 16px', display: 'flex', gap: 20, flexWrap: 'wrap', borderBottom: '1px solid #1e3a5f' }}>
            {info.version && (
                <span><span style={{ color: '#7ec8e3' }}>PG</span> {info.version}</span>
            )}
            {info.connections !== undefined && info.maxConnections !== undefined && (
                <span>
                    <span style={{ color: '#7ec8e3' }}>Connections:</span> {info.connections}/{info.maxConnections}
                </span>
            )}
            {info.uptime && (
                <span><span style={{ color: '#7ec8e3' }}>Uptime:</span> {info.uptime}</span>
            )}
        </div>
    );
};

const Dashboard = ({ sessionId, onClose }) => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [autoRefresh, setAutoRefresh] = useState(true);
    const [activeSection, setActiveSection] = useState('activity');
    const [maintOp, setMaintOp] = useState('VACUUM ANALYZE');
    const [maintResult, setMaintResult] = useState('');

    // Activity history for mini-chart
    const [activityHistory, setActivityHistory] = useState([]);
    const activityHistoryRef = useRef([]);

    // Server info bar
    const [serverInfo, setServerInfo] = useState(null);

    // Slow queries state
    const [slowQueries, setSlowQueries] = useState(null);
    const [sqLoading, setSqLoading] = useState(false);
    const [sqOrderBy, setSqOrderBy] = useState('total_exec_time');
    const [sqLimit] = useState(20);
    const [sqSortCol, setSqSortCol] = useState('total_exec_time');
    const [sqSortDir, setSqSortDir] = useState('desc');
    const [sqInstalling, setSqInstalling] = useState(false);
    const [sqResetMsg, setSqResetMsg] = useState('');

    // ── Load dashboard data ──────────────────────────────────────────────────
    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await axios.get('/api/dashboard', { params: { sessionId } });
            const d = res.data;
            setData(d);

            // Build activity history point
            const act = d?.activity || [];
            const activeCount = act.filter(r => r.state === 'active').length;
            const idleCount = act.filter(r => r.state === 'idle in transaction').length;
            const waitingCount = act.filter(r => r.wait_event && r.state === 'active').length;
            const point = { timestamp: Date.now(), activeCount, idleCount, waitingCount };
            const next = [...activityHistoryRef.current, point].slice(-60);
            activityHistoryRef.current = next;
            setActivityHistory([...next]);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [sessionId]);

    // ── Load server info (version, connections, uptime) ──────────────────────
    const loadServerInfo = useCallback(async () => {
        try {
            const [vRes, cRes, uRes] = await Promise.all([
                axios.post('/api/query', { sessionId, query: 'SELECT version()' }),
                axios.post('/api/query', { sessionId, query: "SELECT count(*) AS cnt FROM pg_stat_activity" }),
                axios.post('/api/query', { sessionId, query: "SELECT date_trunc('second', now() - pg_postmaster_start_time()) AS uptime" }),
            ]);

            let maxConnections = '?';
            try {
                const mcRes = await axios.post('/api/query', { sessionId, query: "SELECT current_setting('max_connections') AS mc" });
                maxConnections = mcRes.data?.rows?.[0]?.mc ?? '?';
            } catch (_) {}

            const rawVersion = vRes.data?.rows?.[0]?.version || '';
            // Extract short version like "15.2"
            const match = rawVersion.match(/PostgreSQL\s+([\d.]+)/i);
            const version = match ? match[1] : rawVersion.split(',')[0];

            const connections = cRes.data?.rows?.[0]?.cnt ?? '?';
            const uptime = uRes.data?.rows?.[0]?.uptime ?? '?';

            setServerInfo({ version, connections, maxConnections, uptime });
        } catch (err) {
            console.error('serverInfo error', err);
        }
    }, [sessionId]);

    // ── Load slow queries ────────────────────────────────────────────────────
    const loadSlowQueries = useCallback(async (orderBy = sqOrderBy) => {
        setSqLoading(true);
        setSqResetMsg('');
        try {
            const res = await axios.get('/api/stat-statements', {
                params: { sessionId, limit: sqLimit, orderBy },
            });
            setSlowQueries(res.data);
        } catch (err) {
            console.error(err);
            setSlowQueries(null);
        } finally {
            setSqLoading(false);
        }
    }, [sessionId, sqLimit, sqOrderBy]);

    useEffect(() => {
        load();
        loadServerInfo();
    }, [load, loadServerInfo]);

    useEffect(() => {
        if (!autoRefresh) return;
        const id = setInterval(load, 5000);
        return () => clearInterval(id);
    }, [autoRefresh, load]);

    // Load slow queries when tab becomes active
    useEffect(() => {
        if (activeSection === 'slowqueries') {
            loadSlowQueries(sqOrderBy);
        }
    }, [activeSection]); // eslint-disable-line react-hooks/exhaustive-deps

    const terminatePid = async (pid) => {
        if (!window.confirm(`Terminate process ${pid}?`)) return;
        try {
            await axios.post('/api/terminate', { sessionId, pid });
            await load();
        } catch (err) { console.error(err); }
    };

    const runMaintenance = async (schema, table) => {
        setMaintResult('Running…');
        try {
            const res = await axios.post('/api/maintenance', { sessionId, operation: maintOp, schema, table });
            setMaintResult(`✅ ${res.data.message}`);
            await load();
        } catch (err) {
            setMaintResult(`❌ ${err.response?.data?.error || err.message}`);
        }
    };

    // ── Slow query helpers ───────────────────────────────────────────────────
    const installExtension = async () => {
        setSqInstalling(true);
        try {
            await axios.post('/api/query', {
                sessionId,
                query: 'CREATE EXTENSION IF NOT EXISTS pg_stat_statements',
            });
            await loadSlowQueries(sqOrderBy);
        } catch (err) {
            console.error(err);
        } finally {
            setSqInstalling(false);
        }
    };

    const resetStats = async () => {
        try {
            await axios.post('/api/query', { sessionId, query: 'SELECT pg_stat_statements_reset()' });
            setSqResetMsg('Stats reset.');
            await loadSlowQueries(sqOrderBy);
        } catch (err) {
            setSqResetMsg(`Error: ${err.response?.data?.error || err.message}`);
        }
    };

    const handleSqSort = (col) => {
        const dir = sqSortCol === col && sqSortDir === 'desc' ? 'asc' : 'desc';
        setSqSortCol(col);
        setSqSortDir(dir);
    };

    const sortedSlowQueries = () => {
        if (!slowQueries?.rows) return [];
        return [...slowQueries.rows].sort((a, b) => {
            const av = parseFloat(a[sqSortCol]) || 0;
            const bv = parseFloat(b[sqSortCol]) || 0;
            return sqSortDir === 'desc' ? bv - av : av - bv;
        });
    };

    const SqSortIcon = ({ col }) => {
        if (sqSortCol !== col) return <FaSort size={8} style={{ opacity: 0.4, marginLeft: 2 }} />;
        return sqSortDir === 'desc'
            ? <FaSortDown size={8} style={{ marginLeft: 2 }} />
            : <FaSortUp size={8} style={{ marginLeft: 2 }} />;
    };

    const cacheHit = (row) => {
        const hit = parseFloat(row.blks_hit) || 0;
        const read = parseFloat(row.blks_read) || 0;
        if (hit + read === 0) return '—';
        return ((hit / (hit + read)) * 100).toFixed(1) + '%';
    };

    // ── Derived values ───────────────────────────────────────────────────────
    const db = data?.dbStats || {};
    const activeCount = data?.activity?.filter(r => r.state === 'active').length || 0;
    const idleCount = data?.activity?.filter(r => r.state === 'idle').length || 0;

    const TABS = ['activity', 'tables', 'locks', 'maintenance', 'slowqueries'];
    const TAB_LABELS = { activity: 'Activity', tables: 'Tables', locks: 'Locks', maintenance: 'Maintenance', slowqueries: 'Slow Queries' };

    return (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 40 }}>
            <div style={{ background: '#f5f7fa', width: '90%', maxWidth: 1100, maxHeight: '85vh', borderRadius: 8, boxShadow: '0 16px 48px rgba(0,0,0,.25)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

                {/* Header */}
                <div style={{ background: '#1e3a5f', color: 'white', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 10, borderRadius: '8px 8px 0 0' }}>
                    <VscServerEnvironment size={18} />
                    <strong style={{ fontSize: 13 }}>Server Dashboard</strong>
                    {data?.version && <span style={{ fontSize: 10, color: '#aac4e8', marginLeft: 8 }}>{data.version.split(',')[0]}</span>}
                    <span style={{ flex: 1 }} />
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, cursor: 'pointer' }}>
                        <input type="checkbox" checked={autoRefresh} onChange={e => setAutoRefresh(e.target.checked)} />
                        Auto-refresh (5s)
                    </label>
                    <button onClick={load} title="Refresh now" style={{ background: 'rgba(255,255,255,.15)', border: 'none', borderRadius: 4, color: 'white', padding: '4px 8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <FaSync size={11} className={loading ? 'spin' : ''} /> Refresh
                    </button>
                    <button onClick={onClose} style={{ background: 'rgba(255,255,255,.15)', border: 'none', borderRadius: 4, color: 'white', padding: '4px 10px', cursor: 'pointer', fontSize: 13, fontWeight: 'bold' }}>✕</button>
                </div>

                {/* Server Info Bar */}
                <ServerInfoBar info={serverInfo} />

                {/* Stats Bar */}
                <div style={{ display: 'flex', gap: 10, padding: '12px 16px', background: '#eef2f7', borderBottom: '1px solid #ddd', flexWrap: 'wrap' }}>
                    <Stat label="Active Connections" value={activeCount} color="#2e8b57" />
                    <Stat label="Idle Connections" value={idleCount} color="#888" />
                    <Stat label="Cache Hit Ratio" value={db.cache_hit_ratio} unit="%" color={db.cache_hit_ratio > 90 ? '#2e8b57' : '#e07b39'} />
                    <Stat label="Commits" value={db.xact_commit} />
                    <Stat label="Rollbacks" value={db.xact_rollback} color={db.xact_rollback > 0 ? '#c00' : undefined} />
                    <Stat label="Rows Fetched" value={db.tup_fetched} />
                    <Stat label="Rows Inserted" value={db.tup_inserted} />
                    <Stat label="Rows Updated" value={db.tup_updated} />
                    <Stat label="Rows Deleted" value={db.tup_deleted} />
                </div>

                {/* Tabs */}
                <div style={{ display: 'flex', background: '#eef2f7', borderBottom: '1px solid #ddd' }}>
                    {TABS.map(s => (
                        <div key={s} onClick={() => setActiveSection(s)}
                            style={{ padding: '7px 16px', cursor: 'pointer', fontSize: 12, fontWeight: activeSection === s ? 600 : 400, borderBottom: activeSection === s ? '2px solid #0066cc' : '2px solid transparent', color: activeSection === s ? '#0066cc' : '#555' }}>
                            {TAB_LABELS[s]}
                        </div>
                    ))}
                </div>

                {/* Content */}
                <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>

                    {/* Activity */}
                    {activeSection === 'activity' && (
                        <div>
                            {/* Mini chart */}
                            <MiniChart data={activityHistory} />

                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                                <thead>
                                    <tr style={{ background: '#e8ecf0' }}>
                                        {['PID', 'User', 'App', 'State', 'Wait Event', 'Duration', 'Query', 'Action'].map(h => (
                                            <th key={h} style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600, borderBottom: '1px solid #ccc' }}>{h}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {(data?.activity || []).map(row => (
                                        <tr key={row.pid} style={{ borderBottom: '1px solid #eee' }} onMouseEnter={e => e.currentTarget.style.background = '#f5f8ff'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                                            <td style={{ padding: '4px 8px', fontFamily: 'monospace' }}>{row.pid}</td>
                                            <td style={{ padding: '4px 8px' }}>{row.usename}</td>
                                            <td style={{ padding: '4px 8px', color: '#888' }}>{row.application_name || '—'}</td>
                                            <td style={{ padding: '4px 8px' }}>
                                                <span style={{ background: STATE_COLORS[row.state] || '#ccc', color: 'white', borderRadius: 3, padding: '1px 6px', fontSize: 10 }}>
                                                    {row.state || '—'}
                                                </span>
                                            </td>
                                            <td style={{ padding: '4px 8px', color: '#888' }}>{row.wait_event || '—'}</td>
                                            <td style={{ padding: '4px 8px', fontFamily: 'monospace', color: '#e07b39' }}>
                                                {row.duration ? String(row.duration).split('.')[0] : '—'}
                                            </td>
                                            <td style={{ padding: '4px 8px', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'monospace', color: '#333' }}>
                                                {row.query || '—'}
                                            </td>
                                            <td style={{ padding: '4px 8px' }}>
                                                {row.state === 'active' && (
                                                    <button onClick={() => terminatePid(row.pid)}
                                                        style={{ background: '#c00', border: 'none', color: 'white', borderRadius: 3, padding: '2px 7px', fontSize: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3 }}>
                                                        <FaStop size={8} /> Kill
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {/* Table Stats */}
                    {activeSection === 'tables' && (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                            <thead>
                                <tr style={{ background: '#e8ecf0' }}>
                                    {['Schema', 'Table', 'Live Rows', 'Dead Rows', 'Seq Scans', 'Idx Scans', 'Last Vacuum', 'Last Analyze'].map(h => (
                                        <th key={h} style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600, borderBottom: '1px solid #ccc' }}>{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {(data?.tableStats || []).map((row, i) => (
                                    <tr key={i} style={{ borderBottom: '1px solid #eee' }} onMouseEnter={e => e.currentTarget.style.background = '#f5f8ff'} onMouseLeave={e => e.currentTarget.style.background = ''}>
                                        <td style={{ padding: '4px 8px', color: '#888' }}>{row.schemaname}</td>
                                        <td style={{ padding: '4px 8px', fontWeight: 600 }}>{row.table_name}</td>
                                        <td style={{ padding: '4px 8px', fontFamily: 'monospace' }}>{row.n_live_tup}</td>
                                        <td style={{ padding: '4px 8px', fontFamily: 'monospace', color: row.n_dead_tup > 1000 ? '#c00' : '#333' }}>{row.n_dead_tup}</td>
                                        <td style={{ padding: '4px 8px', fontFamily: 'monospace' }}>{row.seq_scan}</td>
                                        <td style={{ padding: '4px 8px', fontFamily: 'monospace' }}>{row.idx_scan}</td>
                                        <td style={{ padding: '4px 8px', color: '#888', fontSize: 10 }}>{row.last_vacuum ? new Date(row.last_vacuum).toLocaleDateString() : 'Never'}</td>
                                        <td style={{ padding: '4px 8px', color: '#888', fontSize: 10 }}>{row.last_analyze ? new Date(row.last_analyze).toLocaleDateString() : 'Never'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                    {/* Locks */}
                    {activeSection === 'locks' && (
                        <div>
                            {(data?.locks || []).length === 0 ? (
                                <div style={{ padding: 20, color: '#888', fontSize: 12, textAlign: 'center' }}>
                                    ✅ No blocking locks detected.
                                </div>
                            ) : (
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                                    <thead>
                                        <tr style={{ background: '#e8ecf0' }}>
                                            {['PID', 'Table', 'Mode', 'Granted', 'Query'].map(h => (
                                                <th key={h} style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600, borderBottom: '1px solid #ccc' }}>{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.locks.map((row, i) => (
                                            <tr key={i} style={{ borderBottom: '1px solid #eee', background: !row.granted ? '#fff5f5' : undefined }}>
                                                <td style={{ padding: '4px 8px', fontFamily: 'monospace' }}>{row.pid}</td>
                                                <td style={{ padding: '4px 8px' }}>{row.table_name}</td>
                                                <td style={{ padding: '4px 8px', color: '#9370db' }}>{row.mode}</td>
                                                <td style={{ padding: '4px 8px', color: row.granted ? '#2e8b57' : '#c00', fontWeight: 600 }}>{row.granted ? 'Yes' : 'Waiting'}</td>
                                                <td style={{ padding: '4px 8px', fontFamily: 'monospace', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.query}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    )}

                    {/* Maintenance */}
                    {activeSection === 'maintenance' && (
                        <div style={{ maxWidth: 500 }}>
                            <h4 style={{ margin: '0 0 14px', fontSize: 13, color: '#333' }}>Database Maintenance</h4>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                <div>
                                    <label style={{ fontSize: 12, fontWeight: 'bold', display: 'block', marginBottom: 6 }}>Operation</label>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                        {['VACUUM', 'VACUUM FULL', 'VACUUM ANALYZE', 'ANALYZE', 'REINDEX TABLE'].map(op => (
                                            <button key={op} onClick={() => setMaintOp(op)}
                                                style={{ padding: '5px 12px', fontSize: 11, border: '1px solid #ccc', borderRadius: 4, background: maintOp === op ? '#0066cc' : 'white', color: maintOp === op ? 'white' : '#333', cursor: 'pointer' }}>
                                                {op}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div style={{ background: '#fffbe6', border: '1px solid #ffe58f', borderRadius: 4, padding: '8px 12px', fontSize: 11, color: '#665500' }}>
                                    ⚠ Running maintenance on the entire database. To target a specific table, right-click a table in the object explorer.
                                </div>

                                <button onClick={() => runMaintenance(null, null)}
                                    style={{ padding: '8px 20px', fontSize: 12, background: '#0066cc', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', alignSelf: 'flex-start' }}>
                                    Run {maintOp} on database
                                </button>

                                {maintResult && (
                                    <div style={{ padding: '8px 12px', background: '#f5f5f5', borderRadius: 4, fontSize: 12, fontFamily: 'monospace', color: '#333' }}>
                                        {maintResult}
                                    </div>
                                )}

                                <div>
                                    <h5 style={{ fontSize: 12, margin: '8px 0 8px', color: '#555' }}>Tables with bloat (dead rows &gt; 1000)</h5>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                                        <thead>
                                            <tr style={{ background: '#e8ecf0' }}>
                                                <th style={{ padding: '4px 8px', textAlign: 'left' }}>Table</th>
                                                <th style={{ padding: '4px 8px', textAlign: 'left' }}>Dead Rows</th>
                                                <th style={{ padding: '4px 8px', textAlign: 'left' }}>Last Vacuum</th>
                                                <th style={{ padding: '4px 8px' }}></th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(data?.tableStats || []).filter(t => t.n_dead_tup > 1000).map((row, i) => (
                                                <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                                                    <td style={{ padding: '4px 8px', fontWeight: 600 }}>{row.schemaname}.{row.table_name}</td>
                                                    <td style={{ padding: '4px 8px', color: '#c00', fontFamily: 'monospace' }}>{row.n_dead_tup}</td>
                                                    <td style={{ padding: '4px 8px', color: '#888' }}>{row.last_vacuum ? new Date(row.last_vacuum).toLocaleDateString() : 'Never'}</td>
                                                    <td style={{ padding: '4px 8px' }}>
                                                        <button onClick={() => runMaintenance(row.schemaname, row.table_name)}
                                                            style={{ fontSize: 10, padding: '2px 8px', background: '#e07b39', color: 'white', border: 'none', borderRadius: 3, cursor: 'pointer' }}>
                                                            VACUUM
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                            {(data?.tableStats || []).filter(t => t.n_dead_tup > 1000).length === 0 && (
                                                <tr><td colSpan={4} style={{ padding: '8px', color: '#888', fontSize: 11 }}>✅ No tables need vacuum.</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Slow Queries */}
                    {activeSection === 'slowqueries' && (
                        <div>
                            {sqLoading && <div style={{ padding: 20, color: '#888', fontSize: 12, textAlign: 'center' }}>Loading…</div>}

                            {/* Extension not available */}
                            {!sqLoading && slowQueries?.available === false && (
                                <div style={{ padding: 24, textAlign: 'center' }}>
                                    <div style={{ fontSize: 13, color: '#555', marginBottom: 12 }}>
                                        <strong>pg_stat_statements</strong> extension is not installed.
                                    </div>
                                    <div style={{ fontFamily: 'monospace', background: '#f0f0f0', display: 'inline-block', padding: '6px 14px', borderRadius: 4, fontSize: 12, color: '#333', marginBottom: 16 }}>
                                        CREATE EXTENSION pg_stat_statements;
                                    </div>
                                    <br />
                                    <button
                                        onClick={installExtension}
                                        disabled={sqInstalling}
                                        style={{ padding: '7px 20px', fontSize: 12, background: '#0066cc', color: 'white', border: 'none', borderRadius: 4, cursor: sqInstalling ? 'not-allowed' : 'pointer', opacity: sqInstalling ? 0.7 : 1 }}>
                                        {sqInstalling ? 'Installing…' : 'Install Extension'}
                                    </button>
                                </div>
                            )}

                            {/* Query table */}
                            {!sqLoading && slowQueries?.available !== false && slowQueries !== null && (
                                <div>
                                    {/* Toolbar */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
                                        <label style={{ fontSize: 11, color: '#555' }}>Order by:</label>
                                        <select
                                            value={sqOrderBy}
                                            onChange={e => {
                                                setSqOrderBy(e.target.value);
                                                setSqSortCol(e.target.value);
                                                loadSlowQueries(e.target.value);
                                            }}
                                            style={{ fontSize: 11, padding: '3px 6px', border: '1px solid #ccc', borderRadius: 3 }}>
                                            <option value="total_exec_time">Total Exec Time</option>
                                            <option value="mean_exec_time">Mean Exec Time</option>
                                            <option value="calls">Calls</option>
                                            <option value="rows">Rows</option>
                                        </select>
                                        <button
                                            onClick={() => loadSlowQueries(sqOrderBy)}
                                            style={{ fontSize: 11, padding: '3px 10px', background: '#eef2f7', border: '1px solid #ccc', borderRadius: 3, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                                            <FaSync size={9} /> Refresh
                                        </button>
                                        <button
                                            onClick={resetStats}
                                            style={{ fontSize: 11, padding: '3px 10px', background: '#fff3f3', border: '1px solid #f5c2c2', borderRadius: 3, color: '#c00', cursor: 'pointer' }}>
                                            Reset Stats
                                        </button>
                                        {sqResetMsg && <span style={{ fontSize: 11, color: '#555' }}>{sqResetMsg}</span>}
                                    </div>

                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                                        <thead>
                                            <tr style={{ background: '#e8ecf0' }}>
                                                {[
                                                    { key: 'query', label: 'Query' },
                                                    { key: 'calls', label: 'Calls' },
                                                    { key: 'total_exec_time', label: 'Total (ms)' },
                                                    { key: 'mean_exec_time', label: 'Mean (ms)' },
                                                    { key: 'rows', label: 'Rows' },
                                                    { key: 'cache_hit', label: 'Cache Hit' },
                                                ].map(({ key, label }) => (
                                                    <th key={key}
                                                        onClick={() => key !== 'cache_hit' && handleSqSort(key)}
                                                        style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 600, borderBottom: '1px solid #ccc', cursor: key !== 'cache_hit' ? 'pointer' : 'default', userSelect: 'none', whiteSpace: 'nowrap' }}>
                                                        {label}{key !== 'cache_hit' && <SqSortIcon col={key} />}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {sortedSlowQueries().map((row, i) => {
                                                const q = row.query || '';
                                                const truncated = q.length > 80 ? q.slice(0, 80) + '…' : q;
                                                return (
                                                    <tr key={i} style={{ borderBottom: '1px solid #eee' }}
                                                        onMouseEnter={e => e.currentTarget.style.background = '#f5f8ff'}
                                                        onMouseLeave={e => e.currentTarget.style.background = ''}>
                                                        <td style={{ padding: '4px 8px', fontFamily: 'monospace', maxWidth: 340 }}>
                                                            <span title={q} style={{ cursor: 'help' }}>{truncated}</span>
                                                        </td>
                                                        <td style={{ padding: '4px 8px', fontFamily: 'monospace', textAlign: 'right' }}>{row.calls}</td>
                                                        <td style={{ padding: '4px 8px', fontFamily: 'monospace', textAlign: 'right', color: '#e07b39' }}>
                                                            {parseFloat(row.total_exec_time).toFixed(2)}
                                                        </td>
                                                        <td style={{ padding: '4px 8px', fontFamily: 'monospace', textAlign: 'right' }}>
                                                            {parseFloat(row.mean_exec_time).toFixed(2)}
                                                        </td>
                                                        <td style={{ padding: '4px 8px', fontFamily: 'monospace', textAlign: 'right' }}>{row.rows}</td>
                                                        <td style={{ padding: '4px 8px', fontFamily: 'monospace', textAlign: 'right' }}>{cacheHit(row)}</td>
                                                    </tr>
                                                );
                                            })}
                                            {sortedSlowQueries().length === 0 && (
                                                <tr>
                                                    <td colSpan={6} style={{ padding: 16, color: '#888', textAlign: 'center' }}>No data available.</td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
