import React, { useEffect, useState, useCallback } from 'react';
import { CalendarPlus, Download, Save } from 'lucide-react';
import { format } from 'date-fns';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, StatusLabel, formatINR } from '../components/ui/CommonUI';
import { generateInvoicePDF, generateLabReportPDF, generatePrescriptionPDF } from '../utils/pdfExport';
import { toast } from 'react-toastify';

export default function PatientPortalPage() {
  const { user, hospital } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [tab, setTab] = useState<'appointments' | 'prescriptions' | 'labs' | 'billing' | 'profile'>('appointments');
  const [loading, setLoading] = useState(true);

  // Booking modal
  const [bookModal, setBookModal] = useState(false);
  const [bookForm, setBookForm] = useState({ doctorId: '', appointmentDate: new Date().toISOString().slice(0, 10), startTime: '', endTime: '', reason: '' });
  const [slots, setSlots] = useState<any[]>([]);

  // Contact update form
  const [contactForm, setContactForm] = useState({ phone: '', address: '', emergencyName: '', emergencyRel: '', emergencyPhone: '' });

  const loadPortal = useCallback(async () => {
    setLoading(true);
    try {
      const [patListRes, docRes] = await Promise.all([api.get('/patients'), api.get('/doctors')]);
      setDoctors((docRes.data.data || []).filter((d: any) => d.status === 'Active'));
      const self = patListRes.data.data?.[0];
      if (self) {
        const fullRes = await api.get(`/patients/${self._id}`);
        const p = fullRes.data.data;
        setProfile(p);
        setContactForm({
          phone: p.phone || '',
          address: p.address || '',
          emergencyName: p.emergencyContact?.name || '',
          emergencyRel: p.emergencyContact?.relationship || '',
          emergencyPhone: p.emergencyContact?.phone || '',
        });
      }
    } catch (err) {
      toast.error(getApiError(err, 'Failed to load patient portal.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  useEffect(() => {
    if (!bookModal || !bookForm.doctorId || !bookForm.appointmentDate) return;
    api
      .get('/appointments/slots', { params: { doctorId: bookForm.doctorId, date: bookForm.appointmentDate } })
      .then((res) => setSlots(res.data.slots || []))
      .catch(() => setSlots([]));
  }, [bookModal, bookForm.doctorId, bookForm.appointmentDate]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookForm.startTime) {
      toast.error('Please pick an available time slot.');
      return;
    }
    try {
      await api.post('/appointments', bookForm);
      toast.success('Appointment request booked!');
      setBookModal(false);
      loadPortal();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleCancelAppt = async (id: string) => {
    try {
      await api.put(`/appointments/${id}`, { status: 'Cancelled' });
      toast.success('Appointment cancelled.');
      loadPortal();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    try {
      await api.put(`/patients/${profile._id}`, {
        phone: contactForm.phone,
        address: contactForm.address,
        emergencyContact: {
          name: contactForm.emergencyName,
          relationship: contactForm.emergencyRel,
          phone: contactForm.emergencyPhone,
        },
      });
      toast.success('Contact details updated.');
      loadPortal();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Welcome, {profile?.fullName || user?.name}</h1>
          <p className="text-sm text-slate-500 mt-0.5 font-mono">
            {profile?.patientId || 'Patient Portal'} · Blood Group {profile?.bloodGroup || '—'} · Strictly private personal health records
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBookModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg self-start"
        >
          <CalendarPlus className="w-4 h-4" />
          Book Appointment
        </button>
      </div>

      {/* Patient Quick Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Appointments</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#2563EB] mt-1">{profile?.appointments?.length || 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Digital Prescriptions</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0D9488] mt-1">{profile?.prescriptions?.length || 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Laboratory Reports</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{profile?.labReports?.length || 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Outstanding Balance</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#DC2626] mt-1">
            {formatINR((profile?.invoices || []).reduce((s: number, i: any) => s + Number(i.balanceAmount || 0), 0))}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center gap-1 overflow-x-auto px-3 pt-2 border-b border-slate-200">
          {[
            { key: 'appointments', label: 'My Appointments' },
            { key: 'prescriptions', label: 'Prescriptions' },
            { key: 'labs', label: 'Lab Reports' },
            { key: 'billing', label: 'Invoices & Payments' },
            { key: 'profile', label: 'Contact & Profile' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as any)}
              className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
                tab === t.key ? 'border-[#2563EB] text-[#2563EB]' : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-6">
          {tab === 'appointments' && (
            <div className="divide-y divide-slate-100">
              {(profile?.appointments || []).length === 0 ? (
                <p className="text-xs text-slate-500">You have no appointments yet. Click Book Appointment above.</p>
              ) : (
                profile.appointments.map((a: any) => (
                  <div key={a._id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {a.doctorName} · {a.departmentName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        {a.appointmentId} · {a.appointmentDate} · {a.startTime}–{a.endTime}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusLabel status={a.status} />
                      {['Pending', 'Confirmed'].includes(a.status) && (
                        <button
                          type="button"
                          onClick={() => handleCancelAppt(a._id)}
                          className="text-xs font-medium text-[#DC2626] hover:underline"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'prescriptions' && (
            <div className="space-y-3">
              {(profile?.prescriptions || []).length === 0 ? (
                <p className="text-xs text-slate-500">No prescriptions on record.</p>
              ) : (
                profile.prescriptions.map((rx: any) => (
                  <div key={rx._id} className="border border-slate-200 rounded-lg p-4 flex items-start justify-between gap-4">
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#0D9488]">{rx.prescriptionId}</p>
                      <p className="text-sm font-semibold text-slate-900 mt-0.5">{rx.diagnosis}</p>
                      <p className="text-xs text-slate-500">
                        {rx.doctorName} · {format(new Date(rx.prescriptionDate), 'dd MMM yyyy')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => generatePrescriptionPDF({ ...rx, patientName: profile.fullName, patientCode: profile.patientId }, hospital)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] border border-blue-200 rounded-lg hover:bg-blue-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'labs' && (
            <div className="space-y-3">
              {(profile?.labReports || []).length === 0 ? (
                <p className="text-xs text-slate-500">No published laboratory reports available.</p>
              ) : (
                profile.labReports.map((rep: any) => (
                  <div key={rep._id} className="border border-slate-200 rounded-lg p-4 flex items-start justify-between gap-4">
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#2563EB]">{rep.reportId}</p>
                      <p className="text-sm font-semibold text-slate-900">{rep.testName}</p>
                      <p className="text-xs text-slate-700 mt-1">{rep.result}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        generateLabReportPDF(
                          { testId: rep.testId, testName: rep.testName, testCategory: rep.testCategory, patientName: profile.fullName, patientCode: profile.patientId },
                          rep,
                          hospital
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] border border-blue-200 rounded-lg hover:bg-blue-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF Report
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'billing' && (
            <div className="space-y-3">
              {(profile?.invoices || []).length === 0 ? (
                <p className="text-xs text-slate-500">No invoices on your account.</p>
              ) : (
                profile.invoices.map((inv: any) => (
                  <div key={inv._id} className="border border-slate-200 rounded-lg p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#2563EB]">{inv.invoiceId}</p>
                      <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                        Total {formatINR(inv.totalAmount)} · Paid {formatINR(inv.paidAmount)} · Balance {formatINR(inv.balanceAmount)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusLabel status={inv.paymentStatus} />
                      <button
                        type="button"
                        onClick={() => generateInvoicePDF({ ...inv, patientName: profile.fullName, patientCode: profile.patientId }, hospital)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] border border-blue-200 rounded-lg hover:bg-blue-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Invoice PDF
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'profile' && (
            <form onSubmit={handleSaveContact} className="max-w-lg space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                <input type="text" required value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Residential Address</label>
                <input type="text" value={contactForm.address} onChange={(e) => setContactForm({ ...contactForm, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Name</label>
                  <input type="text" value={contactForm.emergencyName} onChange={(e) => setContactForm({ ...contactForm, emergencyName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Relationship</label>
                  <input type="text" value={contactForm.emergencyRel} onChange={(e) => setContactForm({ ...contactForm, emergencyRel: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Phone</label>
                  <input type="text" value={contactForm.emergencyPhone} onChange={(e) => setContactForm({ ...contactForm, emergencyPhone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
              </div>
              <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">
                <Save className="w-3.5 h-3.5" />
                Update Contact Details
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Patient Book Appointment Modal */}
      <Modal open={bookModal} onClose={() => setBookModal(false)} title="Book Specialist Appointment">
        <form onSubmit={handleBook} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Select Doctor *</label>
              <select required value={bookForm.doctorId} onChange={(e) => setBookForm({ ...bookForm, doctorId: e.target.value, startTime: '', endTime: '' })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="">Choose specialist</option>
                {doctors.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.fullName} — {d.departmentName} ({formatINR(d.consultationFee)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Preferred Date *</label>
              <input type="date" required value={bookForm.appointmentDate} onChange={(e) => setBookForm({ ...bookForm, appointmentDate: e.target.value, startTime: '', endTime: '' })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>

          {slots.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Available Slots *</label>
              <div className="grid grid-cols-4 gap-2 max-h-40 overflow-y-auto">
                {slots.map((s) => (
                  <button
                    key={s.startTime}
                    type="button"
                    disabled={!s.available}
                    onClick={() => setBookForm({ ...bookForm, startTime: s.startTime, endTime: s.endTime })}
                    className={`py-2 text-xs font-mono rounded-lg border ${
                      !s.available
                        ? 'bg-slate-100 text-slate-400 line-through cursor-not-allowed'
                        : bookForm.startTime === s.startTime
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-white border-slate-200 hover:border-[#2563EB]'
                    }`}
                  >
                    {s.startTime}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason for Appointment</label>
            <input type="text" placeholder="Describe your symptoms or reason" value={bookForm.reason} onChange={(e) => setBookForm({ ...bookForm, reason: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBookModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">Confirm Booking</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
