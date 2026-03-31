import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import MemberDashboard from './pages/MemberDashboard';
import ApprovalQueue from './pages/ApprovalQueue';
import AuditLogs from './pages/AuditLogs';
import AccessControl from './pages/AccessControl';
import Sidebar from './components/Sidebar';
import AgenticInterface from './components/AgenticInterface';
import './index.css';

const API = 'http://localhost:8000';

export default function App() {
  const [user, setUser] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    const stored = localStorage.getItem('fttp_user');
    if (stored) {
      try { setUser(JSON.parse(stored)); } catch { localStorage.removeItem('fttp_user'); }
    }
  }, []);

  useEffect(() => {
    if (user && ['area_manager','finance_manager','system_admin'].includes(user.role)) {
      axios.get(`${API}/approvals/pending?user_id=${user.id}`).then(r => setPendingCount(r.data.length)).catch(() => {});
      const interval = setInterval(() => {
        axios.get(`${API}/approvals/pending?user_id=${user.id}`).then(r => setPendingCount(r.data.length)).catch(() => {});
      }, 30000);
      return () => clearInterval(interval);
    }
  }, [user]);

  const onLogin = (userData) => {
    localStorage.setItem('fttp_user', JSON.stringify(userData));
    setUser(userData);
  };

  const onLogout = () => {
    localStorage.removeItem('fttp_user');
    setUser(null);
  };

  if (!user) return <Login onLogin={onLogin} />;

  const canViewAdmin = ['system_admin','finance_manager','area_manager'].includes(user.role);

  return (
    <BrowserRouter>
      <div style={{ display: 'flex', height: '100vh', width: '100vw', background: 'var(--bg-main)', color: 'var(--text-main)', overflow: 'hidden' }}>
        <Sidebar user={user} onLogout={onLogout} pendingCount={pendingCount} />
        
        <main style={{ flex: 1, padding: '20px 24px', overflowY: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <Routes>
            <Route path="/dashboard" element={
              canViewAdmin ? <AdminDashboard user={user} /> : <MemberDashboard user={user} />
            } />
            <Route path="/agent" element={
              <div style={{ height: '100%', flex: 1 }}><AgenticInterface user={user} /></div>
            } />
            <Route path="/approvals" element={<ApprovalQueue user={user} />} />
            <Route path="/audit" element={<AuditLogs user={user} />} />
            <Route path="/access" element={<AccessControl user={user} />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
