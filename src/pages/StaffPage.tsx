import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Pencil } from 'lucide-react';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, StatusLabel, formatINR, TableSkeleton } from '../components/ui/CommonUI';
import { toast } from 'react-toastify';

const STAFF_CATEGORIES = [
  'Doctors',
  'Nurses',
  'Receptionists',
  'Pharmacists',
  'Laboratory Technicians',
  'Accountants',
  'Administrative Staff',
  'Other Employees',
];

export default function StaffPage() {
  const { hasRole } = useAuth();
  const [staff, setStaff] = useState<any[]>([]);
  const [canViewSalary, setCanViewSalary] = useState(false);
  const [departments, setDepartments] = useState<any[]>([]);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    fullName: '',
    category: 'Nurses',
    designation: '',
    departmentId: '',
    phone: '',
    email: '',
    salary: 45000,
    shift: 'Morning',
    employmentStatus: 'Active',
  });

  const canManage = hasRole('Super Admin', 'Hospital Admin');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, dRes] = await Promise.all([
        api.get('/staff', { params: { category, search } }),
        api.get('/departments'),
      ]);
      setStaff(sRes.data.data || []);
      setCanViewSalary(Boolean(sRes.data.canViewSalary));
      setDepartments(dRes.data.data || []);
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setLoading(false);
    }
  }, [category, search]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/staff/${editing._id}`, form);
        toast.success('Employee updated.');
      } else {
        await api.post('/staff', form);
        toast.success('Employee added to hospital directory.');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const markAttendance = async (employeeId: string, attendanceStatus: string) => {
    try {
      await api.post('/attendance', {
        employeeId,
        attendanceDate: new Date().toISOString().slice(0, 10),
        checkIn: new Date().toTimeString().slice(0, 5),
        attendanceStatus,
      });
      toast.success(`Attendance marked: ${attendanceStatus}`);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Staff & Attendance Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Employee directory, shift schedules, daily attendance logging, and role-restricted payroll records
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setForm({
                fullName: '',
                category: 'Nurses',
                designation: '',
                departmentId: departments[0]?._id || '',
                phone: '',
                email: '',
                salary: 45000,
                shift: 'Morning',
                employmentStatus: 'Active',
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg self-start"
          >
            <Plus className="w-4 h-4" />
            Add Employee
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search staff by name, ID, or designation..." className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg" />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
          <option value="All">All Staff Categories</option>
          {STAFF_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Emp ID</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Category & Dept</th>
                  <th className="py-3 px-4">Shift</th>
                  {canViewSalary && <th className="py-3 px-4 text-right">Monthly Salary</th>}
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Today&apos;s Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {staff.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#2563EB]">{s.employeeId}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{s.fullName}</div>
                      <div className="text-xs text-slate-500">{s.designation} · {s.phone}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{s.category}</div>
                      <div className="text-slate-400">{s.departmentName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{s.shift}</td>
                    {canViewSalary && (
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {formatINR(s.salary)}
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <StatusLabel status={s.employmentStatus} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <select
                          aria-label="Mark attendance"
                          value={s.todayAttendance?.attendanceStatus || ''}
                          onChange={(e) => e.target.value && markAttendance(s._id, e.target.value)}
                          className="px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white"
                        >
                          <option value="">Not Marked</option>
                          <option value="Present">Present</option>
                          <option value="Late">Late</option>
                          <option value="Half Day">Half Day</option>
                          <option value="On Leave">On Leave</option>
                          <option value="Absent">Absent</option>
                        </select>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(s);
                              setForm({
                                fullName: s.fullName,
                                category: s.category,
                                designation: s.designation,
                                departmentId: s.departmentId || '',
                                phone: s.phone,
                                email: s.email,
                                salary: s.salary || 0,
                                shift: s.shift || 'Morning',
                                employmentStatus: s.employmentStatus || 'Active',
                              });
                              setModalOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                          >
                            <Pencil className="w-3.5 h-3.5" />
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
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Employee' : 'Add Hospital Staff'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input type="text" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Staff Category *</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {STAFF_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Designation *</label>
              <input type="text" required value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Administration</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.departmentName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone *</label>
              <input type="text" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
              <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Monthly Salary (₹) *</label>
              <input type="number" min={0} required value={form.salary} onChange={(e) => setForm({ ...form, salary: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shift</label>
              <select value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option>Morning</option>
                <option>Evening</option>
                <option>Night</option>
                <option>Rotational</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">Save Employee</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
