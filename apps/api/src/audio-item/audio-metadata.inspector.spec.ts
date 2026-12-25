import { AudioMetadataInspector } from './audio-metadata.inspector';

describe('AudioMetadataInspector', () => {
  it('should reject non-audio buffers (e.g. HTML or plain text)', () => {
    const htmlBuffer = Buffer.from('<!DOCTYPE html><html><body>Not audio</body></html>');
    const result = AudioMetadataInspector.inspect(htmlBuffer);

    expect(result.isAudio).toBe(false);
    expect(result.format).toBeNull();
  });

  it('should reject buffers with less than 4 bytes', () => {
    const tinyBuffer = Buffer.from([0x01, 0x02]);
    const result = AudioMetadataInspector.inspect(tinyBuffer);

    expect(result.isAudio).toBe(false);
    expect(result.format).toBeNull();
  });

  it('should detect an MP3 with an ID3v2.3 tag and MPEG sync frame', () => {
    // 10-byte ID3v2.3 header: ID3, version 3, flags 0, size 0
    const id3Header = Buffer.from([
      0x49, 0x44, 0x33, // 'ID3'
      0x03, 0x00,       // v2.3
      0x00,             // flags
      0x00, 0x00, 0x00, 0x00, // tag size: 0
    ]);

    // MPEG-1 Layer 3 frame header:
    // Sync: 0xFF, 0xFB (MPEG-1 Layer 3, no CRC)
    // Bitrate index 9 = 128 kbps (0x90)
    const mpegFrame = Buffer.from([
      0xff, 0xfb, 0x90, 0x64,
    ]);

    const buffer = Buffer.concat([id3Header, mpegFrame, Buffer.alloc(100)]);
    // Total size 320000 bytes (at 128 kbps = 16000 bytes/sec -> ~20 seconds)
    const result = AudioMetadataInspector.inspect(buffer, 320000);

    expect(result.isAudio).toBe(true);
    expect(result.format).toBe('audio/mpeg');
    expect(result.bitrateKbps).toBe(128);
    expect(result.durationSeconds).toBe(20);
    expect(result.notes).toContain('ID3v2.3');
  });

  it('should accurately calculate duration for an MP3 with a large ID3v2 tag (regression test for Al-Fatihah mismatch)', () => {
    // 10,481 bytes ID3 tag size encoded as synchsafe integer (0x00, 0x00, 0x51, 0x71 = 10481)
    const id3Header = Buffer.from([
      0x49, 0x44, 0x33, // 'ID3'
      0x03, 0x00,       // v2.3
      0x00,             // flags
      0x00, 0x00, 0x51, 0x71, // synchsafe size: 10481 bytes
    ]);
    const id3Body = Buffer.alloc(10481, 0);

    // MPEG-1 Layer 3 frame header at offset 10491:
    // Sync: 0xFF, 0xFB (MPEG-1 Layer 3, no CRC)
    // Bitrate index 9 = 128 kbps (0x92)
    const mpegFrame = Buffer.from([0xff, 0xfb, 0x92, 0x40]);
    const sampleBuffer = Buffer.concat([id3Header, id3Body, mpegFrame, Buffer.alloc(100)]);

    // Total file size: 919,680 bytes (Al-Fatihah actual size)
    // Expected audio bytes: 919680 - (10481 + 10) = 909189 bytes
    // At 128 kbps: 909189 * 8 / 128000 = 56.824s -> rounds to 57 seconds!
    const result = AudioMetadataInspector.inspect(sampleBuffer, 919680);

    expect(result.isAudio).toBe(true);
    expect(result.format).toBe('audio/mpeg');
    expect(result.bitrateKbps).toBe(128);
    expect(result.durationSeconds).toBe(57);
    expect(result.notes).toContain('ID3v2.3');
    expect(result.notes).toContain('128 kbps');
  });

  it('should detect raw MPEG frame without ID3 tag', () => {
    // MPEG-1 Layer 3: 0xFF 0xFB, bitrate index 0x90 (128 kbps)
    const mpegFrame = Buffer.from([0xff, 0xfb, 0x90, 0x44]);
    const buffer = Buffer.concat([mpegFrame, Buffer.alloc(100)]);

    const result = AudioMetadataInspector.inspect(buffer, 160000);
    expect(result.isAudio).toBe(true);
    expect(result.format).toBe('audio/mpeg');
    expect(result.bitrateKbps).toBe(128);
    expect(result.durationSeconds).toBe(10);
  });

  it('should detect Ogg Vorbis/Opus container', () => {
    const oggHeader = Buffer.from([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02]); // 'OggS'
    const result = AudioMetadataInspector.inspect(oggHeader);

    expect(result.isAudio).toBe(true);
    expect(result.format).toBe('audio/ogg');
  });

  it('should detect M4A / MP4 Audio container', () => {
    // ftyp at offset 4
    const m4aHeader = Buffer.concat([
      Buffer.from([0x00, 0x00, 0x00, 0x20]), // size
      Buffer.from('ftypM4A '),
      Buffer.alloc(20),
    ]);
    const result = AudioMetadataInspector.inspect(m4aHeader);

    expect(result.isAudio).toBe(true);
    expect(result.format).toBe('audio/mp4');
  });

  it('should detect RIFF/WAVE audio', () => {
    const wavHeader = Buffer.concat([
      Buffer.from('RIFF'),
      Buffer.from([0x24, 0x08, 0x00, 0x00]), // size
      Buffer.from('WAVE'),
      Buffer.alloc(20),
    ]);
    const result = AudioMetadataInspector.inspect(wavHeader);

    expect(result.isAudio).toBe(true);
    expect(result.format).toBe('audio/wav');
    expect(result.bitrateKbps).toBe(1411);
  });

  it('should detect FLAC container', () => {
    const flacHeader = Buffer.concat([
      Buffer.from('fLaC'),
      Buffer.alloc(20),
    ]);
    const result = AudioMetadataInspector.inspect(flacHeader);

    expect(result.isAudio).toBe(true);
    expect(result.format).toBe('audio/flac');
  });
});
