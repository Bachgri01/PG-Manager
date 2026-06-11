import React, { useState } from 'react';
import { FaChevronRight, FaChevronDown } from 'react-icons/fa';

const TreeItem = ({ label, icon, children, level = 0, onSelect, selected, onContextMenu, ...props }) => {
    const [expanded, setExpanded] = useState(false);

    const hasChildren = React.Children.count(children) > 0;

    const handleToggle = (e) => {
        e.stopPropagation();
        if (hasChildren || props.onExpand) {
            const newExpanded = !expanded;
            setExpanded(newExpanded);
            if (newExpanded && props.onExpand) {
                props.onExpand();
            }
        }
    };

    const handleClick = (e) => {
        e.stopPropagation();
        if (onSelect) onSelect();
        // Auto expand on click if it has children and is collapsed
        if (hasChildren && !expanded) {
            setExpanded(true);
        }
    };

    return (
        <div>
            <div
                className={`tree-item ${selected ? 'selected' : ''}`}
                style={{ paddingLeft: `${level * 16 + 4}px` }}
                onClick={handleClick}
                onContextMenu={(e) => {
                    if (onSelect) onSelect(); // Select the item on right click too
                    if (onContextMenu) onContextMenu(e);
                }}
            >
                <div style={{ width: 16, display: 'flex', justifyContent: 'center', marginRight: 4 }} onClick={handleToggle}>
                    {(hasChildren || props.onExpand) && (expanded ? <FaChevronDown size={10} color="#666" /> : <FaChevronRight size={10} color="#666" />)}
                </div>
                <div style={{ marginRight: 6, display: 'flex', alignItems: 'center' }}>{icon}</div>
                <span>{label}</span>
            </div>
            {expanded && children}
        </div>
    );
};

export default TreeItem;
