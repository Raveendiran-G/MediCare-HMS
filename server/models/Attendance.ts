import mongoose, { Schema } from 'mongoose';

const AttendanceSchema = new Schema(
  {
    employeeId: { type: Schema.Types.ObjectId, ref: 'Staff', required: true, index: true },
    attendanceDate: { type: String, required: true, index: true }, // YYYY-MM-DD
    checkIn: { type: String, default: '' },
    checkOut: { type: String, default: '' },
    attendanceStatus: {
      type: String,
      enum: ['Present', 'Absent', 'Half Day', 'On Leave', 'Late'],
      default: 'Present',
    },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'attendance' }
);

AttendanceSchema.index({ employeeId: 1, attendanceDate: 1 }, { unique: true });

export const AttendanceModel = mongoose.models.Attendance || mongoose.model('Attendance', AttendanceSchema);
