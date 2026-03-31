import React from 'react';
import AgenticInterface from '../components/AgenticInterface';

export default function MemberDashboard({ user }) {
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ marginBottom: '14px', flexShrink: 0 }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '2px' }}>FTTP Estimation Workspace</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
          Type any location — OMR, Sathyabama, Anna Nagar — to get a full cost estimate with map routing
        </p>
      </div>
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <AgenticInterface user={user} />
      </div>
    </div>
  );
}
