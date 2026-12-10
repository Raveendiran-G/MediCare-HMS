import mongoose, { Schema } from 'mongoose';

const NotificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    targetRoles: [{ type: String }],
    title: { type: String, required: true },
    message: { type: String, required: true },
    notificationType: {
      type: String,
      enum: [
        'New Appointment',
        'Appointment Confirmation',
        'Appointment Reminder',
        'Appointment Cancellation',
        'Patient Admission',
        'Patient Discharge',
        'Payment Reminder',
        'Payment Received',
        'Low Medicine Stock',
        'Medicine Expiry',
        'Laboratory Report Completed',
        'System',
      ],
      default: 'System',
    },
    isRead: { type: Boolean, default: false, index: true },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'notifications' }
);

export const NotificationModel =
  mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
