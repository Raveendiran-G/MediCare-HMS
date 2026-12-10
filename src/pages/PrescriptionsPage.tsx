import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Download, Search, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, Pagination, EmptyState, TableSkeleton } from '../components/ui/CommonUI';
import { generatePrescriptionPDF } from '../utils/pdfExport';
import { toast } from 'react-toastify';

interface MedLine {
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

const EMPTY_MED: MedLine = { medicineName: '', dosage: '', frequency: 'Once daily', duration: '7 days', instructions: 'After meals' };

export default function PrescriptionsPage() {
  const { hasRole, hospital } = useAuth();
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    patientId: '',
    doctorId: '',
    diagnosis: '',
    instructions: '',
    followUpDate: '',
  });
  const [medicines, setMedicines] = useState<MedLine[]>([{ ...EMPTY_MED }]);

  // Strictly only authorized Doctors (and Super Admin oversight) can create prescriptions
  const canPrescribe = hasRole('Doctor', 'Super Admin');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rxRes, patRes, docRes] = await Promise.all([
        api.get('/prescriptions', { params: { page, limit: 10, search } }),
        api.get('/patients', { params: { limit: 100 } }),
        api.get('/doctors'),
      ]);
      setPrescriptions(rxRes.data.data || []);
      setTotal(rxRes.data.total || 0);
      setTotalPages(rxRes.data.totalPages || 1);
      setPatients(patRes.data.data || []);
      setDoctors(docRes.data.data || []);
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateLine = (idx: number, field: keyof MedLine, val: string) => {
    setMedicines((prev) => prev.map((m, i) => (i === idx ? { ...m, [field]: val } : m)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/prescriptions', {
        ...form,
        medicines: medicines.filter((m) => m.medicineName.trim()),
      });
      toast.success('Digital prescription issued.');
      setModalOpen(false);
      setForm({ patientId: '', doctorId: '', diagnosis: '', instructions: '', followUpDate: '' });
      setMedicines([{ ...EMPTY_MED }]);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Digital Prescriptions</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Physician-signed prescriptions with structured dosage instructions and downloadable PDF generation
          </p>
        </div>
        {canPrescribe && (
          <button
            type="button"
            onClick={() => {
              setForm({ patientId: '', doctorId: doctors[0]?._id || '', diagnosis: '', instructions: '', followUpDate: '' });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-lg self-start"
          >
            <Plus className="w-4 h-4" />
            Create Prescription
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by RX ID, patient, or diagnosis..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : prescriptions.length === 0 ? (
          <EmptyState
            title="No prescriptions found"
            description="Authorized doctors can issue digital prescriptions with PDF output."
            actionLabel={canPrescribe ? 'Create Prescription' : undefined}
            onAction={canPrescribe ? () => setModalOpen(true) : undefined}
          />
        ) : (
          <div className="divide-y divide-slate-200">
            {prescriptions.map((rx) => (
              <div key={rx._id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#0D9488]">{rx.prescriptionId}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600">{format(new Date(rx.prescriptionDate), 'dd MMM yyyy')}</span>
                    <span className="text-slate-400">·</span>
                    <span className={rx.dispensed ? 'text-[#16A34A] font-medium' : 'text-[#D97706] font-medium'}>
                      {rx.dispensed ? 'Dispensed at Pharmacy' : 'Pending Dispensing'}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {rx.patientName} <span className="font-mono text-xs font-normal text-slate-500">({rx.patientCode})</span>
                  </h3>
                  <p className="text-xs text-slate-600">
                    Diagnosis: <strong className="text-slate-900">{rx.diagnosis}</strong> · Prescribed by {rx.doctorName}
                  </p>
                  <div className="mt-2 space-y-1 text-xs text-slate-700 bg-slate-50 rounded-lg p-3 border border-slate-100">
                    {(rx.medicines || []).map((m: any, i: number) => (
                      <div key={i} className="flex flex-wrap gap-x-2">
                        <span className="font-semibold text-slate-900">{m.medicineName}</span>
                        <span>· {m.dosage}</span>
                        <span>· {m.frequency}</span>
                        <span>· {m.duration}</span>
                        {m.instructions && <span className="text-slate-500">({m.instructions})</span>}
                      </div>
                    ))}
                  </div>
                  {rx.instructions && <p className="text-xs text-slate-500 pt-1">Advice: {rx.instructions}</p>}
                </div>

                <button
                  type="button"
                  onClick={() => generatePrescriptionPDF(rx, hospital)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#2563EB] border border-blue-200 rounded-lg hover:bg-blue-50 shrink-0 self-start"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </button>
              </div>
            ))}
          </div>
        )}
        {!loading && prescriptions.length > 0 && (
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        )}
      </div>

      {/* Create Prescription Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Issue Digital Prescription" maxWidth="max-w-3xl">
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Prescribing Doctor *</label>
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Diagnosis *</label>
              <input
                type="text"
                required
                value={form.diagnosis}
                onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Follow-up Date</label>
              <input
                type="date"
                value={form.followUpDate}
                onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-800">Prescribed Medicines *</label>
              <button
                type="button"
                onClick={() => setMedicines((m) => [...m, { ...EMPTY_MED }])}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                + Add Medicine Line
              </button>
            </div>
            {medicines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <input
                  type="text"
                  required
                  placeholder="Medicine Name"
                  value={line.medicineName}
                  onChange={(e) => updateLine(idx, 'medicineName', e.target.value)}
                  className="sm:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
                <input
                  type="text"
                  required
                  placeholder="Dosage (e.g. 500mg)"
                  value={line.dosage}
                  onChange={(e) => updateLine(idx, 'dosage', e.target.value)}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
                <input
                  type="text"
                  required
                  placeholder="Frequency"
                  value={line.frequency}
                  onChange={(e) => updateLine(idx, 'frequency', e.target.value)}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
                <input
                  type="text"
                  required
                  placeholder="Duration"
                  value={line.duration}
                  onChange={(e) => updateLine(idx, 'duration', e.target.value)}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
                <input
                  type="text"
                  placeholder="Instructions"
                  value={line.instructions}
                  onChange={(e) => updateLine(idx, 'instructions', e.target.value)}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
                <div className="sm:col-span-1 flex items-center justify-end">
                  {medicines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setMedicines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-slate-400 hover:text-[#DC2626]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">General Clinical Instructions</label>
            <textarea
              rows={2}
              value={form.instructions}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-lg">
              Issue Prescription
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
