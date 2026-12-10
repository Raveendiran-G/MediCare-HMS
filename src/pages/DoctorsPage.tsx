import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Pencil, UserX, Clock } from 'lucide-react';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, ConfirmDialog, StatusLabel, FileUploadField, formatINR, EmptyState } from '../components/ui/CommonUI';
import { toast } from 'react-toastify';
import cardiologyAvatar from '../assets/images/doctor_avatar_cardiology_1796895987860.jpg';
import neurologyAvatar from '../assets/images/doctor_avatar_neurology_1796895983696.jpg';
import pediatricsAvatar from '../assets/images/doctor_avatar_pediatrics_1796895985009.jpg';

const SEEDED_AVATARS: Record<string, string> = {
  '/src/assets/images/doctor_avatar_cardiology_1796895987860.jpg': cardiologyAvatar,
  '/src/assets/images/doctor_avatar_neurology_1796895983696.jpg': neurologyAvatar,
  '/src/assets/images/doctor_avatar_pediatrics_1796895985009.jpg': pediatricsAvatar,
};

function resolveDoctorAvatar(url?: string): string {
  if (!url) return '';
  return SEEDED_AVATARS[url] || url;
}

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const INITIAL_FORM = {
  fullName: '',
  gender: 'Male',
  profileImage: '',
  specialization: '',
  qualification: '',
  experience: 5,
  phone: '',
  email: '',
  departmentId: '',
  consultationFee: 800,
  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  startTime: '09:00',
  endTime: '17:00',
  status: 'Active',
};

export default function DoctorsPage() {
  const { hasRole } = useAuth();
  const [doctors, setDoctors] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<any>(null);

  const canManage = hasRole('Super Admin', 'Hospital Admin');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [docRes, deptRes] = await Promise.all([
        api.get('/doctors', { params: { search, departmentId: deptFilter, status: statusFilter } }),
        api.get('/departments'),
      ]);
      setDoctors(docRes.data.data || []);
      setDepartments(deptRes.data.data || []);
    } catch (err) {
      toast.error(getApiError(err, 'Failed to load doctors.'));
    } finally {
      setLoading(false);
    }
  }, [search, deptFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...INITIAL_FORM, departmentId: departments[0]?._id || '' });
    setModalOpen(true);
  };

  const openEdit = (d: any) => {
    setEditingId(d._id);
    setForm({
      fullName: d.fullName,
      gender: d.gender || 'Male',
      profileImage: d.profileImage || '',
      specialization: d.specialization,
      qualification: d.qualification,
      experience: d.experience || 0,
      phone: d.phone,
      email: d.email,
      departmentId: d.departmentId,
      consultationFee: d.consultationFee || 500,
      days: d.availability?.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      startTime: d.availability?.startTime || '09:00',
      endTime: d.availability?.endTime || '17:00',
      status: d.status || 'Active',
    });
    setModalOpen(true);
  };

  const toggleDay = (day: string) => {
    setForm((f) => ({
      ...f,
      days: f.days.includes(day) ? f.days.filter((x) => x !== day) : [...f.days, day],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName,
        gender: form.gender,
        profileImage: form.profileImage,
        specialization: form.specialization,
        qualification: form.qualification,
        experience: Number(form.experience),
        phone: form.phone,
        email: form.email,
        departmentId: form.departmentId,
        consultationFee: Number(form.consultationFee),
        availability: {
          days: form.days,
          startTime: form.startTime,
          endTime: form.endTime,
          slotDurationMinutes: 30,
        },
        status: form.status,
      };
      if (editingId) {
        await api.put(`/doctors/${editingId}`, payload);
        toast.success('Doctor profile updated.');
      } else {
        await api.post('/doctors', payload);
        toast.success('Doctor added to medical roster.');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    try {
      await api.delete(`/doctors/${deactivateTarget._id}`);
      toast.success(`${deactivateTarget.fullName} deactivated.`);
      setDeactivateTarget(null);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Doctor Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Clinical roster, department assignments, consultation fees, and weekly availability schedules
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors self-start"
          >
            <Plus className="w-4 h-4" />
            Add Doctor
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search doctors by name, specialization, or ID..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="All">All Departments</option>
          {departments.map((d) => (
            <option key={d._id} value={d._id}>
              {d.departmentName}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="All">All Statuses</option>
          <option value="Active">Active</option>
          <option value="On Leave">On Leave</option>
          <option value="Inactive">Inactive</option>
        </select>
      </div>

      {/* Doctor Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-52 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : doctors.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl">
          <EmptyState
            title="No doctors found"
            description="Adjust filters or add a new specialist to the hospital roster."
            actionLabel={canManage ? 'Add Doctor' : undefined}
            onAction={canManage ? openCreate : undefined}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {doctors.map((d) => (
            <div key={d._id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start gap-3.5">
                {d.profileImage ? (
                  <img
                    src={resolveDoctorAvatar(d.profileImage)}
                    alt={d.fullName}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-blue-50 text-[#2563EB] font-bold text-lg flex items-center justify-center shrink-0">
                    {d.fullName.replace('Dr. ', '').charAt(0)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900 truncate">{d.fullName}</h3>
                    <StatusLabel status={d.status} />
                  </div>
                  <p className="text-xs font-medium text-[#0D9488] mt-0.5">{d.specialization}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {d.departmentName} · {d.qualification}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs text-slate-600">
                <div>
                  <span className="text-slate-400 block">Doctor ID</span>
                  <span className="font-mono text-slate-900">{d.doctorId}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Consultation Fee</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatINR(d.consultationFee)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Experience</span>
                  <span className="tabular-nums text-slate-900">{d.experience} years</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Timings</span>
                  <span className="font-mono tabular-nums text-slate-900 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    {d.availability?.startTime}–{d.availability?.endTime}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                <span className="text-slate-500 truncate">
                  {(d.availability?.days || []).join(', ')}
                </span>
                {canManage && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(d)}
                      className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50"
                      title="Edit doctor"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {d.status !== 'Inactive' && (
                      <button
                        type="button"
                        onClick={() => setDeactivateTarget(d)}
                        className="p-1.5 rounded-md text-slate-500 hover:text-[#DC2626] hover:bg-red-50"
                        title="Deactivate doctor"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Doctor Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Doctor Profile' : 'Add Specialist Doctor'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                placeholder="Dr. Full Name"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department *</label>
              <select
                required
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.departmentName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Specialization *</label>
              <input
                type="text"
                required
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Qualification *</label>
              <input
                type="text"
                required
                placeholder="MBBS, MD"
                value={form.qualification}
                onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone *</label>
              <input
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Experience (Years)</label>
              <input
                type="number"
                min={0}
                value={form.experience}
                onChange={(e) => setForm({ ...form, experience: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Consultation Fee (₹) *</label>
              <input
                type="number"
                min={0}
                required
                value={form.consultationFee}
                onChange={(e) => setForm({ ...form, consultationFee: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Available Start Time</label>
              <input
                type="time"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Available End Time</label>
              <input
                type="time"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Available Days</label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_DAYS.map((day) => {
                const active = form.days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                      active
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option>Active</option>
                <option>On Leave</option>
                <option>Inactive</option>
              </select>
            </div>
            <FileUploadField
              label="Profile Photograph"
              accept="image/jpeg,image/png,image/webp"
              value={form.profileImage}
              onUploaded={(url) => setForm({ ...form, profileImage: url })}
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Doctor'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Deactivate Doctor"
        message={`Mark ${deactivateTarget?.fullName} as Inactive? Existing clinical records and past appointments will remain intact.`}
        confirmLabel="Deactivate"
        danger
        onConfirm={handleDeactivate}
        onCancel={() => setDeactivateTarget(null)}
      />
    </div>
  );
}
