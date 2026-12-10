import mongoose, { Schema } from 'mongoose';

const PrescriptionItemSchema = new Schema(
  {
    medicineName: { type: String, required: true },
    dosage: { type: String, required: true },
    frequency: { type: String, required: true },
    duration: { type: String, required: true },
    instructions: { type: String, default: '' },
  },
  { _id: false }
);

const PrescriptionSchema = new Schema(
  {
    prescriptionId: { type: String, required: true, unique: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
    consultationId: { type: Schema.Types.ObjectId, ref: 'Consultation', default: null },
    diagnosis: { type: String, required: true },
    medicines: [PrescriptionItemSchema],
    dosage: { type: String, default: '' },
    frequency: { type: String, default: '' },
    duration: { type: String, default: '' },
    instructions: { type: String, default: '' },
    followUpDate: { type: String, default: '' },
    dispensed: { type: Boolean, default: false },
    prescriptionDate: { type: Date, default: Date.now, index: true },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'prescriptions' }
);

export const PrescriptionModel = mongoose.models.Prescription || mongoose.model('Prescription', PrescriptionSchema);
