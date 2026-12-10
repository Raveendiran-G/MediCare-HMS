import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Eye, Pencil, Archive } from 'lucide-react';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Modal,
  ConfirmDialog,
  Pagination,
  EmptyState,
  TableSkeleton,
  FileUploadField,
} from '../components/ui/CommonUI';
import { toast } from 'react-toastify';
import { format } from 'date-fns';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'];

const INITIAL_FORM = {
  fullName: '',
  dateOfBirth: '',
  gender: 'Male',
  bloodGroup: 'O+',
  phone: '',
  email: '',
  address: '',
  emergencyName: '',
  emergencyRel: '',
  emergencyPhone: '',
  allergies: '',
  medicalConditions: '',
  profileImage: '',
};

export default function PatientsPage() {
  const { hasRole } = useAuth();
  const [patients, setPatients] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [gender, setGender] = useState('All');
  const [bloodGroup, setBloodGroup] = useState('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState<any>(null);

  const canCreate = hasRole('Super Admin', 'Hospital Admin', 'Receptionist', 'Doctor');
  const canArchive = hasRole('Super Admin', 'Hospital Admin');

  const loadPatients = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/patients', {
        params: { page, limit: 12, search, gender, bloodGroup },
      });
      setPatients(res.data.data || []);
      setTotal(res.data.total || 0);
      setTotalPages(res.data.totalPages || 1);
    } catch (err) {
      toast.error(getApiError(err, 'Failed to load patients.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, gender, bloodGroup]);

  useEffect(() => {
    const t = setTimeout(loadPatients, 200);
    return () => clearTimeout(t);
  }, [loadPatients]);

  const openCreate = () => {
    setEditingId(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  };

  const openEdit = (p: any) => {
    setEditingId(p._id);
    setForm({
      fullName: p.fullName || '',
      dateOfBirth: p.dateOfBirth ? String(p.dateOfBirth).slice(0, 10) : '',
      gender: p.gender || 'Male',
      bloodGroup: p.bloodGroup || 'Unknown',
      phone: p.phone || '',
      email: p.email || '',
      address: p.address || '',
      emergencyName: p.emergencyContact?.name || '',
      emergencyRel: p.emergencyContact?.relationship || '',
      emergencyPhone: p.emergencyContact?.phone || '',
      allergies: Array.isArray(p.allergies) ? p.allergies.join(', ') : '',
      medicalConditions: Array.isArray(p.medicalConditions) ? p.medicalConditions.join(', ') : '',
      profileImage: p.profileImage || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName,
        dateOfBirth: form.dateOfBirth,
        gender: form.gender,
        bloodGroup: form.bloodGroup,
        phone: form.phone,
        email: form.email,
        address: form.address,
        emergencyContact: {
          name: form.emergencyName,
          relationship: form.emergencyRel,
          phone: form.emergencyPhone,
        },
        allergies: form.allergies,
        medicalConditions: form.medicalConditions,
        profileImage: form.profileImage,
      };
      if (editingId) {
        await api.put(`/patients/${editingId}`, payload);
        toast.success('Patient record updated.');
      } else {
        await api.post('/patients', payload);
        toast.success('New patient registered successfully.');
      }
      setModalOpen(false);
      loadPatients();
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    try {
      await api.delete(`/patients/${archiveTarget._id}`);
      toast.success(`Patient ${archiveTarget.patientId} archived.`);
      setArchiveTarget(null);
      loadPatients();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Patient Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Register patients, inspect medical profiles, and manage clinical history
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start"
          >
            <Plus className="w-4 h-4" />
            Register Patient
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
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by Patient ID, name, phone, or email..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <select
          value={gender}
          onChange={(e) => {
            setPage(1);
            setGender(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700"
        >
          <option value="All">All Genders</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
          <option value="Other">Other</option>
        </select>
        <select
          value={bloodGroup}
          onChange={(e) => {
            setPage(1);
            setBloodGroup(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700"
        >
          <option value="All">All Blood Groups</option>
          {BLOOD_GROUPS.map((bg) => (
            <option key={bg} value={bg}>
              {bg}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : patients.length === 0 ? (
          <EmptyState
            title="No patient records match your filters"
            description="Register a new patient or clear your search criteria."
            actionLabel={canCreate ? 'Register First Patient' : undefined}
            onAction={canCreate ? openCreate : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Patient ID</th>
                  <th className="py-3 px-4">Patient Name</th>
                  <th className="py-3 px-4">Demographics</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Conditions / Allergies</th>
                  <th className="py-3 px-4">Registered</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {patients.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#2563EB] whitespace-nowrap">
                      {p.patientId}
                    </td>
                    <td className="py-3 px-4">
                      <Link
                        to={`/patients/${p._id}`}
                        className="font-medium text-slate-900 hover:text-[#2563EB] transition-colors"
                      >
                        {p.fullName}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {p.age} yrs · {p.gender} · <strong className="text-slate-900">{p.bloodGroup}</strong>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div className="font-mono tabular-nums">{p.phone}</div>
                      {p.email && <div className="text-slate-400 truncate max-w-[180px]">{p.email}</div>}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-[220px] truncate">
                      {p.medicalConditions?.length ? p.medicalConditions.join(', ') : 'None recorded'}
                      {p.allergies?.length ? ` · Allergy: ${p.allergies.join(', ')}` : ''}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {p.registrationDate ? format(new Date(p.registrationDate), 'dd MMM yyyy') : '—'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/patients/${p._id}`}
                          title="View full profile"
                          className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            title="Edit patient"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {canArchive && (
                          <button
                            type="button"
                            onClick={() => setArchiveTarget(p)}
                            title="Archive record"
                            className="p-1.5 rounded-md text-slate-500 hover:text-[#DC2626] hover:bg-red-50 transition-colors"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && patients.length > 0 && (
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        )}
      </div>

      {/* Add / Edit Patient Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Patient Record' : 'Register New Patient'}
        subtitle="Unique Patient ID is generated automatically upon registration"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth *</label>
              <input
                type="date"
                required
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Gender *</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Blood Group</label>
              <select
                value={form.bloodGroup}
                onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg}>{bg}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number *</label>
              <input
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Residential Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Contact Name</label>
              <input
                type="text"
                value={form.emergencyName}
                onChange={(e) => setForm({ ...form, emergencyName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Relationship</label>
              <input
                type="text"
                value={form.emergencyRel}
                onChange={(e) => setForm({ ...form, emergencyRel: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Phone</label>
              <input
                type="text"
                value={form.emergencyPhone}
                onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Allergies (comma-separated)</label>
              <input
                type="text"
                placeholder="e.g., Penicillin, Sulfa"
                value={form.allergies}
                onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Existing Medical Conditions</label>
              <input
                type="text"
                placeholder="e.g., Hypertension, Type 2 Diabetes"
                value={form.medicalConditions}
                onChange={(e) => setForm({ ...form, medicalConditions: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <FileUploadField
            label="Patient Photograph (Optional · JPG/PNG/WEBP)"
            accept="image/jpeg,image/png,image/webp"
            value={form.profileImage}
            onUploaded={(url) => setForm({ ...form, profileImage: url })}
          />

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingId ? 'Update Patient' : 'Register Patient'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Patient Record"
        message={`Archive ${archiveTarget?.fullName} (${archiveTarget?.patientId})? Medical history and audit trails will be preserved in compliance with record retention policies.`}
        confirmLabel="Archive Record"
        danger
        onConfirm={handleArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
