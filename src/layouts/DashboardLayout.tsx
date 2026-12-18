import React, { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { useTranslation } from '../hooks/useTranslation';
import { roleLabel, actionLabel } from '../utils/format';
import { 
  LayoutDashboard, Users, UserCheck, CalendarCheck, DollarSign, 
  CreditCard, FileText, FolderUp, Activity, ShieldAlert, RefreshCw, 
  Settings as SettingsIcon, User, LogOut, Menu, X, Wifi, WifiOff, ChevronDown, Award, Bell, Sun, Moon, Search, MapPin, Wrench
} from 'lucide-react';

export default function DashboardLayout() {
  const { currentUser, logout } = useAuth();
  const { isOnline, settings, updateSettings, activityLogs, deleteNotification, clearAllNotifications, markNotificationRead, markAllNotificationsRead, unreadNotificationCount, readNotificationIds, workers } = useWMS();
  const { t, tr, lang, setLanguage, fmtTime } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileDropdown, setProfileDropdown] = useState(false);
  const [notifDropdown, setNotifDropdown] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const scopedWorkers = currentUser?.role === 'CAPTURER' ? workers.filter(w => w.capturerId === currentUser.uid) : workers;
  const searchResults = globalSearch.trim() ? scopedWorkers.filter(w => 
    w.fullName.toLowerCase().includes(globalSearch.toLowerCase()) ||
    w.phoneNumber.includes(globalSearch) ||
    w.nationalId.includes(globalSearch)
  ).slice(0, 5) : [];

  useEffect(() => {
    if (settings.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [settings.theme]);

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  const role = currentUser.role;

  const userNotifications = currentUser?.role === 'CAPTURER'
    ? activityLogs.filter(log => log.userId === currentUser.uid)
    : activityLogs;

  const isUnread = (id: string) => !readNotificationIds.includes(id);

  const notificationTarget = (log: { action: string; relatedRecordId?: string; userId?: string; role?: string }) => {
    const a = (log.action || '').toUpperCase();
    if (a.includes('WORKER')) return '/workers';
    if (a.includes('ATTENDANCE')) return '/attendance';
    if (a.includes('PAYMENT')) return '/payments';
    if (a.includes('EARNING')) return '/earnings';
    if (a.includes('TASK')) {
      if (currentUser?.role === 'CAPTURER') return `/capturers/${currentUser.uid}`;
      if (log.relatedRecordId) return '/capturers';
      return '/capturers';
    }
    if (a.includes('CAPTURER') || a.includes('ADMIN') || a.includes('USER') || a.includes('LOGIN')) {
      if (a.includes('LOGIN') || a.includes('SECURITY')) return (currentUser?.role === 'CAPTURER') ? '/dashboard' : '/security';
      return (currentUser?.role === 'CAPTURER') ? '/dashboard' : '/capturers';
    }
    if (a.includes('SETTING') || a.includes('RESET')) return (currentUser?.role === 'SUPER_ADMIN') ? '/settings' : '/dashboard';
    if (a.includes('DOCUMENT') || a.includes('IMPORT')) return (currentUser?.role === 'CAPTURER') ? '/dashboard' : '/documents';
    if (a.includes('LOCATION')) return (currentUser?.role === 'SUPER_ADMIN' || currentUser?.role === 'ADMIN') ? '/locations' : '/dashboard';
    return (currentUser?.role === 'CAPTURER') ? '/dashboard' : '/activity-logs';
  };

  const getNavItems = () => {
    const common = [
      { path: '/dashboard', label: role === 'CAPTURER' ? 'Field Dashboard' : t.dashboard, icon: LayoutDashboard }
    ];

    if (role === 'SUPER_ADMIN') {
      return [
        ...common,
        { path: '/admins', label: t.admins, icon: Users },
        { path: '/capturers', label: t.capturers, icon: UserCheck },
        { path: '/locations', label: t.locations, icon: MapPin },
        { path: '/worker-types', label: 'Worker Types', icon: Wrench },
        { path: '/workers', label: t.allWorkers, icon: Users },
        { path: '/attendance', label: t.attendance, icon: CalendarCheck },
        { path: '/earnings', label: t.earnings, icon: DollarSign },
        { path: '/payments', label: t.payments, icon: CreditCard },
        { path: '/reports', label: t.reports, icon: FileText },
        { path: '/documents', label: t.documents, icon: FolderUp },
        { path: '/activity-logs', label: t.activity, icon: Activity },
        { path: '/security', label: t.security, icon: ShieldAlert },
        { path: '/sync-status', label: t.sync, icon: RefreshCw },
        { path: '/system-reset', label: t.systemReset, icon: ShieldAlert },
        { path: '/settings', label: t.settings, icon: SettingsIcon },
      ];
    }

    if (role === 'ADMIN') {
      return [
        ...common,
        { path: '/capturers', label: t.capturers, icon: UserCheck },
        { path: '/locations', label: t.locations, icon: MapPin },
        { path: '/worker-types', label: 'Worker Types', icon: Wrench },
        { path: '/workers', label: t.allWorkers, icon: Users },
        { path: '/attendance', label: t.attendance, icon: CalendarCheck },
        { path: '/earnings', label: t.earnings, icon: DollarSign },
        { path: '/payments', label: t.payments, icon: CreditCard },
        { path: '/reports', label: t.reports, icon: FileText },
        { path: '/documents', label: t.documents, icon: FolderUp },
        { path: '/activity-logs', label: t.activity, icon: Activity },
        { path: '/security', label: t.security, icon: ShieldAlert },
        { path: '/sync-status', label: t.sync, icon: RefreshCw },
        { path: '/settings', label: t.settings, icon: SettingsIcon },
      ];
    }

    // CAPTURER - field operations menu
    return [
      ...common,
      { path: '/workers', label: t.myWorkers, icon: Users },
      { path: '/attendance', label: t.recordAttendance, icon: CalendarCheck },
      { path: '/capturers/' + (currentUser?.uid || ''), label: 'My History', icon: FileText },
      { path: '/earnings', label: t.myEarnings, icon: DollarSign },
      { path: '/reports', label: t.myReports, icon: FileText },
      { path: '/sync-status', label: t.sync, icon: RefreshCw },
      { path: '/profile', label: t.profile, icon: User },
    ];
  };

  const navItems = getNavItems();

  const workspaceLabel = role === 'SUPER_ADMIN'
    ? 'System Control Workspace'
    : role === 'ADMIN'
      ? 'Management Workspace'
      : 'Field Operations Workspace';

  const themeClasses = {
    blue: 'bg-blue-900 text-white',
    dark: 'bg-slate-900 text-white',
    green: 'bg-emerald-900 text-white',
    purple: 'bg-purple-900 text-white',
    light: 'bg-white text-slate-800 border-r border-slate-200'
  }[settings.theme] || 'bg-blue-900 text-white';

  const bottomNavItems = role === 'SUPER_ADMIN'
    ? [
        { path: '/dashboard', label: t.dashboard, icon: LayoutDashboard },
        { path: '/admins', label: t.admins, icon: Users },
        { path: '/capturers', label: t.capturers, icon: UserCheck },
        { path: '/workers', label: t.workers, icon: Users },
        { path: '/settings', label: t.settings, icon: SettingsIcon },
      ]
    : role === 'ADMIN'
      ? [
          { path: '/dashboard', label: t.dashboard, icon: LayoutDashboard },
          { path: '/capturers', label: t.capturers, icon: UserCheck },
          { path: '/workers', label: t.workers, icon: Users },
          { path: '/attendance', label: t.attendance, icon: CalendarCheck },
          { path: '/settings', label: t.settings, icon: SettingsIcon },
        ]
      : [
          { path: '/dashboard', label: t.dashboard, icon: LayoutDashboard },
          { path: '/workers', label: t.myWorkers, icon: Users },
          { path: '/attendance', label: t.attendance, icon: CalendarCheck },
          { path: '/earnings', label: t.myEarnings, icon: DollarSign },
          { path: '/profile', label: t.profile, icon: User },
        ];

  return (
    <div className="dashboard-layout min-h-screen bg-slate-50 flex flex-col md:flex-row pb-16 md:pb-0">
      {/* Mobile Header */}
      <div className="md:hidden flex items-center justify-between bg-slate-900 text-white px-4 py-3 shadow-md sticky top-0 z-40">
        <div className="flex items-center space-x-2 min-w-0">
          <Award className="w-6 h-6 text-blue-400 shrink-0" />
          <span className="font-bold text-lg truncate">{settings.appName}</span>
        </div>
        <div className="flex items-center space-x-2 shrink-0">
          <button
            onClick={() => { setNotifDropdown(!notifDropdown); setProfileDropdown(false); }}
            className="relative p-2 rounded-xl focus:outline-none min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationCount > 0 && (
              <span className="absolute top-0 right-0 min-w-[18px] h-[18px] px-1 bg-rose-600 text-white font-bold text-[10px] rounded-full flex items-center justify-center">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 rounded-xl focus:outline-none min-h-[44px] min-w-[44px] flex items-center justify-center">
            {sidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile notification panel */}
      {notifDropdown && (
        <div className="md:hidden fixed top-16 left-2 right-2 bg-white rounded-2xl shadow-2xl border border-slate-200 py-3 z-50 max-h-[70vh] overflow-y-auto">
          <div className="px-4 pb-2 border-b border-slate-100 flex items-center justify-between gap-2">
            <h4 className="font-bold text-slate-800 text-sm">{t.systemNotifications}</h4>
            <div className="flex items-center gap-2 flex-wrap justify-end">
              <span className="text-[10px] bg-blue-100 text-blue-700 font-bold px-2 py-0.5 rounded-full">{unreadNotificationCount} unread</span>
              {unreadNotificationCount > 0 && (
                <button onClick={(e) => { e.stopPropagation(); markAllNotificationsRead(); }} className="text-[10px] text-blue-700 font-bold underline">Mark all read</button>
              )}
              {userNotifications.length > 0 && (
                <button onClick={(e) => { e.stopPropagation(); if (window.confirm('Clear notification history?')) { clearAllNotifications(); setNotifDropdown(false); } }} className="text-[10px] text-rose-600 font-bold underline">Clear</button>
              )}
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {userNotifications.slice(0, 12).map(log => {
              const unread = isUnread(log.activityId);
              return (
                <button
                  key={log.activityId}
                  type="button"
                  onClick={() => { markNotificationRead(log.activityId); setNotifDropdown(false); navigate(notificationTarget(log)); }}
                  className={`w-full text-left p-3 text-xs ${unread ? 'bg-blue-50/60 font-semibold' : 'bg-white'} hover:bg-blue-50 min-h-[52px]`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-bold text-blue-600 truncate">{actionLabel(t, log.action)}</span>
                    <span className="text-[10px] text-slate-400 shrink-0">{fmtTime(log.timestamp)}</span>
                  </div>
                  <p className="text-slate-700">{log.description}</p>
                </button>
              );
            })}
            {userNotifications.length === 0 && <div className="p-6 text-center text-slate-400 text-xs">{t.noNotifications}</div>}
          </div>
        </div>
      )}

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 transform ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0 transition-transform duration-200 ease-in-out ${themeClasses} flex flex-col shadow-xl`}>
        <div className="p-6 hidden md:flex items-center space-x-3 border-b border-white/10">
          <div className="bg-blue-600 p-2 rounded-xl text-white">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-wide">WMS</h1>
            <p className="text-xs text-slate-300">{workspaceLabel}</p>
          </div>
        </div>

        <div className="p-4 bg-black/10 mx-4 mt-4 rounded-xl flex items-center space-x-3">
          {currentUser.profilePhoto ? (
            <img src={currentUser.profilePhoto} alt={currentUser.fullName} className="w-10 h-10 rounded-full object-cover shadow-md border border-white/20" />
          ) : (
            <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center font-bold text-white uppercase">
              {currentUser.fullName.charAt(0)}
            </div>
          )}
          <div className="overflow-hidden">
            <p className="font-semibold text-sm truncate">{currentUser.fullName}</p>
            <span className="inline-block px-2 py-0.5 text-[10px] uppercase font-bold bg-blue-500/30 text-blue-200 rounded-full">
              {roleLabel(t, currentUser.role)}
            </span>
            {currentUser.role === 'CAPTURER' && currentUser.assignedLocationName && (
              <p className="text-[11px] text-slate-300 flex items-center gap-1 mt-1"><MapPin className="w-3 h-3" />{currentUser.assignedLocationName}</p>
            )}
          </div>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <button
                key={idx}
                onClick={() => {
                  navigate(item.path);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center space-x-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-all min-h-[48px] ${isActive ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30 font-semibold' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="w-full flex items-center space-x-3 px-4 py-3.5 rounded-xl text-sm font-medium text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 transition-all min-h-[48px]"
          >
            <LogOut className="w-5 h-5" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen">
        {/* Top Navbar */}
        <header className="bg-white border-b border-slate-200 h-16 px-6 hidden md:flex items-center justify-between sticky top-0 z-40 shadow-xs">
          <div className="flex items-center space-x-4">
            <h2 className="text-xl font-bold text-slate-800">
              {navItems.find(i => i.path === location.pathname)?.label || workspaceLabel}
            </h2>
          </div>

          {/* Global Search Bar */}
          <div className="relative flex-1 max-w-sm mx-6 hidden lg:block">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={globalSearch}
              onChange={e => setGlobalSearch(e.target.value)}
              placeholder={t.searchWorkersPh}
              className="w-full pl-10 pr-4 py-2 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
            />
            {globalSearch.trim() && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-slate-200 py-2 z-50 max-h-64 overflow-y-auto">
                <div className="px-4 py-1 text-[10px] font-bold text-slate-400 uppercase">{t.matchingWorkers}</div>
                {searchResults.map(w => (
                  <div
                    key={w.workerId}
                    onClick={() => {
                      setGlobalSearch('');
                      navigate('/workers');
                    }}
                    className="px-4 py-2.5 hover:bg-blue-50 cursor-pointer text-xs flex items-center justify-between"
                  >
                    <div>
                      <p className="font-bold text-slate-800">{w.fullName}</p>
                      <p className="text-slate-500">{w.phoneNumber} • {w.nationalId}</p>
                    </div>
                    <span className="text-[10px] bg-blue-100 text-blue-700 font-bold px-2 py-0.5 rounded-full">{t.view}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center space-x-3">

            {/* Language Selector */}
            <select
              value={lang}
              onChange={e => setLanguage(e.target.value as any)}
              className="bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl px-3 py-2 focus:outline-none min-h-[40px]"
            >
              <option value="en">English</option>
              <option value="rw">Kinyarwanda</option>
              <option value="fr">Français</option>
            </select>

            {/* Theme Selector */}
            <select
              value={settings.theme}
              onChange={e => updateSettings({ theme: e.target.value as any })}
              className="bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl px-3 py-2 focus:outline-none min-h-[40px]"
            >
              <option value="blue">{t.themeBlueShort}</option>
              <option value="dark">{t.themeDarkShort}</option>
              <option value="green">{t.themeGreenShort}</option>
              <option value="purple">{t.themePurpleShort}</option>
              <option value="light">{t.themeLightShort}</option>
            </select>

            {/* Quick Dark/Light Toggle Button */}
            <button
              onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all focus:outline-none min-h-[40px] min-w-[40px] flex items-center justify-center"
              title={t.toggleTheme}
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            {/* Notification Bell Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifDropdown(!notifDropdown);
                  setProfileDropdown(false);
                }}
                className="relative p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all focus:outline-none min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 bg-rose-600 text-white font-bold text-[10px] rounded-full flex items-center justify-center shadow-md">
                    {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                  </span>
                )}
              </button>

              {notifDropdown && (
                <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-80 max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 py-3 z-50 max-h-[70vh] overflow-y-auto">
                  <div className="px-4 pb-2 border-b border-slate-100 flex items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-800 text-sm">{t.systemNotifications}</h4>
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      <span className="text-[10px] bg-blue-100 text-blue-700 font-bold px-2 py-0.5 rounded-full">
                        {unreadNotificationCount} unread
                      </span>
                      {unreadNotificationCount > 0 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            markAllNotificationsRead();
                          }}
                          className="text-[10px] text-blue-700 hover:text-blue-900 font-bold underline focus:outline-none"
                        >
                          Mark all read
                        </button>
                      )}
                      {userNotifications.length > 0 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm('Clear notification history?')) clearAllNotifications();
                          }}
                          className="text-[10px] text-rose-600 hover:text-rose-800 font-bold underline focus:outline-none"
                        >
                          {t.clearAllText}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {userNotifications.slice(0, 12).map(log => {
                      const unread = isUnread(log.activityId);
                      return (
                        <div
                          key={log.activityId}
                          className={`p-3 transition-all text-xs ${unread ? 'bg-blue-50/60' : 'bg-white'} hover:bg-blue-50`}
                        >
                          <div className="flex items-center justify-between mb-1 gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {unread && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" aria-label="Unread" />}
                              <span className="font-bold text-blue-600 truncate">{actionLabel(t, log.action)}</span>
                            </div>
                            <div className="flex items-center space-x-2 shrink-0">
                              <span className="text-[10px] text-slate-400">{fmtTime(log.timestamp)}</span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteNotification(log.activityId);
                                }}
                                className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors focus:outline-none min-h-[32px] min-w-[32px] flex items-center justify-center"
                                title={t.deleteNotification}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              markNotificationRead(log.activityId);
                              setNotifDropdown(false);
                              navigate(notificationTarget(log));
                            }}
                            className="w-full text-left cursor-pointer min-h-[44px]"
                          >
                            <p className={`text-slate-700 ${unread ? 'font-semibold' : ''}`}>{log.description}</p>
                            <p className="text-[10px] text-slate-400 mt-1">{tr(t.notificationByClick, { name: `${log.userName} (${roleLabel(t, log.role)})` })}</p>
                            <p className="text-[10px] text-blue-600 mt-1 underline">{unread ? 'Open and mark as read' : 'Open'}</p>
                          </button>
                        </div>
                      );
                    })}
                    {userNotifications.length === 0 && (
                      <div className="p-6 text-center text-slate-400 text-xs">{t.noNotifications}</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Online / Offline status badge */}
            <div className="hidden sm:flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              {isOnline ? <Wifi className="w-3.5 h-3.5 text-emerald-600" /> : <WifiOff className="w-3.5 h-3.5 text-amber-600" />}
              <span>{isOnline ? t.onlineStatusText : t.offlineStatusText}</span>
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileDropdown(!profileDropdown);
                  setNotifDropdown(false);
                }}
                className="flex items-center space-x-3 p-1.5 rounded-xl hover:bg-slate-100 transition-all focus:outline-none min-h-[44px]"
              >
                {currentUser.profilePhoto ? (
                  <img src={currentUser.profilePhoto} alt={currentUser.fullName} className="w-9 h-9 rounded-full object-cover shadow-md border border-slate-200" />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-700 uppercase text-sm">
                    {currentUser.fullName.charAt(0)}
                  </div>
                )}
                <div className="hidden lg:block text-left">
                  <p className="text-sm font-semibold text-slate-800">{currentUser.fullName}</p>
                  <p className="text-xs text-slate-500">{currentUser.email}</p>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-500" />
              </button>

              {profileDropdown && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50">
                  <div className="px-4 py-2 border-b border-slate-100 lg:hidden">
                    <p className="text-sm font-semibold text-slate-800">{currentUser.fullName}</p>
                    <p className="text-xs text-slate-500 truncate">{currentUser.email}</p>
                  </div>
                  <button
                    onClick={() => {
                      navigate('/profile');
                      setProfileDropdown(false);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 flex items-center space-x-2 min-h-[44px]"
                  >
                    <User className="w-4 h-4 text-slate-500" />
                    <span>{t.profile}</span>
                  </button>
                  <button
                    onClick={() => {
                      navigate('/settings');
                      setProfileDropdown(false);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 flex items-center space-x-2 min-h-[44px]"
                  >
                    <SettingsIcon className="w-4 h-4 text-slate-500" />
                    <span>{t.settings}</span>
                  </button>
                  <div className="border-t border-slate-100 my-1"></div>
                  <button
                    onClick={() => {
                      logout();
                      navigate('/login');
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-rose-600 hover:bg-rose-50 flex items-center space-x-2 font-medium min-h-[44px]"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{t.signOut}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto overflow-x-hidden mb-16 md:mb-0 min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 shadow-2xl py-2 px-4 flex items-center justify-around z-50">
        {bottomNavItems.map(item => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all min-h-[48px] min-w-[56px] ${isActive ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-800'}`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="text-[10px] truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
