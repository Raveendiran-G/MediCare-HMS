import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { format } from 'date-fns';
import { ArrowRight, RefreshCw, AlertTriangle } from 'lucide-react';
import { getApiError } from '../services/api';
import { fetchDashboardData, getCachedDashboard } from '../services/dashboardCache';
import { formatINR, StatusLabel } from '../components/ui/CommonUI';
import { toast } from 'react-toastify';

export default function DashboardPage() {
  const initial = getCachedDashboard();
  const [stats, setStats] = useState<any>(initial);
  const [patientChartMode, setPatientChartMode] = useState<'daily' | 'monthly'>('daily');
  const [loading, setLoading] = useState(!initial);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = async (forceFresh = false) => {
    if (stats) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const data = await fetchDashboardData(forceFresh);
      setStats(data);
    } catch (err) {
      toast.error(getApiError(err, 'Failed to load dashboard analytics.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboard(false);
  }, []);

  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Hospital Operations Dashboard</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Live clinical census, appointment throughput, revenue collection, and inventory alerts
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <p className="text-sm font-semibold text-slate-900">Unable to load dashboard metrics.</p>
        <button
          type="button"
          onClick={() => loadDashboard(true)}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-blue-700"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const revenueData = stats.revenue;
  const patientCharts = stats.patientCharts;
  const apptCharts = stats.appointmentCharts;

  const k = stats.kpis;
  const kpiCards = [
    { label: 'Total Patients', value: k.totalPatients, sub: 'Active registered records', accent: 'text-[#2563EB]' },
    { label: 'Total Doctors', value: k.totalDoctors, sub: 'Active specialists', accent: 'text-[#0D9488]' },
    { label: 'Total Staff', value: k.totalStaff, sub: 'Hospital personnel', accent: 'text-slate-900' },
    { label: "Today's Appointments", value: k.todaysAppointments, sub: 'Scheduled today', accent: 'text-[#2563EB]' },
    { label: 'Admitted Patients', value: k.admittedPatients, sub: 'Active IPD occupancy', accent: 'text-[#0D9488]' },
    { label: 'Available Beds', value: `${k.availableBeds} / ${k.totalBeds}`, sub: 'Ready for admission', accent: 'text-[#16A34A]' },
    { label: "Today's Revenue", value: formatINR(k.todaysRevenue), sub: 'Collected today', accent: 'text-[#16A34A]' },
    { label: 'Pending Payments', value: formatINR(k.pendingPayments), sub: 'Outstanding receivables', accent: 'text-[#F59E0B]' },
    { label: 'Emergency Cases', value: k.emergencyCases, sub: 'Active urgent & trauma', accent: 'text-[#DC2626]' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Hospital Operations Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live clinical census, appointment throughput, revenue collection, and inventory alerts
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadDashboard(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors self-start disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing...' : 'Refresh Metrics'}
        </button>
      </div>

      {/* 9 Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
          >
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className={`text-2xl font-bold font-mono tabular-nums mt-2 ${card.accent}`}>{card.value}</p>
            <p className="text-xs text-slate-400 mt-1">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Row 1 Charts: Patient Registrations + Revenue Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Patient Registrations</h2>
              <p className="text-xs text-slate-500">New registrations tracked from database</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setPatientChartMode('daily')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  patientChartMode === 'daily' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Daily (14d)
              </button>
              <button
                type="button"
                onClick={() => setPatientChartMode('monthly')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  patientChartMode === 'monthly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={patientChartMode === 'daily' ? patientCharts?.daily || [] : patientCharts?.monthly || []}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey={patientChartMode === 'daily' ? 'date' : 'month'} tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="registrations"
                  stroke="#2563EB"
                  fill="#2563EB"
                  fillOpacity={0.12}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Revenue Analytics (7 Days)</h2>
            <p className="text-xs text-slate-500">Billed invoice totals vs collected payments</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueData?.daily || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip formatter={(val: any) => formatINR(val)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="billed" name="Invoiced (₹)" fill="#93C5FD" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="collected" name="Collected (₹)" fill="#0D9488" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2 Charts: Appointment Statistics + Department Workload + Bed Occupancy */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900">Appointment Status Breakdown</h2>
          <p className="text-xs text-slate-500 mb-4">Distribution across clinical workflow</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={apptCharts?.byStatus || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="status" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="count" name="Appointments" fill="#2563EB" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900">Department-Wise Statistics</h2>
          <p className="text-xs text-slate-500 mb-4">Appointments and unique patients by specialty</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.deptStats || []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis type="category" dataKey="department" width={95} tick={{ fontSize: 10, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="appointments" name="Appointments" fill="#0D9488" radius={[0, 4, 4, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900">Bed Occupancy by Ward</h2>
          <p className="text-xs text-slate-500 mb-4">Occupied vs available inpatient beds</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.bedOccupancyByWard || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="ward" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="occupied" stackId="a" name="Occupied" fill="#DC2626" isAnimationActive={false} />
                <Bar dataKey="available" stackId="a" name="Available" fill="#16A34A" isAnimationActive={false} />
                <Bar dataKey="maintenance" stackId="a" name="Maintenance" fill="#F59E0B" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Operational Lists Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Appointments */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Upcoming Appointments</h2>
            <Link to="/appointments" className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(stats.upcomingAppointments || []).length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">No upcoming appointments scheduled.</p>
            ) : (
              stats.upcomingAppointments.map((a: any) => (
                <div key={a._id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{a.patientName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {a.doctorName} · {a.departmentName}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono tabular-nums text-slate-700">
                      {a.appointmentDate} · {a.startTime}
                    </p>
                    <div className="mt-0.5 flex justify-end">
                      <StatusLabel status={a.status} />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Patient Registrations */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Patient Registrations</h2>
            <Link to="/patients" className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1">
              Directory <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(stats.recentPatients || []).map((p: any) => (
              <Link
                key={p._id}
                to={`/patients/${p._id}`}
                className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{p.fullName}</p>
                  <p className="text-xs text-slate-500 font-mono">
                    {p.patientId} · {p.gender} · {p.bloodGroup}
                  </p>
                </div>
                <span className="text-xs text-slate-500 tabular-nums shrink-0">
                  {p.registrationDate ? format(new Date(p.registrationDate), 'dd MMM yyyy') : '—'}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Pending Lab Reports */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Pending Laboratory Reports</h2>
            <Link to="/laboratory" className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1">
              Lab Queue <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(stats.pendingLabReports || []).length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">All laboratory reports have been approved.</p>
            ) : (
              stats.pendingLabReports.map((t: any) => (
                <div key={t._id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{t.testName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {t.testId} · {t.patientName} · {t.testCategory}
                    </p>
                  </div>
                  <StatusLabel status={t.testStatus} />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Low Medicine Stock Alerts */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Low Medicine Stock Alerts</h2>
            <Link to="/pharmacy" className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1">
              Pharmacy <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(stats.lowStockAlerts || []).length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">All pharmacy stock levels are above minimum thresholds.</p>
            ) : (
              stats.lowStockAlerts.map((m: any) => (
                <div key={m._id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{m.medicineName}</p>
                    <p className="text-xs text-slate-500">
                      {m.medicineId} · {m.category} · Min {m.minimumStock}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-mono font-semibold tabular-nums ${
                      m.quantity === 0 ? 'text-[#DC2626]' : 'text-[#D97706]'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {m.quantity} left
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Payments */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Payments</h2>
            <Link to="/billing" className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1">
              Billing <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(stats.recentPayments || []).map((p: any) => (
              <div key={p._id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">{p.patientName}</p>
                  <p className="text-xs text-slate-500 font-mono">
                    {p.paymentId} · {p.paymentMethod}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-mono font-semibold text-[#16A34A] tabular-nums">{formatINR(p.amount)}</p>
                  <p className="text-[11px] text-slate-400">
                    {p.paymentDate ? format(new Date(p.paymentDate), 'dd MMM') : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Hospital Activities */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Hospital Activities</h2>
            <Link to="/settings" className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1">
              Audit Log <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {(stats.recentActivities || []).map((log: any) => (
              <div key={log._id} className="px-5 py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 truncate">{log.details || log.action}</p>
                  <p className="text-[11px] text-slate-500">
                    {log.userName} ({log.userRole}) · {log.module}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {log.timestamp ? format(new Date(log.timestamp), 'HH:mm') : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
