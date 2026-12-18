import React from 'react';
import { useAuth } from '../context/AuthContext';
import SuperAdminDashboard from './SuperAdminDashboard';
import AdminDashboard from './AdminDashboard';
import CapturerHomeDashboard from './CapturerHomeDashboard';

export default function Dashboard() {
  const { currentUser } = useAuth();
  if (currentUser?.role === 'SUPER_ADMIN') return <SuperAdminDashboard />;
  if (currentUser?.role === 'ADMIN') return <AdminDashboard />;
  return <CapturerHomeDashboard />;
}
