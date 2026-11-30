import mongoose from 'mongoose';

const listenerSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, index: true },
    userId: { type: String, required: true },
    displayName: { type: String, required: true, trim: true, maxlength: 40 },
    avatar: { type: String, default: '' },
    isConnected: { type: Boolean, default: true },
    joinedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

listenerSchema.index({ roomId: 1, userId: 1 }, { unique: true });

export const ListenerModel = mongoose.model('Listener', listenerSchema);
