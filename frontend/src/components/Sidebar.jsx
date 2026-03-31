import React from 'react';
import { NavLink } from 'react-router-dom';
import { Network, LayoutDashboard, Bot, CheckSquare, FileText, Shield, LogOut, ChevronRight } from 'lucide-react';

const ROLE_COLORS = {
  system_admin:   '#f85149', finance_manager: '#d29922',
  area_manager:   '#58a6ff', senior_planner:  '#3fb950',
  network_planner:'#8b949e', front_desk:      '#6e7681',
};

function NavItem({ to, icon: Icon, label, badge }) {
  return (
    <NavLink to={to} style={{ textDecoration: 'none' }}>
      {({ isActive }) => (
        <div style={{
          display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 14px',
          borderRadius: '8px', cursor: 'pointer', transition: 'all 0.18s',
          background: isActive ? 'rgba(88,166,255,0.15)' : 'transparent',
          border: isActive ? '1px solid rgba(88,166,255,0.25)' : '1px solid transparent',
          color: isActive ? 'var(--accent)' : 'var(--text-muted)',
          marginBottom: '2px',
        }}>
          <Icon size={16} />
          <span style={{ fontSize: '0.875rem', fontWeight: isActive ? 700 : 400, flex: 1 }}>{label}</span>
          {badge !== undefined && badge > 0 && (
            <span style={{ background: '#d29922', color: '#000', borderRadius: '10px', padding: '1px 7px', fontSize: '0.7rem', fontWeight: 800 }}>{badge}</span>
          )}
          {isActive && <ChevronRight size={12} />}
        </div>
      )}
    </NavLink>
  );
}

export default function Sidebar({ user, onLogout, pendingCount }) {
  const role = user?.role || '';
  const roleColor = ROLE_COLORS[role] || '#8b949e';

  const canApprove = ['area_manager','finance_manager','system_admin'].includes(role);
  const canViewAdmin = ['system_admin','finance_manager','area_manager'].includes(role);
  const isAdmin   = role === 'system_admin';
  const canAudit  = ['system_admin','finance_manager'].includes(role);

  return (
    <aside style={{
      width: '220px', flexShrink: 0, background: 'var(--bg-secondary)',
      borderRight: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column',
      height: '100vh', overflow: 'hidden',
    }}>
      {/* Brand */}
      <div style={{ padding: '20px 16px 16px', borderBottom: '1px solid var(--glass-border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
          <div style={{ width: '32px', height: '32px', borderRadius: '8px',
            background: 'linear-gradient(135deg, #58a6ff22, #58a6ff44)',
            border: '1px solid #58a6ff44', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Network size={18} color="#58a6ff" />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.9rem', lineHeight: 1.2 }}>FTTP</div>
            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', lineHeight: 1 }}>Orchestrator v2.4</div>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '12px 10px', overflowY: 'auto' }}>
        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.1em', padding: '0 6px', marginBottom: '6px' }}>WORKSPACE</div>

        {canViewAdmin ? (
          <NavItem to="/dashboard" icon={LayoutDashboard} label="Dashboard" />
        ) : (
          <NavItem to="/dashboard" icon={LayoutDashboard} label="My Workspace" />
        )}

        <NavItem to="/agent" icon={Bot} label="FTTP Agent" />

        {canApprove && (
          <NavItem to="/approvals" icon={CheckSquare} label="Approvals" badge={pendingCount} />
        )}

        {canAudit && (
          <>
            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.1em', padding: '12px 6px 6px', marginTop: '4px' }}>COMPLIANCE</div>
            <NavItem to="/audit" icon={FileText} label="Audit Logs" />
          </>
        )}

        {isAdmin && (
          <>
            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.1em', padding: '12px 6px 6px', marginTop: '4px' }}>ADMIN</div>
            <NavItem to="/access" icon={Shield} label="Access Control" />
          </>
        )}
      </nav>

      {/* User card */}
      <div style={{ padding: '12px 14px', borderTop: '1px solid var(--glass-border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: `${roleColor}22`,
            border: `2px solid ${roleColor}55`, display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 800, fontSize: '0.85rem', color: roleColor, flexShrink: 0 }}>
            {user?.username?.[0]?.toUpperCase() || '?'}
          </div>
          <div style={{ overflow: 'hidden' }}>
            <div style={{ fontWeight: 700, fontSize: '0.82rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user?.username}</div>
            <div style={{ fontSize: '0.68rem', color: roleColor, fontWeight: 600 }}>{role?.replace(/_/g,' ')}</div>
          </div>
        </div>
        <button onClick={onLogout} style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: '8px',
          background: 'rgba(248,81,73,0.08)', border: '1px solid rgba(248,81,73,0.2)',
          borderRadius: '8px', padding: '7px 12px', cursor: 'pointer', color: '#f85149',
          fontSize: '0.8rem', fontWeight: 600, transition: 'all 0.2s',
        }}>
          <LogOut size={14} /> Sign Out
        </button>
      </div>
    </aside>
  );
}
