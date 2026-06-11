import React, { useState } from 'react';

const COST_COLORS = {
    low: '#2e8b57',
    medium: '#e07b39',
    high: '#c0392b',
};

const getCostColor = (cost, maxCost) => {
    const ratio = cost / maxCost;
    if (ratio < 0.3) return COST_COLORS.low;
    if (ratio < 0.7) return COST_COLORS.medium;
    return COST_COLORS.high;
};

const getMaxCost = (node) => {
    let max = node['Total Cost'] || 0;
    if (node.Plans) {
        for (const child of node.Plans) {
            max = Math.max(max, getMaxCost(child));
        }
    }
    return max;
};

const NODE_ICONS = {
    'Seq Scan': '⬛',
    'Index Scan': '🔍',
    'Index Only Scan': '🔍',
    'Bitmap Heap Scan': '🗺',
    'Bitmap Index Scan': '🗺',
    'Hash Join': '🔗',
    'Merge Join': '🔗',
    'Nested Loop': '🔄',
    'Hash': '#️⃣',
    'Sort': '↕',
    'Aggregate': 'Σ',
    'Gather': '🔀',
    'Gather Merge': '🔀',
    'Limit': '✂',
    'Unique': '◇',
    'Append': '+',
    'Result': '→',
};

const PlanNode = ({ node, depth = 0, maxCost }) => {
    const [collapsed, setCollapsed] = useState(false);
    const nodeType = node['Node Type'] || 'Unknown';
    const totalCost = node['Total Cost'] || 0;
    const startupCost = node['Startup Cost'] || 0;
    const rows = node['Plan Rows'] || 0;
    const actualRows = node['Actual Rows'];
    const actualTime = node['Actual Total Time'];
    const children = node.Plans || [];
    const icon = NODE_ICONS[nodeType] || '○';
    const costColor = getCostColor(totalCost, maxCost);

    const widthPct = Math.max(8, Math.min(100, (totalCost / maxCost) * 100));

    return (
        <div style={{ marginBottom: 4 }}>
            <div
                style={{
                    marginLeft: depth * 20,
                    border: '1px solid #ddd',
                    borderRadius: 4,
                    background: 'white',
                    overflow: 'hidden',
                    boxShadow: '0 1px 3px rgba(0,0,0,.06)',
                }}
            >
                {/* Cost bar */}
                <div style={{ height: 3, background: '#f0f0f0' }}>
                    <div style={{ height: '100%', width: `${widthPct}%`, background: costColor, transition: 'width .3s' }} />
                </div>

                {/* Node header */}
                <div
                    style={{ display: 'flex', alignItems: 'center', padding: '5px 8px', cursor: children.length ? 'pointer' : 'default', gap: 6 }}
                    onClick={() => children.length && setCollapsed(v => !v)}
                >
                    <span style={{ fontSize: 14 }}>{icon}</span>
                    <span style={{ fontWeight: 600, fontSize: 12, color: '#222', flex: 1 }}>
                        {nodeType}
                        {node['Relation Name'] && <span style={{ color: '#0066cc', marginLeft: 6 }}>on {node['Schema'] ? `${node['Schema']}.` : ''}{node['Relation Name']}</span>}
                        {node['Index Name'] && <span style={{ color: '#888', marginLeft: 6, fontSize: 11 }}>using {node['Index Name']}</span>}
                        {node['Alias'] && node['Alias'] !== node['Relation Name'] && (
                            <span style={{ color: '#888', marginLeft: 4, fontSize: 11 }}>as {node['Alias']}</span>
                        )}
                    </span>

                    {/* Stats badges */}
                    <span style={{ fontSize: 10, background: '#f5f5f5', borderRadius: 3, padding: '1px 5px', color: costColor, fontFamily: 'monospace' }}>
                        cost={startupCost.toFixed(2)}..{totalCost.toFixed(2)}
                    </span>
                    <span style={{ fontSize: 10, background: '#f5f5f5', borderRadius: 3, padding: '1px 5px', color: '#555', fontFamily: 'monospace' }}>
                        rows≈{rows}
                    </span>
                    {actualRows !== undefined && (
                        <span style={{ fontSize: 10, background: actualRows === rows ? '#e8f5e9' : '#fff3e0', borderRadius: 3, padding: '1px 5px', fontFamily: 'monospace', color: '#333' }}>
                            actual={actualRows}
                        </span>
                    )}
                    {actualTime !== undefined && (
                        <span style={{ fontSize: 10, background: '#e3f2fd', borderRadius: 3, padding: '1px 5px', fontFamily: 'monospace', color: '#0066cc' }}>
                            {actualTime.toFixed(3)} ms
                        </span>
                    )}

                    {children.length > 0 && (
                        <span style={{ fontSize: 10, color: '#aaa', marginLeft: 4 }}>
                            {collapsed ? '▶' : '▼'}
                        </span>
                    )}
                </div>

                {/* Filter / Join condition */}
                {(node['Filter'] || node['Join Filter'] || node['Index Cond'] || node['Hash Cond'] || node['Recheck Cond']) && (
                    <div style={{ padding: '2px 8px 5px 28px', fontSize: 11, color: '#555', fontFamily: 'monospace', background: '#fafafa', borderTop: '1px solid #f0f0f0' }}>
                        {node['Filter'] && <div><strong>Filter:</strong> {node['Filter']}</div>}
                        {node['Join Filter'] && <div><strong>Join Filter:</strong> {node['Join Filter']}</div>}
                        {node['Index Cond'] && <div><strong>Index Cond:</strong> {node['Index Cond']}</div>}
                        {node['Hash Cond'] && <div><strong>Hash Cond:</strong> {node['Hash Cond']}</div>}
                        {node['Recheck Cond'] && <div><strong>Recheck Cond:</strong> {node['Recheck Cond']}</div>}
                    </div>
                )}
            </div>

            {/* Children */}
            {!collapsed && children.map((child, i) => (
                <PlanNode key={i} node={child} depth={depth + 1} maxCost={maxCost} />
            ))}
        </div>
    );
};

const ExplainPanel = ({ plan }) => {
    const [viewMode, setViewMode] = useState('visual'); // 'visual' | 'json'

    if (!plan || !plan[0]?.Plan) {
        return <div style={{ padding: 20, color: '#aaa', fontSize: 12 }}>No explain plan available.</div>;
    }

    const root = plan[0].Plan;
    const maxCost = getMaxCost(root);
    const totalTime = plan[0]['Execution Time'] || plan[0]['Planning Time'];

    return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {/* Toolbar */}
            <div style={{ padding: '4px 10px', background: '#f5f5f5', borderBottom: '1px solid #ddd', display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                <strong>Query Plan</strong>
                {plan[0]['Execution Time'] && (
                    <span style={{ color: '#0066cc' }}>⏱ Execution: {plan[0]['Execution Time'].toFixed(3)} ms</span>
                )}
                {plan[0]['Planning Time'] && (
                    <span style={{ color: '#888' }}>Planning: {plan[0]['Planning Time'].toFixed(3)} ms</span>
                )}
                <span style={{ flex: 1 }} />
                <button
                    onClick={() => setViewMode('visual')}
                    style={{ fontSize: 11, padding: '2px 8px', border: '1px solid #ccc', borderRadius: 3, background: viewMode === 'visual' ? '#0066cc' : 'white', color: viewMode === 'visual' ? 'white' : '#333', cursor: 'pointer' }}
                >
                    Visual
                </button>
                <button
                    onClick={() => setViewMode('json')}
                    style={{ fontSize: 11, padding: '2px 8px', border: '1px solid #ccc', borderRadius: 3, background: viewMode === 'json' ? '#0066cc' : 'white', color: viewMode === 'json' ? 'white' : '#333', cursor: 'pointer' }}
                >
                    JSON
                </button>
            </div>

            {/* Content */}
            <div style={{ flex: 1, overflow: 'auto', padding: 10 }}>
                {viewMode === 'visual' ? (
                    <PlanNode node={root} depth={0} maxCost={maxCost} />
                ) : (
                    <pre style={{ fontSize: 11, fontFamily: 'monospace', color: '#333', margin: 0 }}>
                        {JSON.stringify(plan, null, 2)}
                    </pre>
                )}
            </div>
        </div>
    );
};

export default ExplainPanel;
