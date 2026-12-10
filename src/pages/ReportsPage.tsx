import React, { useEffect, useState, useCallback } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatINR } from '../components/ui/CommonUI';
import { exportTableToPDF, exportToCSV } from '../utils/pdfExport';
import { toast } from 'react-toastify';

type ReportTab =
  | 'patients'
  | 'revenue'
  | 'appointments'
  | 'doctor_performance'
  | 'pharmacy_stock'
  | 'pharmacy_expiry'
  | 'bed_occupancy'
  | 'laboratory'
  | 'admissions';

export default function ReportsPage() {
  const { hasRole } = useAuth();
  const [activeTab, setActiveTab] = useState<ReportTab>('patients');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);

  const [patientsReport, setPatientsReport] = useState<any[]>([]);
  const [revenueReport, setRevenueReport] = useState<any>(null);
  const [apptReport, setApptReport] = useState<any>({ data: [], doctorPerformance: [] });
  const [pharmacyReport, setPharmacyReport] = useState<any>({ sales: [], stockReport: [], expiryReport: [] });
  const [compReport, setCompReport] = useState<any>({ admissions: [], discharges: [], laboratory: [], bedOccupancy: [] });

  const canSeeRevenue = hasRole('Super Admin', 'Hospital Admin', 'Accountant');

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = { from: fromDate || undefined, to: toDate || undefined };
      const reqs: Promise<any>[] = [
        api.get('/reports/patients', { params }),
        api.get('/reports/appointments', { params }),
        api.get('/reports/pharmacy', { params }),
        api.get('/reports/comprehensive', { params }),
      ];
      if (canSeeRevenue) {
        reqs.push(api.get('/reports/revenue', { params }));
      }
      const results = await Promise.all(reqs);
      setPatientsReport(results[0].data.data || []);
      setApptReport(results[1].data || { data: [], doctorPerformance: [] });
      setPharmacyReport(results[2].data || { sales: [], stockReport: [], expiryReport: [] });
      setCompReport(results[3].data || { admissions: [], discharges: [], laboratory: [], bedOccupancy: [] });
      if (canSeeRevenue && results[4]) {
        setRevenueReport(results[4].data);
      }
    } catch (err) {
      toast.error(getApiError(err, 'Failed to load reports.'));
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, canSeeRevenue]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const getExportDataset = (): { title: string; columns: string[]; rows: (string | number)[][] } => {
    switch (activeTab) {
      case 'patients':
        return {
          title: 'Patient Registration Report',
          columns: ['Patient ID', 'Full Name', 'Gender', 'Blood Group', 'Phone', 'Registration Date'],
          rows: patientsReport.map((p) => [p.patientId, p.fullName, p.gender, p.bloodGroup, p.phone, String(p.registrationDate).slice(0, 10)]),
        };
      case 'revenue':
        return {
          title: 'Hospital Revenue & Pending Payments Report',
          columns: ['Invoice ID', 'Patient', 'Date', 'Total (INR)', 'Paid (INR)', 'Balance (INR)', 'Status'],
          rows: (revenueReport?.invoices || []).map((i: any) => [i.invoiceId, i.patientName, String(i.invoiceDate).slice(0, 10), i.totalAmount, i.paidAmount, i.balanceAmount, i.paymentStatus]),
        };
      case 'appointments':
        return {
          title: 'Appointments Report',
          columns: ['Appt ID', 'Patient', 'Doctor', 'Department', 'Date', 'Time', 'Status'],
          rows: (apptReport.data || []).map((a: any) => [a.appointmentId, a.patientName, a.doctorName, a.departmentName, a.appointmentDate, a.startTime, a.status]),
        };
      case 'doctor_performance':
        return {
          title: 'Doctor Performance Report',
          columns: ['Doctor ID', 'Doctor Name', 'Specialization', 'Total Appts', 'Completed', 'Cancelled', 'Est. Consult Revenue (INR)'],
          rows: (apptReport.doctorPerformance || []).map((d: any) => [d.doctorId, d.doctorName, d.specialization, d.totalAppointments, d.completed, d.cancelled, d.estimatedConsultRevenue]),
        };
      case 'pharmacy_stock':
        return {
          title: 'Medicine Stock Report',
          columns: ['Med ID', 'Medicine Name', 'Generic', 'Category', 'Available Qty', 'Min Stock'],
          rows: (pharmacyReport.stockReport || []).map((m: any) => [m.medicineId, m.medicineName, m.genericName, m.category, m.totalQuantity, m.minimumStock]),
        };
      case 'pharmacy_expiry':
        return {
          title: 'Medicine Expiry Surveillance Report',
          columns: ['Medicine', 'Batch #', 'Quantity', 'Expiry Date', 'Days Remaining'],
          rows: (pharmacyReport.expiryReport || []).map((b: any) => [b.medicineName, b.batchNumber, b.quantity, String(b.expiryDate).slice(0, 10), b.daysToExpiry]),
        };
      case 'bed_occupancy':
        return {
          title: 'Ward & Bed Occupancy Report',
          columns: ['Ward Name', 'Ward Type', 'Total Beds', 'Occupied', 'Available', 'Occupancy %'],
          rows: (compReport.bedOccupancy || []).map((w: any) => [w.wardName, w.wardType, w.totalBeds, w.occupied, w.available, `${w.occupancyRate}%`]),
        };
      case 'laboratory':
        return {
          title: 'Laboratory Diagnostics Report',
          columns: ['Test ID', 'Test Name', 'Category', 'Patient', 'Doctor', 'Price', 'Status'],
          rows: (compReport.laboratory || []).map((t: any) => [t.testId, t.testName, t.testCategory, t.patientName, t.doctorName, t.price, t.testStatus]),
        };
      case 'admissions':
        return {
          title: 'Admissions & Discharges Report',
          columns: ['Admission ID', 'Patient', 'Doctor', 'Ward', 'Status', 'Admitted', 'Discharged'],
          rows: (compReport.admissions || []).map((a: any) => [a.admissionId, a.patientName, a.doctorName, a.wardName, a.admissionStatus, String(a.admissionDate).slice(0, 10), a.dischargeDate ? String(a.dischargeDate).slice(0, 10) : 'Active']),
        };
    }
  };

  const dataset = getExportDataset();

  const tabs: { key: ReportTab; label: string; show?: boolean }[] = [
    { key: 'patients', label: 'Patient Registrations', show: true },
    { key: 'revenue', label: 'Revenue & Pending Bills', show: canSeeRevenue },
    { key: 'appointments', label: 'Appointments', show: true },
    { key: 'doctor_performance', label: 'Doctor Performance', show: true },
    { key: 'pharmacy_stock', label: 'Pharmacy Stock', show: true },
    { key: 'pharmacy_expiry', label: 'Medicine Expiry', show: true },
    { key: 'bed_occupancy', label: 'Bed Occupancy', show: true },
    { key: 'laboratory', label: 'Laboratory', show: true },
    { key: 'admissions', label: 'Admissions & Discharges', show: true },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Hospital Reports & Analytics</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Database-backed clinical, operational, pharmacy, and financial reports with PDF and CSV export
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => exportToCSV(dataset.columns, dataset.rows, `medicare_${activeTab}_report`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => exportTableToPDF(dataset.title, dataset.columns, dataset.rows, `medicare_${activeTab}_report`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Filters & Report Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs
            .filter((t) => t.show)
            .map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  activeTab === t.key ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
          <span className="font-medium text-slate-600">Date Range:</span>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono" />
          <span className="text-slate-400">to</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono" />
          {(fromDate || toDate) && (
            <button type="button" onClick={() => { setFromDate(''); setToDate(''); }} className="text-[#2563EB] hover:underline">
              Reset Range
            </button>
          )}
        </div>
      </div>

      {/* Summary Banner for Revenue */}
      {activeTab === 'revenue' && revenueReport?.summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Total Billed</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{formatINR(revenueReport.summary.totalBilled)}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Total Collected</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#16A34A] mt-1">{formatINR(revenueReport.summary.totalCollected)}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Outstanding Receivables</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#DC2626] mt-1">{formatINR(revenueReport.summary.totalPending)}</p>
          </div>
        </div>
      )}

      {/* Visual Chart for Bed Occupancy or Doctor Performance */}
      {activeTab === 'bed_occupancy' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Occupancy Rate (%) by Ward</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={compReport.bedOccupancy || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="wardName" tick={{ fontSize: 10 }} />
                <YAxis unit="%" tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="occupancyRate" name="Occupancy %" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Report Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">{dataset.title}</h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">{dataset.rows.length} rows</span>
        </div>
        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading database report...</div>
        ) : dataset.rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No records found in selected date range.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  {dataset.columns.map((col) => (
                    <th key={col} className="py-3 px-4 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {dataset.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/70">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-3 px-4 text-slate-700 tabular-nums whitespace-nowrap">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
