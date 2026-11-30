/**
 * Abstract base class for music providers.
 * All providers (YouTubeProvider, AudiusProvider, etc.) must implement this interface.
 */
export class MusicProvider {
  constructor(name) {
    this.name = name;
  }

  getStatus() {
    return { provider: this.name, available: false, reason: 'Not implemented' };
  }

  async searchTracks(_query, _filters = {}) {
    throw new Error(`${this.name}: searchTracks() not implemented`);
  }

  async getTrackDetails(_trackId) {
    throw new Error(`${this.name}: getTrackDetails() not implemented`);
  }

  async getStream(_trackId) {
    throw new Error(`${this.name}: getStream() not implemented`);
  }

  async getAlbums(_query) {
    throw new Error(`${this.name}: getAlbums() not implemented`);
  }

  async getArtists(_query) {
    throw new Error(`${this.name}: getArtists() not implemented`);
  }
}
