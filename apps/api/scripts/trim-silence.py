#!/usr/bin/env python3
"""
Muslim Cave - Intelligent Silence Trimmer for Vocal Audio
Automatically detects and trims excessive silence (such as stripped musical intros,
solos, interludes, or outros) while strictly preserving natural speech pauses,
intentional recitation breaks, breathing room (350ms default), and speech quality.
"""

import sys
import os
import argparse
import json
import time
import subprocess
import numpy as np
import soundfile as sf


def analyze_and_trim_silence(
    input_path: str,
    output_path: str,
    min_gap_seconds: float = 1.8,
    target_pause_seconds: float = 0.350,
    noise_threshold_db: float = -42.0,
    padding_start_seconds: float = 0.120,
    padding_end_seconds: float = 0.180,
    fade_duration_seconds: float = 0.015,
    bitrate: str = "256k"
) -> dict:
    if not os.path.isfile(input_path):
        return {
            "success": False,
            "error": f"Input file not found: {input_path}"
        }

    # 1. Load audio file
    try:
        audio, sr = sf.read(input_path)
    except Exception as e:
        return {
            "success": False,
            "error": f"Failed to read audio file: {str(e)}"
        }

    original_duration = len(audio) / sr
    is_stereo = audio.ndim > 1
    mono = np.mean(audio, axis=1) if is_stereo else audio

    # Guard against empty or entirely zero audio
    max_peak = float(np.max(np.abs(mono)))
    if max_peak < 1e-5:
        return {
            "success": True,
            "was_trimmed": False,
            "reason": "Audio is completely silent",
            "original_duration": round(original_duration, 3),
            "trimmed_duration": round(original_duration, 3),
            "trimmed_silence_seconds": 0.0,
            "gaps_trimmed_count": 0,
            "output_path": input_path
        }

    peak_db = float(20 * np.log10(max_peak + 1e-9))
    # Adaptive threshold: if the entire track is quiet, scale down relative to peak
    effective_threshold = min(noise_threshold_db, peak_db - 28.0)

    # 2. Windowed RMS energy analysis
    frame_len = int(sr * 0.025)  # 25 ms window
    hop_len = int(sr * 0.010)    # 10 ms step
    num_frames = (len(mono) - frame_len) // hop_len + 1

    if num_frames < 2:
        return {
            "success": True,
            "was_trimmed": False,
            "reason": "Audio too short to analyze",
            "original_duration": round(original_duration, 3),
            "trimmed_duration": round(original_duration, 3),
            "trimmed_silence_seconds": 0.0,
            "gaps_trimmed_count": 0,
            "output_path": input_path
        }

    shape = (num_frames, frame_len)
    strides = (mono.strides[0] * hop_len, mono.strides[0])
    frames = np.lib.stride_tricks.as_strided(mono, shape=shape, strides=strides)
    rms = np.sqrt(np.mean(frames ** 2, axis=1))
    db = 20 * np.log10(rms + 1e-9)

    active_frames = db >= effective_threshold

    # 3. Morphological closing to bridge micro-pauses (e.g. 250ms unvoiced stop consonants & syllables)
    bridge_frames = int(0.250 / (hop_len / sr))
    closed = np.copy(active_frames)
    last_act = -1
    for i in range(len(closed)):
        if closed[i]:
            if last_act != -1 and (i - last_act) <= bridge_frames:
                closed[last_act:i] = True
            last_act = i

    # 4. Find continuous speech regions
    diff = np.diff(np.pad(closed.astype(int), (1, 1), 'constant'))
    starts = np.where(diff == 1)[0]
    ends = np.where(diff == -1)[0]

    min_speech_samples = int(0.080 * sr)  # Ignore audio spikes < 80ms
    raw_segments = []
    for s, e in zip(starts, ends):
        st_sample = s * hop_len
        en_sample = min(len(mono), e * hop_len + frame_len)
        if (en_sample - st_sample) >= min_speech_samples:
            raw_segments.append((st_sample, en_sample))

    if not raw_segments:
        return {
            "success": True,
            "was_trimmed": False,
            "reason": "No prominent vocal activity detected",
            "original_duration": round(original_duration, 3),
            "trimmed_duration": round(original_duration, 3),
            "trimmed_silence_seconds": 0.0,
            "gaps_trimmed_count": 0,
            "output_path": input_path
        }

    # 5. Bridge natural pauses (pauses < min_gap_seconds are 100% PRESERVED untouched)
    min_gap_samples = int(min_gap_seconds * sr)
    merged_segments = []
    cur_s, cur_e = raw_segments[0]
    for nxt_s, nxt_e in raw_segments[1:]:
        gap = nxt_s - cur_e
        if gap < min_gap_samples:
            # Natural speech pause (e.g. breath, normal pause): KEEP UNTOUCHED
            cur_e = nxt_e
        else:
            merged_segments.append((cur_s, cur_e))
            cur_s, cur_e = nxt_s, nxt_e
    merged_segments.append((cur_s, cur_e))

    # 6. Check if any excessive gaps exist
    pad_in_samples = int(padding_start_seconds * sr)
    pad_out_samples = int(padding_end_seconds * sr)
    target_pause_samples = int(target_pause_seconds * sr)

    leading_gap = merged_segments[0][0] / sr
    trailing_gap = (len(mono) - merged_segments[-1][1]) / sr

    excessive_interstitial_gaps = 0
    for i in range(len(merged_segments) - 1):
        g = (merged_segments[i+1][0] - merged_segments[i][1]) / sr
        if g >= min_gap_seconds:
            excessive_interstitial_gaps += 1

    has_excessive_leading = leading_gap > min_gap_seconds
    has_excessive_trailing = trailing_gap > min_gap_seconds

    if not has_excessive_leading and not has_excessive_trailing and excessive_interstitial_gaps == 0:
        # Audio is natural with no excessive gaps
        return {
            "success": True,
            "was_trimmed": False,
            "reason": "No gaps exceeded minimum silence threshold",
            "original_duration": round(original_duration, 3),
            "trimmed_duration": round(original_duration, 3),
            "trimmed_silence_seconds": 0.0,
            "gaps_trimmed_count": 0,
            "output_path": input_path
        }

    # 7. Splicing with natural breathing room & micro-fades
    fade_len = int(fade_duration_seconds * sr)
    fade_in = 0.5 * (1 - np.cos(np.pi * np.linspace(0, 1, fade_len)))
    fade_out = 0.5 * (1 + np.cos(np.pi * np.linspace(0, 1, fade_len)))

    chunks = []
    gaps_trimmed_count = 0

    target_pause_chunk = (
        np.zeros((target_pause_samples, audio.shape[1]), dtype=audio.dtype)
        if is_stereo
        else np.zeros(target_pause_samples, dtype=audio.dtype)
    )

    # Handle leading silence
    if has_excessive_leading:
        chunks.append(target_pause_chunk)
        gaps_trimmed_count += 1
    elif leading_gap > 0:
        chunks.append(audio[:merged_segments[0][0]])

    # Handle segments and interstitial gaps
    for i, (s, e) in enumerate(merged_segments):
        st = max(0, s - pad_in_samples)
        en = min(len(audio), e + pad_out_samples)
        seg = np.copy(audio[st:en])

        # Apply smooth micro-fade at splice boundaries
        if len(seg) > 2 * fade_len:
            if is_stereo:
                for ch in range(seg.shape[1]):
                    seg[:fade_len, ch] *= fade_in
                    seg[-fade_len:, ch] *= fade_out
            else:
                seg[:fade_len] *= fade_in
                seg[-fade_len:] *= fade_out

        chunks.append(seg)

        if i < len(merged_segments) - 1:
            chunks.append(target_pause_chunk)
            gaps_trimmed_count += 1

    # Handle trailing silence
    if has_excessive_trailing:
        chunks.append(target_pause_chunk)
        gaps_trimmed_count += 1
    elif trailing_gap > 0:
        chunks.append(audio[merged_segments[-1][1]:])

    final_audio = np.concatenate(chunks, axis=0)
    trimmed_duration = len(final_audio) / sr
    trimmed_silence = original_duration - trimmed_duration

    # 8. Export trimmed audio via temp wav + ffmpeg mp3
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    temp_wav = output_path + f".temp_{int(time.time()*1000)}.wav"
    try:
        sf.write(temp_wav, final_audio, sr, subtype='PCM_16')
        cmd = [
            "ffmpeg", "-y", "-i", temp_wav,
            "-codec:a", "libmp3lame",
            "-b:a", bitrate,
            "-ar", str(sr),
            output_path
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            return {
                "success": False,
                "error": f"FFmpeg encode failed: {res.stderr}"
            }
    finally:
        if os.path.exists(temp_wav):
            try:
                os.remove(temp_wav)
            except OSError:
                pass

    return {
        "success": True,
        "was_trimmed": True,
        "reason": f"Trimmed {gaps_trimmed_count} excessive silence gap(s)",
        "original_duration": round(original_duration, 3),
        "trimmed_duration": round(trimmed_duration, 3),
        "trimmed_silence_seconds": round(trimmed_silence, 3),
        "gaps_trimmed_count": gaps_trimmed_count,
        "output_path": output_path
    }


def main():
    parser = argparse.ArgumentParser(description="Intelligently trim excessive silence gaps from separated vocals")
    parser.add_argument("--input", required=True, help="Input audio file path")
    parser.add_argument("--output", required=True, help="Output trimmed audio file path")
    parser.add_argument("--min-gap", type=float, default=1.8, help="Minimum silence duration to qualify as excessive gap (default: 1.8s)")
    parser.add_argument("--target-pause", type=float, default=0.350, help="Target breathing pause duration (default: 0.35s = 350ms)")
    parser.add_argument("--noise-threshold", type=float, default=-42.0, help="Noise floor threshold in dBFS (default: -42dB)")
    parser.add_argument("--padding-start", type=float, default=0.120, help="Lead-in padding before speech (default: 0.12s = 120ms)")
    parser.add_argument("--padding-end", type=float, default=0.180, help="Lead-out padding after speech (default: 0.18s = 180ms)")
    parser.add_argument("--fade-duration", type=float, default=0.015, help="Micro-fade duration to eliminate clicks (default: 0.015s = 15ms)")
    parser.add_argument("--bitrate", default="256k", help="Output MP3 bitrate (default: 256k)")
    args = parser.parse_args()

    res = analyze_and_trim_silence(
        input_path=args.input,
        output_path=args.output,
        min_gap_seconds=args.min_gap,
        target_pause_seconds=args.target_pause,
        noise_threshold_db=args.noise_threshold,
        padding_start_seconds=args.padding_start,
        padding_end_seconds=args.padding_end,
        fade_duration_seconds=args.fade_duration,
        bitrate=args.bitrate
    )
    print(json.dumps(res))
    sys.exit(0 if res.get("success") else 1)


if __name__ == "__main__":
    main()
