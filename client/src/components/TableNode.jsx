import React, { useState } from 'react';
import TreeItem from './TreeItem';
import { VscTable, VscSymbolKeyword } from "react-icons/vsc";
import { FaColumns, FaHashtag, FaFont, FaCalendar, FaKey, FaLink } from 'react-icons/fa';
import { MdOutlineSpeed } from 'react-icons/md';
import { VscSymbolEvent } from 'react-icons/vsc';

const TableNode = ({ table, schema, loadColumns, loadIndexes, loadTriggers, loadConstraints, selected, onSelect, onContextMenu }) => {
    const [columns, setColumns] = useState([]);
    const [indexes, setIndexes] = useState([]);
    const [triggers, setTriggers] = useState([]);
    const [constraints, setConstraints] = useState([]);
    const [columnsLoaded, setColumnsLoaded] = useState(false);
    const [indexesLoaded, setIndexesLoaded] = useState(false);
    const [triggersLoaded, setTriggersLoaded] = useState(false);
    const [constraintsLoaded, setConstraintsLoaded] = useState(false);

    const getIconForType = (type) => {
        if (type.includes('int') || type.includes('numeric') || type.includes('float')) return <FaHashtag size={10} color="#666" />;
        if (type.includes('char') || type.includes('text')) return <FaFont size={10} color="#666" />;
        if (type.includes('date') || type.includes('time')) return <FaCalendar size={10} color="#666" />;
        return <VscSymbolKeyword size={10} color="#666" />;
    };

    const getConstraintIcon = (type) => {
        if (type === 'PRIMARY KEY') return <FaKey size={10} color="#f5a623" />;
        if (type === 'FOREIGN KEY') return <FaLink size={10} color="#4287f5" />;
        return <FaKey size={10} color="#999" />;
    };

    return (
        <TreeItem
            label={table}
            icon={<VscTable color="#4287f5" />}
            level={7}
            selected={selected}
            onSelect={onSelect}
            onContextMenu={onContextMenu}
        >
            <TreeItem
                label={`Columns${columns.length > 0 ? ` (${columns.length})` : ''}`}
                icon={<FaColumns color="#e3c984" />}
                level={8}
                onExpand={async () => {
                    if (columnsLoaded) return;
                    const cols = await loadColumns(table);
                    setColumns(cols);
                    setColumnsLoaded(true);
                }}
            >
                {columns.map(col => (
                    <TreeItem
                        key={col.column_name}
                        label={`${col.column_name} (${col.data_type})`}
                        icon={getIconForType(col.data_type)}
                        level={9}
                        onSelect={() => {}}
                    />
                ))}
            </TreeItem>

            <TreeItem
                label={`Indexes${indexes.length > 0 ? ` (${indexes.length})` : ''}`}
                icon={<MdOutlineSpeed color="#e3c984" size={14} />}
                level={8}
                onExpand={async () => {
                    if (indexesLoaded) return;
                    const data = await loadIndexes(schema, table);
                    setIndexes(data);
                    setIndexesLoaded(true);
                }}
            >
                {indexes.map(idx => (
                    <TreeItem
                        key={idx.indexname}
                        label={idx.indexname}
                        icon={<FaKey size={10} color={idx.is_primary ? '#f5a623' : idx.is_unique ? '#2e8b57' : '#999'} />}
                        level={9}
                        onSelect={() => {}}
                    />
                ))}
            </TreeItem>

            <TreeItem
                label={`Triggers${triggers.length > 0 ? ` (${triggers.length})` : ''}`}
                icon={<VscSymbolEvent color="#e3c984" size={14} />}
                level={8}
                onExpand={async () => {
                    if (triggersLoaded) return;
                    const data = await loadTriggers(schema, table);
                    setTriggers(data);
                    setTriggersLoaded(true);
                }}
            >
                {triggers.map(trg => (
                    <TreeItem
                        key={trg.trigger_name}
                        label={`${trg.trigger_name} (${trg.action_timing} ${trg.event_manipulation})`}
                        icon={<VscSymbolEvent size={10} color="#e07b39" />}
                        level={9}
                        onSelect={() => {}}
                    />
                ))}
            </TreeItem>

            <TreeItem
                label={`Constraints${constraints.length > 0 ? ` (${constraints.length})` : ''}`}
                icon={<FaKey color="#e3c984" size={12} />}
                level={8}
                onExpand={async () => {
                    if (constraintsLoaded) return;
                    const data = await loadConstraints(schema, table);
                    setConstraints(data);
                    setConstraintsLoaded(true);
                }}
            >
                {constraints.map(con => (
                    <TreeItem
                        key={con.constraint_name}
                        label={`${con.constraint_name} (${con.constraint_type})`}
                        icon={getConstraintIcon(con.constraint_type)}
                        level={9}
                        onSelect={() => {}}
                    />
                ))}
            </TreeItem>
        </TreeItem>
    );
};

export default TableNode;
