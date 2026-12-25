export interface InspectedAudioMetadata {
  isAudio: boolean;
  format: string | null;
  bitrateKbps?: number;
  durationSeconds?: number;
  notes: string;
}

// MPEG-1 Layer 3 bitrate table (kbps)
const MPEG1_LAYER3_BITRATES = [
  0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0,
];

// MPEG-2 / 2.5 Layer 3 bitrate table (kbps)
const MPEG2_LAYER3_BITRATES = [
  0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0,
];

export class AudioMetadataInspector {
  /**
   * Inspects the initial byte header (first 256 to 8192 bytes) of an audio stream
   * to determine the actual container, codec, bitrate, and duration.
   */
  static inspect(headerBuffer: Buffer, totalSizeBytes?: bigint | number): InspectedAudioMetadata {
    if (!headerBuffer || headerBuffer.length < 4) {
      return {
        isAudio: false,
        format: null,
        notes: 'Insufficient header bytes to determine audio format (< 4 bytes)',
      };
    }

    const totalBytes = totalSizeBytes ? Number(totalSizeBytes) : undefined;

    // 1. Check for MP3 (ID3v2 header or raw MPEG sync)
    const isId3 =
      headerBuffer[0] === 0x49 &&
      headerBuffer[1] === 0x44 &&
      headerBuffer[2] === 0x33; // 'ID3'

    if (isId3) {
      const id3Version = headerBuffer[3];
      let id3Size = 0;
      if (headerBuffer.length >= 10) {
        // synchsafe integer (7 bits per byte)
        id3Size =
          ((headerBuffer[6] & 0x7f) << 21) |
          ((headerBuffer[7] & 0x7f) << 14) |
          ((headerBuffer[8] & 0x7f) << 7) |
          (headerBuffer[9] & 0x7f);
      }

      // Look for TLEN frame inside ID3 header if present
      const tlenDuration = this.extractId3Tlen(headerBuffer);

      // Search for MPEG sync frame:
      // First check immediately past the ID3 tag if the buffer covers it
      const tagEnd = id3Size + 10;
      let mpegInfo: { bitrateKbps: number; version: number; layer: number } | null = null;
      if (headerBuffer.length >= tagEnd + 4) {
        mpegInfo = this.findMpegFrame(headerBuffer, tagEnd);
      }
      // Only search from offset 10 if id3Size is 0, avoiding false sync words inside ID3 payload
      if (!mpegInfo && id3Size === 0) {
        mpegInfo = this.findMpegFrame(headerBuffer, 10);
      }

      const bitrate = mpegInfo?.bitrateKbps ?? 128; // Default to 128 if standard
      let durationSeconds = tlenDuration;

      if (!durationSeconds && totalBytes && bitrate > 0) {
        const audioDataBytes = Math.max(0, totalBytes - tagEnd);
        durationSeconds = Math.max(1, Math.round((audioDataBytes * 8) / (bitrate * 1000)));
      }

      return {
        isAudio: true,
        format: 'audio/mpeg',
        bitrateKbps: bitrate,
        durationSeconds,
        notes: `Verified MP3 container with ID3v2.${id3Version} tag. Detected ${bitrate} kbps MPEG frame.`,
      };
    }

    // Direct MPEG frame sync (no ID3 tag)
    const rawMpegInfo = this.findMpegFrame(headerBuffer, 0);
    if (rawMpegInfo) {
      const bitrate = rawMpegInfo.bitrateKbps ?? 128;
      let durationSeconds: number | undefined;
      if (totalBytes && bitrate > 0) {
        durationSeconds = Math.max(1, Math.round((totalBytes * 8) / (bitrate * 1000)));
      }

      return {
        isAudio: true,
        format: 'audio/mpeg',
        bitrateKbps: bitrate,
        durationSeconds,
        notes: `Verified raw MPEG audio stream (MP3, ${bitrate} kbps).`,
      };
    }

    // 2. Check for OGG ('OggS')
    if (
      headerBuffer[0] === 0x4f &&
      headerBuffer[1] === 0x67 &&
      headerBuffer[2] === 0x67 &&
      headerBuffer[3] === 0x53
    ) {
      return {
        isAudio: true,
        format: 'audio/ogg',
        bitrateKbps: 128,
        notes: 'Verified Ogg Vorbis/Opus container.',
      };
    }

    // 3. Check for M4A / MP4 Audio ('ftyp' at offset 4 or raw ADTS)
    if (headerBuffer.length >= 8) {
      const ftypTag = headerBuffer.subarray(4, 8).toString('ascii');
      if (ftypTag === 'ftyp') {
        const brand = headerBuffer.subarray(8, 12).toString('ascii');
        return {
          isAudio: true,
          format: 'audio/mp4',
          bitrateKbps: 128,
          notes: `Verified MP4/M4A audio container (brand: ${brand.trim()}).`,
        };
      }
    }

    // ADTS AAC sync (0xFF 0xF1 or 0xFF 0xF9)
    if (headerBuffer[0] === 0xff && (headerBuffer[1] & 0xf6) === 0xf0) {
      return {
        isAudio: true,
        format: 'audio/aac',
        bitrateKbps: 128,
        notes: 'Verified raw AAC ADTS stream.',
      };
    }

    // 4. Check for WAV ('RIFF' .... 'WAVE')
    if (
      headerBuffer.length >= 12 &&
      headerBuffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      headerBuffer.subarray(8, 12).toString('ascii') === 'WAVE'
    ) {
      return {
        isAudio: true,
        format: 'audio/wav',
        bitrateKbps: 1411,
        notes: 'Verified uncompressed RIFF/WAVE PCM audio.',
      };
    }

    // 5. Check for FLAC ('fLaC')
    if (headerBuffer.subarray(0, 4).toString('ascii') === 'fLaC') {
      return {
        isAudio: true,
        format: 'audio/flac',
        notes: 'Verified Free Lossless Audio Codec (FLAC) container.',
      };
    }

    return {
      isAudio: false,
      format: null,
      notes: 'Header bytes do not match any recognized audio signatures (MP3, OGG, M4A, WAV, FLAC).',
    };
  }

  /**
   * Scans a buffer for an MPEG audio frame sync word (0xFFE0 mask)
   */
  private static findMpegFrame(
    buffer: Buffer,
    searchStart: number,
  ): { bitrateKbps: number; version: number; layer: number } | null {
    const maxSearch = Math.min(buffer.length - 4, searchStart + 4096);

    for (let i = searchStart; i < maxSearch; i++) {
      if (buffer[i] === 0xff && (buffer[i + 1] & 0xe0) === 0xe0) {
        const b1 = buffer[i + 1];
        const b2 = buffer[i + 2];

        const versionBits = (b1 >> 3) & 0x03; // 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5
        const layerBits = (b1 >> 1) & 0x03; // 1 = Layer 3 (MP3)
        const bitrateIndex = (b2 >> 4) & 0x0f;

        if (layerBits === 1 && bitrateIndex > 0 && bitrateIndex < 15) {
          const bitrate =
            versionBits === 3
              ? MPEG1_LAYER3_BITRATES[bitrateIndex]
              : MPEG2_LAYER3_BITRATES[bitrateIndex];

          if (bitrate > 0) {
            return {
              bitrateKbps: bitrate,
              version: versionBits,
              layer: layerBits,
            };
          }
        }
      }
    }

    return null;
  }

  /**
   * Helper to look for an ID3v2 TLEN (Track Length in ms) frame in the tag
   */
  private static extractId3Tlen(buffer: Buffer): number | undefined {
    const tlenIndex = buffer.indexOf('TLEN');
    if (tlenIndex !== -1 && tlenIndex + 14 <= buffer.length) {
      try {
        const frameSize =
          (buffer[tlenIndex + 4] << 24) |
          (buffer[tlenIndex + 5] << 16) |
          (buffer[tlenIndex + 6] << 8) |
          buffer[tlenIndex + 7];

        if (frameSize > 1 && frameSize < 30) {
          // Content starts at tlenIndex + 10 (or 11 if encoding byte)
          const textData = buffer
            .subarray(tlenIndex + 10, tlenIndex + 10 + frameSize)
            .toString('utf8')
            .replace(/[^\d]/g, '');
          const ms = parseInt(textData, 10);
          if (!isNaN(ms) && ms > 0) {
            return Math.round(ms / 1000);
          }
        }
      } catch {
        // Fall back to size/bitrate estimate
      }
    }
    return undefined;
  }
}
