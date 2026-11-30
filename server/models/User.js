import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    username: { type: String, required: true, trim: true, maxlength: 40 },
    avatar: { type: String, default: '' },
    sessionTokenHash: { type: String, required: true },
    favourites: { type: [mongoose.Schema.Types.Mixed], default: [] },
    playlists: { type: [mongoose.Schema.Types.Mixed], default: [] },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const UserModel = mongoose.model('User', userSchema);
