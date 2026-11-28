"""Transcribe one bounded browser recording, supplied on stdin."""
import json
import os
import subprocess
import sys

import numpy as np
from faster_whisper import WhisperModel


def transcribe(model_path, language):
    # Decode just the recorder's 30-second window into mono 16 kHz audio.
    decoded = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-protocol_whitelist", "pipe",
         "-i", "pipe:0", "-t", "30", "-vn", "-ac", "1", "-ar", "16000",
         "-f", "f32le", "pipe:1"],
        input=sys.stdin.buffer.read(), capture_output=True, check=True, timeout=12,
    )
    audio = np.frombuffer(decoded.stdout, dtype=np.float32)
    if not audio.size or np.max(np.abs(audio)) < 0.001:
        return ""
    threads = min(4, os.cpu_count() or 2)
    model = WhisperModel(model_path, device="cpu", compute_type="int8",
                         cpu_threads=threads, local_files_only=True)
    segments, _ = model.transcribe(audio, language=language, beam_size=3,
                                   vad_filter=True, condition_on_previous_text=False,
                                   max_new_tokens=128, repetition_penalty=1.05)
    return " ".join(s.text.strip() for s in segments).strip()


if __name__ == "__main__":
    print(json.dumps({"text": transcribe(*sys.argv[1:])}, ensure_ascii=False))
