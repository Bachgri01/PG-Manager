import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { FaUser, FaUserPlus, FaTrash, FaKey, FaShieldAlt } from 'react-icons/fa';

const RolesPanel = ({ sessionId, onClose }) => {
  const [roles, setRoles] = useState([]);
  const [selectedRole, setSelectedRole] = useState(null);
  const [rolePrivileges, setRolePrivileges] = useState([]);
  const [activeTab, setActiveTab] = useState('roles');
  const [createForm, setCreateForm] = useState({
    name: '',
    password: '',
    canLogin: false,
    isSuperuser: false,
    canCreateDB: false,
    canCreateRole: false,
    inherit: true,
  });
  const [grantForm, setGrantForm] = useState({ privilege: 'SELECT', table: '' });
  const [revokeForm, setRevokeForm] = useState({ privilege: 'SELECT', table: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchRoles();
  }, []);

  const fetchRoles = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axios.get('/api/roles', { params: { sessionId } });
      setRoles(res.data || []);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to load roles');
    } finally {
      setLoading(false);
    }
  };

  const fetchPrivileges = async (roleName) => {
    setLoading(true);
    setError('');
    try {
      const res = await axios.get('/api/role/privileges', {
        params: { sessionId, role: roleName },
      });
      setRolePrivileges(res.data || []);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to load privileges');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectRole = (role) => {
    setSelectedRole(role);
    setActiveTab('privileges');
    fetchPrivileges(role.rolname);
  };

  const handleDropRole = async (roleName, e) => {
    e.stopPropagation();
    if (!window.confirm(`Are you sure you want to drop role "${roleName}"?`)) return;
    setLoading(true);
    setError('');
    try {
      await axios.delete('/api/role/drop', { data: { sessionId, name: roleName } });
      if (selectedRole && selectedRole.rolname === roleName) {
        setSelectedRole(null);
        setRolePrivileges([]);
        setActiveTab('roles');
      }
      await fetchRoles();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to drop role');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateFormChange = (e) => {
    const { name, value, type, checked } = e.target;
    setCreateForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleCreateRole = async (e) => {
    e.preventDefault();
    if (!createForm.name.trim()) {
      setError('Role name is required');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await axios.post('/api/role/create', { sessionId, ...createForm });
      setCreateForm({
        name: '',
        password: '',
        canLogin: false,
        isSuperuser: false,
        canCreateDB: false,
        canCreateRole: false,
        inherit: true,
      });
      setActiveTab('roles');
      await fetchRoles();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to create role');
    } finally {
      setLoading(false);
    }
  };

  const handleGrant = async (e) => {
    e.preventDefault();
    if (!grantForm.table.trim()) {
      setError('Table name is required for GRANT');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await axios.post('/api/grant', {
        sessionId,
        role: selectedRole.rolname,
        privilege: grantForm.privilege,
        table: grantForm.table,
      });
      setGrantForm({ privilege: 'SELECT', table: '' });
      await fetchPrivileges(selectedRole.rolname);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to grant privilege');
    } finally {
      setLoading(false);
    }
  };

  const handleRevoke = async (e) => {
    e.preventDefault();
    if (!revokeForm.table.trim()) {
      setError('Table name is required for REVOKE');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await axios.post('/api/revoke', {
        sessionId,
        role: selectedRole.rolname,
        privilege: revokeForm.privilege,
        table: revokeForm.table,
      });
      setRevokeForm({ privilege: 'SELECT', table: '' });
      await fetchPrivileges(selectedRole.rolname);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to revoke privilege');
    } finally {
      setLoading(false);
    }
  };

  const privilegeOptions = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'ALL'];

  const styles = {
    overlay: {
      position: 'fixed',
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      background: 'rgba(0,0,0,0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
    },
    dialog: {
      background: '#fff',
      borderRadius: '8px',
      width: '800px',
      maxWidth: '95vw',
      height: '600px',
      maxHeight: '95vh',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
    },
    header: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '16px 20px',
      background: '#2c3e50',
      color: '#fff',
      borderRadius: '8px 8px 0 0',
      flexShrink: 0,
    },
    headerTitle: {
      margin: 0,
      fontSize: '18px',
      fontWeight: '600',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
    },
    closeBtn: {
      background: 'none',
      border: 'none',
      color: '#fff',
      fontSize: '22px',
      cursor: 'pointer',
      lineHeight: 1,
      padding: '2px 6px',
      borderRadius: '4px',
      transition: 'background 0.2s',
    },
    tabBar: {
      display: 'flex',
      gap: '0',
      background: '#ecf0f1',
      borderBottom: '2px solid #ddd',
      flexShrink: 0,
    },
    tab: (active) => ({
      padding: '10px 20px',
      cursor: 'pointer',
      border: 'none',
      background: active ? '#fff' : 'transparent',
      borderBottom: active ? '2px solid #3498db' : '2px solid transparent',
      marginBottom: '-2px',
      fontWeight: active ? '600' : '400',
      color: active ? '#3498db' : '#555',
      fontSize: '14px',
      transition: 'all 0.2s',
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
    }),
    body: {
      flex: 1,
      overflow: 'auto',
      padding: '16px 20px',
    },
    errorBox: {
      background: '#fde8e8',
      border: '1px solid #f5c6c6',
      color: '#c0392b',
      padding: '10px 14px',
      borderRadius: '6px',
      marginBottom: '12px',
      fontSize: '13px',
    },
    table: {
      width: '100%',
      borderCollapse: 'collapse',
      fontSize: '13px',
    },
    thead: {
      position: 'sticky',
      top: 0,
      background: '#2c3e50',
      color: '#fff',
      zIndex: 1,
    },
    th: {
      padding: '10px 12px',
      textAlign: 'left',
      fontWeight: '600',
      whiteSpace: 'nowrap',
    },
    td: {
      padding: '9px 12px',
      borderBottom: '1px solid #eee',
      verticalAlign: 'middle',
    },
    trEven: {
      background: '#f9f9f9',
      cursor: 'pointer',
    },
    trOdd: {
      background: '#fff',
      cursor: 'pointer',
    },
    badge: (val) => ({
      display: 'inline-block',
      padding: '2px 8px',
      borderRadius: '12px',
      fontSize: '11px',
      fontWeight: '600',
      background: val ? '#d4edda' : '#f8d7da',
      color: val ? '#155724' : '#721c24',
    }),
    btnBlue: {
      background: '#3498db',
      color: '#fff',
      border: 'none',
      padding: '7px 14px',
      borderRadius: '5px',
      cursor: 'pointer',
      fontSize: '13px',
      fontWeight: '500',
      transition: 'background 0.2s',
    },
    btnRed: {
      background: '#e74c3c',
      color: '#fff',
      border: 'none',
      padding: '5px 10px',
      borderRadius: '5px',
      cursor: 'pointer',
      fontSize: '12px',
      display: 'flex',
      alignItems: 'center',
      gap: '4px',
      transition: 'background 0.2s',
    },
    formGroup: {
      marginBottom: '14px',
    },
    label: {
      display: 'block',
      marginBottom: '5px',
      fontWeight: '500',
      fontSize: '13px',
      color: '#333',
    },
    input: {
      width: '100%',
      padding: '8px 10px',
      border: '1px solid #ccc',
      borderRadius: '5px',
      fontSize: '13px',
      boxSizing: 'border-box',
    },
    select: {
      padding: '8px 10px',
      border: '1px solid #ccc',
      borderRadius: '5px',
      fontSize: '13px',
      background: '#fff',
    },
    checkboxRow: {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      marginBottom: '8px',
      fontSize: '13px',
      color: '#333',
    },
    sectionTitle: {
      fontWeight: '600',
      fontSize: '14px',
      color: '#2c3e50',
      marginBottom: '10px',
      marginTop: '16px',
      borderBottom: '1px solid #eee',
      paddingBottom: '6px',
    },
    grantRevokeRow: {
      display: 'flex',
      gap: '10px',
      alignItems: 'flex-end',
      flexWrap: 'wrap',
    },
    loadingText: {
      color: '#888',
      fontSize: '13px',
      padding: '20px 0',
      textAlign: 'center',
    },
    emptyText: {
      color: '#aaa',
      fontSize: '13px',
      padding: '20px 0',
      textAlign: 'center',
    },
    privilegesHeader: {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      marginBottom: '12px',
      color: '#2c3e50',
      fontSize: '15px',
      fontWeight: '600',
    },
  };

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.dialog} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={styles.header}>
          <h2 style={styles.headerTitle}>
            <FaShieldAlt /> Roles &amp; Privileges
          </h2>
          <button style={styles.closeBtn} onClick={onClose} title="Close">
            &times;
          </button>
        </div>

        {/* Tab Bar */}
        <div style={styles.tabBar}>
          <button style={styles.tab(activeTab === 'roles')} onClick={() => setActiveTab('roles')}>
            <FaUser /> Roles
          </button>
          <button style={styles.tab(activeTab === 'create')} onClick={() => setActiveTab('create')}>
            <FaUserPlus /> Create Role
          </button>
          {selectedRole && (
            <button
              style={styles.tab(activeTab === 'privileges')}
              onClick={() => setActiveTab('privileges')}
            >
              <FaKey /> Privileges
            </button>
          )}
        </div>

        {/* Body */}
        <div style={styles.body}>
          {error && <div style={styles.errorBox}>{error}</div>}

          {/* Roles Tab */}
          {activeTab === 'roles' && (
            <div>
              {loading ? (
                <div style={styles.loadingText}>Loading roles...</div>
              ) : roles.length === 0 ? (
                <div style={styles.emptyText}>No roles found.</div>
              ) : (
                <table style={styles.table}>
                  <thead style={styles.thead}>
                    <tr>
                      <th style={styles.th}>Role Name</th>
                      <th style={styles.th}>Superuser</th>
                      <th style={styles.th}>Can Login</th>
                      <th style={styles.th}>Create DB</th>
                      <th style={styles.th}>Create Role</th>
                      <th style={styles.th}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roles.map((role, idx) => (
                      <tr
                        key={role.rolname}
                        style={idx % 2 === 0 ? styles.trEven : styles.trOdd}
                        onClick={() => handleSelectRole(role)}
                      >
                        <td style={styles.td}>
                          <FaUser style={{ marginRight: '6px', color: '#7f8c8d', fontSize: '11px' }} />
                          {role.rolname}
                        </td>
                        <td style={styles.td}>
                          <span style={styles.badge(role.rolsuper)}>
                            {role.rolsuper ? 'Yes' : 'No'}
                          </span>
                        </td>
                        <td style={styles.td}>
                          <span style={styles.badge(role.rolcanlogin)}>
                            {role.rolcanlogin ? 'Yes' : 'No'}
                          </span>
                        </td>
                        <td style={styles.td}>
                          <span style={styles.badge(role.rolcreatedb)}>
                            {role.rolcreatedb ? 'Yes' : 'No'}
                          </span>
                        </td>
                        <td style={styles.td}>
                          <span style={styles.badge(role.rolcreaterole)}>
                            {role.rolcreaterole ? 'Yes' : 'No'}
                          </span>
                        </td>
                        <td style={styles.td}>
                          <button
                            style={styles.btnRed}
                            onClick={(e) => handleDropRole(role.rolname, e)}
                            disabled={loading}
                          >
                            <FaTrash /> Drop
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Create Role Tab */}
          {activeTab === 'create' && (
            <form onSubmit={handleCreateRole}>
              <div style={styles.formGroup}>
                <label style={styles.label} htmlFor="role-name">
                  Role Name <span style={{ color: '#e74c3c' }}>*</span>
                </label>
                <input
                  id="role-name"
                  style={styles.input}
                  type="text"
                  name="name"
                  value={createForm.name}
                  onChange={handleCreateFormChange}
                  placeholder="Enter role name"
                  required
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label} htmlFor="role-password">
                  Password
                </label>
                <input
                  id="role-password"
                  style={styles.input}
                  type="password"
                  name="password"
                  value={createForm.password}
                  onChange={handleCreateFormChange}
                  placeholder="Leave blank for no password"
                />
              </div>

              <div style={styles.sectionTitle}>Permissions</div>

              <div style={styles.checkboxRow}>
                <input
                  type="checkbox"
                  id="canLogin"
                  name="canLogin"
                  checked={createForm.canLogin}
                  onChange={handleCreateFormChange}
                />
                <label htmlFor="canLogin">Can Login</label>
              </div>

              <div style={styles.checkboxRow}>
                <input
                  type="checkbox"
                  id="isSuperuser"
                  name="isSuperuser"
                  checked={createForm.isSuperuser}
                  onChange={handleCreateFormChange}
                />
                <label htmlFor="isSuperuser">Superuser</label>
              </div>

              <div style={styles.checkboxRow}>
                <input
                  type="checkbox"
                  id="canCreateDB"
                  name="canCreateDB"
                  checked={createForm.canCreateDB}
                  onChange={handleCreateFormChange}
                />
                <label htmlFor="canCreateDB">Can Create DB</label>
              </div>

              <div style={styles.checkboxRow}>
                <input
                  type="checkbox"
                  id="canCreateRole"
                  name="canCreateRole"
                  checked={createForm.canCreateRole}
                  onChange={handleCreateFormChange}
                />
                <label htmlFor="canCreateRole">Can Create Role</label>
              </div>

              <div style={styles.checkboxRow}>
                <input
                  type="checkbox"
                  id="inherit"
                  name="inherit"
                  checked={createForm.inherit}
                  onChange={handleCreateFormChange}
                />
                <label htmlFor="inherit">Inherit Privileges</label>
              </div>

              <div style={{ marginTop: '20px' }}>
                <button type="submit" style={styles.btnBlue} disabled={loading}>
                  {loading ? 'Creating...' : 'Create Role'}
                </button>
              </div>
            </form>
          )}

          {/* Privileges Tab */}
          {activeTab === 'privileges' && selectedRole && (
            <div>
              <div style={styles.privilegesHeader}>
                <FaKey /> Privileges for: {selectedRole.rolname}
              </div>

              {loading ? (
                <div style={styles.loadingText}>Loading privileges...</div>
              ) : rolePrivileges.length === 0 ? (
                <div style={styles.emptyText}>No privileges found for this role.</div>
              ) : (
                <table style={styles.table}>
                  <thead style={styles.thead}>
                    <tr>
                      <th style={styles.th}>Schema</th>
                      <th style={styles.th}>Table</th>
                      <th style={styles.th}>Privilege Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rolePrivileges.map((priv, idx) => (
                      <tr key={idx} style={idx % 2 === 0 ? styles.trEven : styles.trOdd}>
                        <td style={{ ...styles.td, cursor: 'default' }}>{priv.schema || priv.table_schema || '-'}</td>
                        <td style={{ ...styles.td, cursor: 'default' }}>{priv.table || priv.table_name || '-'}</td>
                        <td style={{ ...styles.td, cursor: 'default' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              fontSize: '11px',
                              fontWeight: '600',
                              background: '#d1ecf1',
                              color: '#0c5460',
                            }}
                          >
                            {priv.privilege_type}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* Grant Form */}
              <div style={styles.sectionTitle}>Grant Privilege</div>
              <form onSubmit={handleGrant}>
                <div style={styles.grantRevokeRow}>
                  <div>
                    <label style={{ ...styles.label, marginBottom: '4px' }}>Privilege</label>
                    <select
                      style={styles.select}
                      value={grantForm.privilege}
                      onChange={(e) => setGrantForm((p) => ({ ...p, privilege: e.target.value }))}
                    >
                      {privilegeOptions.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ flex: 1, minWidth: '160px' }}>
                    <label style={{ ...styles.label, marginBottom: '4px' }}>Table</label>
                    <input
                      style={styles.input}
                      type="text"
                      placeholder="schema.table or table"
                      value={grantForm.table}
                      onChange={(e) => setGrantForm((p) => ({ ...p, table: e.target.value }))}
                    />
                  </div>
                  <div>
                    <button type="submit" style={styles.btnBlue} disabled={loading}>
                      GRANT
                    </button>
                  </div>
                </div>
              </form>

              {/* Revoke Form */}
              <div style={styles.sectionTitle}>Revoke Privilege</div>
              <form onSubmit={handleRevoke}>
                <div style={styles.grantRevokeRow}>
                  <div>
                    <label style={{ ...styles.label, marginBottom: '4px' }}>Privilege</label>
                    <select
                      style={styles.select}
                      value={revokeForm.privilege}
                      onChange={(e) => setRevokeForm((p) => ({ ...p, privilege: e.target.value }))}
                    >
                      {privilegeOptions.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ flex: 1, minWidth: '160px' }}>
                    <label style={{ ...styles.label, marginBottom: '4px' }}>Table</label>
                    <input
                      style={styles.input}
                      type="text"
                      placeholder="schema.table or table"
                      value={revokeForm.table}
                      onChange={(e) => setRevokeForm((p) => ({ ...p, table: e.target.value }))}
                    />
                  </div>
                  <div>
                    <button
                      type="submit"
                      style={styles.btnRed}
                      disabled={loading}
                    >
                      REVOKE
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RolesPanel;
