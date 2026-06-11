import React, { useState } from 'react';
import TreeItem from './TreeItem';
import TableNode from './TableNode';
import ViewNode from './ViewNode';
import FunctionNode from './FunctionNode';
import MaterializedViewNode from './MaterializedViewNode';
import { FaFolder } from 'react-icons/fa';
import { VscSymbolMethod } from 'react-icons/vsc';

const SchemaNode = ({
    schema,
    loadTables,
    loadViews,
    loadFunctions,
    loadSequences,
    loadMatViews,
    loadColumns,
    loadIndexes,
    loadTriggers,
    loadConstraints,
    activeSchema,
    tables,
    selectedTable,
    onSelectTable,
    handleContextMenu,
}) => {
    const [views, setViews] = useState([]);
    const [functions, setFunctions] = useState([]);
    const [sequences, setSequences] = useState([]);
    const [matviews, setMatviews] = useState([]);
    const [viewsLoaded, setViewsLoaded] = useState(false);
    const [functionsLoaded, setFunctionsLoaded] = useState(false);
    const [sequencesLoaded, setSequencesLoaded] = useState(false);
    const [matviewsLoaded, setMatviewsLoaded] = useState(false);

    const isActive = activeSchema === schema;

    const handleLoadViews = async () => {
        if (viewsLoaded) return;
        const data = await loadViews(schema);
        setViews(data);
        setViewsLoaded(true);
    };

    const handleLoadFunctions = async () => {
        if (functionsLoaded) return;
        const data = await loadFunctions(schema);
        setFunctions(data);
        setFunctionsLoaded(true);
    };

    const handleLoadSequences = async () => {
        if (sequencesLoaded) return;
        const data = await loadSequences(schema);
        setSequences(data);
        setSequencesLoaded(true);
    };

    const handleLoadMatViews = async () => {
        if (matviewsLoaded) return;
        if (!loadMatViews) return;
        const data = await loadMatViews(schema);
        setMatviews(data);
        setMatviewsLoaded(true);
    };

    return (
        <TreeItem
            label={schema}
            icon={<FaFolder color="#e3c984" />}
            level={5}
            onSelect={() => loadTables(schema)}
            onContextMenu={(e) => handleContextMenu(e, 'schema_item', schema)}
        >
            {isActive && (
                <>
                    <TreeItem
                        label={`Tables (${tables.length})`}
                        icon={<FaFolder color="#e3c984" />}
                        level={6}
                    >
                        {tables.map(table => (
                            <TableNode
                                key={table.table_name}
                                table={table.table_name}
                                schema={schema}
                                selected={selectedTable === table.table_name}
                                onSelect={() => onSelectTable(table.table_name)}
                                onContextMenu={(e) => handleContextMenu(e, 'table', table.table_name)}
                                loadColumns={loadColumns}
                                loadIndexes={loadIndexes}
                                loadTriggers={loadTriggers}
                                loadConstraints={loadConstraints}
                            />
                        ))}
                    </TreeItem>

                    <TreeItem
                        label="Views"
                        icon={<FaFolder color="#e3c984" />}
                        level={6}
                        onExpand={handleLoadViews}
                    >
                        {views.map(v => (
                            <ViewNode
                                key={v.view_name}
                                view={v.view_name}
                                schema={schema}
                                onContextMenu={(e) => handleContextMenu(e, 'view', v.view_name)}
                            />
                        ))}
                    </TreeItem>

                    <TreeItem
                        label="Functions"
                        icon={<FaFolder color="#e3c984" />}
                        level={6}
                        onExpand={handleLoadFunctions}
                    >
                        {functions.map(fn => (
                            <FunctionNode
                                key={`${fn.routine_name}(${fn.arguments})`}
                                func={fn}
                                schema={schema}
                                onContextMenu={(e) => handleContextMenu(e, 'function', fn.routine_name)}
                            />
                        ))}
                    </TreeItem>

                    <TreeItem
                        label="Sequences"
                        icon={<FaFolder color="#e3c984" />}
                        level={6}
                        onExpand={handleLoadSequences}
                    >
                        {sequences.map(seq => (
                            <TreeItem
                                key={seq.sequence_name}
                                label={seq.sequence_name}
                                icon={<VscSymbolMethod color="#9370db" size={14} />}
                                level={7}
                            />
                        ))}
                    </TreeItem>

                    <TreeItem
                        label={`Materialized Views${matviews.length > 0 ? ` (${matviews.length})` : ''}`}
                        icon={<FaFolder color="#e3c984" />}
                        level={6}
                        onExpand={handleLoadMatViews}
                    >
                        {matviews.map(mv => (
                            <MaterializedViewNode
                                key={mv.matviewname}
                                view={mv.matviewname}
                                schema={schema}
                                ispopulated={mv.ispopulated}
                                onContextMenu={(e) => handleContextMenu(e, 'matview', mv.matviewname)}
                            />
                        ))}
                    </TreeItem>
                </>
            )}
        </TreeItem>
    );
};

export default SchemaNode;
