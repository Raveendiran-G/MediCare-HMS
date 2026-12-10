import mongoose, { Schema } from 'mongoose';

const RoomSchema = new Schema(
  {
    roomNumber: { type: String, required: true, trim: true, unique: true },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward', required: true, index: true },
    roomType: { type: String, required: true },
    capacity: { type: Number, required: true, min: 1 },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
    status: { type: String, enum: ['Active', 'Maintenance', 'Inactive'], default: 'Active' },
  },
  { timestamps: true, collection: 'rooms' }
);

export const RoomModel = mongoose.models.Room || mongoose.model('Room', RoomSchema);
