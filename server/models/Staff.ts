import mongoose, { Schema } from 'mongoose';

export const STAFF_CATEGORIES = [
  'Doctors',
  'Nurses',
  'Receptionists',
  'Pharmacists',
  'Laboratory Technicians',
  'Accountants',
  'Administrative Staff',
  'Other Employees',
] as const;

const StaffSchema = new Schema(
  {
    employeeId: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    fullName: { type: String, required: true, trim: true },
    profileImage: { type: String, default: '' },
    category: { type: String, enum: STAFF_CATEGORIES, required: true },
    designation: { type: String, required: true, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    joiningDate: { type: Date, default: Date.now },
    salary: { type: Number, required: true, min: 0 },
    shift: { type: String, enum: ['Morning', 'Evening', 'Night', 'Rotational'], default: 'Morning' },
    isAvailable: { type: Boolean, default: true },
    employmentStatus: {
      type: String,
      enum: ['Active', 'On Leave', 'Resigned', 'Suspended'],
      default: 'Active',
      index: true,
    },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'staff' }
);

export const StaffModel = mongoose.models.Staff || mongoose.model('Staff', StaffSchema);
