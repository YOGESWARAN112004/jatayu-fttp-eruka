import React, { useState, useRef, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import axios from 'axios';
import { Send, Download, ChevronDown, ChevronUp, AlertTriangle, CheckCircle, Clock, ShieldCheck, FileText, MapPin } from 'lucide-react';

const API = 'http://localhost:8000';

// Leaflet icon fix
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const hubIcon = new L.DivIcon({ html: '<div style="background:#58a6ff;width:12px;height:12px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 8px #58a6ff"></div>', className: '', iconSize: [12, 12], iconAnchor: [6, 6] });
const targetIcon = new L.DivIcon({ html: '<div style="background:#f85149;width:14px;height:14px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 10px #f85149"></div>', className: '', iconSize: [14, 14], iconAnchor: [7, 7] });

function MapFly({ center }) {
  const map = useMap();
  useEffect(() => { if (center) map.flyTo(center, 14, { duration: 1.8 }); }, [center]);
  return null;
}

const STATUS_COLORS = {
  approved:        '#3fb950',
  pending_approval:'#d29922',
  rejected:        '#f85149',
  draft:           '#8b949e',
};

const COST_LABELS = {
  civil_works:         'Civil Works',
  materials:           'Materials',
  equipment:           'Equipment',
  labor:               'Labour',
  pm_overhead:         'PM Overhead',
  urgency_premium:     'Urgency Premium',
  regional_adjustment: 'Regional Adj.',
  contingency:         'Contingency',
};

/* ── Inline Quotation Result Card (spawned in chat) ─────────────────────── */
function QuotationCard({ data, userId }) {
  const [showClauses, setShowClauses] = useState(false);

  const status      = data.status;
  const statusColor = STATUS_COLORS[status] || '#8b949e';
  const isPending   = status === 'pending_approval';
  const isRejected  = status === 'rejected';
  const policy      = data.policy || {};
  const approvals   = policy.required_approvals || [];
  const warnings    = policy.warnings || [];
  const breakdown   = data.cost_breakdown || {};
  const schedule    = data.schedule || {};
  const dist        = data.distance_data || {};
  const conf        = data.confidence || {};
  const allRoutes   = data.all_routes || [];
  const optRoute    = allRoutes.find(r => r.is_optimal) || allRoutes[0];

  const download = () => window.open(`${API}/tickets/${data.ticket_id}/download/quotation?user_id=${userId}`, '_blank');

  return (
    <div className="animate-fade-in" style={{
      border: `1px solid ${statusColor}44`, borderRadius: '14px',
      background: `linear-gradient(135deg, rgba(13,17,23,0.95), rgba(22,27,34,0.95))`,
      overflow: 'hidden', maxWidth: '100%', fontSize: '0.84rem',
    }}>
      {/* ── Header strip */}
      <div style={{ background: `${statusColor}18`, borderBottom: `1px solid ${statusColor}44`, padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.08em' }}>FTTP COST QUOTATION</span>
          <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{data.ticket_id}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>£{data.total_cost?.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</div>
          <span style={{ background: `${statusColor}22`, color: statusColor, border: `1px solid ${statusColor}55`, borderRadius: '20px', padding: '2px 10px', fontSize: '0.72rem', fontWeight: 700 }}>
            {status?.replace(/_/g,' ').toUpperCase()}
          </span>
        </div>
      </div>

      {/* ── Approval / Warning Banner */}
      {isPending && (
        <div style={{ background: '#d2992218', borderBottom: '1px solid #d2992244', padding: '10px 16px', display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
          <AlertTriangle size={16} color="#d29922" style={{ marginTop: '1px', flexShrink: 0 }} />
          <div>
            <div style={{ fontWeight: 700, color: '#d29922', fontSize: '0.82rem' }}>APPROVAL REQUIRED BEFORE WORKS CAN COMMENCE</div>
            {approvals.filter(a => a.type !== 'auto_approved').map((a, i) => (
              <div key={i} style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                • <strong>{a.approver?.replace(/_/g,' ')}</strong> must approve — {a.reason || a.type?.replace(/_/g,' ')}
                {a.policy_reference && <span style={{ color: '#58a6ff88' }}> [{a.policy_reference}]</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {isRejected && (
        <div style={{ background: '#f8514918', borderBottom: '1px solid #f8514944', padding: '10px 16px', display: 'flex', gap: '8px', alignItems: 'center' }}>
          <AlertTriangle size={16} color="#f85149" />
          <span style={{ color: '#f85149', fontWeight: 700, fontSize: '0.82rem' }}>ESTIMATION REJECTED — Contact your manager.</span>
        </div>
      )}

      {!isPending && !isRejected && (
        <div style={{ background: '#3fb95018', borderBottom: '1px solid #3fb95044', padding: '8px 16px', display: 'flex', gap: '8px', alignItems: 'center' }}>
          <CheckCircle size={14} color="#3fb950" />
          <span style={{ color: '#3fb950', fontWeight: 600, fontSize: '0.78rem' }}>Auto-approved (below £20,000 threshold per Cost Approval Matrix v2.0)</span>
        </div>
      )}

      {/* ── Key Metrics Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1px', background: 'rgba(255,255,255,0.05)', borderBottom: '1px solid var(--glass-border)' }}>
        {[
          { label: 'NEAREST HUB',     value: data.hub?.name?.split(' ').slice(0,2).join(' ') || '—' },
          { label: 'ROUTE DISTANCE',  value: `${dist.actual_route_distance_m?.toFixed(0) || '—'} m` },
          { label: 'COST / METRE',    value: `£${data.cost_per_meter?.toFixed(2) || '—'}` },
          { label: 'CONFIDENCE',      value: `${conf.overall_confidence_score?.toFixed(0) || '—'}%` },
          { label: 'COMPLETION',      value: schedule.estimated_completion_date || '—' },
          { label: 'WORKING DAYS',    value: `${schedule.total_working_days || '—'} days` },
        ].map(m => (
          <div key={m.label} style={{ padding: '10px 14px', background: 'rgba(13,17,23,0.7)' }}>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.06em', marginBottom: '2px' }}>{m.label}</div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{m.value}</div>
          </div>
        ))}
      </div>

      {/* ── Optimal Route */}
      {optRoute && (
        <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ width: '24px', height: '4px', background: optRoute.color, borderRadius: '2px', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: '0.82rem', color: optRoute.color }}>{optRoute.name} ★ RECOMMENDED</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{optRoute.description} · {optRoute.distance_m?.toFixed(0)} m · £{optRoute.estimated_cost?.toLocaleString('en-GB', { maximumFractionDigits: 0 })}</div>
          </div>
        </div>
      )}

      {/* ── Cost Summary Table */}
      <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--glass-border)' }}>
        {Object.entries(breakdown).filter(([,v]) => v > 0).map(([k, v]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{COST_LABELS[k] || k}</span>
            <span style={{ fontWeight: 600, fontSize: '0.8rem' }}>£{v?.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</span>
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0 2px', marginTop: '4px', borderTop: `2px solid ${statusColor}` }}>
          <span style={{ fontWeight: 800, fontSize: '0.88rem' }}>TOTAL ESTIMATED COST</span>
          <span style={{ fontWeight: 800, fontSize: '0.88rem', color: statusColor }}>£{data.total_cost?.toLocaleString('en-GB', { minimumFractionDigits: 2 })}</span>
        </div>
      </div>

      {/* ── Clauses & Policy Warnings — collapsible */}
      <div style={{ borderBottom: '1px solid var(--glass-border)' }}>
        <button onClick={() => setShowClauses(!showClauses)}
          style={{ width: '100%', padding: '10px 16px', background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--text-main)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#d29922', fontWeight: 700 }}>
            <ShieldCheck size={14} /> CLAUSES & CONDITIONS ({approvals.length + warnings.length})
          </span>
          {showClauses ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
        {showClauses && (
          <div style={{ padding: '4px 16px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {approvals.map((a, i) => (
              <div key={i} style={{ padding: '8px 10px', background: 'rgba(210,153,34,0.06)', border: '1px solid rgba(210,153,34,0.2)', borderRadius: '6px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.78rem', color: '#d29922' }}>{a.type?.replace(/_/g,' ').toUpperCase()}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>Approver: {a.approver?.replace(/_/g,' ')} | Threshold: {a.threshold || '—'}</div>
                {a.policy_reference && <div style={{ fontSize: '0.74rem', color: '#58a6ff88', marginTop: '2px' }}>Ref: {a.policy_reference}</div>}
                {a.reason && <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>{a.reason}</div>}
                {a.estimated_timeline && <div style={{ fontSize: '0.76rem', color: '#f85149', marginTop: '2px' }}>⏱ Timeline impact: {a.estimated_timeline}</div>}
              </div>
            ))}
            {warnings.map((w, i) => (
              <div key={i} style={{ padding: '8px 10px', background: 'rgba(248,81,73,0.06)', border: '1px solid rgba(248,81,73,0.2)', borderRadius: '6px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.78rem', color: '#f85149' }}>{w.type?.replace(/_/g,' ').toUpperCase()}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>{w.message}</div>
              </div>
            ))}
            {/* Always-present standard clauses */}
            {[
              'All figures are estimates based on available infrastructure data. Final costs subject to site survey.',
              'Street Works Permit (S50/S171) required for all excavation on public highways.',
              'All fiber cable must be single-mode OS2. OTDR test records mandatory at every splice.',
              'Audit record retained for 7 years per Audit & Compliance Charter §9.1.',
              'Cost estimate valid for 90 days from date of generation.',
            ].map((c, i) => (
              <div key={`std-${i}`} style={{ padding: '6px 10px', background: 'rgba(88,166,255,0.04)', border: '1px solid rgba(88,166,255,0.12)', borderRadius: '6px' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>• {c}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Audit / Footer */}
      <div style={{ padding: '8px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Audit: {data.audit_id || '—'}</span>
        <button onClick={download} className="btn btn-success"
          style={{ padding: '8px 16px', fontSize: '0.82rem', gap: '6px', borderRadius: '8px' }}>
          <Download size={14} /> Download Quotation PDF
        </button>
      </div>
    </div>
  );
}

/* ── Route Legend Card ───────────────────────────────────────────────────── */
function RouteLegend({ routes }) {
  if (!routes?.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '4px 0' }}>
      {routes.map(r => (
        <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem' }}>
          <div style={{ width: '18px', height: '3px', background: r.color, borderRadius: '2px', flexShrink: 0,
            borderBottom: r.id === 'route_b' ? '2px dashed ' + r.color : 'none' }} />
          <span style={{ color: r.is_optimal ? r.color : 'var(--text-muted)', fontWeight: r.is_optimal ? 700 : 400 }}>
            {r.name} {r.is_optimal ? '★' : ''} — {r.distance_m?.toFixed(0)} m · £{r.estimated_cost?.toLocaleString('en-GB', { maximumFractionDigits: 0 })}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ── Main Component ─────────────────────────────────────────────────────── */
export default function AgenticInterface({ user }) {
  const [messages, setMessages]       = useState([
    { role: 'assistant', content: `Hello ${user.full_name || user.username}! 👋\n\nI'm your FTTP Cost Estimation Agent. I can resolve any Tamil Nadu address to coordinates and calculate full deployment costs.\n\nTry:\n• "OMR Sathyabama Chennai"\n• "Anna Nagar Chennai"\n• "Meenakshi temple Madurai"` },
  ]);
  const [input, setInput]             = useState('');
  const [loading, setLoading]         = useState(false);
  const [substations, setSubstations] = useState([]);
  const [mapCenter, setMapCenter]     = useState([11.0, 78.5]);
  const [mapRoutes, setMapRoutes]     = useState([]);
  const [mapTarget, setMapTarget]     = useState(null);
  const chatRef = useRef(null);

  useEffect(() => {
    axios.get(`${API}/substations`).then(r => setSubstations(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [messages]);

  const addMsg = (msg) => setMessages(p => [...p, msg]);

  const AGENT_STEPS = [
    '🔐 Step 1/8 — Authorizing user…',
    '📡 Step 2/8 — Geocoding location & finding nearest substation…',
    '📏 Step 3/8 — Computing 3 route options (Haversine)…',
    '💷 Step 4/8 — Running FTTP cost engine (civil + materials + labour)…',
    '📅 Step 5/8 — Building holiday-aware project schedule…',
    '📋 Step 6/8 — Querying policy RAG (ChromaDB)…',
    '🎯 Step 7/8 — Scoring confidence…',
    '📝 Step 8/8 — Writing tamper-proof audit log…',
  ];

  const send = async () => {
    if (!input.trim() || loading) return;
    const msg = input.trim();
    setInput('');
    addMsg({ role: 'user', content: msg });
    setLoading(true);

    // Stream step-by-step logs into chat
    const timers = AGENT_STEPS.map((step, i) =>
      setTimeout(() => addMsg({ role: 'system_log', content: step }), i * 700)
    );

    try {
      const { data } = await axios.post(`${API}/chat`, { user_id: user.id, message: msg });
      timers.forEach(clearTimeout);

      if (data.action === 'estimate') {
        // Show agent text reply
        addMsg({ role: 'assistant', content: data.agent_message || '✅ Estimation pipeline complete. See quotation below.' });
        // Spawn the quotation card as a special message
        addMsg({ role: 'quotation_card', data });

        // Update map
        const target = data.target;
        if (target?.lat) {
          setMapCenter([target.lat, target.lon]);
          setMapTarget(target);
        }
        setMapRoutes(data.all_routes || []);
      } else {
        addMsg({ role: 'assistant', content: data.agent_message || data.response || '…' });
      }
    } catch {
      timers.forEach(clearTimeout);
      addMsg({ role: 'assistant', content: '⚠️ Unable to reach the FTTP backend. Ensure the server is running on port 8000.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '460px 1fr', gap: '16px', height: '100%', overflow: 'hidden' }}>

      {/* ── LEFT: Chat ──────────────────────────────────────────────── */}
      <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
        {/* Header */}
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#3fb950', boxShadow: '0 0 6px #3fb950', animation: 'pulse 2s infinite' }} />
          <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>FTTP Agent</span>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>LLM + RAG + Geocoding</span>
        </div>

        {/* Messages */}
        <div ref={chatRef} style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {messages.map((m, i) => {
            if (m.role === 'system_log') {
              return (
                <div key={i} style={{ fontSize: '0.75rem', color: '#58a6ff66', fontFamily: 'monospace',
                  padding: '3px 10px', background: 'rgba(88,166,255,0.04)', borderRadius: '4px',
                  border: '1px solid rgba(88,166,255,0.08)', animation: 'fadeIn 0.3s ease' }}>
                  {m.content}
                </div>
              );
            }
            if (m.role === 'quotation_card') {
              return (
                <div key={i} style={{ width: '100%' }}>
                  <QuotationCard data={m.data} userId={user.id} />
                </div>
              );
            }
            return (
              <div key={i} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                <div style={{
                  maxWidth: '85%', padding: '10px 14px',
                  borderRadius: m.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                  background: m.role === 'user'
                    ? 'linear-gradient(135deg, #58a6ff, #0d6efd)'
                    : 'rgba(255,255,255,0.06)',
                  border: m.role === 'user' ? 'none' : '1px solid var(--glass-border)',
                  fontSize: '0.875rem', lineHeight: '1.6', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                  animation: 'fadeIn 0.3s ease',
                }}>
                  {m.content}
                </div>
              </div>
            );
          })}

          {/* Typing indicator */}
          {loading && (
            <div style={{ display: 'flex', gap: '5px', padding: '8px 12px', alignItems: 'center' }}>
              {[0,1,2].map(i => (
                <div key={i} style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'var(--accent)',
                  animation: `bounce 1.2s ease-in-out ${i*0.2}s infinite` }} />
              ))}
            </div>
          )}
        </div>

        {/* Input */}
        <div style={{ padding: '12px 14px', borderTop: '1px solid var(--glass-border)', display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
          <input
            value={input} onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
            placeholder='e.g. "OMR Sathyabama Chennai" or "Velachery"'
            style={{ flex: 1, background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
              borderRadius: '8px', padding: '10px 14px', color: 'var(--text-main)', fontSize: '0.875rem',
              outline: 'none', resize: 'none' }}
          />
          <button onClick={send} disabled={loading} className="btn btn-primary" style={{ padding: '10px 14px', flexShrink: 0 }}>
            <Send size={16} />
          </button>
        </div>
      </div>

      {/* ── RIGHT: Map ──────────────────────────────────────────────── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', height: '100%', overflow: 'hidden' }}>
        <div className="glass-panel" style={{ flex: 1, padding: 0, overflow: 'hidden', borderRadius: '12px', position: 'relative' }}>
          <MapContainer center={mapCenter} zoom={7} style={{ width: '100%', height: '100%', borderRadius: '12px' }} zoomControl={true}>
            <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" attribution="© CartoDB" />
            <MapFly center={mapCenter} />

            {/* Substations */}
            {substations.map(s => (
              <Marker key={s.id} position={[s.lat, s.lon]} icon={hubIcon}>
                <Popup>
                  <strong>{s.name}</strong><br />
                  City: {s.city} | Capacity: {s.capacity}<br />
                  Duct coverage: {(s.duct_coverage_pct * 100).toFixed(0)}%<br />
                  Coverage radius: {s.coverage_radius_km} km
                </Popup>
              </Marker>
            ))}

            {/* Route polylines */}
            {mapRoutes.map(route => (
              <Polyline key={route.id} positions={route.waypoints}
                pathOptions={{
                  color: route.color, weight: route.is_optimal ? 4 : 2.5, opacity: 0.88,
                  dashArray: route.id === 'route_b' ? '10,6' : route.id === 'route_c' ? '5,5' : null,
                }}>
                <Popup>
                  <strong style={{ color: route.color }}>{route.name}</strong><br />
                  {route.description}<br />
                  Distance: {route.distance_m?.toFixed(0)} m<br />
                  Est. cost: £{route.estimated_cost?.toLocaleString('en-GB', { maximumFractionDigits: 0 })}<br />
                  {route.is_optimal && <strong>⭐ Recommended route</strong>}
                </Popup>
              </Polyline>
            ))}

            {/* Target site */}
            {mapTarget && (
              <Marker position={[mapTarget.lat, mapTarget.lon]} icon={targetIcon}>
                <Popup>
                  <strong>Target Site</strong><br />
                  {mapTarget.display_name?.substring(0, 100)}
                </Popup>
              </Marker>
            )}
          </MapContainer>

          {/* Map legend overlay */}
          {mapRoutes.length > 0 && (
            <div style={{ position: 'absolute', bottom: '16px', left: '16px', zIndex: 1000,
              background: 'rgba(13,17,23,0.92)', border: '1px solid var(--glass-border)',
              borderRadius: '10px', padding: '10px 14px', backdropFilter: 'blur(8px)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '6px' }}>ROUTE OPTIONS</div>
              <RouteLegend routes={mapRoutes} />
              <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--glass-border)', fontSize: '0.7rem', color: 'var(--text-muted)', display: 'flex', gap: '12px' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#58a6ff', border: '2px solid white' }} /> Hub
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#f85149', border: '2px solid white' }} /> Target
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
