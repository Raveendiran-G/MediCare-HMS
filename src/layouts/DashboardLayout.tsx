import React, { useEffect, useState, useRef } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Stethoscope,
  Building2,
  CalendarDays,
  ClipboardList,
  BedDouble,
  Pill,
  FlaskConical,
  FileText,
  Receipt,
  UserCog,
  BarChart3,
  Bot,
  Settings,
  Bell,
  Search,
  ChevronLeft,
  ChevronRight,
  Menu,
  LogOut,
  KeyRound,
  User as UserIcon,
  HeartPulse,
  X,
  CheckCheck,
} from 'lucide-react';
import { useAuth, type UserRole } from '../context/AuthContext';
import { api, getApiError, prefetchApiGet } from '../services/api';
import { prefetchDashboard } from '../services/dashboardCache';
import { Modal } from '../components/ui/CommonUI';
import { toast } from 'react-toastify';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, roles: ['Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist', 'Nurse', 'Pharmacist', 'Laboratory Technician', 'Accountant'] },
  { label: 'Patient Portal', to: '/portal', icon: HeartPulse, roles: ['Patient'] },
  { label: 'Patients', to: '/patients', icon: Users, roles: ['Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist', 'Nurse', 'Accountant'] },
  { label: 'Doctors', to: '/doctors', icon: Stethoscope, roles: ['Super Admin', 'Hospital Admin', 'Receptionist', 'Doctor', 'Nurse'] },
  { label: 'Departments', to: '/departments', icon: Building2, roles: ['Super Admin', 'Hospital Admin', 'Receptionist', 'Doctor'] },
  { label: 'Appointments', to: '/appointments', icon: CalendarDays, roles: ['Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist', 'Nurse'] },
  { label: 'OPD Consultations', to: '/opd', icon: ClipboardList, roles: ['Super Admin', 'Hospital Admin', 'Doctor', 'Nurse', 'Receptionist'] },
  { label: 'IPD & Wards', to: '/ipd', icon: BedDouble, roles: ['Super Admin', 'Hospital Admin', 'Doctor', 'Nurse', 'Receptionist'] },
  { label: 'Prescriptions', to: '/prescriptions', icon: FileText, roles: ['Super Admin', 'Hospital Admin', 'Doctor', 'Pharmacist', 'Nurse'] },
  { label: 'Pharmacy', to: '/pharmacy', icon: Pill, roles: ['Super Admin', 'Hospital Admin', 'Pharmacist', 'Doctor'] },
  { label: 'Laboratory', to: '/laboratory', icon: FlaskConical, roles: ['Super Admin', 'Hospital Admin', 'Laboratory Technician', 'Doctor', 'Nurse'] },
  { label: 'Billing & Invoices', to: '/billing', icon: Receipt, roles: ['Super Admin', 'Hospital Admin', 'Accountant', 'Receptionist'] },
  { label: 'Staff & Attendance', to: '/staff', icon: UserCog, roles: ['Super Admin', 'Hospital Admin', 'Accountant', 'Receptionist'] },
  { label: 'Reports', to: '/reports', icon: BarChart3, roles: ['Super Admin', 'Hospital Admin', 'Accountant', 'Pharmacist', 'Doctor'] },
  { label: 'AI Admin Assistant', to: '/ai-assistant', icon: Bot, roles: ['Super Admin', 'Hospital Admin', 'Accountant', 'Pharmacist', 'Doctor'] },
  { label: 'Settings & Security', to: '/settings', icon: Settings, roles: ['Super Admin', 'Hospital Admin'] },
];

export default function DashboardLayout() {
  const { user, hospital, logout, refreshAuth } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Global search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Notifications
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');

  // Profile dropdown & modals
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  const [profileForm, setProfileForm] = useState({ name: '', phone: '' });
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.data || []);
      setUnreadCount(res.data.unreadCount || 0);
    } catch {
      // silent
    }
  };

  const prefetchRouteData = (to: string) => {
    const today = new Date().toISOString().slice(0, 10);
    switch (to) {
      case '/dashboard':
        prefetchDashboard();
        break;
      case '/patients':
        prefetchApiGet('/patients', { page: 1, limit: 10 });
        break;
      case '/doctors':
        prefetchApiGet('/doctors', {});
        prefetchApiGet('/departments');
        break;
      case '/departments':
        prefetchApiGet('/departments');
        break;
      case '/appointments':
        prefetchApiGet('/appointments', { page: 1, limit: 12 });
        prefetchApiGet('/patients', { limit: 100 });
        prefetchApiGet('/doctors');
        prefetchApiGet('/departments');
        break;
      case '/opd':
        prefetchApiGet('/consultations', { page: 1, limit: 10 });
        prefetchApiGet('/appointments', { date: today, limit: 50 });
        prefetchApiGet('/patients', { limit: 100 });
        prefetchApiGet('/doctors');
        break;
      case '/ipd':
        prefetchApiGet('/admissions');
        prefetchApiGet('/wards');
        prefetchApiGet('/rooms');
        prefetchApiGet('/beds');
        prefetchApiGet('/patients', { limit: 100 });
        prefetchApiGet('/doctors');
        break;
      case '/prescriptions':
        prefetchApiGet('/prescriptions', { page: 1, limit: 10 });
        prefetchApiGet('/patients', { limit: 100 });
        prefetchApiGet('/doctors');
        break;
      case '/pharmacy':
        prefetchApiGet('/medicines', {});
        prefetchApiGet('/pharmacy/stock');
        prefetchApiGet('/patients', { limit: 100 });
        prefetchApiGet('/prescriptions', { limit: 50 });
        break;
      case '/laboratory':
        prefetchApiGet('/laboratory/tests', {});
        prefetchApiGet('/patients', { limit: 100 });
        prefetchApiGet('/doctors');
        break;
      case '/billing':
        prefetchApiGet('/invoices', { page: 1, limit: 12 });
        prefetchApiGet('/patients', { limit: 100 });
        break;
      case '/staff':
        prefetchApiGet('/staff', {});
        prefetchApiGet('/departments');
        break;
      case '/reports':
        prefetchApiGet('/reports/patients', {});
        prefetchApiGet('/reports/appointments', {});
        prefetchApiGet('/reports/pharmacy', {});
        prefetchApiGet('/reports/comprehensive', {});
        if (user && ['Super Admin', 'Hospital Admin', 'Accountant'].includes(user.role)) {
          prefetchApiGet('/reports/revenue', {});
        }
        break;
      case '/settings':
        prefetchApiGet('/settings');
        prefetchApiGet('/auth/users');
        prefetchApiGet('/audit-logs');
        break;
      default:
        break;
    }
  };

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 45000);
    // Warm shared lookup endpoints shortly after layout mount so switching to any nav tab is instant
    const warmup = setTimeout(() => {
      if (user && user.role !== 'Patient') {
        prefetchApiGet('/patients', { limit: 100 });
        prefetchApiGet('/doctors');
        prefetchApiGet('/departments');
      }
    }, 350);
    return () => {
      clearInterval(timer);
      clearTimeout(warmup);
    };
  }, [user?.role]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await api.get(`/search?q=${encodeURIComponent(q)}`);
        setSearchResults(res.data.results || []);
        setSearchOpen(true);
      } catch {
        setSearchResults([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleMarkRead = async (id: string) => {
    try {
      await api.put(`/notifications/${id}/read`);
      fetchNotifications();
    } catch {
      // silent
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      fetchNotifications();
      toast.success('All notifications marked as read.');
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.put('/auth/profile', profileForm);
      await refreshAuth();
      toast.success('Profile updated.');
      setProfileModalOpen(false);
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    setSavingProfile(true);
    try {
      await api.post('/auth/change-password', {
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword,
      });
      toast.success('Password updated successfully.');
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordModalOpen(false);
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const displayedNotifications =
    notifFilter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-white border-r border-slate-200 flex flex-col transition-all duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[256px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {hospital.logoUrl ? (
              <img
                src={hospital.logoUrl}
                alt={hospital.hospitalName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-200"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                <HeartPulse className="w-4 h-4" />
              </div>
            )}
            {!collapsed && (
              <span className="font-bold text-base tracking-tight text-slate-900 truncate whitespace-nowrap">
                MediCare HMS
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
            className="hidden lg:inline-flex p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                onMouseEnter={() => prefetchRouteData(item.to)}
                onFocus={() => prefetchRouteData(item.to)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#2563EB]/10 text-[#2563EB]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom Role Strip */}
        {!collapsed && user && (
          <div className="p-3 border-t border-slate-200 bg-slate-50/70">
            <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
            <p className="text-[11px] text-slate-500 truncate mt-0.5">{user.role}</p>
          </div>
        )}
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Global Search */}
            {user?.role !== 'Patient' ? (
              <div ref={searchRef} className="relative w-full max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
                  placeholder="Search patients, doctors, invoices, medicines..."
                  className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-all"
                />
                {searchOpen && searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50 max-h-80 overflow-y-auto">
                    {searchResults.map((r) => (
                      <button
                        key={`${r.type}-${r.id}`}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery('');
                          navigate(r.path);
                        }}
                        className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{r.title}</p>
                          <p className="text-xs text-slate-500 truncate">{r.subtitle}</p>
                        </div>
                        <span className="text-[11px] font-medium text-slate-500 shrink-0">{r.type}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <span className="text-sm font-semibold text-slate-900 truncate">
                {hospital.hospitalName} · Patient Portal
              </span>
            )}
          </div>

          {/* Right Controls: Notifications + User Profile */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Notification Center */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                aria-label="Notifications"
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">Notifications</span>
                      <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md text-[11px]">
                        <button
                          type="button"
                          onClick={() => setNotifFilter('all')}
                          className={`px-2 py-0.5 rounded ${notifFilter === 'all' ? 'bg-white text-slate-900 shadow-xs font-medium' : 'text-slate-600'}`}
                        >
                          All
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotifFilter('unread')}
                          className={`px-2 py-0.5 rounded ${notifFilter === 'unread' ? 'bg-white text-slate-900 shadow-xs font-medium' : 'text-slate-600'}`}
                        >
                          Unread ({unreadCount})
                        </button>
                      </div>
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {displayedNotifications.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">No notifications to display.</p>
                    ) : (
                      displayedNotifications.map((n) => (
                        <button
                          key={n._id}
                          type="button"
                          onClick={() => handleMarkRead(n._id)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                            !n.isRead ? 'bg-blue-50/40' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900">{n.title}</span>
                            <span className="text-[11px] text-slate-400">{n.notificationType}</span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
              >
                <div className="w-7 h-7 rounded-md bg-[#2563EB] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {user?.name?.charAt(0).toUpperCase() || 'U'}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-semibold text-slate-900 leading-tight max-w-[130px] truncate">
                    {user?.name}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-tight">{user?.role}</p>
                </div>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50">
                  <div className="px-3.5 py-2 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-900 truncate">{user?.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setProfileForm({ name: user?.name || '', phone: user?.phone || '' });
                      setProfileModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <UserIcon className="w-3.5 h-3.5" />
                    My Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setPasswordModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Change Password
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#DC2626] hover:bg-red-50 flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Edit Profile Modal */}
      <Modal open={profileModalOpen} onClose={() => setProfileModalOpen(false)} title="Account Profile" maxWidth="max-w-md">
        <form onSubmit={handleUpdateProfile} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={profileForm.name}
              onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
            <input
              type="text"
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProfileModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Change Password Modal */}
      <Modal open={passwordModalOpen} onClose={() => setPasswordModalOpen(false)} title="Change Password" maxWidth="max-w-md">
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={pwdForm.currentPassword}
              onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={pwdForm.newPassword}
              onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={pwdForm.confirmPassword}
              onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPasswordModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {savingProfile ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
