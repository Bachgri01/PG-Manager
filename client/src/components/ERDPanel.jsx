import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';

const TABLE_WIDTH = 200;
const ROW_HEIGHT = 24;
const HEADER_HEIGHT = 32;

const getTableHeight = (cols) => HEADER_HEIGHT + cols.length * ROW_HEIGHT;

const TYPE_COLORS = {
    integer: '#6495ed', bigint: '#6495ed', smallint: '#6495ed',
    numeric: '#20b2aa', float: '#20b2aa', real: '#20b2aa',
    text: '#da70d6', varchar: '#da70d6', char: '#da70d6', character: '#da70d6',
    boolean: '#3cb371',
    date: '#ff8c00', timestamp: '#ff8c00', time: '#ff8c00',
    json: '#cd853f', jsonb: '#cd853f',
    uuid: '#9370db',
};

const getTypeColor = (type) => {
    const t = type?.toLowerCase() || '';
    for (const [key, color] of Object.entries(TYPE_COLORS)) {
        if (t.includes(key)) return color;
    }
    return '#888';
};

const ERDPanel = ({ sessionId, schema, tables, loadColumns, onClose }) => {
    const [nodes, setNodes] = useState([]);
    const [edges, setEdges] = useState([]);
    const [loading, setLoading] = useState(true);
    const [dragging, setDragging] = useState(null);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 20, y: 20 });
    const [isPanning, setIsPanning] = useState(false);
    const [showTypes, setShowTypes] = useState(true);
    const panStart = useRef(null);
    const svgRef = useRef(null);

    useEffect(() => {
        const loadERD = async () => {
            setLoading(true);
            try {
                // Load columns for all tables
                const tableData = await Promise.all(
                    tables.map(async (t, i) => {
                        const cols = await loadColumns(t.table_name);
                        return {
                            id: t.table_name,
                            x: 40 + (i % 4) * (TABLE_WIDTH + 60),
                            y: 40 + Math.floor(i / 4) * 220,
                            columns: cols,
                        };
                    })
                );

                // Load constraints to build edges
                const constraintRes = await axios.get('/api/constraints', {
                    params: { sessionId, schema }
                }).catch(() => ({ data: [] }));

                const fkEdges = [];
                const fkRows = constraintRes.data.filter(c => c.constraint_type === 'FOREIGN KEY');
                fkRows.forEach(fk => {
                    if (fk.foreign_table && fk.column_name && fk.foreign_column) {
                        fkEdges.push({
                            id: fk.constraint_name,
                            from: fk.table_name || '',
                            to: fk.foreign_table,
                            fromCol: fk.column_name,
                            toCol: fk.foreign_column,
                        });
                    }
                });

                setNodes(tableData);
                setEdges(fkEdges);
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        loadERD();
    }, [sessionId, schema, tables]);

    const handleMouseDown = (e, nodeId) => {
        e.stopPropagation();
        const node = nodes.find(n => n.id === nodeId);
        setDragging(nodeId);
        setOffset({ x: e.clientX - node.x * zoom - pan.x, y: e.clientY - node.y * zoom - pan.y });
    };

    const handleMouseMove = (e) => {
        if (dragging) {
            const newX = (e.clientX - offset.x - pan.x) / zoom;
            const newY = (e.clientY - offset.y - pan.y) / zoom;
            setNodes(ns => ns.map(n => n.id === dragging ? { ...n, x: Math.max(0, newX), y: Math.max(0, newY) } : n));
        } else if (isPanning && panStart.current) {
            const dx = e.clientX - panStart.current.x;
            const dy = e.clientY - panStart.current.y;
            panStart.current = { x: e.clientX, y: e.clientY };
            setPan(p => ({ x: p.x + dx, y: p.y + dy }));
        }
    };

    const handleMouseUp = () => {
        setDragging(null);
        setIsPanning(false);
        panStart.current = null;
    };

    const handleSvgMouseDown = (e) => {
        if (e.target === svgRef.current) {
            setIsPanning(true);
            panStart.current = { x: e.clientX, y: e.clientY };
        }
    };

    const handleWheel = (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        setZoom(z => Math.min(2.5, Math.max(0.3, z * factor)));
    };

    const getEdgePath = (edge) => {
        const from = nodes.find(n => n.id === edge.from);
        const to = nodes.find(n => n.id === edge.to);
        if (!from || !to) return null;
        const fromColIdx = from.columns.findIndex(c => c.column_name === edge.fromCol);
        const toColIdx = to.columns.findIndex(c => c.column_name === edge.toCol);
        const x1 = from.x + TABLE_WIDTH;
        const y1 = from.y + HEADER_HEIGHT + (fromColIdx >= 0 ? fromColIdx * ROW_HEIGHT + ROW_HEIGHT / 2 : ROW_HEIGHT / 2);
        const x2 = to.x;
        const y2 = to.y + HEADER_HEIGHT + (toColIdx >= 0 ? toColIdx * ROW_HEIGHT + ROW_HEIGHT / 2 : ROW_HEIGHT / 2);
        const cx = (x1 + x2) / 2;
        return { x1, y1, x2, y2, cx, path: `M ${x1} ${y1} C ${cx} ${y1} ${cx} ${y2} ${x2} ${y2}` };
    };

    const exportPNG = () => {
        const svgEl = svgRef.current;
        if (!svgEl) return;

        const bbox = svgEl.getBoundingClientRect();
        const svgData = new XMLSerializer().serializeToString(svgEl);

        const canvas = document.createElement('canvas');
        const scale = 2; // Retina
        canvas.width = bbox.width * scale;
        canvas.height = bbox.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.scale(scale, scale);
        ctx.fillStyle = '#1e2030';
        ctx.fillRect(0, 0, bbox.width, bbox.height);

        const img = new Image();
        const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        img.onload = () => {
            ctx.drawImage(img, 0, 0);
            URL.revokeObjectURL(url);
            canvas.toBlob(pngBlob => {
                const a = document.createElement('a');
                a.download = 'erd_diagram.png';
                a.href = URL.createObjectURL(pngBlob);
                a.click();
            }, 'image/png');
        };
        img.src = url;
    };

    const autoLayout = () => {
        const n = nodes.length;
        if (n === 0) return;

        if (n <= 8) {
            const cx = 600, cy = 400, radius = 300;
            setNodes(prev => prev.map((node, i) => {
                const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
                return {
                    ...node,
                    x: cx + radius * Math.cos(angle),
                    y: cy + radius * Math.sin(angle),
                };
            }));
        } else {
            const cols = Math.ceil(Math.sqrt(n));
            setNodes(prev => prev.map((node, i) => ({
                ...node,
                x: 50 + (i % cols) * 260,
                y: 50 + Math.floor(i / cols) * 210,
            })));
        }
    };

    return (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 30 }}>
            <div style={{ background: '#f0f2f5', width: '95%', height: '88vh', borderRadius: 8, boxShadow: '0 16px 48px rgba(0,0,0,.3)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {/* Header */}
                <div style={{ background: '#1e3a5f', color: 'white', padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '8px 8px 0 0', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 16 }}>◈</span>
                    <strong style={{ fontSize: 13 }}>Entity-Relationship Diagram — {schema}</strong>
                    <span style={{ flex: 1 }} />
                    <span style={{ fontSize: 11, color: '#aaa' }}>Drag · Scroll to zoom · Pan</span>
                    <span style={{ fontSize: 11, color: '#aac4e8', background: 'rgba(255,255,255,.1)', borderRadius: 4, padding: '2px 8px' }}>{nodes.length} tables</span>
                    <button onClick={() => { setZoom(1); setPan({ x: 20, y: 20 }); }} style={{ fontSize: 11, background: 'rgba(255,255,255,.15)', border: 'none', color: 'white', borderRadius: 4, padding: '3px 8px', cursor: 'pointer' }}>↺ Reset Zoom</button>
                    <button onClick={autoLayout} style={{ fontSize: 11, background: 'rgba(255,255,255,.15)', border: 'none', color: 'white', borderRadius: 4, padding: '3px 8px', cursor: 'pointer' }}>⊞ Auto Layout</button>
                    <button onClick={exportPNG} style={{ fontSize: 11, background: 'rgba(255,255,255,.15)', border: 'none', color: 'white', borderRadius: 4, padding: '3px 8px', cursor: 'pointer' }}>📷 Export PNG</button>
                    <button onClick={() => setShowTypes(v => !v)} style={{ fontSize: 11, background: showTypes ? 'rgba(100,200,100,.3)' : 'rgba(255,255,255,.15)', border: showTypes ? '1px solid rgba(100,200,100,.6)' : '1px solid transparent', color: 'white', borderRadius: 4, padding: '3px 8px', cursor: 'pointer' }}>👁 Types</button>
                    <button onClick={onClose} style={{ background: 'rgba(255,255,255,.15)', border: 'none', color: 'white', borderRadius: 4, padding: '4px 10px', cursor: 'pointer', fontSize: 13, fontWeight: 'bold' }}>✕</button>
                </div>

                {loading ? (
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#888', fontSize: 13 }}>
                        Loading schema…
                    </div>
                ) : (
                    <svg
                        ref={svgRef}
                        style={{ flex: 1, cursor: isPanning ? 'grabbing' : 'grab' }}
                        onMouseMove={handleMouseMove}
                        onMouseUp={handleMouseUp}
                        onMouseDown={handleSvgMouseDown}
                        onWheel={handleWheel}
                    >
                        <defs>
                            <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                                <polygon points="0 0, 10 3.5, 0 7" fill="#4287f5" opacity="0.8" />
                            </marker>
                        </defs>

                        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                            {/* Edges */}
                            {edges.map(edge => {
                                const ep = getEdgePath(edge);
                                if (!ep) return null;
                                return (
                                    <g key={edge.id}>
                                        <path
                                            d={ep.path}
                                            fill="none"
                                            stroke="#4287f5"
                                            strokeWidth={1.5}
                                            strokeOpacity={0.7}
                                            strokeDasharray="5,3"
                                            markerEnd="url(#arrowhead)"
                                        />
                                    </g>
                                );
                            })}

                            {/* Table Nodes */}
                            {nodes.map(node => {
                                const tableH = getTableHeight(node.columns);
                                return (
                                    <g key={node.id} transform={`translate(${node.x}, ${node.y})`}
                                        onMouseDown={(e) => handleMouseDown(e, node.id)}
                                        style={{ cursor: 'grab' }}>
                                        {/* Shadow */}
                                        <rect x={3} y={3} width={TABLE_WIDTH} height={tableH} rx={4} fill="rgba(0,0,0,.15)" />
                                        {/* Body */}
                                        <rect x={0} y={0} width={TABLE_WIDTH} height={tableH} rx={4} fill="white" stroke="#c8d0d8" strokeWidth={1} />
                                        {/* Header */}
                                        <rect x={0} y={0} width={TABLE_WIDTH} height={HEADER_HEIGHT} rx={4} fill="#1e3a5f" />
                                        <rect x={0} y={HEADER_HEIGHT - 4} width={TABLE_WIDTH} height={4} fill="#1e3a5f" />
                                        <text x={TABLE_WIDTH / 2} y={HEADER_HEIGHT / 2 + 5} textAnchor="middle" fill="white" fontSize={12} fontWeight="bold" fontFamily="sans-serif">
                                            {node.id}
                                        </text>

                                        {/* Columns */}
                                        {node.columns.map((col, ci) => {
                                            const y = HEADER_HEIGHT + ci * ROW_HEIGHT;
                                            const isPK = col.column_name === 'id' || col.column_name.endsWith('_id');
                                            return (
                                                <g key={col.column_name}>
                                                    <rect x={0} y={y} width={TABLE_WIDTH} height={ROW_HEIGHT}
                                                        fill={ci % 2 === 0 ? '#fafbfc' : 'white'}
                                                        stroke="#eee" strokeWidth={0.5} />
                                                    {isPK && (
                                                        <text x={8} y={y + ROW_HEIGHT / 2 + 4} fontSize={9} fill="#f5a623">🔑</text>
                                                    )}
                                                    <text x={isPK ? 22 : 8} y={y + ROW_HEIGHT / 2 + 4} fontSize={11} fill="#333" fontFamily="monospace">
                                                        {col.column_name}
                                                    </text>
                                                    {showTypes && (
                                                        <text x={TABLE_WIDTH - 6} y={y + ROW_HEIGHT / 2 + 4} fontSize={9} fill={getTypeColor(col.data_type)} textAnchor="end" fontFamily="monospace">
                                                            {col.data_type?.replace('character varying', 'varchar').replace('timestamp without time zone', 'timestamp')}
                                                        </text>
                                                    )}
                                                </g>
                                            );
                                        })}
                                    </g>
                                );
                            })}
                        </g>
                    </svg>
                )}
            </div>
        </div>
    );
};

export default ERDPanel;
