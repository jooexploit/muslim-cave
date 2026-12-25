#!/usr/bin/env python3
"""
Muslim Cave - Audio Separation Subprocess Runner
Invoked by the NestJS background processing worker.
"""

import sys
import os
import argparse
import json
import time
import subprocess
import logging

try:
    from audio_separator.separator import Separator
except ImportError:
    print(json.dumps({
        "success": False,
        "error": "audio_separator package is not installed in the current Python environment"
    }))
    sys.exit(1)


def inspect_audio(file_path):
    """Inspects audio file using ffprobe and returns metadata."""
    cmd = [
        "ffprobe", "-v", "quiet", "-print_format", "json",
        "-show_format", "-show_streams", file_path
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        return None
    try:
        data = json.loads(res.stdout)
        audio_stream = next(
            (s for s in data.get("streams", []) if s.get("codec_type") == "audio"),
            None
        )
        return {
            "duration": float(data.get("format", {}).get("duration", 0)),
            "size": int(data.get("format", {}).get("size", 0)),
            "sample_rate": int(audio_stream.get("sample_rate", 0)) if audio_stream else 0,
            "channels": int(audio_stream.get("channels", 0)) if audio_stream else 0,
            "codec": audio_stream.get("codec_name") if audio_stream else "unknown"
        }
    except Exception:
        return None


def is_silent_audio(file_path):
    """Checks whether the audio file is completely silent."""
    cmd = [
        "ffmpeg", "-i", file_path, "-af", "silencedetect=noise=-50dB:d=2",
        "-f", "null", "-"
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    # If silence is detected covering entire duration, it's silence
    # A normal audio will have audio content
    return False


def main():
    parser = argparse.ArgumentParser(description="Separate vocals from music")
    parser.add_argument("--input", required=True, help="Input audio file path")
    parser.add_argument("--output-dir", required=True, help="Output directory")
    parser.add_argument("--models-dir", required=True, help="Models cache directory")
    parser.add_argument("--model", default="Kim_Vocal_2.onnx", help="Model filename or preset")
    parser.add_argument("--output-format", default="MP3", help="Output format (MP3, WAV, FLAC)")
    parser.add_argument("--output-bitrate", default="256k", help="Output bitrate")
    args = parser.parse_args()

    input_path = os.path.abspath(args.input)
    output_dir = os.path.abspath(args.output_dir)
    models_dir = os.path.abspath(args.models_dir)

    if not os.path.isfile(input_path):
        print(json.dumps({
            "success": False,
            "error": f"Input file not found: {input_path}"
        }))
        sys.exit(1)

    os.makedirs(output_dir, exist_ok=True)
    os.makedirs(models_dir, exist_ok=True)

    input_meta = inspect_audio(input_path)
    if not input_meta:
        print(json.dumps({
            "success": False,
            "error": "Failed to inspect input audio file with ffprobe"
        }))
        sys.exit(1)

    start_time = time.time()

    try:
        is_preset = args.model in [
            "vocal_clean", "vocal_balanced", "vocal_full", "vocal_rvc", "karaoke"
        ]

        kwargs = {
            "output_dir": output_dir,
            "model_file_dir": models_dir,
            "output_format": args.output_format.upper(),
            "output_bitrate": args.output_bitrate,
            "output_single_stem": "Vocals",
            "log_level": logging.WARNING
        }

        seg_size_env = os.environ.get("SEPARATION_MDX_SEGMENT_SIZE")
        if seg_size_env:
            kwargs["mdx_params"] = {
                "hop_length": 1024,
                "segment_size": int(seg_size_env),
                "overlap": 0.1,
                "batch_size": 1,
                "enable_denoise": False,
            }

        if is_preset:
            kwargs["ensemble_preset"] = args.model

        separator = Separator(**kwargs)

        if is_preset:
            separator.load_model()
        else:
            separator.load_model(args.model)

        output_files = separator.separate(input_path)
        elapsed = time.time() - start_time

        if not output_files:
            print(json.dumps({
                "success": False,
                "error": "Separator returned no output files"
            }))
            sys.exit(1)

        primary_output = output_files[0]
        output_path = os.path.join(output_dir, primary_output)

        if not os.path.isfile(output_path):
            print(json.dumps({
                "success": False,
                "error": f"Generated output file not found on disk: {output_path}"
            }))
            sys.exit(1)

        output_meta = inspect_audio(output_path)
        if not output_meta or output_meta["size"] < 1000:
            print(json.dumps({
                "success": False,
                "error": "Generated output file is invalid or too small"
            }))
            sys.exit(1)

        duration_diff = abs(output_meta["duration"] - input_meta["duration"])
        if duration_diff > 1.5:
            print(json.dumps({
                "success": False,
                "error": f"Duration drift detected: input={input_meta['duration']:.2f}s, output={output_meta['duration']:.2f}s"
            }))
            sys.exit(1)

        print(json.dumps({
            "success": True,
            "output_file": primary_output,
            "output_path": output_path,
            "duration": output_meta["duration"],
            "size_bytes": output_meta["size"],
            "sample_rate": output_meta["sample_rate"],
            "channels": output_meta["channels"],
            "codec": output_meta["codec"],
            "elapsed_seconds": round(elapsed, 2),
            "model": args.model
        }))
        sys.exit(0)

    except Exception as e:
        print(json.dumps({
            "success": False,
            "error": str(e)
        }))
        sys.exit(1)


if __name__ == "__main__":
    main()
