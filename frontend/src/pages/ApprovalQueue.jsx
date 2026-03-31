import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { CheckCircle, XCircle, Edit3, AlertTriangle, RefreshCw, ChevronDown, ChevronUp, Download } from 'lucide-react';

const API = 'http://localhost:8000';

const COST_LABELS = {
  civil_works: 'Civil Works', materials: 'Materials', equipment: 'Equipment',
  labor: 'Labour', pm_overhead: 'PM Overhead', urgency_premium: 'Urgency Premium',
  regional_adjustment: 'Regional Adjustment', contingency: 'Contingency',
};

function OverrideModal({ ticket, userId, onClose, onSaved }) {
  const [breakdown, setBreakdown] = useState({ ...ticket.cost_breakdown });
  const [reason, setReason]       = useState('');
  const [saving, setSaving]       = useState(false);
  const [error, setError]         = useState('');

  const total = Object.values(breakdown).reduce((a, b) => a + (parseFloat(b) || 0), 0);

  const save = async () => {
    if (!reason.trim()) { setError('Override reason is required.'); return; }
    setSaving(true); setError('');
    try {
      await axios.patch(`${API}/tickets/${ticket.id}/override`, {
        user_id: userId, override_reason: reason, cost_adjustments: breakdown,
      });
      onSaved();
      onClose();
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to save override.');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }}>
      <div className="glass-panel" style={{ width: '520px', maxHeight: '85vh', overflowY: 'auto', padding: '24px' }}>
        <h3 style={{ fontWeight: 800, marginBottom: '4px' }}>Override Cost — {ticket.id}</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '20px' }}>
          Modify individual cost line items. A written justification is mandatory and will be recorded in the audit trail.
        </p>

        {Object.entries(breakdown).filter(([,v]) => v > 0).map(([k, v]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)', flex: 1 }}>{COST_LABELS[k] || k}</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>£</span>
              <input type="number" value={parseFloat(v).toFixed(2)} min="0" step="100"
                onChange={e => setBreakdown(p => ({ ...p, [k]: parseFloat(e.target.value) || 0 }))}
                style={{ width: '110px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
                  borderRadius: '6px', padding: '6px 8px', color: 'var(--text-main)', fontSize: '0.85rem', outline: 'none', textAlign: 'right' }} />
            </div>
          </div>
        ))}

        <div style={{ padding: '10px 14px', background: 'rgba(88,166,255,0.08)', border: '1px solid rgba(88,166,255,0.2)', borderRadius: '8px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontWeight: 700 }}>New Total</span>
          <span style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--accent)' }}>£{total.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</span>
        </div>

        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '6px' }}>OVERRIDE JUSTIFICATION *</label>
          <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} placeholder="Explain why costs are being adjusted (required for audit trail)…"
            style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '8px',
              padding: '10px', color: 'var(--text-main)', fontSize: '0.85rem', outline: 'none', resize: 'vertical', boxSizing: 'border-box' }} />
          {error && <p style={{ color: '#f85149', fontSize: '0.8rem', marginTop: '4px' }}>{error}</p>}
        </div>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button onClick={onClose} className="btn btn-ghost">Cancel</button>
          <button onClick={save} disabled={saving} className="btn btn-primary" style={{ gap: '6px' }}>
            <Edit3 size={14} /> {saving ? 'Saving…' : 'Save Override'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ApprovalQueue({ user }) {
  const [tickets, setTickets]     = useState([]);
  const [loading, setLoading]     = useState(true);
  const [expanded, setExpanded]   = useState(null);
  const [override, setOverride]   = useState(null);
  const [processing, setProcessing] = useState({});
  const [reason, setReason]       = useState({});
  const [msg, setMsg]             = useState(null);

  const hasApproveAccess = ['area_manager','finance_manager','system_admin'].includes(user.role);

  const load = () => {
    setLoading(true);
    axios.get(`${API}/approvals/pending?user_id=${user.id}`)
      .then(r => setTickets(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const act = async (ticketId, action) => {
    setProcessing(p => ({ ...p, [ticketId]: true }));
    setMsg(null);
    try {
      await axios.post(`${API}/tickets/${ticketId}/${action}`, {
        user_id: user.id, reason: reason[ticketId] || '',
      });
      setMsg({ type: 'success', text: `Ticket ${ticketId} ${action === 'approve' ? 'approved' : 'rejected'} successfully.` });
      load();
    } catch (e) {
      setMsg({ type: 'error', text: e.response?.data?.detail || `Failed to ${action} ticket.` });
    } finally {
      setProcessing(p => ({ ...p, [ticketId]: false }));
    }
  };

  if (!hasApproveAccess) {
    return (
      <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
        <AlertTriangle size={40} color="#d29922" style={{ marginBottom: '12px' }} />
        <h3>Insufficient Permission</h3>
        <p style={{ color: 'var(--text-muted)' }}>Only Area Managers, Finance Managers, and Admins can access the approval queue.</p>
      </div>
    );
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto', paddingBottom: '2rem' }}>
      {override && (
        <OverrideModal ticket={override} userId={user.id} onClose={() => setOverride(null)} onSaved={load} />
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={22} color="#d29922" /> Approval Queue
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            {tickets.length} ticket{tickets.length !== 1 ? 's' : ''} pending your approval
          </p>
        </div>
        <button onClick={load} className="btn btn-ghost" style={{ gap: '6px' }}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {msg && (
        <div style={{ padding: '10px 16px', borderRadius: '8px', marginBottom: '16px',
          background: msg.type === 'success' ? 'rgba(63,185,80,0.1)' : 'rgba(248,81,73,0.1)',
          border: `1px solid ${msg.type === 'success' ? '#3fb95044' : '#f8514944'}`,
          color: msg.type === 'success' ? '#3fb950' : '#f85149', fontSize: '0.85rem' }}>
          {msg.text}
        </div>
      )}

      {loading && <p style={{ color: 'var(--text-muted)' }}>Loading approval queue…</p>}

      {!loading && tickets.length === 0 && (
        <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
          <CheckCircle size={40} color="#3fb950" style={{ marginBottom: '12px' }} />
          <h3>All caught up!</h3>
          <p style={{ color: 'var(--text-muted)' }}>No tickets are currently awaiting approval.</p>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {tickets.map(t => {
          const isExpanded = expanded === t.id;
          const policy = t.policy || {};
          const approvals = policy.required_approvals || [];
          const bd = t.cost_breakdown || {};

          return (
            <div key={t.id} className="glass-panel animate-fade-in"
              style={{ padding: 0, overflow: 'hidden', border: '1px solid rgba(210,153,34,0.25)' }}>

              {/* Ticket header */}
              <div style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                background: 'rgba(210,153,34,0.06)', borderBottom: '1px solid rgba(210,153,34,0.15)' }}>
                <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1rem' }}>{t.id}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Submitted by: <strong>{t.submitted_by}</strong> ({t.submitted_by_role?.replace(/_/g,' ')})
                    </div>
                  </div>
                  <span style={{ background: `${t.priority === 'urgent' || t.priority === 'emergency' ? '#f85149' : '#d29922'}22`,
                    color: t.priority === 'urgent' || t.priority === 'emergency' ? '#f85149' : '#d29922',
                    border: `1px solid ${t.priority === 'urgent' || t.priority === 'emergency' ? '#f8514944' : '#d2992244'}`,
                    borderRadius: '20px', padding: '2px 10px', fontSize: '0.72rem', fontWeight: 700 }}>
                    {t.priority?.toUpperCase()}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>£{t.total_cost?.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{t.region?.replace(/_/g,' ')}</div>
                  </div>
                  <button onClick={() => setExpanded(isExpanded ? null : t.id)} className="btn btn-ghost" style={{ padding: '6px 10px' }}>
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                </div>
              </div>

              {/* Site info */}
              <div style={{ padding: '12px 20px', display: 'flex', gap: '24px', flexWrap: 'wrap', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                {[
                  ['Site / Address',  t.address?.substring(0, 60) || '—'],
                  ['Route Distance',  `${t.route_dist?.toFixed(0) || '—'} m`],
                  ['Confidence',      `${t.confidence_score?.toFixed(0) || '—'}%`],
                  ['Submitted',       new Date(t.created_at).toLocaleDateString('en-GB')],
                ].map(([l, v]) => (
                  <div key={l}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700 }}>{l}</div>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{v}</div>
                  </div>
                ))}
              </div>

              {/* Approval requirements */}
              <div style={{ padding: '10px 20px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                {approvals.filter(a => a.type !== 'auto_approved').map((a, i) => (
                  <div key={i} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', marginBottom: '4px' }}>
                    <AlertTriangle size={13} color="#d29922" style={{ marginTop: '2px', flexShrink: 0 }} />
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      <strong style={{ color: '#d29922' }}>{a.type?.replace(/_/g,' ').toUpperCase()}</strong>
                      {' — '}{a.reason || a.threshold}
                      {a.policy_reference && <span style={{ color: '#58a6ff66' }}> [{a.policy_reference}]</span>}
                    </span>
                  </div>
                ))}
              </div>

              {/* Expanded: cost breakdown */}
              {isExpanded && (
                <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <h4 style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '12px', fontWeight: 700 }}>COST BREAKDOWN</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    {Object.entries(bd).filter(([,v]) => v > 0).map(([k, v]) => (
                      <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px',
                        background: 'rgba(255,255,255,0.03)', borderRadius: '6px', fontSize: '0.82rem' }}>
                        <span style={{ color: 'var(--text-muted)' }}>{COST_LABELS[k] || k}</span>
                        <span style={{ fontWeight: 600 }}>£{parseFloat(v).toLocaleString('en-GB', { minimumFractionDigits: 0 })}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 10px 4px',
                    borderTop: '1px solid var(--accent)', marginTop: '8px' }}>
                    <span style={{ fontWeight: 800 }}>TOTAL</span>
                    <span style={{ fontWeight: 800, color: 'var(--accent)' }}>£{t.total_cost?.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</span>
                  </div>

                  <button onClick={() => setOverride(t)} className="btn btn-ghost"
                    style={{ marginTop: '12px', gap: '6px', fontSize: '0.82rem', borderColor: '#d29922', color: '#d29922' }}>
                    <Edit3 size={13} /> Override Cost Line Items
                  </button>
                </div>
              )}

              {/* Approve / Reject actions */}
              <div style={{ padding: '14px 20px', background: 'rgba(0,0,0,0.2)', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input value={reason[t.id] || ''} onChange={e => setReason(p => ({ ...p, [t.id]: e.target.value }))}
                  placeholder="Add approval/rejection note (optional)…"
                  style={{ flex: 1, minWidth: '200px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
                    borderRadius: '8px', padding: '8px 12px', color: 'var(--text-main)', fontSize: '0.82rem', outline: 'none' }} />
                <button onClick={() => window.open(`${API}/tickets/${t.id}/download/quotation?user_id=${user.id}`, '_blank')}
                  className="btn btn-ghost" style={{ gap: '6px', fontSize: '0.82rem' }}>
                  <Download size={14} /> PDF
                </button>
                <button onClick={() => act(t.id, 'reject')} disabled={processing[t.id]} className="btn btn-danger" style={{ gap: '6px' }}>
                  <XCircle size={14} /> {processing[t.id] ? '…' : 'Reject'}
                </button>
                <button onClick={() => act(t.id, 'approve')} disabled={processing[t.id]} className="btn btn-success" style={{ gap: '6px' }}>
                  <CheckCircle size={14} /> {processing[t.id] ? '…' : 'Approve'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
