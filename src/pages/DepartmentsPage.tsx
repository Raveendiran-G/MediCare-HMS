import React, { useEffect, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, StatusLabel } from '../components/ui/CommonUI';
import { toast } from 'react-toastify';

export default function DepartmentsPage() {
  const { hasRole } = useAuth();
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ departmentName: '', departmentCode: '', description: '', status: 'Active' });

  const canManage = hasRole('Super Admin', 'Hospital Admin');

  const loadDepts = async () => {
    setLoading(true);
    try {
      const res = await api.get('/departments');
      setDepartments(res.data.data || []);
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDepts();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ departmentName: '', departmentCode: '', description: '', status: 'Active' });
    setModalOpen(true);
  };

  const openEdit = (d: any) => {
    setEditing(d);
    setForm({
      departmentName: d.departmentName,
      departmentCode: d.departmentCode,
      description: d.description || '',
      status: d.status || 'Active',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/departments/${editing._id}`, form);
        toast.success('Department updated.');
      } else {
        await api.post('/departments', form);
        toast.success('Department added.');
      }
      setModalOpen(false);
      loadDepts();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Clinical Departments</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Hospital specialties, assigned medical teams, and departmental caseload statistics
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg self-start"
          >
            <Plus className="w-4 h-4" />
            Add Department
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {departments.map((d) => (
            <div key={d._id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono font-semibold text-[#2563EB]">{d.departmentCode}</span>
                    <h3 className="text-base font-semibold text-slate-900">{d.departmentName}</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusLabel status={d.status} />
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => openEdit(d)}
                        className="p-1 text-slate-400 hover:text-slate-800 rounded"
                        title="Edit department"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{d.description || 'Clinical specialty division.'}</p>
              </div>

              <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-slate-400 block">Doctors</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">{d.doctorCount}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Appointments</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">{d.appointmentCount}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Patients</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">{d.patientCount}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Department' : 'Add Department'} maxWidth="max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Department Name *</label>
            <input
              type="text"
              required
              value={form.departmentName}
              onChange={(e) => setForm({ ...form, departmentName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Code (e.g. CARD) *</label>
            <input
              type="text"
              required
              value={form.departmentCode}
              onChange={(e) => setForm({ ...form, departmentCode: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">
              Save Department
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
