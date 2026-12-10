import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Download, FileCheck2 } from 'lucide-react';
import { format } from 'date-fns';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, StatusLabel, FileUploadField, formatINR, TableSkeleton, EmptyState } from '../components/ui/CommonUI';
import { generateLabReportPDF } from '../utils/pdfExport';
import { toast } from 'react-toastify';

const CATEGORIES = [
  'Blood Tests',
  'Urine Tests',
  'X-Ray',
  'ECG',
  'CT Scan',
  'MRI',
  'Ultrasound',
  'Other Diagnostic Tests',
];

export default function LaboratoryPage() {
  const { hasRole, hospital } = useAuth();
  const [tests, setTests] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const [orderModal, setOrderModal] = useState(false);
  const [orderForm, setOrderForm] = useState({ patientId: '', doctorId: '', testName: '', testCategory: 'Blood Tests', price: 850 });

  const [reportTarget, setReportTarget] = useState<any>(null);
  const [reportForm, setReportForm] = useState({ result: '', referenceRange: '', interpretation: '', reportFile: '', approveNow: true });

  const canOrder = hasRole('Super Admin', 'Hospital Admin', 'Doctor', 'Laboratory Technician');
  const canProcess = hasRole('Super Admin', 'Hospital Admin', 'Laboratory Technician', 'Doctor');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, pRes, dRes] = await Promise.all([
        api.get('/laboratory/tests', { params: { status: statusFilter, category: categoryFilter } }),
        api.get('/patients', { params: { limit: 100 } }),
        api.get('/doctors'),
      ]);
      setTests(tRes.data.data || []);
      setPatients(pRes.data.data || []);
      setDoctors(dRes.data.data || []);
    } catch (err) {
      toast.error(getApiError(err, 'Failed to load lab tests.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/laboratory/tests', orderForm);
      toast.success('Laboratory test order created.');
      setOrderModal(false);
      setOrderForm({ patientId: '', doctorId: '', testName: '', testCategory: 'Blood Tests', price: 850 });
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleStatusUpdate = async (id: string, testStatus: string) => {
    try {
      await api.put(`/laboratory/tests/${id}`, { testStatus });
      toast.success(`Test status updated to ${testStatus}.`);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    try {
      await api.post('/laboratory/reports', {
        testId: reportTarget._id,
        ...reportForm,
      });
      toast.success(reportForm.approveNow ? 'Laboratory report approved and published.' : 'Report draft saved.');
      setReportTarget(null);
      loadData();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Laboratory & Diagnostics</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Diagnostic test orders, specimen collection, result entry, report approval, and PDF publishing
          </p>
        </div>
        {canOrder && (
          <button
            type="button"
            onClick={() => setOrderModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg self-start"
          >
            <Plus className="w-4 h-4" />
            Order Lab Test
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
          <option value="All">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
          <option value="All">All Statuses</option>
          {['Ordered', 'Sample Collected', 'Processing', 'Completed', 'Approved'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : tests.length === 0 ? (
          <EmptyState title="No laboratory orders found" description="Create a diagnostic test order to track specimen processing." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Test ID</th>
                  <th className="py-3 px-4">Test & Category</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Ordered By</th>
                  <th className="py-3 px-4 text-right">Fee</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {tests.map((t) => (
                  <tr key={t._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#2563EB]">{t.testId}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{t.testName}</div>
                      <div className="text-xs text-slate-500">
                        {t.testCategory} · {format(new Date(t.orderedDate), 'dd MMM yyyy')}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-900">{t.patientName}</div>
                      <div className="text-xs font-mono text-slate-500">{t.patientCode}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{t.doctorName}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{formatINR(t.price)}</td>
                    <td className="py-3 px-4">
                      <StatusLabel status={t.testStatus} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {canProcess && t.testStatus === 'Ordered' && (
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(t._id, 'Sample Collected')}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
                          >
                            Collect Sample
                          </button>
                        )}
                        {canProcess && (t.testStatus === 'Sample Collected' || t.testStatus === 'Processing' || t.testStatus === 'Completed') && (
                          <button
                            type="button"
                            onClick={() => {
                              setReportTarget(t);
                              setReportForm({
                                result: t.report?.result || '',
                                referenceRange: t.report?.referenceRange || '',
                                interpretation: t.report?.interpretation || '',
                                reportFile: t.report?.reportFile || '',
                                approveNow: true,
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-md"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            Enter / Approve Result
                          </button>
                        )}
                        {t.report && (
                          <button
                            type="button"
                            onClick={() => generateLabReportPDF(t, t.report, hospital)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#2563EB] border border-blue-200 rounded-md hover:bg-blue-50"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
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

      {/* Order Lab Test Modal */}
      <Modal open={orderModal} onClose={() => setOrderModal(false)} title="Create Laboratory Test Order" maxWidth="max-w-lg">
        <form onSubmit={handleOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
              <select required value={orderForm.patientId} onChange={(e) => setOrderForm({ ...orderForm, patientId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Select patient</option>
                {patients.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.fullName} ({p.patientId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Referring Doctor *</label>
              <select required value={orderForm.doctorId} onChange={(e) => setOrderForm({ ...orderForm, doctorId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Select doctor</option>
                {doctors.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Test Name *</label>
            <input type="text" required placeholder="e.g., Complete Blood Count (CBC)" value={orderForm.testName} onChange={(e) => setOrderForm({ ...orderForm, testName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
              <select value={orderForm.testCategory} onChange={(e) => setOrderForm({ ...orderForm, testCategory: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Test Price (₹) *</label>
              <input type="number" min={0} required value={orderForm.price} onChange={(e) => setOrderForm({ ...orderForm, price: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOrderModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">Create Order</button>
          </div>
        </form>
      </Modal>

      {/* Enter & Approve Report Modal */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title={`Laboratory Report — ${reportTarget?.testName}`}
        subtitle={`${reportTarget?.testId} · Patient: ${reportTarget?.patientName}`}
      >
        <form onSubmit={handleSaveReport} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Observed Test Results *</label>
            <textarea rows={3} required value={reportForm.result} onChange={(e) => setReportForm({ ...reportForm, result: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reference Range</label>
            <input type="text" value={reportForm.referenceRange} onChange={(e) => setReportForm({ ...reportForm, referenceRange: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Interpretation</label>
            <textarea rows={2} value={reportForm.interpretation} onChange={(e) => setReportForm({ ...reportForm, interpretation: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <FileUploadField
            label="Attach Scanned Report PDF/Image (Optional)"
            value={reportForm.reportFile}
            onUploaded={(url) => setReportForm({ ...reportForm, reportFile: url })}
          />
          <label className="flex items-center gap-2 text-xs text-slate-800 font-medium cursor-pointer">
            <input type="checkbox" checked={reportForm.approveNow} onChange={(e) => setReportForm({ ...reportForm, approveNow: e.target.checked })} />
            Approve & publish report immediately to patient and referring physician
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReportTarget(null)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#0D9488] rounded-lg">Save & Publish Report</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
