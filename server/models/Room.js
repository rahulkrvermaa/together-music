import mongoose from 'mongoose';

const playbackSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['playing', 'paused'], default: 'paused' },
    trackId: { type: String, default: null },
    position: { type: Number, default: 0 },
    startedAt: { type: Number, default: 0 },
    revision: { type: Number, default: 1 },
  },
  { _id: false }
);

const roomSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    hostId: { type: String, required: true, index: true },
    coHostIds: { type: [String], default: [] },
    isPrivate: { type: Boolean, default: false },
    autoDj: { type: Boolean, default: false },
    vibe: { type: String, default: 'Hindi Bollywood' },
    currentTrackId: { type: String, default: null },
    playback: { type: playbackSchema, default: () => ({}) },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const RoomModel = mongoose.model('Room', roomSchema);
