import mongoose, { Schema } from 'mongoose';

const DepartmentSchema = new Schema(
  {
    departmentName: { type: String, required: true, trim: true, unique: true },
    description: { type: String, default: '' },
    departmentCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    assignedDoctors: [{ type: Schema.Types.ObjectId, ref: 'Doctor' }],
    hospitalId: { type: String, default: 'HOSP-001', index: true },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true, collection: 'departments' }
);

export const DepartmentModel = mongoose.models.Department || mongoose.model('Department', DepartmentSchema);
