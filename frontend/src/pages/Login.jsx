import React, { useState } from 'react';
import { Network, Lock, User, Eye, EyeOff } from 'lucide-react';
import axios from 'axios';

const API = 'http://localhost:8000';

const SEED_HINTS = [
  { user: 'admin',          pass: 'Admin@1234',   role: 'System Admin' },
  { user: 'finance',        pass: 'Finance@1234', role: 'Finance Manager' },
  { user: 'area_mgr',       pass: 'Manager@1234', role: 'Area Manager' },
  { user: 'senior_planner', pass: 'Senior@1234',  role: 'Senior Planner' },
  { user: 'planner1',       pass: 'Planner@1234', role: 'Network Planner' },
  { user: 'planner2',       pass: 'Planner@1234', role: 'Network Planner' },
];

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw]     = useState(false);
  const [error,   setError]     = useState('');
  const [loading, setLoading]   = useState(false);

  const fill = (h) => { setUsername(h.user); setPassword(h.pass); setError(''); };

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const { data } = await axios.post(`${API}/auth/login`, { username, password });
      onLogin(data);
    } catch {
      setError('Invalid credentials. Use the hints below.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'radial-gradient(ellipse at 30% 50%, #0d2137 0%, #080d13 60%, #0d1117 100%)' }}>

      {/* Glow orbs */}
      <div style={{ position: 'fixed', top: '-10rem', left: '-10rem', width: '30rem', height: '30rem',
        borderRadius: '50%', background: 'radial-gradient(circle, rgba(88,166,255,0.12), transparent 70%)', pointerEvents: 'none' }} />

      <div style={{ width: '100%', maxWidth: '440px', padding: '0 24px' }}>
        {/* Brand */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: '64px', height: '64px', borderRadius: '16px',
            background: 'linear-gradient(135deg, #58a6ff22, #58a6ff44)',
            border: '1px solid #58a6ff44', marginBottom: '16px' }}>
            <Network size={32} color="#58a6ff" />
          </div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '4px' }}>FTTP Orchestrator</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>TelNet Infrastructure — Tamil Nadu</p>
        </div>

        {/* Form */}
        <div className="glass-panel animate-fade-in" style={{ padding: '2rem' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1.5rem' }}>Secure Sign In</h2>
          <form onSubmit={submit}>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '6px', fontWeight: 600 }}>USERNAME</label>
              <div style={{ position: 'relative' }}>
                <User size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter username"
                  required style={{ width: '100%', paddingLeft: '36px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
                    borderRadius: '8px', padding: '10px 10px 10px 36px', color: 'var(--text-main)', fontSize: '0.9rem',
                    outline: 'none', boxSizing: 'border-box' }} />
              </div>
            </div>

            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '6px', fontWeight: 600 }}>PASSWORD</label>
              <div style={{ position: 'relative' }}>
                <Lock size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="Enter password" required
                  style={{ width: '100%', paddingLeft: '36px', paddingRight: '40px', background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '10px 40px 10px 36px',
                    color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }} />
                <button type="button" onClick={() => setShowPw(!showPw)}
                  style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 0 }}>
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && <p style={{ color: '#f85149', fontSize: '0.85rem', marginBottom: '1rem' }}>{error}</p>}

            <button type="submit" className="btn btn-primary" disabled={loading}
              style={{ width: '100%', justifyContent: 'center', fontSize: '1rem', padding: '12px' }}>
              {loading ? 'Authenticating…' : 'Sign In →'}
            </button>
          </form>
        </div>

        {/* Quick-fill hints */}
        <div className="glass-panel animate-fade-in" style={{ padding: '1rem', marginTop: '1rem' }}>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '8px', fontWeight: 600 }}>QUICK ACCESS — DEMO ACCOUNTS</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {SEED_HINTS.map(h => (
              <button key={h.user} onClick={() => fill(h)} style={{
                background: 'rgba(88,166,255,0.08)', border: '1px solid rgba(88,166,255,0.2)',
                borderRadius: '6px', padding: '4px 10px', cursor: 'pointer', color: 'var(--accent)',
                fontSize: '0.78rem', fontWeight: 600, transition: 'all 0.2s' }}>
                {h.user} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>({h.role})</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
