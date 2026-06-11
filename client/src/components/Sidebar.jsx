import React, { useState } from 'react';
import SchemaNode from './SchemaNode';
import ContextMenu from './ContextMenu';
import { FaServer, FaDatabase, FaFolder, FaPlug, FaHdd, FaSearch, FaTimes } from 'react-icons/fa';
import TreeItem from './TreeItem';

const Sidebar = ({
    databases,
    activeDatabase,
    onSwitchDatabase,
    schemas,
    tables,
    loadTables,
    loadSchemas,
    loadViews,
    loadFunctions,
    loadSequences,
    loadMatViews,
    loadExtensions,
    loadTablespaces,
    loadColumns,
    loadIndexes,
    loadTriggers,
    loadConstraints,
    selectedTable,
    onSelectTable,
    activeSchema,
    onMenuAction,
    connectionInfo,
}) => {
    const [contextMenu, setContextMenu] = useState(null);
    const [searchText, setSearchText] = useState('');
    const [extensions, setExtensions] = useState([]);
    const [extensionsLoaded, setExtensionsLoaded] = useState(false);
    const [tablespaces, setTablespaces] = useState([]);
    const [tablespacesLoaded, setTablespacesLoaded] = useState(false);

    const handleContextMenu = (e, type, data) => {
        e.preventDefault();
        e.stopPropagation();
        setContextMenu({ x: e.clientX, y: e.clientY, type, data });
    };

    const handleCloseMenu = () => setContextMenu(null);

    const getMenuItems = () => {
        if (!contextMenu) return [];
        const { type, data } = contextMenu;

        if (type === 'table') {
            return [
                { label: 'View/Edit Data', action: () => onMenuAction('create_select_all', data) },
                { label: 'Count Rows', action: () => onMenuAction('count_rows', data) },
                { separator: true },
                { label: '✏ Alter Table…', action: () => onMenuAction('alter_table', data) },
                { label: 'View DDL', action: () => onMenuAction('view_ddl', { type: 'table', name: data }) },
                { separator: true },
                { label: '📥 Import Data…', action: () => onMenuAction('import_data', data) },
                { label: 'Query Tool', action: () => onMenuAction('query_tool', data) },
                { separator: true },
                { label: 'Truncate Table', action: () => onMenuAction('truncate_table', data) },
                { label: '🗑 Drop Table…', action: () => onMenuAction('drop_table', data) },
                { separator: true },
                { label: 'Refresh', action: () => loadTables(activeSchema) },
            ];
        }

        if (type === 'view') {
            return [
                { label: 'View Data', action: () => onMenuAction('create_select_all', data) },
                { separator: true },
                { label: 'View DDL', action: () => onMenuAction('view_ddl', { type: 'view', name: data }) },
                { separator: true },
                { label: 'Query Tool', action: () => onMenuAction('query_tool', data) },
            ];
        }

        if (type === 'function') {
            return [
                { label: 'View DDL', action: () => onMenuAction('view_ddl', { type: 'function', name: data }) },
                { separator: true },
                { label: 'Query Tool', action: () => onMenuAction('query_tool', data) },
            ];
        }

        if (type === 'schemas') {
            return [
                { label: '➕ Create Schema…', action: () => onMenuAction('create_schema', null) },
            ];
        }

        if (type === 'schema_item') {
            return [
                { label: '➕ Create Schema…', action: () => onMenuAction('create_schema', null) },
                { label: '📋 Create Table…', action: () => onMenuAction('create_table', null) },
                { separator: true },
                { label: '🗑 Drop Schema…', action: () => onMenuAction('drop_schema', data) },
            ];
        }

        if (type === 'matview') {
            return [
                { label: 'Query Data', action: () => onMenuAction('create_select_all', data) },
                { separator: true },
                { label: 'View DDL', action: () => onMenuAction('view_ddl', { type: 'view', name: data }) },
                { separator: true },
                { label: '🔄 Refresh View', action: () => onMenuAction('refresh_matview', data) },
            ];
        }

        if (type === 'extension') {
            return [
                { label: '🗑 Drop Extension', action: () => {
                    if (window.confirm(`Drop extension "${data}"?`)) onMenuAction('drop_extension', data);
                }},
            ];
        }

        if (type === 'matview') {
            return [
                { label: 'View DDL', action: () => onMenuAction('view_ddl', { type: 'matview', name: data }) },
                { separator: true },
                { label: 'Refresh', action: () => onMenuAction('refresh_matview', data) },
                { separator: true },
                { label: 'Query Tool', action: () => onMenuAction('query_tool', data) },
            ];
        }

        if (type === 'extension') {
            return [
                { label: '🗑 Drop Extension…', action: () => onMenuAction('drop_extension', data) },
            ];
        }

        if (type === 'database_item') {
            return [
                { label: 'View/Edit Connection', action: () => onMenuAction('edit_connection', data) },
            ];
        }

        return [];
    };

    const dbLabel = connectionInfo?.database || 'postgres';
    const serverLabel = connectionInfo?.server || 'PostgreSQL';

    return (
        <div style={{ height: '100%', overflow: 'auto', background: 'white' }} onClick={handleCloseMenu}>
            <div style={{ padding: '5px', background: '#f5f5f5', borderBottom: '1px solid #ccc', fontSize: '11px', fontWeight: 'bold' }}>
                Object Explorer
            </div>

            {/* Search Bar */}
            <div style={{ padding: '4px 6px', background: '#fafafa', borderBottom: '1px solid #eee', display: 'flex', alignItems: 'center', gap: 4 }}>
                <FaSearch size={10} color="#aaa" />
                <input
                    value={searchText}
                    onChange={e => setSearchText(e.target.value)}
                    placeholder="Filter objects…"
                    style={{ flex: 1, border: 'none', background: 'transparent', fontSize: 11, outline: 'none', color: '#333' }}
                />
                {searchText && (
                    <button onClick={() => setSearchText('')} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#aaa' }}>
                        <FaTimes size={10} />
                    </button>
                )}
            </div>

            {/* Search Results */}
            {searchText.trim() && (() => {
                const q = searchText.toLowerCase();
                const results = [];
                tables.forEach(t => {
                    if (t.table_name.toLowerCase().includes(q))
                        results.push({ type: 'table', name: t.table_name, schema: activeSchema });
                });
                schemas.forEach(s => {
                    if (s.schema_name.toLowerCase().includes(q))
                        results.push({ type: 'schema', name: s.schema_name });
                });
                return (
                    <div style={{ borderBottom: '1px solid #eee', maxHeight: 200, overflow: 'auto', background: 'white' }}>
                        {results.length === 0 ? (
                            <div style={{ padding: '8px 12px', fontSize: 11, color: '#aaa' }}>No results for "{searchText}"</div>
                        ) : results.map((r, i) => (
                            <div key={i}
                                onClick={() => { if (r.type === 'table') onSelectTable(r.name); setSearchText(''); }}
                                style={{ padding: '4px 10px', fontSize: 11, cursor: 'pointer', display: 'flex', gap: 6, alignItems: 'center' }}
                                onMouseEnter={e => e.currentTarget.style.background = '#f0f6ff'}
                                onMouseLeave={e => e.currentTarget.style.background = ''}
                            >
                                <span style={{ color: r.type === 'table' ? '#4287f5' : '#e3c984' }}>
                                    {r.type === 'table' ? '⊞' : '📁'}
                                </span>
                                {r.schema && <span style={{ color: '#888' }}>{r.schema}.</span>}
                                <strong>{r.name}</strong>
                                <span style={{ marginLeft: 'auto', fontSize: 10, color: '#aaa' }}>{r.type}</span>
                            </div>
                        ))}
                    </div>
                );
            })()}

            <TreeItem label="Servers (1)" icon={<FaServer color="#999" />} level={0}>
                <TreeItem label={serverLabel} icon={<FaPlug color="green" />} level={1}>
                    <TreeItem
                        label={`Databases (${databases.length || 1})`}
                        icon={<FaFolder color="#e3c984" />}
                        level={2}
                    >
                        {databases.length > 0 ? databases.map(db => {
                            const isActive = db.datname === activeDatabase;
                            return (
                                <TreeItem
                                    key={db.datname}
                                    label={db.datname}
                                    icon={<FaDatabase color={isActive ? '#4287f5' : '#e3c984'} />}
                                    level={3}
                                    onSelect={() => !isActive && onSwitchDatabase(db.datname)}
                                    onContextMenu={(e) => handleContextMenu(e, 'database_item', db.datname)}
                                >
                                    {isActive && (
                                        <>
                                            <TreeItem
                                                label="Schemas"
                                                icon={<FaFolder color="#e3c984" />}
                                                level={4}
                                                onSelect={() => loadSchemas && loadSchemas()}
                                                onContextMenu={(e) => handleContextMenu(e, 'schemas', null)}
                                            >
                                                {schemas.map(schema => (
                                                    <SchemaNode
                                                        key={schema.schema_name}
                                                        schema={schema.schema_name}
                                                        activeSchema={activeSchema}
                                                        tables={tables}
                                                        loadTables={loadTables}
                                                        loadViews={loadViews}
                                                        loadFunctions={loadFunctions}
                                                        loadSequences={loadSequences}
                                                        loadMatViews={loadMatViews}
                                                        loadColumns={loadColumns}
                                                        loadIndexes={loadIndexes}
                                                        loadTriggers={loadTriggers}
                                                        loadConstraints={loadConstraints}
                                                        selectedTable={selectedTable}
                                                        onSelectTable={onSelectTable}
                                                        handleContextMenu={handleContextMenu}
                                                    />
                                                ))}
                                            </TreeItem>

                                            <TreeItem
                                                label={`Extensions${extensions.length > 0 ? ` (${extensions.length})` : ''}`}
                                                icon={<FaPlug color="#e3c984" />}
                                                level={4}
                                                onExpand={async () => {
                                                    if (!extensionsLoaded && loadExtensions) {
                                                        const data = await loadExtensions();
                                                        setExtensions(data);
                                                        setExtensionsLoaded(true);
                                                    }
                                                }}
                                            >
                                                {extensions.map(ext => (
                                                    <TreeItem
                                                        key={ext.extname}
                                                        label={`${ext.extname} v${ext.extversion}`}
                                                        icon={<FaPlug color="#9370db" size={12} />}
                                                        level={5}
                                                        onContextMenu={(e) => handleContextMenu(e, 'extension', ext.extname)}
                                                    />
                                                ))}
                                            </TreeItem>
                                        </>
                                    )}
                                </TreeItem>
                            );
                        }) : (
                            <TreeItem
                                label={dbLabel}
                                icon={<FaDatabase color="#4287f5" />}
                                level={3}
                                onContextMenu={(e) => handleContextMenu(e, 'database_item', dbLabel)}
                            >
                                <>
                                    <TreeItem
                                        label="Schemas"
                                        icon={<FaFolder color="#e3c984" />}
                                        level={4}
                                        onSelect={() => loadSchemas && loadSchemas()}
                                        onContextMenu={(e) => handleContextMenu(e, 'schemas', null)}
                                    >
                                        {schemas.map(schema => (
                                            <SchemaNode
                                                key={schema.schema_name}
                                                schema={schema.schema_name}
                                                activeSchema={activeSchema}
                                                tables={tables}
                                                loadTables={loadTables}
                                                loadViews={loadViews}
                                                loadFunctions={loadFunctions}
                                                loadSequences={loadSequences}
                                                loadMatViews={loadMatViews}
                                                loadColumns={loadColumns}
                                                loadIndexes={loadIndexes}
                                                loadTriggers={loadTriggers}
                                                loadConstraints={loadConstraints}
                                                selectedTable={selectedTable}
                                                onSelectTable={onSelectTable}
                                                handleContextMenu={handleContextMenu}
                                            />
                                        ))}
                                    </TreeItem>

                                    <TreeItem
                                        label={`Extensions${extensions.length > 0 ? ` (${extensions.length})` : ''}`}
                                        icon={<FaPlug color="#e3c984" />}
                                        level={4}
                                        onExpand={async () => {
                                            if (!extensionsLoaded && loadExtensions) {
                                                const data = await loadExtensions();
                                                setExtensions(data);
                                                setExtensionsLoaded(true);
                                            }
                                        }}
                                    >
                                        {extensions.map(ext => (
                                            <TreeItem
                                                key={ext.extname}
                                                label={`${ext.extname} v${ext.extversion}`}
                                                icon={<FaPlug color="#9370db" size={12} />}
                                                level={5}
                                                onContextMenu={(e) => handleContextMenu(e, 'extension', ext.extname)}
                                            />
                                        ))}
                                    </TreeItem>
                                </>
                            </TreeItem>
                        )}
                    </TreeItem>

                    <TreeItem
                        label="Tablespaces"
                        icon={<FaHdd color="#e3c984" />}
                        level={2}
                        onExpand={async () => {
                            if (!tablespacesLoaded && loadTablespaces) {
                                const data = await loadTablespaces();
                                setTablespaces(data);
                                setTablespacesLoaded(true);
                            }
                        }}
                    >
                        {tablespaces.map(ts => (
                            <TreeItem
                                key={ts.spcname}
                                label={`${ts.spcname} (${ts.size})`}
                                icon={<FaHdd color="#888" size={12} />}
                                level={3}
                            />
                        ))}
                    </TreeItem>
                </TreeItem>
            </TreeItem>

            {contextMenu && (
                <ContextMenu
                    x={contextMenu.x}
                    y={contextMenu.y}
                    items={getMenuItems()}
                    onClose={handleCloseMenu}
                />
            )}
        </div>
    );
};

export default Sidebar;
