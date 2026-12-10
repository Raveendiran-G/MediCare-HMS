import mongoose, { Schema } from 'mongoose';

export const USER_ROLES = [
  'Super Admin',
  'Hospital Admin',
  'Doctor',
  'Receptionist',
  'Nurse',
  'Pharmacist',
  'Laboratory Technician',
  'Accountant',
  'Patient',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: USER_ROLES, required: true, default: 'Patient' },
    phone: { type: String, trim: true, default: '' },
    profileImage: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
    resetTokenHash: { type: String, default: null },
    resetTokenExpiry: { type: Date, default: null },
  },
  { timestamps: true, collection: 'users' }
);

UserSchema.index({ role: 1, isActive: 1 });

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
