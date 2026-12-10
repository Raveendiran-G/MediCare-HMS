import mongoose, { Schema } from 'mongoose';

const DoctorSchema = new Schema(
  {
    doctorId: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    fullName: { type: String, required: true, trim: true },
    gender: { type: String, enum: ['Male', 'Female', 'Other'], default: 'Male' },
    profileImage: { type: String, default: '' },
    specialization: { type: String, required: true, trim: true },
    qualification: { type: String, required: true, trim: true },
    experience: { type: Number, default: 0, min: 0 },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    consultationFee: { type: Number, required: true, min: 0 },
    availability: {
      days: [{ type: String }],
      startTime: { type: String, default: '09:00' },
      endTime: { type: String, default: '17:00' },
      slotDurationMinutes: { type: Number, default: 30 },
    },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
    status: { type: String, enum: ['Active', 'On Leave', 'Inactive'], default: 'Active', index: true },
  },
  { timestamps: true, collection: 'doctors' }
);

export const DoctorModel = mongoose.models.Doctor || mongoose.model('Doctor', DoctorSchema);
