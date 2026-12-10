import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Download } from 'lucide-react';
import { format } from 'date-fns';
import { api, getApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatusLabel, formatINR } from '../components/ui/CommonUI';
import {
  generatePrescriptionPDF,
  generateInvoicePDF,
  generateLabReportPDF,
  generateDischargeSummaryPDF,
} from '../utils/pdfExport';
import { toast } from 'react-toastify';

const TABS = [
  'Personal Information',
  'Medical History',
  'Appointments',
  'Consultations',
  'Prescriptions',
  'Laboratory Reports',
  'Admissions',
  'Billing',
] as const;

export default function PatientProfilePage() {
  const { id } = useParams();
  const { hospital } = useAuth();
  const [patient, setPatient] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('Personal Information');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/patients/${id}`);
        setPatient(res.data.data);
      } catch (err) {
        toast.error(getApiError(err, 'Failed to load patient profile.'));
      } finally {
        setLoading(false);
      }
    };
    if (id) load();
  }, [id]);

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }
  if (!patient) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <p className="text-sm text-slate-600">Patient record not found.</p>
        <Link to="/patients" className="text-xs text-[#2563EB] hover:underline mt-2 inline-block">
          Back to Patients
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/patients"
            className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{patient.fullName}</h1>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              {patient.patientId} · {patient.age} yrs · {patient.gender} · Blood Group {patient.bloodGroup}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center gap-1 overflow-x-auto px-3 pt-2 border-b border-slate-200">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
                activeTab === tab
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="p-6">
          {activeTab === 'Personal Information' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-400">Contact & Identity</h3>
                <div className="grid grid-cols-2 gap-y-2.5 text-xs">
                  <span className="text-slate-500">Patient ID</span>
                  <span className="font-mono font-semibold text-slate-900">{patient.patientId}</span>
                  <span className="text-slate-500">Date of Birth</span>
                  <span className="tabular-nums text-slate-900">
                    {patient.dateOfBirth ? format(new Date(patient.dateOfBirth), 'dd MMM yyyy') : '—'}
                  </span>
                  <span className="text-slate-500">Phone</span>
                  <span className="font-mono text-slate-900">{patient.phone}</span>
                  <span className="text-slate-500">Email</span>
                  <span className="text-slate-900">{patient.email || '—'}</span>
                  <span className="text-slate-500">Address</span>
                  <span className="text-slate-900">{patient.address || '—'}</span>
                </div>
              </div>
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-400">Emergency Contact</h3>
                <div className="grid grid-cols-2 gap-y-2.5 text-xs">
                  <span className="text-slate-500">Contact Name</span>
                  <span className="text-slate-900">{patient.emergencyContact?.name || '—'}</span>
                  <span className="text-slate-500">Relationship</span>
                  <span className="text-slate-900">{patient.emergencyContact?.relationship || '—'}</span>
                  <span className="text-slate-500">Phone</span>
                  <span className="font-mono text-slate-900">{patient.emergencyContact?.phone || '—'}</span>
                  <span className="text-slate-500">Registered On</span>
                  <span className="tabular-nums text-slate-900">
                    {patient.registrationDate ? format(new Date(patient.registrationDate), 'dd MMM yyyy') : '—'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'Medical History' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">Known Allergies</h3>
                {patient.allergies?.length ? (
                  <ul className="space-y-1.5 text-sm text-[#DC2626] font-medium">
                    {patient.allergies.map((a: string) => (
                      <li key={a}>· {a}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">No documented allergies.</p>
                )}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">Existing Medical Conditions</h3>
                {patient.medicalConditions?.length ? (
                  <ul className="space-y-1.5 text-sm text-slate-800">
                    {patient.medicalConditions.map((c: string) => (
                      <li key={c}>· {c}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">No chronic conditions recorded.</p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'Appointments' && (
            <div className="divide-y divide-slate-100">
              {(patient.appointments || []).length === 0 ? (
                <p className="text-xs text-slate-500">No appointments on record.</p>
              ) : (
                patient.appointments.map((a: any) => (
                  <div key={a._id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {a.doctorName} · {a.departmentName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {a.appointmentId} · {a.reason || 'Consultation'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-mono tabular-nums text-slate-700">
                        {a.appointmentDate} · {a.startTime}–{a.endTime}
                      </p>
                      <StatusLabel status={a.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'Consultations' && (
            <div className="space-y-4">
              {(patient.consultations || []).length === 0 ? (
                <p className="text-xs text-slate-500">No OPD consultations recorded.</p>
              ) : (
                patient.consultations.map((c: any) => (
                  <div key={c._id} className="border border-slate-200 rounded-lg p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-[#2563EB]">{c.consultationId}</span>
                      <span className="text-slate-500">
                        {c.doctorName} · {format(new Date(c.consultationDate), 'dd MMM yyyy')}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">Diagnosis: {c.diagnosis}</p>
                    <p className="text-xs text-slate-600">Symptoms: {c.symptoms}</p>
                    {c.treatmentPlan && <p className="text-xs text-slate-600">Treatment Plan: {c.treatmentPlan}</p>}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'Prescriptions' && (
            <div className="space-y-4">
              {(patient.prescriptions || []).length === 0 ? (
                <p className="text-xs text-slate-500">No prescriptions issued.</p>
              ) : (
                patient.prescriptions.map((rx: any) => (
                  <div key={rx._id} className="border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-mono font-semibold text-[#0D9488]">{rx.prescriptionId}</p>
                      <p className="text-sm font-semibold text-slate-900">{rx.diagnosis}</p>
                      <p className="text-xs text-slate-500">
                        Prescribed by {rx.doctorName} · {format(new Date(rx.prescriptionDate), 'dd MMM yyyy')}
                      </p>
                      <ul className="mt-2 space-y-1 text-xs text-slate-700">
                        {(rx.medicines || []).map((m: any, idx: number) => (
                          <li key={idx}>
                            <strong>{m.medicineName}</strong> — {m.dosage} · {m.frequency} · {m.duration}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        generatePrescriptionPDF(
                          { ...rx, patientName: patient.fullName, patientCode: patient.patientId },
                          hospital
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] border border-blue-200 rounded-lg hover:bg-blue-50 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'Laboratory Reports' && (
            <div className="space-y-4">
              {(patient.labReports || []).length === 0 ? (
                <p className="text-xs text-slate-500">No laboratory reports available.</p>
              ) : (
                patient.labReports.map((rep: any) => (
                  <div key={rep._id} className="border border-slate-200 rounded-lg p-4 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-mono font-semibold text-[#2563EB]">{rep.reportId}</p>
                      <p className="text-sm font-semibold text-slate-900">{rep.testName}</p>
                      <p className="text-xs text-slate-700">{rep.result}</p>
                      {rep.interpretation && <p className="text-xs text-slate-500">{rep.interpretation}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        generateLabReportPDF(
                          {
                            testId: rep.testId,
                            testName: rep.testName,
                            testCategory: rep.testCategory,
                            patientName: patient.fullName,
                            patientCode: patient.patientId,
                          },
                          rep,
                          hospital
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] border border-blue-200 rounded-lg hover:bg-blue-50 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF Report
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'Admissions' && (
            <div className="space-y-4">
              {(patient.admissions || []).length === 0 ? (
                <p className="text-xs text-slate-500">No inpatient admissions recorded.</p>
              ) : (
                patient.admissions.map((adm: any) => (
                  <div key={adm._id} className="border border-slate-200 rounded-lg p-4 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono font-semibold text-[#2563EB]">{adm.admissionId}</span>
                        <StatusLabel status={adm.admissionStatus} />
                      </div>
                      <p className="text-sm font-semibold text-slate-900">{adm.diagnosis}</p>
                      <p className="text-xs text-slate-500">
                        {adm.wardName} · Bed {adm.bedNumber} · {adm.doctorName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        generateDischargeSummaryPDF(
                          { ...adm, patientName: patient.fullName, patientCode: patient.patientId },
                          hospital
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Summary PDF
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'Billing' && (
            <div className="space-y-3">
              {(patient.invoices || []).length === 0 ? (
                <p className="text-xs text-slate-500">No billing history found.</p>
              ) : (
                patient.invoices.map((inv: any) => (
                  <div key={inv._id} className="border border-slate-200 rounded-lg p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-mono font-semibold text-[#2563EB]">{inv.invoiceId}</p>
                      <p className="text-sm font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                        Total {formatINR(inv.totalAmount)} · Paid {formatINR(inv.paidAmount)} · Balance {formatINR(inv.balanceAmount)}
                      </p>
                      <p className="text-xs text-slate-500">{format(new Date(inv.invoiceDate), 'dd MMM yyyy')}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusLabel status={inv.paymentStatus} />
                      <button
                        type="button"
                        onClick={() =>
                          generateInvoicePDF(
                            { ...inv, patientName: patient.fullName, patientCode: patient.patientId, patientPhone: patient.phone },
                            hospital
                          )
                        }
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
        </div>
      </div>
    </div>
  );
}
