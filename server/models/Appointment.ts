import mongoose, { Schema } from 'mongoose';

export const APPOINTMENT_STATUSES = [
  'Pending',
  'Confirmed',
  'Checked In',
  'In Consultation',
  'Completed',
  'Cancelled',
  'No Show',
] as const;

const AppointmentSchema = new Schema(
  {
    appointmentId: { type: String, required: true, unique: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    appointmentDate: { type: String, required: true, index: true }, // YYYY-MM-DD
    startTime: { type: String, required: true }, // HH:mm
    endTime: { type: String, required: true }, // HH:mm
    reason: { type: String, default: '' },
    isEmergency: { type: Boolean, default: false },
    status: { type: String, enum: APPOINTMENT_STATUSES, default: 'Pending', index: true },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'appointments' }
);

AppointmentSchema.index({ doctorId: 1, appointmentDate: 1, startTime: 1 });

export const AppointmentModel = mongoose.models.Appointment || mongoose.model('Appointment', AppointmentSchema);
