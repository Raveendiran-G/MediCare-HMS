import mongoose, { Schema } from 'mongoose';

const ConsultationSchema = new Schema(
  {
    consultationId: { type: String, required: true, unique: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
    appointmentId: { type: Schema.Types.ObjectId, ref: 'Appointment', default: null },
    symptoms: { type: String, required: true },
    complaints: { type: String, default: '' },
    diagnosis: { type: String, required: true },
    clinicalNotes: { type: String, default: '' },
    treatmentPlan: { type: String, default: '' },
    vitals: {
      bloodPressure: { type: String, default: '' },
      pulse: { type: String, default: '' },
      temperature: { type: String, default: '' },
      spo2: { type: String, default: '' },
      weight: { type: String, default: '' },
    },
    followUpDate: { type: String, default: '' },
    consultationDate: { type: Date, default: Date.now, index: true },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'consultations' }
);

export const ConsultationModel = mongoose.models.Consultation || mongoose.model('Consultation', ConsultationSchema);
