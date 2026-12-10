import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Activity, ArrowRightLeft, LogOut as DischargeIcon, Download } from 'lucide-react';
import { format } from 'date-fns';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, StatusLabel, formatINR, EmptyState } from '../components/ui/CommonUI';
import { generateDischargeSummaryPDF } from '../utils/pdfExport';
import { toast } from 'react-toastify';

const WARD_TYPES = [
  'General Ward',
  'ICU',
  'Emergency Ward',
  'Private Room',
  'Semi-Private Room',
  'Pediatric Ward',
  'Maternity Ward',
];

export default function IpdWardsPage() {
  const { hasRole, hospital } = useAuth();
  const [tab, setTab] = useState<'admissions' | 'beds' | 'wards'>('admissions');
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [wards, setWards] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [beds, setBeds] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [wardFilter, setWardFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  // Modals
  const [admitModal, setAdmitModal] = useState(false);
  const [admitForm, setAdmitForm] = useState({ patientId: '', doctorId: '', bedId: '', diagnosis: '', treatmentNotes: '', isEmergency: false });

  const [careTarget, setCareTarget] = useState<any>(null);
  const [careForm, setCareForm] = useState({ nursingNote: '', bloodPressure: '', pulse: '', temperature: '', spo2: '', transferBedId: '' });

  const [dischargeTarget, setDischargeTarget] = useState<any>(null);
  const [dischargeSummary, setDischargeSummary] = useState('');

  const [wardModal, setWardModal] = useState(false);
  const [wardForm, setWardForm] = useState({ wardName: '', wardType: 'General Ward', description: '', dailyCharge: 2000 });
  const [bedModal, setBedModal] = useState(false);
  const [bedForm, setBedForm] = useState({ bedNumber: '', wardId: '', roomId: '' });

  const canAdmit = hasRole('Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist', 'Nurse');
  const canCare = hasRole('Super Admin', 'Hospital Admin', 'Doctor', 'Nurse');
  const canDischarge = hasRole('Super Admin', 'Hospital Admin', 'Doctor');
  const canManageInfra = hasRole('Super Admin', 'Hospital Admin');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [admRes, wRes, rRes, bRes, pRes, dRes] = await Promise.all([
        api.get('/admissions'),
        api.get('/wards'),
        api.get('/rooms'),
        api.get('/beds'),
        api.get('/patients', { params: { limit: 100 } }),
        api.get('/doctors'),
      ]);
      setAdmissions(admRes.data.data || []);
      setWards(wRes.data.data || []);
      setRooms(rRes.data.data || []);
      setBeds(bRes.data.data || []);
      setPatients(pRes.data.data || []);
      setDoctors(dRes.data.data || []);
    } catch (err) {
      toast.error(getApiError(err, 'Failed to load IPD data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const availableBeds = beds.filter((b) => b.bedStatus === 'Available');

  const handleAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/admissions', admitForm);
      toast.success('Patient admitted and bed allocated.');
      setAdmitModal(false);
      setAdmitForm({ patientId: '', doctorId: '', bedId: '', diagnosis: '', treatmentNotes: '', isEmergency: false });
      loadAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleCareUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!careTarget) return;
    try {
      const payload: any = {};
      if (careForm.nursingNote.trim()) payload.nursingNote = careForm.nursingNote.trim();
      if (careForm.bloodPressure || careForm.pulse || careForm.temperature || careForm.spo2) {
        payload.vitals = {
          bloodPressure: careForm.bloodPressure,
          pulse: careForm.pulse,
          temperature: careForm.temperature,
          spo2: careForm.spo2,
        };
      }
      if (careForm.transferBedId) payload.transferBedId = careForm.transferBedId;

      await api.put(`/admissions/${careTarget._id}`, payload);
      toast.success('Inpatient care record updated.');
      setCareTarget(null);
      setCareForm({ nursingNote: '', bloodPressure: '', pulse: '', temperature: '', spo2: '', transferBedId: '' });
      loadAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleDischarge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dischargeTarget) return;
    try {
      await api.post(`/admissions/${dischargeTarget._id}/discharge`, { dischargeSummary });
      toast.success('Patient discharged and bed released.');
      setDischargeTarget(null);
      setDischargeSummary('');
      loadAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleBedStatusToggle = async (bed: any, nextStatus: string) => {
    try {
      await api.put(`/beds/${bed._id}`, { bedStatus: nextStatus });
      toast.success(`Bed ${bed.bedNumber} set to ${nextStatus}.`);
      loadAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleCreateWard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/wards', wardForm);
      // Automatically create a default room inside the new ward for immediate bed addition
      await api.post('/rooms', {
        roomNumber: `R-${res.data.data.wardName.slice(0, 3).toUpperCase()}-01`,
        wardId: res.data.data._id,
        roomType: wardForm.wardType,
        capacity: 4,
      });
      toast.success('Ward and initial room created.');
      setWardModal(false);
      loadAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleCreateBed = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/beds', bedForm);
      toast.success('Bed added to ward.');
      setBedModal(false);
      setBedForm({ bedNumber: '', wardId: '', roomId: '' });
      loadAll();
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const bedColorStyle = (status: string) => {
    if (status === 'Available') return 'border-[#16A34A]/40 bg-emerald-50/60 text-[#16A34A]';
    if (status === 'Occupied') return 'border-[#DC2626]/40 bg-red-50/60 text-[#DC2626]';
    if (status === 'Maintenance') return 'border-[#F59E0B]/50 bg-amber-50/70 text-[#D97706]';
    return 'border-slate-300 bg-slate-100 text-slate-500';
  };

  const filteredBeds = wardFilter === 'All' ? beds : beds.filter((b) => String(b.wardId) === String(wardFilter));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Inpatient (IPD), Wards & Bed Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Admissions, single-occupancy bed locking, vital signs tracking, transfers, and discharge summaries
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          {canAdmit && (
            <button
              type="button"
              onClick={() => setAdmitModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Admit Patient
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit text-xs">
        {[
          { key: 'admissions', label: `Admissions (${admissions.filter((a) => a.admissionStatus === 'Admitted').length} Active)` },
          { key: 'beds', label: `Visual Bed Board (${availableBeds.length}/${beds.length} Free)` },
          { key: 'wards', label: `Wards & Rooms (${wards.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as any)}
            className={`px-3.5 py-2 rounded-md font-semibold transition-colors ${
              tab === t.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : tab === 'admissions' ? (
        <div className="space-y-4">
          {admissions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl">
              <EmptyState title="No admissions recorded" description="Admit an inpatient and allocate an available ward bed." />
            </div>
          ) : (
            admissions.map((adm) => (
              <div key={adm._id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-[#2563EB]">{adm.admissionId}</span>
                      <StatusLabel status={adm.admissionStatus} />
                      {adm.isEmergency && <span className="text-xs font-semibold text-[#DC2626]">· Emergency Admission</span>}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 mt-1">
                      {adm.patientName}{' '}
                      <span className="font-mono text-xs font-normal text-slate-500">({adm.patientCode})</span>
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Diagnosis: <strong className="text-slate-900">{adm.diagnosis}</strong>
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {adm.wardName} ({adm.wardType}) · Bed <strong className="font-mono text-slate-800">{adm.bedNumber}</strong> · Attending: {adm.doctorName} · Admitted {format(new Date(adm.admissionDate), 'dd MMM yyyy')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {adm.admissionStatus === 'Admitted' && canCare && (
                      <button
                        type="button"
                        onClick={() => setCareTarget(adm)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0D9488] border border-teal-200 rounded-lg hover:bg-teal-50"
                      >
                        <Activity className="w-3.5 h-3.5" />
                        Vitals / Notes / Transfer
                      </button>
                    )}
                    {adm.admissionStatus === 'Admitted' && canDischarge && (
                      <button
                        type="button"
                        onClick={() => {
                          setDischargeTarget(adm);
                          setDischargeSummary('Patient recovered well and is discharged in hemodynamically stable condition.');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
                      >
                        <DischargeIcon className="w-3.5 h-3.5" />
                        Discharge
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => generateDischargeSummaryPDF(adm, hospital)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Summary PDF
                    </button>
                  </div>
                </div>

                {/* Latest Vitals & Nursing Notes */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <p className="font-semibold text-slate-700 mb-1">Recent Vital Signs</p>
                    {(adm.vitalsLogs || []).length === 0 ? (
                      <p className="text-slate-400">No vitals logged yet.</p>
                    ) : (
                      adm.vitalsLogs.slice(-2).map((v: any, idx: number) => (
                        <p key={idx} className="font-mono text-slate-600 tabular-nums">
                          BP {v.bloodPressure || '—'} · Pulse {v.pulse || '—'} · Temp {v.temperature || '—'} · SpO2 {v.spo2 || '—'}{' '}
                          <span className="font-sans text-slate-400">({v.recordedBy})</span>
                        </p>
                      ))
                    )}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-700 mb-1">Nursing Notes</p>
                    {(adm.nursingNotes || []).length === 0 ? (
                      <p className="text-slate-400">No nursing notes recorded.</p>
                    ) : (
                      adm.nursingNotes.slice(-2).map((n: any, idx: number) => (
                        <p key={idx} className="text-slate-600">
                          {n.note} <span className="text-slate-400">— {n.recordedBy}</span>
                        </p>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'beds' ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
              <span className="text-[#16A34A]">● Green: Available</span>
              <span className="text-[#DC2626]">● Red: Occupied</span>
              <span className="text-[#D97706]">● Orange: Maintenance</span>
              <span className="text-slate-500">● Gray: Inactive</span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={wardFilter}
                onChange={(e) => setWardFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="All">All Wards</option>
                {wards.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.wardName}
                  </option>
                ))}
              </select>
              {canManageInfra && (
                <button
                  type="button"
                  onClick={() => {
                    setBedForm({ bedNumber: '', wardId: wards[0]?._id || '', roomId: rooms[0]?._id || '' });
                    setBedModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2563EB] rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Bed
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredBeds.map((b) => (
              <div key={b._id} className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${bedColorStyle(b.bedStatus)}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-sm font-bold">{b.bedNumber}</p>
                    <p className="text-xs text-slate-700 mt-0.5">{b.wardName}</p>
                    <p className="text-[11px] text-slate-500">
                      Room {b.roomNumber} · {formatINR(b.dailyCharge)}/day
                    </p>
                  </div>
                  <span className="text-xs font-semibold">{b.bedStatus}</span>
                </div>

                {b.occupiedByPatient ? (
                  <p className="text-xs text-slate-900 font-medium pt-2 border-t border-current/15">
                    Patient: {b.occupiedByPatient} ({b.activeAdmissionCode})
                  </p>
                ) : (
                  canCare && (
                    <div className="flex items-center gap-1.5 pt-2 border-t border-current/15">
                      {b.bedStatus !== 'Available' && (
                        <button
                          type="button"
                          onClick={() => handleBedStatusToggle(b, 'Available')}
                          className="text-[11px] font-medium px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                        >
                          Set Available
                        </button>
                      )}
                      {b.bedStatus !== 'Maintenance' && (
                        <button
                          type="button"
                          onClick={() => handleBedStatusToggle(b, 'Maintenance')}
                          className="text-[11px] font-medium px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                        >
                          Maintenance
                        </button>
                      )}
                    </div>
                  )
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {canManageInfra && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setWardModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Ward
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {wards.map((w) => (
              <div key={w._id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{w.wardName}</h3>
                    <p className="text-xs text-[#0D9488] font-medium">{w.wardType}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {formatINR(w.dailyCharge)}/day
                  </span>
                </div>
                <p className="text-xs text-slate-500">{w.description}</p>
                <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block">Total Beds</span>
                    <span className="font-mono font-semibold text-slate-900">{w.totalBeds}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Available</span>
                    <span className="font-mono font-semibold text-[#16A34A]">{w.availableBeds}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Occupied</span>
                    <span className="font-mono font-semibold text-[#DC2626]">{w.occupiedBeds}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Admit Patient Modal */}
      <Modal open={admitModal} onClose={() => setAdmitModal(false)} title="Admit Inpatient (IPD)">
        <form onSubmit={handleAdmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
              <select
                required
                value={admitForm.patientId}
                onChange={(e) => setAdmitForm({ ...admitForm, patientId: e.target.value })}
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
                value={admitForm.doctorId}
                onChange={(e) => setAdmitForm({ ...admitForm, doctorId: e.target.value })}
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
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Allocate Available Bed *</label>
            <select
              required
              value={admitForm.bedId}
              onChange={(e) => setAdmitForm({ ...admitForm, bedId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Select an available bed</option>
              {availableBeds.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.bedNumber} — {b.wardName} ({b.wardType}) · {formatINR(b.dailyCharge)}/day
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Admitting Diagnosis *</label>
            <input
              type="text"
              required
              value={admitForm.diagnosis}
              onChange={(e) => setAdmitForm({ ...admitForm, diagnosis: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Initial Treatment Notes</label>
            <textarea
              rows={2}
              value={admitForm.treatmentNotes}
              onChange={(e) => setAdmitForm({ ...admitForm, treatmentNotes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={admitForm.isEmergency}
              onChange={(e) => setAdmitForm({ ...admitForm, isEmergency: e.target.checked })}
            />
            Emergency / ICU Priority Admission
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setAdmitModal(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] rounded-lg">
              Confirm Admission
            </button>
          </div>
        </form>
      </Modal>

      {/* Vitals / Nursing Notes / Transfer Modal */}
      <Modal
        open={Boolean(careTarget)}
        onClose={() => setCareTarget(null)}
        title={`Inpatient Care — ${careTarget?.patientName}`}
        subtitle={`${careTarget?.admissionId} · Current Bed ${careTarget?.bedNumber}`}
      >
        <form onSubmit={handleCareUpdate} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">BP</label>
              <input
                type="text"
                placeholder="122/78"
                value={careForm.bloodPressure}
                onChange={(e) => setCareForm({ ...careForm, bloodPressure: e.target.value })}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pulse</label>
              <input
                type="text"
                placeholder="76 bpm"
                value={careForm.pulse}
                onChange={(e) => setCareForm({ ...careForm, pulse: e.target.value })}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Temperature</label>
              <input
                type="text"
                placeholder="98.6°F"
                value={careForm.temperature}
                onChange={(e) => setCareForm({ ...careForm, temperature: e.target.value })}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">SpO2</label>
              <input
                type="text"
                placeholder="99%"
                value={careForm.spo2}
                onChange={(e) => setCareForm({ ...careForm, spo2: e.target.value })}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Add Nursing / Clinical Progress Note</label>
            <textarea
              rows={3}
              placeholder="Document medication administration, observations, or diet updates..."
              value={careForm.nursingNote}
              onChange={(e) => setCareForm({ ...careForm, nursingNote: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="pt-3 border-t border-slate-100">
            <label className="block text-xs font-medium text-slate-700 mb-1 flex items-center gap-1.5">
              <ArrowRightLeft className="w-3.5 h-3.5 text-slate-400" />
              Transfer to Different Available Bed (Optional)
            </label>
            <select
              value={careForm.transferBedId}
              onChange={(e) => setCareForm({ ...careForm, transferBedId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Keep current bed ({careTarget?.bedNumber})</option>
              {availableBeds.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.bedNumber} — {b.wardName} ({b.wardType})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCareTarget(null)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#0D9488] rounded-lg">
              Save Care Update
            </button>
          </div>
        </form>
      </Modal>

      {/* Discharge Modal */}
      <Modal
        open={Boolean(dischargeTarget)}
        onClose={() => setDischargeTarget(null)}
        title={`Discharge Patient — ${dischargeTarget?.patientName}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleDischarge} className="space-y-4">
          <p className="text-xs text-slate-600">
            Discharging will mark admission <strong>{dischargeTarget?.admissionId}</strong> as Discharged and release Bed{' '}
            <strong>{dischargeTarget?.bedNumber}</strong> back to Available.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Discharge Summary & Follow-Up Advice *</label>
            <textarea
              rows={4}
              required
              value={dischargeSummary}
              onChange={(e) => setDischargeSummary(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDischargeTarget(null)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">
              Confirm Discharge
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Ward Modal */}
      <Modal open={wardModal} onClose={() => setWardModal(false)} title="Create New Ward" maxWidth="max-w-md">
        <form onSubmit={handleCreateWard} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ward Name *</label>
            <input
              type="text"
              required
              value={wardForm.wardName}
              onChange={(e) => setWardForm({ ...wardForm, wardName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ward Type *</label>
            <select
              value={wardForm.wardType}
              onChange={(e) => setWardForm({ ...wardForm, wardType: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {WARD_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Daily Room Charge (₹) *</label>
            <input
              type="number"
              min={0}
              required
              value={wardForm.dailyCharge}
              onChange={(e) => setWardForm({ ...wardForm, dailyCharge: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <input
              type="text"
              value={wardForm.description}
              onChange={(e) => setWardForm({ ...wardForm, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setWardModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">
              Create Ward
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Bed Modal */}
      <Modal open={bedModal} onClose={() => setBedModal(false)} title="Add New Bed" maxWidth="max-w-md">
        <form onSubmit={handleCreateBed} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bed Number *</label>
            <input
              type="text"
              required
              placeholder="e.g., ICU-104"
              value={bedForm.bedNumber}
              onChange={(e) => setBedForm({ ...bedForm, bedNumber: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ward *</label>
            <select
              required
              value={bedForm.wardId}
              onChange={(e) => {
                const wRooms = rooms.filter((r) => String(r.wardId) === e.target.value);
                setBedForm({ ...bedForm, wardId: e.target.value, roomId: wRooms[0]?._id || '' });
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Select ward</option>
              {wards.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.wardName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Room *</label>
            <select
              required
              value={bedForm.roomId}
              onChange={(e) => setBedForm({ ...bedForm, roomId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Select room</option>
              {rooms
                .filter((r) => !bedForm.wardId || String(r.wardId) === bedForm.wardId)
                .map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.roomNumber} ({r.wardName})
                  </option>
                ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBedModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">
              Add Bed
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
