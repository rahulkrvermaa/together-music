import mongoose from 'mongoose';

const trackSchema = new mongoose.Schema(
  {
    provider: { type: String, required: true, index: true },
    providerTrackId: { type: String, required: true },
    title: { type: String, required: true },
    artist: { type: String, required: true },
    album: { type: String, default: '' },
    artworkUrl: { type: String, default: '' },
    duration: { type: Number, default: 0 },
    language: { type: String, default: 'Hindi', index: true },
    genre: { type: String, default: 'Bollywood', index: true },
    license: { type: String, default: 'Demo License' },
    playbackAllowed: { type: Boolean, default: true },
    externalUrl: { type: String, default: '' },
    isExperimental: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

trackSchema.index({ provider: 1, providerTrackId: 1 }, { unique: true });

export const TrackModel = mongoose.model('Track', trackSchema);
