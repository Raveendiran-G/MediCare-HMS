import mongoose, { Schema } from 'mongoose';

const PatientSchema = new Schema(
  {
    patientId: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    fullName: { type: String, required: true, trim: true, maxlength: 140 },
    dateOfBirth: { type: Date, required: true },
    gender: { type: String, enum: ['Male', 'Female', 'Other'], required: true },
    bloodGroup: {
      type: String,
      enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'],
      default: 'Unknown',
    },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    emergencyContact: {
      name: { type: String, default: '' },
      relationship: { type: String, default: '' },
      phone: { type: String, default: '' },
    },
    allergies: [{ type: String, trim: true }],
    medicalConditions: [{ type: String, trim: true }],
    profileImage: { type: String, default: '' },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
    registrationDate: { type: Date, default: Date.now, index: true },
    isArchived: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'patients' }
);

PatientSchema.index({ fullName: 'text', patientId: 'text', phone: 'text', email: 'text' });

export const PatientModel = mongoose.models.Patient || mongoose.model('Patient', PatientSchema);
