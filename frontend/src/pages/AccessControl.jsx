import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Shield, Lock, RefreshCw, CheckCircle, XCircle, Search } from 'lucide-react';

const API = 'http://localhost:8000';

const ROLE_ORDER = ['front_desk','network_planner','senior_planner','area_manager','finance_manager','system_admin'];
const ROLE_COLORS = {
  system_admin:   '#f85149', finance_manager: '#d29922', area_manager: '#58a6ff',
  senior_planner: '#3fb950', network_planner: '#8b949e', front_desk: '#6e7681',
};

export default function AccessControl({ user }) {
  const [users, setUsers]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [editId, setEditId]   = useState(null);
  const [editRole, setEditRole]   = useState('');
  const [editRegion, setEditRegion] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [msg, setMsg]         = useState(null);
  const [search, setSearch]   = useState('');

  const load = () => {
    setLoading(true);
    axios.get(`${API}/users`).then(r => setUsers(r.data)).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const startEdit = (u) => {
    setEditId(u.id); setEditRole(u.role); setEditRegion(u.region || 'south_india_urban'); setEditActive(u.is_active !== false);
  };

  const save = async (targetId) => {
    setSaving(true); setMsg(null);
    try {
      await axios.patch(`${API}/users/${targetId}/role`, {
        admin_user_id: user.id, new_role: editRole, new_region: editRegion, is_active: editActive,
      });
      setMsg({ type: 'success', text: 'Role updated successfully.' });
      setEditId(null);
      load();
    } catch (e) {
      setMsg({ type: 'error', text: e.response?.data?.detail || 'Failed to update role.' });
    } finally { setSaving(false); }
  };

  const filtered = users.filter(u => u.username?.toLowerCase().includes(search.toLowerCase()) || u.full_name?.toLowerCase().includes(search.toLowerCase()));

  if (user.role !== 'system_admin') {
    return (
      <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
        <Lock size={40} color="#f85149" style={{ marginBottom: '12px' }} />
        <h3>Access Denied</h3>
        <p style={{ color: 'var(--text-muted)' }}>Only System Administrators can manage user access.</p>
      </div>
    );
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto', paddingBottom: '2rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Shield size={22} color="var(--accent)" /> Access Control
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Manage user roles, regions, and permissions</p>
        </div>
        <button onClick={load} className="btn btn-ghost" style={{ gap: '6px' }}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {msg && (
        <div style={{ padding: '10px 16px', borderRadius: '8px', marginBottom: '16px',
          background: msg.type === 'success' ? 'rgba(63,185,80,0.12)' : 'rgba(248,81,73,0.12)',
          border: `1px solid ${msg.type === 'success' ? '#3fb95044' : '#f8514944'}`,
          color: msg.type === 'success' ? '#3fb950' : '#f85149', fontSize: '0.85rem' }}>
          {msg.text}
        </div>
      )}

      {/* RBAC Matrix summary */}
      <div className="glass-panel animate-fade-in" style={{ padding: '16px 20px', marginBottom: '16px' }}>
        <h4 style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '12px', fontWeight: 700 }}>ROLE PERMISSIONS MATRIX</h4>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead>
              <tr style={{ background: 'rgba(88,166,255,0.08)' }}>
                {['Role','Submit','Approve','Override','Approval Limit','Audit Access'].map(h => (
                  <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 700, borderBottom: '1px solid var(--glass-border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                ['Front Desk',      '✓','—','—','£0','—'],
                ['Network Planner', '✓','—','—','£0','—'],
                ['Senior Planner',  '✓','—','✓','£0','—'],
                ['Area Manager',    '✓','✓','✓','£50,000','—'],
                ['Finance Manager', '✓','✓','✓','Unlimited','Limited'],
                ['System Admin',    '✓','✓','✓','Unlimited','Full'],
              ].map(([role,...cols]) => (
                <tr key={role} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                  <td style={{ padding: '8px 12px', fontWeight: 600 }}>
                    <span style={{ background: `${ROLE_COLORS[role.toLowerCase().replace(' ','_')] || '#8b949e'}22`,
                      color: ROLE_COLORS[role.toLowerCase().replace(' ','_')] || '#8b949e',
                      padding: '2px 8px', borderRadius: '4px', fontSize: '0.78rem' }}>{role}</span>
                  </td>
                  {cols.map((c, i) => (
                    <td key={i} style={{ padding: '8px 12px', color: c === '✓' ? '#3fb950' : c === '—' ? 'var(--text-muted)' : 'var(--text-main)' }}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Search + User table */}
      <div className="glass-panel animate-fade-in" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h4 style={{ fontSize: '0.9rem', fontWeight: 700 }}>User Accounts ({users.length})</h4>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users…"
              style={{ paddingLeft: '30px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
                borderRadius: '8px', padding: '7px 10px 7px 30px', color: 'var(--text-main)', fontSize: '0.82rem', outline: 'none' }} />
          </div>
        </div>

        {loading ? <p style={{ color: 'var(--text-muted)' }}>Loading users…</p> : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
            <thead>
              <tr style={{ background: 'rgba(88,166,255,0.08)' }}>
                {['User','Full Name','Current Role','Region','Status','Actions'].map(h => (
                  <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 700, borderBottom: '1px solid var(--glass-border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(u => (
                <tr key={u.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                  <td style={{ padding: '10px 12px', fontWeight: 700, fontFamily: 'monospace', fontSize: '0.8rem' }}>{u.username}</td>
                  <td style={{ padding: '10px 12px' }}>{u.full_name}</td>
                  <td style={{ padding: '10px 12px' }}>
                    {editId === u.id ? (
                      <select value={editRole} onChange={e => setEditRole(e.target.value)}
                        style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '6px', padding: '4px 8px', fontSize: '0.8rem' }}>
                        {ROLE_ORDER.map(r => <option key={r} value={r}>{r.replace(/_/g,' ')}</option>)}
                      </select>
                    ) : (
                      <span style={{ background: `${ROLE_COLORS[u.role] || '#8b949e'}22`,
                        color: ROLE_COLORS[u.role] || '#8b949e',
                        padding: '2px 8px', borderRadius: '4px', fontSize: '0.78rem', fontWeight: 600 }}>
                        {u.role?.replace(/_/g,' ')}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '10px 12px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    {editId === u.id ? (
                      <input value={editRegion} onChange={e => setEditRegion(e.target.value)}
                        style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '6px', padding: '4px 8px', fontSize: '0.8rem', width: '140px' }} />
                    ) : u.region}
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    {editId === u.id ? (
                      <select value={editActive ? 'active' : 'inactive'} onChange={e => setEditActive(e.target.value === 'active')}
                        style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', borderRadius: '6px', padding: '4px 8px', fontSize: '0.8rem' }}>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    ) : (
                      <span style={{ color: '#3fb950', fontSize: '0.78rem' }}>● Active</span>
                    )}
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    {editId === u.id ? (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button onClick={() => save(u.id)} disabled={saving} className="btn btn-success" style={{ padding: '4px 10px', fontSize: '0.78rem' }}>
                          <CheckCircle size={12} /> {saving ? '…' : 'Save'}
                        </button>
                        <button onClick={() => setEditId(null)} className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: '0.78rem' }}>
                          <XCircle size={12} /> Cancel
                        </button>
                      </div>
                    ) : (
                      <button onClick={() => startEdit(u)} className="btn btn-ghost" style={{ padding: '4px 12px', fontSize: '0.78rem' }}
                        disabled={u.id === user.id}>
                        Edit Role
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
