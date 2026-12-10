import mongoose, { Schema } from 'mongoose';

const HospitalSettingSchema = new Schema(
  {
    hospitalId: { type: String, required: true, unique: true, default: 'HOSP-001' },
    hospitalName: { type: String, default: 'MediCare Multi-Specialty Hospital' },
    tagline: { type: String, default: 'Precision Clinical Care & Hospital Administration' },
    address: { type: String, default: '42 Healthcare Avenue, Bengaluru, Karnataka 560001' },
    phone: { type: String, default: '+91 80 4120 8800' },
    email: { type: String, default: 'admin@medicare-hms.org' },
    logoUrl: { type: String, default: '' },
    taxRate: { type: Number, default: 5, min: 0, max: 50 },
    taxLabel: { type: String, default: 'GST' },
    currencySymbol: { type: String, default: '₹' },
    registrationPrefix: { type: String, default: 'PAT' },
    setupCompleted: { type: Boolean, default: false },
    paymentGatewayConfigured: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'hospital_settings' }
);

export const HospitalSettingModel =
  mongoose.models.HospitalSetting || mongoose.model('HospitalSetting', HospitalSettingSchema);
