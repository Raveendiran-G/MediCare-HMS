import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Calendar as CalendarIcon, Search } from 'lucide-react';
import { format, startOfWeek, addDays, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay } from 'date-fns';
import { api, getApiError } from '../services/api';
import { Modal, StatusLabel, Pagination, TableSkeleton, EmptyState } from '../components/ui/CommonUI';
import { toast } from 'react-toastify';

const STATUSES = ['Pending', 'Confirmed', 'Checked In', 'In Consultation', 'Completed', 'Cancelled', 'No Show'];

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'list' | 'daily' | 'weekly' | 'monthly'>('list');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    patientId: '',
    departmentId: '',
    doctorId: '',
    appointmentDate: new Date().toISOString().slice(0, 10),
    startTime: '',
    endTime: '',
    reason: '',
    isEmergency: false,
  });
  const [slots, setSlots] = useState<{ startTime: string; endTime: string; available: boolean }[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [apptRes, patRes, docRes, deptRes] = await Promise.all([
        api.get('/appointments', {
          params: {
            page: viewMode === 'list' ? page : 1,
            limit: viewMode === 'list' ? 12 : 100,
            status: statusFilter,
            search,
            date: viewMode === 'daily' ? selectedDate : undefined,
          },
        }),
        api.get('/patients', { params: { limit: 100 } }),
        api.get('/doctors'),
        api.get('/departments'),
      ]);
      setAppointments(apptRes.data.data || []);
      setTotal(apptRes.data.total || 0);
      setTotalPages(apptRes.data.totalPages || 1);
      setPatients(patRes.data.data || []);
      setDoctors(docRes.data.data || []);
      setDepartments(deptRes.data.data || []);
    } catch (err) {
      toast.error(getApiError(err, 'Failed to load appointments.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, viewMode, selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Fetch live non-overlapping doctor slots whenever doctor or date changes
  useEffect(() => {
    if (!modalOpen || !form.doctorId || !form.appointmentDate) {
      setSlots([]);
      return;
    }
    const fetchSlots = async () => {
      setLoadingSlots(true);
      try {
        const res = await api.get('/appointments/slots', {
          params: { doctorId: form.doctorId, date: form.appointmentDate },
        });
        setSlots(res.data.slots || []);
      } catch {
        setSlots([]);
      } finally {
        setLoadingSlots(false);
      }
    };
    fetchSlots();
  }, [modalOpen, form.doctorId, form.appointmentDate]);

  const filteredDoctors = form.departmentId
    ? doctors.filter((d) => String(d.departmentId) === String(form.departmentId) && d.status === 'Active')
    : doctors.filter((d) => d.status === 'Active');

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.startTime) {
      toast.error('Please select an available time slot.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/appointments', form);
      toast.success('Appointment booked successfully.');
      setModalOpen(false);
      setForm({
        patientId: '',
        departmentId: '',
        doctorId: '',
        appointmentDate: new Date().toISOString().slice(0, 10),
        startTime: '',
        endTime: '',
        reason: '',
        isEmergency: false,
      });
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, nextStatus: string) => {
    try {
      await api.put(`/appointments/${id}`, { status: nextStatus });
      toast.success(`Appointment marked as ${nextStatus}.`);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  // Calendar helpers
  const baseDate = new Date(selectedDate + 'T00:00:00');
  const weekDays = Array.from({ length: 7 }).map((_, idx) => addDays(startOfWeek(baseDate, { weekStartsOn: 1 }), idx));
  const monthDays = eachDayOfInterval({ start: startOfMonth(baseDate), end: endOfMonth(baseDate) });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Appointment Scheduling</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time slot conflict protection, daily/weekly/monthly calendar views, and patient check-in queue
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg self-start"
        >
          <Plus className="w-4 h-4" />
          Book Appointment
        </button>
      </div>

      {/* Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
          {(['list', 'daily', 'weekly', 'monthly'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={`px-3 py-1.5 rounded-md font-medium capitalize transition-colors ${
                viewMode === m ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m} View
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {viewMode !== 'list' && (
            <div className="flex items-center gap-1.5">
              <CalendarIcon className="w-4 h-4 text-slate-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
              />
            </div>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient or doctor..."
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="All">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Views */}
      {viewMode === 'list' || viewMode === 'daily' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loading ? (
            <TableSkeleton rows={6} cols={6} />
          ) : appointments.length === 0 ? (
            <EmptyState
              title="No appointments scheduled"
              description="Book a new patient appointment or choose a different date."
              actionLabel="Book Appointment"
              onAction={() => setModalOpen(true)}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Appt ID</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Doctor & Specialty</th>
                    <th className="py-3 px-4">Schedule</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Workflow Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {appointments.map((a) => (
                    <tr key={a._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#2563EB] whitespace-nowrap">
                        {a.appointmentId}
                        {a.isEmergency && <span className="ml-1.5 text-[#DC2626] font-sans">· Emergency</span>}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{a.patientName}</div>
                        <div className="text-xs text-slate-500 font-mono">{a.patientCode}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-900">{a.doctorName}</div>
                        <div className="text-xs text-slate-500">{a.departmentName}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        <div>{a.appointmentDate}</div>
                        <div className="text-slate-500">
                          {a.startTime} – {a.endTime}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel status={a.status} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <select
                          aria-label="Update appointment status"
                          value={a.status}
                          onChange={(e) => handleStatusChange(a._id, e.target.value)}
                          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:border-[#2563EB]"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {viewMode === 'list' && !loading && appointments.length > 0 && (
            <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
          )}
        </div>
      ) : viewMode === 'weekly' ? (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const dStr = format(day, 'yyyy-MM-dd');
            const dayAppts = appointments.filter((a) => a.appointmentDate === dStr);
            return (
              <div key={dStr} className="bg-white border border-slate-200 rounded-xl p-3 min-h-[220px]">
                <p className="text-xs font-semibold text-slate-900">{format(day, 'EEE dd MMM')}</p>
                <div className="mt-2.5 space-y-2">
                  {dayAppts.length === 0 ? (
                    <p className="text-[11px] text-slate-400">No bookings</p>
                  ) : (
                    dayAppts.map((a) => (
                      <div key={a._id} className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                        <p className="font-mono font-semibold text-[#2563EB]">{a.startTime}</p>
                        <p className="font-medium text-slate-900 truncate">{a.patientName}</p>
                        <p className="text-[11px] text-slate-500 truncate">{a.doctorName}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">{format(baseDate, 'MMMM yyyy')}</h3>
          <div className="grid grid-cols-7 gap-2">
            {monthDays.map((day) => {
              const dStr = format(day, 'yyyy-MM-dd');
              const count = appointments.filter((a) => a.appointmentDate === dStr).length;
              const isSelected = isSameDay(day, baseDate);
              return (
                <button
                  key={dStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(dStr);
                    setViewMode('daily');
                  }}
                  className={`p-2.5 rounded-lg border text-left transition-colors min-h-[68px] ${
                    isSelected ? 'border-[#2563EB] bg-blue-50/40' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="text-xs font-mono font-semibold text-slate-800">{format(day, 'd')}</span>
                  {count > 0 && (
                    <p className="text-[11px] font-medium text-[#0D9488] mt-1 tabular-nums">{count} appts</p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Book Appointment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Book Appointment"
        subtitle="Available slots are verified live against doctor schedules to prevent overlapping bookings"
      >
        <form onSubmit={handleBook} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
              <select
                required
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select patient</option>
                {patients.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.fullName} ({p.patientId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <select
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value, doctorId: '', startTime: '', endTime: '' })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.departmentName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Doctor *</label>
              <select
                required
                value={form.doctorId}
                onChange={(e) => {
                  const chosen = doctors.find((d) => d._id === e.target.value);
                  setForm({
                    ...form,
                    doctorId: e.target.value,
                    departmentId: chosen?.departmentId || form.departmentId,
                    startTime: '',
                    endTime: '',
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select doctor</option>
                {filteredDoctors.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.fullName} ({d.departmentName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Appointment Date *</label>
              <input
                type="date"
                required
                value={form.appointmentDate}
                onChange={(e) => setForm({ ...form, appointmentDate: e.target.value, startTime: '', endTime: '' })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Available Slots Picker */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Select Available Time Slot *</label>
            {!form.doctorId ? (
              <p className="text-xs text-slate-500">Choose a doctor and date to inspect available slots.</p>
            ) : loadingSlots ? (
              <p className="text-xs text-slate-500">Checking doctor availability...</p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto p-1">
                {slots.map((s) => {
                  const selected = form.startTime === s.startTime;
                  return (
                    <button
                      key={s.startTime}
                      type="button"
                      disabled={!s.available}
                      onClick={() => setForm({ ...form, startTime: s.startTime, endTime: s.endTime })}
                      className={`py-2 px-2 text-xs font-mono rounded-lg border transition-colors ${
                        !s.available
                          ? 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed'
                          : selected
                          ? 'bg-[#2563EB] text-white border-[#2563EB] font-semibold'
                          : 'bg-white text-slate-800 border-slate-200 hover:border-[#2563EB]'
                      }`}
                    >
                      {s.startTime}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason for Visit</label>
            <input
              type="text"
              placeholder="e.g., Follow-up consultation, chest evaluation"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isEmergency}
              onChange={(e) => setForm({ ...form, isEmergency: e.target.checked })}
              className="rounded border-slate-300 text-[#DC2626]"
            />
            Mark as Emergency / Priority Triage Case
          </label>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Booking...' : 'Confirm Appointment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
