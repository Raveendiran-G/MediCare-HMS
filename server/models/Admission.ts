import mongoose, { Schema } from 'mongoose';

const AdmissionSchema = new Schema(
  {
    admissionId: { type: String, required: true, unique: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    bedId: { type: Schema.Types.ObjectId, ref: 'Bed', required: true, index: true },
    admissionDate: { type: Date, default: Date.now, index: true },
    diagnosis: { type: String, required: true },
    treatmentNotes: { type: String, default: '' },
    isEmergency: { type: Boolean, default: false },
    nursingNotes: [
      {
        note: String,
        recordedBy: String,
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    vitalsLogs: [
      {
        bloodPressure: String,
        pulse: String,
        temperature: String,
        spo2: String,
        respiratoryRate: String,
        recordedBy: String,
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    admissionStatus: {
      type: String,
      enum: ['Admitted', 'Transferred', 'Discharged'],
      default: 'Admitted',
      index: true,
    },
    dischargeDate: { type: Date, default: null },
    dischargeSummary: { type: String, default: '' },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'admissions' }
);

export const AdmissionModel = mongoose.models.Admission || mongoose.model('Admission', AdmissionSchema);
