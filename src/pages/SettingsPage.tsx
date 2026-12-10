import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Save, Database, ShieldCheck } from 'lucide-react';
import { format } from 'date-fns';
import { api, getApiError } from '../services/api';
import { useAuth, type UserRole } from '../context/AuthContext';
import { Modal, StatusLabel, FileUploadField } from '../components/ui/CommonUI';
import { toast } from 'react-toastify';

const ALL_ROLES: UserRole[] = [
  'Super Admin',
  'Hospital Admin',
  'Doctor',
  'Receptionist',
  'Nurse',
  'Pharmacist',
  'Laboratory Technician',
  'Accountant',
  'Patient',
];

export default function SettingsPage() {
  const { user, databaseMode, refreshAuth } = useAuth();
  const [tab, setTab] = useState<'hospital' | 'users' | 'audit'>('hospital');
  const [settings, setSettings] = useState<any>({
    hospitalName: '',
    tagline: '',
    address: '',
    phone: '',
    email: '',
    logoUrl: '',
    taxRate: 5,
    taxLabel: 'GST',
  });
  const [users, setUsers] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [dbNotice, setDbNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const [userModal, setUserModal] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'Doctor' as UserRole, phone: '' });

  const loadAll = useCallback(async () => {
    try {
      const [sRes, uRes, aRes] = await Promise.all([
        api.get('/settings'),
        api.get('/auth/users'),
        api.get('/audit-logs'),
      ]);
      if (sRes.data.data) setSettings(sRes.data.data);
      setDbNotice(sRes.data.databaseNotice || '');
      setUsers(uRes.data.users || []);
      setAuditLogs(aRes.data.data || []);
    } catch (err) {
      toast.error(getApiError(err));
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/settings', settings);
      await refreshAuth();
      toast.success('Hospital settings updated.');
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/users', newUser);
      toast.success('User account created.');
      setUserModal(false);
      setNewUser({ name: '', email: '', password: '', role: 'Doctor', phone: '' });
      loadAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const toggleUserActive = async (u: any) => {
    try {
      await api.put(`/auth/users/${u._id}`, { isActive: !u.isActive });
      toast.success(`${u.name} ${u.isActive ? 'deactivated' : 'reactivated'}.`);
      loadAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Hospital Settings, RBAC Users & Audit Logs</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure hospital branding, billing tax rates, user role access, and DPDP compliance audit trails
        </p>
      </div>

      {/* Database Status Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-900">
              Database Persistence:{' '}
              <span className={databaseMode === 'mongodb_atlas' ? 'text-[#16A34A]' : 'text-[#D97706]'}>
                {databaseMode === 'mongodb_atlas' ? 'Connected to MongoDB Atlas (Mongoose ODM)' : 'Local Persistent Preview Store (Set MONGODB_URI in Secrets for Atlas)'}
              </span>
            </p>
            <p className="text-[11px] text-slate-500">
              {databaseMode === 'mongodb_atlas'
                ? 'All 22 Mongoose collections and schemas are active on MongoDB Atlas.'
                : dbNotice || 'All 22 Mongoose collections and schemas are active. Configure MONGODB_URI in Settings > Secrets to connect your MongoDB Atlas cluster.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#0D9488]">
          <ShieldCheck className="w-4 h-4" />
          DPDP Audit Logging Active
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit text-xs">
        {[
          { key: 'hospital', label: 'Hospital & Tax Settings' },
          { key: 'users', label: `RBAC Users (${users.length})` },
          { key: 'audit', label: `Security Audit Logs (${auditLogs.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as any)}
            className={`px-3.5 py-2 rounded-md font-semibold transition-colors ${
              tab === t.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'hospital' && (
        <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Hospital Name</label>
              <input type="text" required value={settings.hospitalName} onChange={(e) => setSettings({ ...settings, hospitalName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tagline</label>
              <input type="text" value={settings.tagline} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Hospital Phone</label>
              <input type="text" value={settings.phone} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Official Email</label>
              <input type="email" value={settings.email} onChange={(e) => setSettings({ ...settings, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Hospital Address (Printed on PDF Invoices)</label>
            <input type="text" value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tax Label (e.g., GST / VAT)</label>
              <input type="text" value={settings.taxLabel} onChange={(e) => setSettings({ ...settings, taxLabel: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Default Billing Tax Rate (%)</label>
              <input type="number" min={0} max={50} step="0.5" value={settings.taxRate} onChange={(e) => setSettings({ ...settings, taxRate: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
            </div>
          </div>
          <FileUploadField
            label="Hospital Logo (JPG / PNG / WEBP)"
            accept="image/jpeg,image/png,image/webp"
            value={settings.logoUrl}
            onUploaded={(url) => setSettings({ ...settings, logoUrl: url })}
          />
          <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg">
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Hospital Settings'}
          </button>
        </form>
      )}

      {tab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">System Users & Role Assignments</h2>
            <button type="button" onClick={() => setUserModal(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2563EB] rounded-lg">
              <Plus className="w-3.5 h-3.5" />
              Create User
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900">{u.name}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 font-mono">{u.email}</td>
                    <td className="py-3 px-4 text-xs font-semibold text-[#2563EB]">{u.role}</td>
                    <td className="py-3 px-4">
                      <StatusLabel status={u.isActive ? 'Active' : 'Inactive'} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {u._id !== user?._id && (
                        <button
                          type="button"
                          onClick={() => toggleUserActive(u)}
                          className="text-xs font-medium text-slate-600 hover:text-[#2563EB]"
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">User & Role</th>
                  <th className="py-3 px-4">Module</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {auditLogs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {format(new Date(log.timestamp), 'dd MMM HH:mm:ss')}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 whitespace-nowrap">
                      {log.userName} <span className="text-slate-400">({log.userRole})</span>
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-700">{log.module}</td>
                    <td className="py-2.5 px-4 font-mono text-[#2563EB]">{log.action}</td>
                    <td className="py-2.5 px-4 text-slate-600">{log.details}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-400">{log.ipAddress}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={userModal} onClose={() => setUserModal(false)} title="Create Staff / Admin Account" maxWidth="max-w-md">
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
            <input type="text" required value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
            <input type="email" required value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Role *</label>
            <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              {ALL_ROLES.filter((r) => user?.role === 'Super Admin' || r !== 'Super Admin').map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Initial Password (min 8 chars) *</label>
            <input type="password" required minLength={8} value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUserModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">Create Account</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
