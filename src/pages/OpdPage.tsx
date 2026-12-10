import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Stethoscope } from 'lucide-react';
import { format } from 'date-fns';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, StatusLabel, Pagination, EmptyState, TableSkeleton } from '../components/ui/CommonUI';
import { toast } from 'react-toastify';

export default function OpdPage() {
  const { hasRole } = useAuth();
  const [consultations, setConsultations] = useState<any[]>([]);
  const [queue, setQueue] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    patientId: '',
    doctorId: '',
    appointmentId: '',
    symptoms: '',
    complaints: '',
    diagnosis: '',
    clinicalNotes: '',
    treatmentPlan: '',
    bloodPressure: '',
    pulse: '',
    temperature: '',
    spo2: '',
    weight: '',
    followUpDate: '',
  });

  const canConsult = hasRole('Super Admin', 'Hospital Admin', 'Doctor');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [cRes, aRes, pRes, dRes] = await Promise.all([
        api.get('/consultations', { params: { page, limit: 10, search } }),
        api.get('/appointments', { params: { date: today, limit: 50 } }),
        api.get('/patients', { params: { limit: 100 } }),
        api.get('/doctors'),
      ]);
      setConsultations(cRes.data.data || []);
      setTotal(cRes.data.total || 0);
      setTotalPages(cRes.data.totalPages || 1);
      setQueue((aRes.data.data || []).filter((a: any) => ['Confirmed', 'Checked In', 'In Consultation'].includes(a.status)));
      setPatients(pRes.data.data || []);
      setDoctors(dRes.data.data || []);
    } catch (err) {
      toast.error(getApiError(err, 'Failed to load OPD data.'));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const startFromQueue = (appt: any) => {
    setForm({
      patientId: appt.patientId,
      doctorId: appt.doctorId,
      appointmentId: appt._id,
      symptoms: appt.reason || '',
      complaints: '',
      diagnosis: '',
      clinicalNotes: '',
      treatmentPlan: '',
      bloodPressure: '',
      pulse: '',
      temperature: '',
      spo2: '',
      weight: '',
      followUpDate: '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/consultations', {
        patientId: form.patientId,
        doctorId: form.doctorId,
        appointmentId: form.appointmentId || null,
        symptoms: form.symptoms,
        complaints: form.complaints,
        diagnosis: form.diagnosis,
        clinicalNotes: form.clinicalNotes,
        treatmentPlan: form.treatmentPlan,
        vitals: {
          bloodPressure: form.bloodPressure,
          pulse: form.pulse,
          temperature: form.temperature,
          spo2: form.spo2,
          weight: form.weight,
        },
        followUpDate: form.followUpDate,
      });
      toast.success('OPD consultation saved successfully.');
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Outpatient Department (OPD)</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live consultation queue, clinical examination notes, vitals, and diagnosis history
          </p>
        </div>
        {canConsult && (
          <button
            type="button"
            onClick={() => {
              setForm({
                patientId: '',
                doctorId: doctors[0]?._id || '',
                appointmentId: '',
                symptoms: '',
                complaints: '',
                diagnosis: '',
                clinicalNotes: '',
                treatmentPlan: '',
                bloodPressure: '',
                pulse: '',
                temperature: '',
                spo2: '',
                weight: '',
                followUpDate: '',
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg self-start"
          >
            <Plus className="w-4 h-4" />
            New Consultation
          </button>
        )}
      </div>

      {/* Today's Consultation Queue */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Today&apos;s Active OPD Queue ({queue.length})</h2>
          <span className="text-xs text-slate-500">Checked-in and confirmed outpatient visits</span>
        </div>
        {queue.length === 0 ? (
          <p className="p-6 text-xs text-slate-500 text-center">No patients currently waiting in today&apos;s queue.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {queue.map((a) => (
              <div key={a._id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {a.patientName}{' '}
                    <span className="font-mono text-xs font-normal text-slate-500">({a.patientCode})</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {a.doctorName} · {a.departmentName} · Slot {a.startTime} · {a.reason || 'General OPD'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusLabel status={a.status} />
                  {canConsult && (
                    <button
                      type="button"
                      onClick={() => startFromQueue(a)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-lg"
                    >
                      <Stethoscope className="w-3.5 h-3.5" />
                      Consult
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Consultation History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Consultation History</h2>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search diagnosis or patient..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : consultations.length === 0 ? (
          <EmptyState title="No consultations recorded" description="Start an OPD consultation from the queue or create a new clinical entry." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Consult ID</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Doctor</th>
                  <th className="py-3 px-4">Diagnosis & Symptoms</th>
                  <th className="py-3 px-4">Vitals</th>
                  <th className="py-3 px-4">Date & Follow-Up</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {consultations.map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#2563EB] whitespace-nowrap">
                      {c.consultationId}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{c.patientName}</div>
                      <div className="text-xs font-mono text-slate-500">{c.patientCode}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{c.doctorName}</td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="text-xs font-semibold text-slate-900">{c.diagnosis}</div>
                      <div className="text-xs text-slate-500 truncate">{c.symptoms}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-600 whitespace-nowrap">
                      {c.vitals?.bloodPressure ? `BP ${c.vitals.bloodPressure}` : '—'}
                      {c.vitals?.spo2 ? ` · SpO2 ${c.vitals.spo2}` : ''}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      <div>{format(new Date(c.consultationDate), 'dd MMM yyyy')}</div>
                      {c.followUpDate && <div className="text-[#0D9488]">Follow-up: {c.followUpDate}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && consultations.length > 0 && (
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        )}
      </div>

      {/* Record Consultation Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record OPD Consultation">
        <form onSubmit={handleSubmit} className="space-y-4">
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Attending Doctor *</label>
              <select
                required
                value={form.doctorId}
                onChange={(e) => setForm({ ...form, doctorId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select doctor</option>
                {doctors.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 p-3 bg-slate-50 rounded-lg border border-slate-200">
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">BP (mmHg)</label>
              <input
                type="text"
                placeholder="120/80"
                value={form.bloodPressure}
                onChange={(e) => setForm({ ...form, bloodPressure: e.target.value })}
                className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">Pulse (bpm)</label>
              <input
                type="text"
                placeholder="74"
                value={form.pulse}
                onChange={(e) => setForm({ ...form, pulse: e.target.value })}
                className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">Temp</label>
              <input
                type="text"
                placeholder="98.6°F"
                value={form.temperature}
                onChange={(e) => setForm({ ...form, temperature: e.target.value })}
                className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">SpO2</label>
              <input
                type="text"
                placeholder="99%"
                value={form.spo2}
                onChange={(e) => setForm({ ...form, spo2: e.target.value })}
                className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-600 mb-1">Weight</label>
              <input
                type="text"
                placeholder="72 kg"
                value={form.weight}
                onChange={(e) => setForm({ ...form, weight: e.target.value })}
                className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Symptoms & Chief Complaints *</label>
            <textarea
              rows={2}
              required
              value={form.symptoms}
              onChange={(e) => setForm({ ...form, symptoms: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Diagnosis *</label>
            <input
              type="text"
              required
              value={form.diagnosis}
              onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Notes</label>
              <textarea
                rows={2}
                value={form.clinicalNotes}
                onChange={(e) => setForm({ ...form, clinicalNotes: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Treatment Plan</label>
              <textarea
                rows={2}
                value={form.treatmentPlan}
                onChange={(e) => setForm({ ...form, treatmentPlan: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Follow-up Date (Optional)</label>
            <input
              type="date"
              value={form.followUpDate}
              onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
              className="w-full sm:w-56 px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Consultation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
