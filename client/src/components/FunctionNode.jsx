import React from 'react';
import TreeItem from './TreeItem';
import { VscSymbolMethod } from 'react-icons/vsc';

const FunctionNode = ({ func, schema, onContextMenu }) => {
    const label = func.arguments
        ? `${func.routine_name}(${func.arguments})`
        : `${func.routine_name}()`;
    const color = func.routine_type === 'PROCEDURE' ? '#e07b39' : '#2e8b57';

    return (
        <TreeItem
            label={label}
            icon={<VscSymbolMethod color={color} size={14} />}
            level={7}
            onContextMenu={onContextMenu}
        />
    );
};

export default FunctionNode;
