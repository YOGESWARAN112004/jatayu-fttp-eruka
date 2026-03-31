import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { BarChart2, TrendingUp, Clock, CheckCircle, AlertTriangle, Download, RefreshCw } from 'lucide-react';
import AgenticInterface from '../components/AgenticInterface';

const API = 'http://localhost:8000';

function StatCard({ label, value, sub, color, icon: Icon }) {
  return (
    <div className="glass-panel animate-fade-in" style={{ padding: '20px 22px', display: 'flex', gap: '16px', alignItems: 'center' }}>
      <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: `${color}18`,
        border: `1px solid ${color}33`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon size={20} color={color} />
      </div>
      <div>
        <div style={{ fontSize: '1.6rem', fontWeight: 800, color }}>{value}</div>
        <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{label}</div>
        {sub && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>{sub}</div>}
      </div>
    </div>
  );
}

export default function AdminDashboard({ user }) {
  const [stats, setStats]     = useState(null);
  const [tickets, setTickets] = useState([]);
  const [tab, setTab]         = useState('overview');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    Promise.all([
      axios.get(`${API}/dashboard/stats?user_id=${user.id}`),
      axios.get(`${API}/tickets?user_id=${user.id}`),
    ]).then(([s, t]) => { setStats(s.data); setTickets(t.data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const downloadCompliance = () => window.open(`${API}/compliance/report/download?user_id=${user.id}`, '_blank');

  if (tab === 'agent') {
    return (
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexShrink: 0 }}>
          {['overview','agent'].map(t => (
            <button key={t} onClick={() => setTab(t)} className={tab === t ? 'btn btn-primary' : 'btn btn-ghost'} style={{ padding: '6px 18px', fontSize: '0.83rem' }}>
              {t === 'agent' ? '🤖 FTTP Agent' : '📊 Overview'}
            </button>
          ))}
        </div>
        <div style={{ flex: 1, overflow: 'hidden' }}>
          <AgenticInterface user={user} />
        </div>
      </div>
    );
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto', paddingBottom: '2rem' }}>
      {/* Tab bar */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
        {['overview','agent'].map(t => (
          <button key={t} onClick={() => setTab(t)} className={tab === t ? 'btn btn-primary' : 'btn btn-ghost'} style={{ padding: '6px 18px', fontSize: '0.83rem' }}>
            {t === 'agent' ? '🤖 FTTP Agent' : '📊 Overview'}
          </button>
        ))}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
          <button onClick={load} className="btn btn-ghost" style={{ gap: '6px' }}><RefreshCw size={14} /></button>
          {['system_admin','finance_manager'].includes(user.role) && (
            <button onClick={downloadCompliance} className="btn btn-success" style={{ gap: '6px' }}>
              <Download size={14} /> Compliance PDF
            </button>
          )}
        </div>
      </div>

      {/* Stats grid */}
      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '20px' }}>
          <StatCard label="Total Estimations" value={stats.total_tickets} color="#58a6ff" icon={BarChart2} />
          <StatCard label="Total Estimated Value" value={`£${stats.total_cost_gbp?.toLocaleString('en-GB', { maximumFractionDigits: 0 })}` } color="#3fb950" icon={TrendingUp} sub="GBP across all tickets" />
          <StatCard label="Pending Approval" value={stats.pending_approval} color="#d29922" icon={Clock} sub="awaiting manager" />
          <StatCard label="Approved" value={stats.approved} color="#3fb950" icon={CheckCircle} />
          <StatCard label="Avg Confidence" value={`${stats.avg_confidence?.toFixed(0)}%`} color="#a371f7" icon={AlertTriangle} />
        </div>
      )}

      {/* Recent tickets */}
      <div className="glass-panel animate-fade-in" style={{ padding: '16px 20px' }}>
        <h4 style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <BarChart2 size={16} color="var(--accent)" /> Recent Estimation Tickets
        </h4>
        {loading ? <p style={{ color: 'var(--text-muted)' }}>Loading…</p> : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'rgba(88,166,255,0.06)' }}>
                  {['Ticket','Address','Cost','Status','Conf.','Date','PDF'].map(h => (
                    <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 700,
                      borderBottom: '1px solid var(--glass-border)', fontSize: '0.75rem' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tickets.slice(0, 20).map(t => {
                  const sc = { approved: '#3fb950', pending_approval: '#d29922', rejected: '#f85149' }[t.status] || '#8b949e';
                  return (
                    <tr key={t.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td style={{ padding: '8px 12px', fontWeight: 700, fontFamily: 'monospace', fontSize: '0.78rem' }}>{t.id}</td>
                      <td style={{ padding: '8px 12px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>{t.address}</td>
                      <td style={{ padding: '8px 12px', fontWeight: 700 }}>£{t.total_cost?.toLocaleString('en-GB', { maximumFractionDigits: 0 })}</td>
                      <td style={{ padding: '8px 12px' }}>
                        <span style={{ background: `${sc}18`, color: sc, border: `1px solid ${sc}33`, borderRadius: '4px', padding: '2px 8px', fontSize: '0.72rem', fontWeight: 700 }}>
                          {t.status?.replace(/_/g,' ')}
                        </span>
                      </td>
                      <td style={{ padding: '8px 12px', color: t.confidence_score >= 80 ? '#3fb950' : t.confidence_score >= 60 ? '#d29922' : '#f85149', fontWeight: 700 }}>
                        {t.confidence_score?.toFixed(0)}%
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-muted)', fontSize: '0.78rem' }}>{new Date(t.created_at).toLocaleDateString('en-GB')}</td>
                      <td style={{ padding: '8px 12px' }}>
                        <button onClick={() => window.open(`${API}/tickets/${t.id}/download/quotation?user_id=${user.id}`, '_blank')}
                          style={{ background: 'rgba(88,166,255,0.1)', border: '1px solid rgba(88,166,255,0.2)', borderRadius: '6px',
                            padding: '4px 8px', cursor: 'pointer', color: 'var(--accent)', fontSize: '0.75rem' }}>
                          ↓ PDF
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {tickets.length === 0 && <p style={{ color: 'var(--text-muted)', padding: '1rem', textAlign: 'center' }}>No tickets yet. Use the FTTP Agent tab to create estimates.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
