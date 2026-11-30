import mongoose from 'mongoose';

const queueItemSchema = new mongoose.Schema(
  {
    itemId: { type: String, required: true, unique: true },
    roomId: { type: String, required: true, index: true },
    trackId: { type: String, required: true },
    track: { type: mongoose.Schema.Types.Mixed, required: true },
    addedBy: { type: String, required: true },
    addedByName: { type: String, required: true },
    position: { type: Number, required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

queueItemSchema.index({ roomId: 1, position: 1 });

export const QueueItemModel = mongoose.model('QueueItem', queueItemSchema);
