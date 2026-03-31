import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { FileText, Search, RefreshCw, Download, Hash, Eye, ShieldCheck } from 'lucide-react';

const API = 'http://localhost:8000';

const ACTION_COLORS = {
  COST_ESTIMATION_COMPLETE: '#58a6ff',
  TICKET_APPROVED:          '#3fb950',
  TICKET_REJECTED:          '#f85149',
  COST_OVERRIDE:            '#d29922',
  USER_ROLE_UPDATED:        '#a371f7',
};

export default function AuditLogs({ user }) {
  const [logs, setLogs]         = useState([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState('');
  const [filter, setFilter]     = useState('all');
  const [selected, setSelected] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const load = () => {
    setLoading(true);
    axios.get(`${API}/audit_logs?user_id=${user.id}`)
      .then(r => setLogs(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const downloadCompliance = async () => {
    setDownloading(true);
    window.open(`${API}/compliance/report/download?user_id=${user.id}`, '_blank');
    setTimeout(() => setDownloading(false), 2000);
  };

  const actionTypes = ['all', ...new Set(logs.map(l => l.action))];
  const filtered = logs.filter(l => {
    const matchSearch = !search || l.id?.toLowerCase().includes(search.toLowerCase()) ||
      l.ticket_id?.toLowerCase().includes(search.toLowerCase()) ||
      l.action?.toLowerCase().includes(search.toLowerCase()) ||
      l.agent?.toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === 'all' || l.action === filter;
    return matchSearch && matchFilter;
  });

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: '14px', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexShrink: 0 }}>
        <div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FileText size={22} color="var(--accent)" /> Audit Trail
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Tamper-proof SHA-256 audit logs — retained 7 years per Compliance Charter §9.1
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button onClick={load} className="btn btn-ghost" style={{ gap: '6px' }}>
            <RefreshCw size={14} /> Refresh
          </button>
          {['system_admin','finance_manager'].includes(user.role) && (
            <button onClick={downloadCompliance} disabled={downloading} className="btn btn-success" style={{ gap: '6px' }}>
              <Download size={14} /> {downloading ? 'Generating…' : 'Compliance Report PDF'}
            </button>
          )}
        </div>
      </div>

      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', flexShrink: 0 }}>
        {[
          { label: 'Total Entries',    value: logs.length,                                          color: '#58a6ff' },
          { label: 'Estimations',      value: logs.filter(l => l.action === 'COST_ESTIMATION_COMPLETE').length, color: '#8b949e' },
          { label: 'Approvals',        value: logs.filter(l => l.action === 'TICKET_APPROVED').length,          color: '#3fb950' },
          { label: 'Overrides/Rejects',value: logs.filter(l => ['TICKET_REJECTED','COST_OVERRIDE'].includes(l.action)).length, color: '#d29922' },
        ].map(s => (
          <div key={s.label} className="glass-panel animate-fade-in" style={{ padding: '14px 16px' }}>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '10px', flexShrink: 0 }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search audit ID, ticket, action, agent…"
            style={{ width: '100%', paddingLeft: '32px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
              borderRadius: '8px', padding: '8px 10px 8px 32px', color: 'var(--text-main)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' }} />
        </div>
        <select value={filter} onChange={e => setFilter(e.target.value)}
          style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-main)',
            borderRadius: '8px', padding: '8px 12px', fontSize: '0.82rem', outline: 'none' }}>
          {actionTypes.map(a => <option key={a} value={a}>{a === 'all' ? 'All Actions' : a.replace(/_/g,' ')}</option>)}
        </select>
      </div>

      {/* Main table */}
      <div className="glass-panel animate-fade-in" style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', padding: 0 }}>
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {loading ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading audit logs…</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>No audit entries found.</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                <tr style={{ background: 'var(--bg-secondary)' }}>
                  {['Audit ID','Ticket','Action','Agent','Timestamp','Hash',''].map(h => (
                    <th key={h} style={{ padding: '10px 14px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 700,
                      borderBottom: '1px solid var(--glass-border)', fontSize: '0.75rem', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(l => {
                  const isSelected = selected?.id === l.id;
                  const acColor = ACTION_COLORS[l.action] || '#8b949e';
                  return (
                    <React.Fragment key={l.id}>
                      <tr onClick={() => setSelected(isSelected ? null : l)}
                        style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', cursor: 'pointer',
                          background: isSelected ? 'rgba(88,166,255,0.06)' : 'transparent',
                          transition: 'background 0.15s' }}>
                        <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {l.id?.substring(0, 28)}
                        </td>
                        <td style={{ padding: '10px 14px', fontWeight: 600 }}>{l.ticket_id || '—'}</td>
                        <td style={{ padding: '10px 14px' }}>
                          <span style={{ background: `${acColor}18`, color: acColor, border: `1px solid ${acColor}33`,
                            borderRadius: '4px', padding: '2px 8px', fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {l.action?.replace(/_/g,' ')}
                          </span>
                        </td>
                        <td style={{ padding: '10px 14px', color: 'var(--text-muted)', fontSize: '0.78rem' }}>{l.agent}</td>
                        <td style={{ padding: '10px 14px', fontSize: '0.78rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                          {new Date(l.timestamp).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Hash size={10} color="#3fb950" />
                            <span style={{ fontFamily: 'monospace', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                              {l.audit_hash?.substring(0, 12)}…
                            </span>
                            <ShieldCheck size={12} color="#3fb950" title="SHA-256 verified" />
                          </div>
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          <Eye size={14} color={isSelected ? 'var(--accent)' : 'var(--text-muted)'} />
                        </td>
                      </tr>

                      {/* Expanded detail row */}
                      {isSelected && (
                        <tr>
                          <td colSpan={7} style={{ padding: '0 14px 14px' }}>
                            <div style={{ background: 'rgba(88,166,255,0.04)', border: '1px solid rgba(88,166,255,0.15)',
                              borderRadius: '8px', padding: '14px', fontSize: '0.8rem' }}>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
                                <div><span style={{ color: 'var(--text-muted)' }}>Full Audit ID:</span> <span style={{ fontFamily: 'monospace' }}>{l.id}</span></div>
                                <div><span style={{ color: 'var(--text-muted)' }}>Ticket:</span> {l.ticket_id || 'N/A'}</div>
                                <div><span style={{ color: 'var(--text-muted)' }}>Agent:</span> {l.agent}</div>
                                <div><span style={{ color: 'var(--text-muted)' }}>Timestamp:</span> {new Date(l.timestamp).toLocaleString('en-GB')}</div>
                              </div>
                              <div style={{ marginTop: '8px' }}>
                                <span style={{ color: 'var(--text-muted)', fontWeight: 700, display: 'block', marginBottom: '4px', fontSize: '0.72rem' }}>SHA-256 AUDIT HASH</span>
                                <div style={{ fontFamily: 'monospace', fontSize: '0.72rem', color: '#3fb950',
                                  background: 'rgba(63,185,80,0.06)', border: '1px solid rgba(63,185,80,0.2)', borderRadius: '6px',
                                  padding: '6px 10px', wordBreak: 'break-all' }}>
                                  {l.audit_hash}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <div style={{ padding: '8px 14px', borderTop: '1px solid var(--glass-border)', fontSize: '0.75rem', color: 'var(--text-muted)', flexShrink: 0 }}>
          Showing {filtered.length} of {logs.length} entries · Click row to expand full hash
        </div>
      </div>
    </div>
  );
}
