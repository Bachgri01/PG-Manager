import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import { DataGrid } from 'react-data-grid';
import axios from 'axios';
import {
    FaPlay, FaSave, FaFolderOpen, FaTrash, FaCopy,
    FaStop, FaDownload, FaChevronLeft, FaChevronRight,
    FaSearch, FaHistory, FaCode, FaProjectDiagram,
    FaPlus, FaTimes, FaMagic, FaEdit, FaCheck
} from 'react-icons/fa';
import ExplainPanel from './ExplainPanel';

// ---------------------------------------------------------------------------
// Module-level constants
// ---------------------------------------------------------------------------
const SQL_KEYWORDS = [
    'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'UPDATE', 'SET', 'DELETE',
    'CREATE', 'DROP', 'ALTER', 'TABLE', 'VIEW', 'INDEX', 'SEQUENCE',
    'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL', 'CROSS', 'ON',
    'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'AS', 'DISTINCT',
    'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE', 'ILIKE', 'BETWEEN',
    'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COALESCE', 'NULLIF', 'CAST',
    'UNION', 'ALL', 'EXCEPT', 'INTERSECT', 'WITH', 'RETURNING',
    'BEGIN', 'COMMIT', 'ROLLBACK', 'TRUNCATE', 'EXPLAIN', 'ANALYZE',
    'PRIMARY KEY', 'FOREIGN KEY', 'REFERENCES', 'UNIQUE', 'NOT NULL', 'DEFAULT',
    'SERIAL', 'BIGSERIAL', 'INTEGER', 'BIGINT', 'TEXT', 'VARCHAR', 'BOOLEAN',
    'TIMESTAMP', 'DATE', 'NUMERIC', 'FLOAT', 'JSON', 'JSONB', 'UUID',
];

let completionDisposable = null;
let tabIdCounter = 1;

const PAGE_SIZE_OPTIONS = [25, 50, 100, 250, 500];

// ---------------------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------------------
const formatDuration = (ms) => {
    if (ms === null || ms === undefined) return '';
    if (ms < 1000) return `${ms} ms`;
    return `${(ms / 1000).toFixed(2)} s`;
};

const formatTimestamp = (iso) => {
    const d = new Date(iso);
    return d.toLocaleTimeString() + ' ' + d.toLocaleDateString();
};

const downloadFile = (content, filename, mime) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
};

// ---------------------------------------------------------------------------
// Tab factory
// ---------------------------------------------------------------------------
const createNewTab = () => {
    const id = tabIdCounter++;
    return {
        id,
        title: `Query ${id}`,
        query: 'SELECT version();',
        queryResult: null,
        queryDuration: null,
        explainPlan: null,
        error: null,
        isRunning: false,
    };
};

// ---------------------------------------------------------------------------
// Cell value renderer
// ---------------------------------------------------------------------------
const CellValue = ({ value }) => {
    if (value === null || value === undefined) {
        return (
            <span style={{ color: '#aaa', fontStyle: 'italic', fontSize: 10 }}>NULL</span>
        );
    }
    if (typeof value === 'object') {
        const str = JSON.stringify(value, null, 2);
        return (
            <span title={str} style={{ color: '#4287f5', cursor: 'help', fontSize: 11 }}>[JSON]</span>
        );
    }
    if (typeof value === 'boolean') {
        return (
            <span style={{ color: value ? '#2a7a2a' : '#c00', fontWeight: 600 }}>
                {String(value)}
            </span>
        );
    }
    return <span>{String(value)}</span>;
};

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
const QueryPanel = ({ sessionId, connectionInfo, completionItems, activeSchema, initialQuery, onQueryChange }) => {
    // ── Tab state ──
    const [tabs, setTabs] = useState(() => [createNewTab()]);
    const [activeTabId, setActiveTabId] = useState(() => tabs[0]?.id ?? 1);
    const [editingTabId, setEditingTabId] = useState(null);
    const [editingTabTitle, setEditingTabTitle] = useState('');

    // ── Transaction ──
    const [inTransaction, setInTransaction] = useState(false);

    // ── Main navigation tabs ──
    const [mainTab, setMainTab] = useState('query'); // 'query' | 'history'
    const [resultTab, setResultTab] = useState('output'); // 'output' | 'messages' | 'explain'

    // ── Pagination / filter / sort (per active tab, reset on tab change) ──
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(100);
    const [sortColumns, setSortColumns] = useState([]);
    const [filterText, setFilterText] = useState('');
    const [showFilter, setShowFilter] = useState(false);

    // ── Inline editing ──
    const [editMode, setEditMode] = useState(false);
    const [editedRows, setEditedRows] = useState({});
    const [selectedRows, setSelectedRows] = useState(new Set());
    const [showInsertForm, setShowInsertForm] = useState(false);
    const [insertData, setInsertData] = useState({});

    // ── History ──
    const [history, setHistory] = useState(() => {
        try { return JSON.parse(localStorage.getItem('pgQueryHistory') || '[]'); }
        catch { return []; }
    });

    const editorRef = useRef(null);
    const monacoRef = useRef(null);
    const completionItemsRef = useRef(completionItems);
    useEffect(() => { completionItemsRef.current = completionItems; }, [completionItems]);

    // ── Active tab derived ──
    const activeTab = useMemo(
        () => tabs.find(t => t.id === activeTabId) ?? tabs[0],
        [tabs, activeTabId]
    );

    // ── Reset per-tab UI state when switching tabs ──
    useEffect(() => {
        setCurrentPage(1);
        setFilterText('');
        setSortColumns([]);
        setEditedRows({});
        setSelectedRows(new Set());
        setEditMode(false);
        setShowInsertForm(false);
        setInsertData({});
    }, [activeTabId]);

    // ── Apply initialQuery when it changes (from App's handleMenuAction) ──
    // initialQuery shape: { sql: string, ts: number } — ts ensures repeated identical SQL fires the effect
    useEffect(() => {
        if (!initialQuery?.sql) return;
        updateTab(activeTabId, { query: initialQuery.sql });
    }, [initialQuery]); // eslint-disable-line react-hooks/exhaustive-deps

    // ---------------------------------------------------------------------------
    // Tab helpers
    // ---------------------------------------------------------------------------
    const updateTab = useCallback((id, patch) => {
        setTabs(prev => prev.map(t => t.id === id ? { ...t, ...patch } : t));
    }, []);

    const addTab = () => {
        const t = createNewTab();
        setTabs(prev => [...prev, t]);
        setActiveTabId(t.id);
    };

    const closeTab = (id, e) => {
        e.stopPropagation();
        setTabs(prev => {
            const remaining = prev.filter(t => t.id !== id);
            if (activeTabId === id && remaining.length > 0) {
                setActiveTabId(remaining[remaining.length - 1].id);
            }
            return remaining;
        });
    };

    const startRenameTab = (tab, e) => {
        e.stopPropagation();
        setEditingTabId(tab.id);
        setEditingTabTitle(tab.title);
    };

    const commitRenameTab = (id) => {
        updateTab(id, { title: editingTabTitle });
        setEditingTabId(null);
    };

    // ---------------------------------------------------------------------------
    // Execute / Explain / Cancel / Format
    // ---------------------------------------------------------------------------
    const handleExecute = useCallback(async () => {
        if (!sessionId) return;
        const sql = (activeTab?.query || '').trim();
        if (!sql) return;
        const tabId = activeTab.id;
        updateTab(tabId, { isRunning: true, error: null, queryResult: null });
        const t0 = Date.now();
        try {
            const endpoint = inTransaction ? '/api/transaction/execute' : '/api/query';
            const res = await axios.post(endpoint, { sessionId, query: sql });
            const duration = Date.now() - t0;
            updateTab(tabId, {
                queryResult: res.data,
                queryDuration: duration,
                isRunning: false,
                error: null,
            });
            // Add to history
            const entry = {
                id: Date.now(),
                sql: sql,
                timestamp: new Date().toISOString(),
                rowCount: res.data.rowCount,
                command: res.data.command,
                duration,
            };
            setHistory(prev => {
                const updated = [entry, ...prev].slice(0, 200);
                localStorage.setItem('pgQueryHistory', JSON.stringify(updated));
                return updated;
            });
            setCurrentPage(1);
            setFilterText('');
            setSortColumns([]);
        } catch (err) {
            updateTab(tabId, {
                error: err.response?.data?.error || err.message,
                queryDuration: Date.now() - t0,
                isRunning: false,
            });
        }
    }, [sessionId, activeTab, inTransaction, updateTab]);

    const handleExplain = useCallback(async (analyze = false) => {
        if (!sessionId) return;
        const tabId = activeTab.id;
        updateTab(tabId, { explainPlan: null, error: null });
        try {
            const res = await axios.post('/api/explain', {
                sessionId,
                query: activeTab.query,
                analyze,
            });
            updateTab(tabId, { explainPlan: res.data.plan });
            setResultTab('explain');
        } catch (err) {
            updateTab(tabId, { error: err.response?.data?.error || err.message });
        }
    }, [sessionId, activeTab, updateTab]);

    const handleCancel = useCallback(async () => {
        try { await axios.post('/api/cancel', { sessionId }); } catch {}
    }, [sessionId]);

    const handleFormat = useCallback(async () => {
        if (!activeTab?.query) return;
        try {
            const res = await axios.post('/api/format', { sql: activeTab.query });
            updateTab(activeTab.id, { query: res.data.formatted });
        } catch {}
    }, [activeTab, updateTab]);

    // ---------------------------------------------------------------------------
    // Transaction
    // ---------------------------------------------------------------------------
    const handleBeginTransaction = async () => {
        try {
            await axios.post('/api/transaction/begin', { sessionId });
            setInTransaction(true);
        } catch (err) {
            alert(err.response?.data?.error || err.message);
        }
    };

    const handleCommitTransaction = async () => {
        try {
            await axios.post('/api/transaction/commit', { sessionId });
            setInTransaction(false);
        } catch (err) {
            alert(err.response?.data?.error || err.message);
        }
    };

    const handleRollbackTransaction = async () => {
        try {
            await axios.post('/api/transaction/rollback', { sessionId });
            setInTransaction(false);
        } catch (err) {
            alert(err.response?.data?.error || err.message);
        }
    };

    // ---------------------------------------------------------------------------
    // Monaco editor mount
    // ---------------------------------------------------------------------------
    const handleEditorMount = useCallback((editor, monaco) => {
        editorRef.current = editor;
        monacoRef.current = monaco;

        editor.addAction({
            id: 'execute-query',
            label: 'Execute Query',
            keybindings: [monaco.KeyCode.F5],
            run: () => handleExecute(),
        });
        editor.addAction({
            id: 'execute-query-ctrl-enter',
            label: 'Execute Query (Ctrl+Enter)',
            keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
            run: () => handleExecute(),
        });
        editor.addAction({
            id: 'explain-query',
            label: 'Explain Query (F8)',
            keybindings: [monaco.KeyCode.F8],
            run: () => handleExplain(false),
        });
        editor.addAction({
            id: 'explain-analyze-query',
            label: 'Explain Analyze Query (Shift+F8)',
            keybindings: [monaco.KeyMod.Shift | monaco.KeyCode.F8],
            run: () => handleExplain(true),
        });

        if (completionDisposable) completionDisposable.dispose();
        completionDisposable = monaco.languages.registerCompletionItemProvider('sql', {
            triggerCharacters: [' ', '.', '\n'],
            provideCompletionItems: (model, position) => {
                const word = model.getWordUntilPosition(position);
                const range = {
                    startLineNumber: position.lineNumber,
                    endLineNumber: position.lineNumber,
                    startColumn: word.startColumn,
                    endColumn: word.endColumn,
                };
                const suggestions = SQL_KEYWORDS.map(kw => ({
                    label: kw,
                    kind: monaco.languages.CompletionItemKind.Keyword,
                    insertText: kw,
                    range,
                    detail: 'SQL Keyword',
                }));
                const items = completionItemsRef.current;
                if (items) {
                    items.tables?.forEach(t => suggestions.push({
                        label: t.table_name,
                        kind: monaco.languages.CompletionItemKind.Class,
                        insertText: t.table_name,
                        detail: `Table (${t.table_schema})`,
                        range,
                    }));
                    items.columns?.forEach(c => suggestions.push({
                        label: c.column_name,
                        kind: monaco.languages.CompletionItemKind.Field,
                        insertText: c.column_name,
                        detail: `${c.table_name}.${c.column_name} — ${c.data_type}`,
                        range,
                    }));
                    items.functions?.forEach(f => suggestions.push({
                        label: f.routine_name,
                        kind: monaco.languages.CompletionItemKind.Function,
                        insertText: `${f.routine_name}($0)`,
                        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                        detail: 'Function',
                        range,
                    }));
                    items.schemas?.forEach(s => suggestions.push({
                        label: s.schema_name,
                        kind: monaco.languages.CompletionItemKind.Module,
                        insertText: s.schema_name,
                        detail: 'Schema',
                        range,
                    }));
                }
                return { suggestions };
            },
        });
    }, [handleExecute, handleExplain]);

    // ---------------------------------------------------------------------------
    // Derived data pipeline: filter → sort → paginate
    // ---------------------------------------------------------------------------
    const filteredRows = useMemo(() => {
        if (!activeTab?.queryResult?.rows) return [];
        if (!filterText.trim()) return activeTab.queryResult.rows;
        const lower = filterText.toLowerCase();
        return activeTab.queryResult.rows.filter(row =>
            Object.values(row).some(v => String(v ?? '').toLowerCase().includes(lower))
        );
    }, [activeTab?.queryResult, filterText]);

    const sortedRows = useMemo(() => {
        if (!sortColumns.length) return filteredRows;
        return [...filteredRows].sort((a, b) => {
            for (const { columnKey, direction } of sortColumns) {
                const aVal = a[columnKey] ?? '';
                const bVal = b[columnKey] ?? '';
                const cmp = String(aVal).localeCompare(String(bVal), undefined, { numeric: true });
                if (cmp !== 0) return direction === 'ASC' ? cmp : -cmp;
            }
            return 0;
        });
    }, [filteredRows, sortColumns]);

    const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
    const paginatedRows = sortedRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    // ---------------------------------------------------------------------------
    // DataGrid columns (with CellValue renderer + edit mode checkbox)
    // ---------------------------------------------------------------------------
    const gridColumns = useMemo(() => {
        if (!activeTab?.queryResult?.fields) return [];
        const cols = activeTab.queryResult.fields.map(f => ({
            key: f.name,
            name: f.name,
            resizable: true,
            sortable: true,
            minWidth: 80,
            editable: editMode,
            renderCell: ({ row }) => <CellValue value={row[f.name]} />,
        }));
        if (editMode) {
            cols.unshift({
                key: 'ROW_SELECT',
                name: '',
                width: 35,
                renderCell: ({ rowIdx }) => (
                    <input
                        type="checkbox"
                        checked={selectedRows.has(rowIdx)}
                        onChange={e => {
                            const s = new Set(selectedRows);
                            if (e.target.checked) s.add(rowIdx); else s.delete(rowIdx);
                            setSelectedRows(s);
                        }}
                    />
                ),
            });
        }
        return cols;
    }, [activeTab?.queryResult?.fields, editMode, selectedRows]);

    // ---------------------------------------------------------------------------
    // File open / save
    // ---------------------------------------------------------------------------
    const openFile = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.sql,.txt';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => updateTab(activeTabId, { query: ev.target.result });
            reader.readAsText(file);
        };
        input.click();
    };

    const saveFile = () => {
        if (!activeTab?.query) return;
        downloadFile(activeTab.query, 'query.sql', 'text/plain');
    };

    // ---------------------------------------------------------------------------
    // Export CSV / JSON / XLSX
    // ---------------------------------------------------------------------------
    const exportCSV = () => {
        if (!activeTab?.queryResult?.rows?.length) return;
        const headers = activeTab.queryResult.fields.map(f => f.name).join(',');
        const rows = sortedRows.map(row =>
            activeTab.queryResult.fields.map(f => {
                const val = row[f.name];
                if (val === null || val === undefined) return '';
                const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
                return str.includes(',') || str.includes('"') || str.includes('\n')
                    ? `"${str.replace(/"/g, '""')}"` : str;
            }).join(',')
        );
        downloadFile([headers, ...rows].join('\n'), 'query_result.csv', 'text/csv');
    };

    const exportJSON = () => {
        if (!activeTab?.queryResult?.rows?.length) return;
        downloadFile(JSON.stringify(sortedRows, null, 2), 'query_result.json', 'application/json');
    };

    const exportXLSX = () => {
        if (!activeTab?.queryResult?.rows?.length) return;
        const fields = activeTab.queryResult.fields;
        let html = '<html><head><meta charset="UTF-8"></head><body><table border="1">';
        html += '<tr>' + fields.map(f => `<th>${f.name}</th>`).join('') + '</tr>';
        sortedRows.forEach(row => {
            html += '<tr>' + fields.map(f => {
                const v = row[f.name];
                return `<td>${v === null || v === undefined ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v))}</td>`;
            }).join('') + '</tr>';
        });
        html += '</table></body></html>';
        downloadFile(html, 'query_result.xls', 'application/vnd.ms-excel;charset=UTF-8');
    };

    // ---------------------------------------------------------------------------
    // Copy results as TSV
    // ---------------------------------------------------------------------------
    const copyResults = () => {
        if (!activeTab?.queryResult?.rows?.length) return;
        const headers = activeTab.queryResult.fields.map(f => f.name).join('\t');
        const rows = paginatedRows.map(row =>
            activeTab.queryResult.fields.map(f => row[f.name] ?? '').join('\t')
        );
        navigator.clipboard.writeText([headers, ...rows].join('\n'));
    };

    // ---------------------------------------------------------------------------
    // History helpers
    // ---------------------------------------------------------------------------
    const clearHistory = () => {
        setHistory([]);
        localStorage.removeItem('pgQueryHistory');
    };

    const restoreQuery = (sql) => {
        updateTab(activeTabId, { query: sql });
        setMainTab('query');
    };

    // ---------------------------------------------------------------------------
    // Inline editing helpers
    // ---------------------------------------------------------------------------
    const getPrimaryKeyCol = () => {
        const fields = activeTab?.queryResult?.fields || [];
        return (
            fields.find(f => f.name === 'id')?.name ||
            fields.find(f => f.name.endsWith('_id'))?.name ||
            fields[0]?.name
        );
    };

    const getTableName = () => {
        if (!activeTab?.query) return null;
        const m =
            activeTab.query.match(/FROM\s+"?(\w+)"?\."?(\w+)"?/i) ||
            activeTab.query.match(/FROM\s+"?(\w+)"?/i);
        return m ? (m[2] || m[1]) : null;
    };

    const handleRowsChange = (newRows, { indexes }) => {
        const original = activeTab.queryResult.rows;
        const newEdited = { ...editedRows };
        indexes.forEach(i => {
            const globalIdx = (currentPage - 1) * pageSize + i;
            const orig = original[globalIdx];
            const updated = newRows[i];
            if (JSON.stringify(orig) !== JSON.stringify(updated)) {
                newEdited[globalIdx] = updated;
            } else {
                delete newEdited[globalIdx];
            }
        });
        setEditedRows(newEdited);
        // Optimistic update
        const allRows = [...activeTab.queryResult.rows];
        indexes.forEach(i => {
            allRows[(currentPage - 1) * pageSize + i] = newRows[i];
        });
        updateTab(activeTabId, {
            queryResult: { ...activeTab.queryResult, rows: allRows },
        });
    };

    const saveEdits = async () => {
        const pkCol = getPrimaryKeyCol();
        if (!pkCol) return alert('Cannot identify primary key column');
        const table = getTableName();
        if (!table) return alert('Cannot determine table name from query');
        const schema = activeSchema || 'public';
        try {
            for (const [, row] of Object.entries(editedRows)) {
                const primaryKey = { [pkCol]: row[pkCol] };
                const data = { ...row };
                delete data[pkCol];
                await axios.put('/api/row/update', { sessionId, schema, table, data, primaryKey });
            }
            setEditedRows({});
            handleExecute();
        } catch (err) {
            alert('Save failed: ' + (err.response?.data?.error || err.message));
        }
    };

    const deleteSelected = async () => {
        if (!selectedRows.size) return;
        if (!window.confirm(`Delete ${selectedRows.size} row(s)?`)) return;
        const pkCol = getPrimaryKeyCol();
        const table = getTableName();
        if (!table) return alert('Cannot determine table name');
        const schema = activeSchema || 'public';
        try {
            for (const rowIdx of selectedRows) {
                const row = paginatedRows[rowIdx];
                await axios.delete('/api/row/delete', {
                    data: { sessionId, schema, table, primaryKey: { [pkCol]: row[pkCol] } },
                });
            }
            setSelectedRows(new Set());
            handleExecute();
        } catch (err) {
            alert('Delete failed: ' + (err.response?.data?.error || err.message));
        }
    };

    const insertNewRow = async () => {
        const table = getTableName();
        if (!table) return alert('Cannot determine table name');
        const schema = activeSchema || 'public';
        try {
            await axios.post('/api/row/insert', { sessionId, schema, table, data: insertData });
            setShowInsertForm(false);
            setInsertData({});
            handleExecute();
        } catch (err) {
            alert('Insert failed: ' + (err.response?.data?.error || err.message));
        }
    };

    // ---------------------------------------------------------------------------
    // Row class for edited highlight
    // ---------------------------------------------------------------------------
    const rowClass = useCallback((_row, idx) => {
        const globalIdx = (currentPage - 1) * pageSize + idx;
        return editedRows[globalIdx] ? 'rdg-row-edited' : undefined;
    }, [editedRows, currentPage, pageSize]);

    // ---------------------------------------------------------------------------
    // Render
    // ---------------------------------------------------------------------------
    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'white' }}>
            {/* ── Connection bar ── */}
            <div style={{
                padding: '3px 10px',
                background: '#f5f5f5',
                borderBottom: '1px solid #ddd',
                fontSize: '11px',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
            }}>
                <span style={{ fontWeight: 'bold', color: '#0066cc' }}>
                    {connectionInfo?.user}@{connectionInfo?.server}
                </span>
                <span style={{ color: '#666' }}>({connectionInfo?.database})</span>
                {inTransaction && (
                    <span style={{
                        background: '#c00',
                        color: 'white',
                        padding: '1px 6px',
                        borderRadius: 3,
                        fontSize: 10,
                        fontWeight: 600,
                    }}>
                        ● TRANSACTION
                    </span>
                )}
                <span style={{ marginLeft: 'auto', color: '#aaa', fontSize: 10 }}>
                    F5 / Ctrl+Enter — Execute · F8 — Explain
                </span>
            </div>

            {/* ── Query tabs bar ── */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                background: '#eee',
                borderBottom: '1px solid #ccc',
                overflowX: 'auto',
                flexShrink: 0,
            }}>
                {tabs.map(tab => (
                    <div
                        key={tab.id}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            padding: '5px 10px',
                            cursor: 'pointer',
                            borderRight: '1px solid #ccc',
                            fontSize: 12,
                            whiteSpace: 'nowrap',
                            minWidth: 80,
                            background: tab.id === activeTabId ? 'white' : 'transparent',
                            borderBottom: tab.id === activeTabId ? '2px solid #0066cc' : '2px solid transparent',
                            color: tab.isRunning ? '#e07b39' : '#333',
                            userSelect: 'none',
                        }}
                        onClick={() => setActiveTabId(tab.id)}
                    >
                        {editingTabId === tab.id ? (
                            <input
                                value={editingTabTitle}
                                autoFocus
                                onChange={e => setEditingTabTitle(e.target.value)}
                                onBlur={() => commitRenameTab(tab.id)}
                                onKeyDown={e => {
                                    if (e.key === 'Enter') commitRenameTab(tab.id);
                                    if (e.key === 'Escape') setEditingTabId(null);
                                }}
                                style={{
                                    width: 80,
                                    fontSize: 11,
                                    border: '1px solid #ccc',
                                    borderRadius: 2,
                                    padding: '1px 3px',
                                }}
                                onClick={e => e.stopPropagation()}
                            />
                        ) : (
                            <span
                                onDoubleClick={e => startRenameTab(tab, e)}
                                style={{ flex: 1 }}
                            >
                                {tab.isRunning ? '⟳ ' : ''}{tab.title}
                            </span>
                        )}
                        {tabs.length > 1 && (
                            <button
                                onClick={e => closeTab(tab.id, e)}
                                style={{
                                    marginLeft: 6,
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    color: '#999',
                                    fontSize: 14,
                                    padding: 0,
                                    lineHeight: 1,
                                }}
                                title="Close tab"
                            >
                                ×
                            </button>
                        )}
                    </div>
                ))}
                <button
                    onClick={addTab}
                    style={{
                        padding: '4px 12px',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: 18,
                        color: '#555',
                        lineHeight: 1,
                    }}
                    title="New tab"
                >
                    +
                </button>
            </div>

            {/* ── Main nav tabs: Query / History ── */}
            <div className="tabs">
                <div
                    className={`tab ${mainTab === 'query' ? 'active' : ''}`}
                    onClick={() => setMainTab('query')}
                >
                    <FaCode size={10} style={{ marginRight: 4 }} />Query
                </div>
                <div
                    className={`tab ${mainTab === 'history' ? 'active' : ''}`}
                    onClick={() => setMainTab('history')}
                >
                    <FaHistory size={10} style={{ marginRight: 4 }} />History
                    {history.length > 0 && (
                        <span style={{
                            marginLeft: 5,
                            background: '#0066cc',
                            color: 'white',
                            borderRadius: 8,
                            padding: '0 5px',
                            fontSize: 10,
                        }}>
                            {history.length}
                        </span>
                    )}
                </div>
            </div>

            {/* ══════════════════════════════════════════════════════ QUERY TAB */}
            {mainTab === 'query' && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    {/* Toolbar */}
                    <div className="toolbar">
                        {/* File buttons */}
                        <button className="toolbar-btn" title="Open .sql file" onClick={openFile}>
                            <FaFolderOpen />
                        </button>
                        <button className="toolbar-btn" title="Save to .sql file" onClick={saveFile}>
                            <FaSave />
                        </button>
                        <div style={{ width: 1, height: 20, background: '#ccc', margin: '0 4px' }} />

                        {/* Execute / Cancel */}
                        <button
                            className="toolbar-btn"
                            onClick={handleExecute}
                            title="Execute (F5 / Ctrl+Enter)"
                            style={{ color: activeTab?.isRunning ? '#e07b39' : 'green' }}
                        >
                            <FaPlay />
                        </button>
                        <button className="toolbar-btn" title="Stop (cancel running query)" onClick={handleCancel}>
                            <FaStop />
                        </button>

                        {/* Format */}
                        <button
                            className="toolbar-btn"
                            onClick={handleFormat}
                            title="Format SQL"
                            style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#666' }}
                        >
                            <FaMagic size={11} /><span style={{ fontSize: 10 }}>Format</span>
                        </button>
                        <div style={{ width: 1, height: 20, background: '#ccc', margin: '0 4px' }} />

                        {/* Explain / Analyze */}
                        <button
                            className="toolbar-btn"
                            onClick={() => handleExplain(false)}
                            title="EXPLAIN (F8)"
                            style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#9370db' }}
                        >
                            <FaProjectDiagram size={11} /><span style={{ fontSize: 10 }}>Explain</span>
                        </button>
                        <button
                            className="toolbar-btn"
                            onClick={() => handleExplain(true)}
                            title="EXPLAIN ANALYZE (Shift+F8)"
                            style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#e07b39' }}
                        >
                            <FaProjectDiagram size={11} /><span style={{ fontSize: 10 }}>Analyze</span>
                        </button>
                        <div style={{ width: 1, height: 20, background: '#ccc', margin: '0 4px' }} />

                        {/* Transaction buttons */}
                        {!inTransaction ? (
                            <button
                                className="toolbar-btn"
                                onClick={handleBeginTransaction}
                                title="Begin Transaction"
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 3,
                                    color: '#2a7a2a',
                                    border: '1px solid #2a7a2a',
                                    borderRadius: 3,
                                    padding: '2px 6px',
                                }}
                            >
                                <span style={{ fontSize: 10 }}>BEGIN</span>
                            </button>
                        ) : (
                            <>
                                <button
                                    className="toolbar-btn"
                                    onClick={handleCommitTransaction}
                                    title="Commit Transaction"
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 3,
                                        color: '#0066cc',
                                        border: '1px solid #0066cc',
                                        borderRadius: 3,
                                        padding: '2px 6px',
                                    }}
                                >
                                    <span style={{ fontSize: 10, fontWeight: 600 }}>COMMIT</span>
                                </button>
                                <button
                                    className="toolbar-btn"
                                    onClick={handleRollbackTransaction}
                                    title="Rollback Transaction"
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 3,
                                        color: '#c00',
                                        border: '1px solid #c00',
                                        borderRadius: 3,
                                        padding: '2px 6px',
                                    }}
                                >
                                    <span style={{ fontSize: 10, fontWeight: 600 }}>ROLLBACK</span>
                                </button>
                            </>
                        )}
                    </div>

                    {/* ── Monaco Editor ── */}
                    <div style={{ height: '40%', borderBottom: '1px solid #ccc' }}>
                        <Editor
                            key={activeTabId}
                            height="100%"
                            defaultLanguage="sql"
                            value={activeTab?.query ?? ''}
                            theme="light"
                            onChange={val => updateTab(activeTabId, { query: val || '' })}
                            onMount={handleEditorMount}
                            options={{
                                minimap: { enabled: false },
                                lineNumbers: 'on',
                                scrollBeyondLastLine: false,
                                fontSize: 13,
                                suggestOnTriggerCharacters: true,
                                quickSuggestions: true,
                                wordBasedSuggestions: false,
                            }}
                        />
                    </div>

                    {/* ── Results area ── */}
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        {/* Result sub-tabs */}
                        <div className="tabs" style={{ background: '#f5f5f5' }}>
                            <div
                                className={`tab ${resultTab === 'output' ? 'active' : ''}`}
                                onClick={() => setResultTab('output')}
                            >
                                Data Output{activeTab?.queryResult && (
                                    <span style={{ color: '#888', fontSize: 10, marginLeft: 4 }}>
                                        ({sortedRows.length})
                                    </span>
                                )}
                            </div>
                            <div
                                className={`tab ${resultTab === 'messages' ? 'active' : ''}`}
                                onClick={() => setResultTab('messages')}
                            >
                                Messages
                            </div>
                            <div
                                className={`tab ${resultTab === 'explain' ? 'active' : ''}`}
                                onClick={() => setResultTab('explain')}
                                style={{ color: activeTab?.explainPlan ? '#9370db' : undefined }}
                            >
                                <FaProjectDiagram size={10} style={{ marginRight: 4 }} />Query Plan
                            </div>
                        </div>

                        {/* Result toolbar */}
                        <div className="toolbar" style={{ borderTop: 'none', gap: 4 }}>
                            <button className="toolbar-btn" title="Copy visible rows (TSV)" onClick={copyResults}>
                                <FaCopy size={11} />
                            </button>
                            <button
                                className="toolbar-btn"
                                title="Export CSV"
                                onClick={exportCSV}
                                style={{ display: 'flex', alignItems: 'center', gap: 3 }}
                            >
                                <FaDownload size={11} /><span style={{ fontSize: 10 }}>CSV</span>
                            </button>
                            <button
                                className="toolbar-btn"
                                title="Export JSON"
                                onClick={exportJSON}
                                style={{ display: 'flex', alignItems: 'center', gap: 3 }}
                            >
                                <FaDownload size={11} /><span style={{ fontSize: 10 }}>JSON</span>
                            </button>
                            <button
                                className="toolbar-btn"
                                title="Export XLSX"
                                onClick={exportXLSX}
                                style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#2a7a2a' }}
                            >
                                <FaDownload size={11} /><span style={{ fontSize: 10 }}>XLSX</span>
                            </button>
                            <div style={{ width: 1, height: 20, background: '#ccc', margin: '0 4px' }} />

                            {/* Edit mode toggle */}
                            <button
                                className="toolbar-btn"
                                onClick={() => {
                                    setEditMode(v => !v);
                                    setEditedRows({});
                                    setSelectedRows(new Set());
                                    setShowInsertForm(false);
                                }}
                                title="Toggle edit mode"
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 3,
                                    color: editMode ? '#c00' : '#666',
                                    background: editMode ? '#fff0f0' : undefined,
                                }}
                            >
                                <FaEdit size={11} />
                                <span style={{ fontSize: 10 }}>{editMode ? 'Exit Edit' : 'Edit'}</span>
                            </button>

                            {editMode && (
                                <>
                                    <button
                                        className="toolbar-btn"
                                        onClick={() => setShowInsertForm(v => !v)}
                                        title="Add new row"
                                        style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#2a7a2a' }}
                                    >
                                        <FaPlus size={11} /><span style={{ fontSize: 10 }}>New Row</span>
                                    </button>

                                    {selectedRows.size > 0 && (
                                        <button
                                            className="toolbar-btn"
                                            onClick={deleteSelected}
                                            title="Delete selected rows"
                                            style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#c00' }}
                                        >
                                            <FaTrash size={11} />
                                            <span style={{ fontSize: 10 }}>Delete ({selectedRows.size})</span>
                                        </button>
                                    )}

                                    {Object.keys(editedRows).length > 0 && (
                                        <>
                                            <button
                                                className="toolbar-btn"
                                                onClick={saveEdits}
                                                title="Save changes"
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 3,
                                                    color: '#0066cc',
                                                    border: '1px solid #0066cc',
                                                    borderRadius: 3,
                                                    padding: '2px 6px',
                                                }}
                                            >
                                                <FaCheck size={11} />
                                                <span style={{ fontSize: 10 }}>
                                                    Save ({Object.keys(editedRows).length})
                                                </span>
                                            </button>
                                            <button
                                                className="toolbar-btn"
                                                onClick={() => { setEditedRows({}); handleExecute(); }}
                                                title="Discard changes"
                                                style={{ color: '#888', fontSize: 10 }}
                                            >
                                                ↩ Discard
                                            </button>
                                        </>
                                    )}
                                </>
                            )}
                            <div style={{ width: 1, height: 20, background: '#ccc', margin: '0 4px' }} />

                            {/* Filter */}
                            <button
                                className="toolbar-btn"
                                title="Filter rows"
                                onClick={() => setShowFilter(v => !v)}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 3,
                                    color: showFilter ? '#0066cc' : undefined,
                                }}
                            >
                                <FaSearch size={11} /><span style={{ fontSize: 10 }}>Filter</span>
                            </button>
                            {showFilter && (
                                <input
                                    value={filterText}
                                    onChange={e => { setFilterText(e.target.value); setCurrentPage(1); }}
                                    placeholder="Search rows…"
                                    style={{
                                        fontSize: 11,
                                        padding: '1px 6px',
                                        border: '1px solid #ccc',
                                        borderRadius: 3,
                                        width: 160,
                                    }}
                                />
                            )}
                            <button
                                className="toolbar-btn"
                                title="Clear results"
                                onClick={() => updateTab(activeTabId, {
                                    queryResult: null,
                                    error: null,
                                    explainPlan: null,
                                    queryDuration: null,
                                })}
                            >
                                <FaTrash size={11} />
                            </button>
                        </div>

                        {/* Insert form */}
                        {showInsertForm && activeTab?.queryResult?.fields && (
                            <div style={{
                                padding: 8,
                                background: '#f0f7ff',
                                borderBottom: '1px solid #ccc',
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 6,
                                alignItems: 'center',
                                flexShrink: 0,
                            }}>
                                <strong style={{ fontSize: 11 }}>New Row:</strong>
                                {activeTab.queryResult.fields
                                    .filter(f => f.name !== 'id')
                                    .map(f => (
                                        <div key={f.name} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                                            <label style={{ fontSize: 10, color: '#666' }}>{f.name}:</label>
                                            <input
                                                value={insertData[f.name] || ''}
                                                onChange={e => setInsertData(d => ({ ...d, [f.name]: e.target.value }))}
                                                style={{
                                                    width: 100,
                                                    fontSize: 11,
                                                    padding: '1px 4px',
                                                    border: '1px solid #ccc',
                                                    borderRadius: 2,
                                                }}
                                            />
                                        </div>
                                    ))}
                                <button
                                    onClick={insertNewRow}
                                    style={{
                                        background: '#0066cc',
                                        color: 'white',
                                        border: 'none',
                                        borderRadius: 3,
                                        padding: '3px 10px',
                                        fontSize: 11,
                                        cursor: 'pointer',
                                    }}
                                >
                                    Insert
                                </button>
                                <button
                                    onClick={() => { setShowInsertForm(false); setInsertData({}); }}
                                    style={{
                                        background: 'none',
                                        border: '1px solid #ccc',
                                        borderRadius: 3,
                                        padding: '3px 8px',
                                        fontSize: 11,
                                        cursor: 'pointer',
                                    }}
                                >
                                    Cancel
                                </button>
                            </div>
                        )}

                        {/* Grid / Messages / Plan */}
                        <div style={{ flex: 1, overflow: 'auto' }}>
                            {activeTab?.error && (
                                <div style={{
                                    padding: '10px',
                                    color: 'red',
                                    fontSize: '12px',
                                    fontFamily: 'monospace',
                                    whiteSpace: 'pre-wrap',
                                }}>
                                    {activeTab.error}
                                </div>
                            )}

                            {activeTab?.queryResult && resultTab === 'output' && (
                                <DataGrid
                                    columns={gridColumns}
                                    rows={paginatedRows}
                                    style={{ height: '100%', border: 'none' }}
                                    className="rdg-light"
                                    sortColumns={sortColumns}
                                    onSortColumnsChange={cols => {
                                        setSortColumns(cols);
                                        setCurrentPage(1);
                                    }}
                                    onRowsChange={editMode ? handleRowsChange : undefined}
                                    defaultColumnOptions={{ resizable: true }}
                                    rowClass={rowClass}
                                />
                            )}

                            {resultTab === 'messages' && (
                                <div style={{
                                    padding: '10px',
                                    fontSize: '12px',
                                    fontFamily: 'monospace',
                                    color: activeTab?.error ? 'red' : '#333',
                                    whiteSpace: 'pre-wrap',
                                }}>
                                    {activeTab?.error
                                        ? activeTab.error
                                        : activeTab?.queryResult
                                            ? `${activeTab.queryResult.command} — ${activeTab.queryResult.rowCount} row(s) affected.\nDuration: ${formatDuration(activeTab.queryDuration)}`
                                            : 'No query executed yet.'}
                                </div>
                            )}

                            {resultTab === 'explain' && (
                                <ExplainPanel plan={activeTab?.explainPlan} />
                            )}
                        </div>

                        {/* Pagination footer */}
                        {activeTab?.queryResult && resultTab === 'output' && (
                            <div style={{
                                background: '#f5f5f5',
                                borderTop: '1px solid #ccc',
                                padding: '3px 10px',
                                fontSize: '11px',
                                color: '#555',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                flexShrink: 0,
                            }}>
                                <span>
                                    {filteredRows.length < (activeTab.queryResult?.rows?.length || 0)
                                        ? `${filteredRows.length} filtered / ${activeTab.queryResult.rows.length} total rows`
                                        : `${activeTab.queryResult.rows.length} rows`}
                                </span>
                                {activeTab.queryDuration !== null && activeTab.queryDuration !== undefined && (
                                    <span style={{ color: '#888' }}>· {formatDuration(activeTab.queryDuration)}</span>
                                )}
                                <span style={{ flex: 1 }} />
                                <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                    Rows/page:
                                    <select
                                        value={pageSize}
                                        onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                                        style={{ fontSize: 11, padding: '1px 3px', border: '1px solid #ccc', borderRadius: 3 }}
                                    >
                                        {PAGE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
                                    </select>
                                </label>
                                <button
                                    className="toolbar-btn"
                                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                    disabled={currentPage === 1}
                                    style={{ padding: '2px 5px' }}
                                >
                                    <FaChevronLeft size={9} />
                                </button>
                                <span>Page {currentPage} / {totalPages}</span>
                                <button
                                    className="toolbar-btn"
                                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                    disabled={currentPage === totalPages}
                                    style={{ padding: '2px 5px' }}
                                >
                                    <FaChevronRight size={9} />
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ══════════════════════════════════════════════════ HISTORY TAB */}
            {mainTab === 'history' && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    <div className="toolbar" style={{ justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 11, color: '#555' }}>
                            {history.length} entr{history.length > 1 ? 'ées' : 'ée'}
                        </span>
                        <button
                            className="toolbar-btn"
                            onClick={clearHistory}
                            title="Clear history"
                            style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#c00' }}
                        >
                            <FaTrash size={11} /> Clear all
                        </button>
                    </div>
                    <div style={{ flex: 1, overflow: 'auto' }}>
                        {history.length === 0 ? (
                            <div style={{ padding: 20, color: '#aaa', fontSize: 12, textAlign: 'center' }}>
                                No query history yet.
                            </div>
                        ) : (
                            history.map(entry => (
                                <div
                                    key={entry.id}
                                    onClick={() => restoreQuery(entry.sql)}
                                    style={{
                                        padding: '8px 12px',
                                        borderBottom: '1px solid #eee',
                                        cursor: 'pointer',
                                        transition: 'background .15s',
                                    }}
                                    onMouseEnter={e => e.currentTarget.style.background = '#f0f6ff'}
                                    onMouseLeave={e => e.currentTarget.style.background = 'white'}
                                >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                                        <span style={{ fontSize: 10, color: '#888' }}>{formatTimestamp(entry.timestamp)}</span>
                                        <span style={{ fontSize: 10, color: '#888' }}>
                                            {entry.command} · {entry.rowCount} rows
                                            {entry.duration != null ? ` · ${formatDuration(entry.duration)}` : ''}
                                        </span>
                                    </div>
                                    <pre style={{
                                        margin: 0,
                                        fontSize: 11,
                                        fontFamily: 'monospace',
                                        whiteSpace: 'pre-wrap',
                                        wordBreak: 'break-all',
                                        color: '#333',
                                        maxHeight: 60,
                                        overflow: 'hidden',
                                    }}>
                                        {entry.sql.length > 200 ? entry.sql.slice(0, 200) + '…' : entry.sql}
                                    </pre>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default QueryPanel;
