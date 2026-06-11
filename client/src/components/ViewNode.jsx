import React from 'react';
import TreeItem from './TreeItem';
import { VscEye } from 'react-icons/vsc';

const ViewNode = ({ view, schema, onContextMenu }) => {
    return (
        <TreeItem
            label={view}
            icon={<VscEye color="#4287f5" size={14} />}
            level={7}
            onContextMenu={onContextMenu}
        />
    );
};

export default ViewNode;
