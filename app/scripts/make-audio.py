#!/usr/bin/env python3
"""
Makes the audio of the made-up calls with the macOS `say` command and ffmpeg.

  python3 scripts/make-audio.py            every call that has no audio yet
  python3 scripts/make-audio.py --all      make all of them again

Each call.json in test-data/<set>/<slug>/ has the voices, the line quality and the turns.
  clear   the voices as `say` makes them
  phone   8 kHz telephone sound (300 to 3400 Hz, mu-law)
  noisy   the same, with background noise
The voices are computer-made. Real calls are harder: people talk over each other, mumble and stop halfway.
"""
import json, pathlib, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent / "test-data"
RATE = "178"
GAP = 0.35  # seconds of silence between turns


def run(*cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def make(folder: pathlib.Path):
    call = json.loads((folder / "call.json").read_text())
    with tempfile.TemporaryDirectory() as tmp:
        parts = []
        for i, turn in enumerate(call["turns"]):
            raw = f"{tmp}/{i}.aiff"
            wav = f"{tmp}/{i}.wav"
            run("say", "-v", call["voices"][turn["who"]], "-r", RATE, "-o", raw, turn["text"])
            run("ffmpeg", "-y", "-i", raw, "-af", f"loudnorm=I=-20:TP=-2,aresample=24000,apad=pad_dur={GAP}", "-ac", "1", "-ar", "24000", wav)
            parts.append(wav)
        listing = f"{tmp}/list.txt"
        pathlib.Path(listing).write_text("".join(f"file '{p}'\n" for p in parts))
        joined = f"{tmp}/joined.wav"
        run("ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", listing, "-c", "copy", joined)
        out = str(folder / "call.mp3")
        if call["line"] == "clear":
            run("ffmpeg", "-y", "-i", joined, "-c:a", "libmp3lame", "-b:a", "48k", out)
            return
        phone = f"{tmp}/phone.wav"
        if call["line"] == "noisy":
            run("ffmpeg", "-y", "-i", joined, "-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.05:sample_rate=24000:seed=7",
                "-filter_complex", "[0:a][1:a]amix=inputs=2:duration=first:normalize=0,highpass=f=300,lowpass=f=3400", "-ar", "8000", "-ac", "1", "-c:a", "pcm_mulaw", phone)
        else:
            run("ffmpeg", "-y", "-i", joined, "-af", "highpass=f=300,lowpass=f=3400", "-ar", "8000", "-ac", "1", "-c:a", "pcm_mulaw", phone)
        run("ffmpeg", "-y", "-i", phone, "-c:a", "libmp3lame", "-ar", "16000", "-b:a", "48k", out)


for f in sorted(ROOT.glob("*/*/call.json")):
    if "--all" in sys.argv or not (f.parent / "call.mp3").exists():
        make(f.parent)
    seconds = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f.parent / "call.mp3")], capture_output=True, text=True).stdout.strip()
    print(f"{f.parent.parent.name}/{f.parent.name}: {float(seconds):.0f} s")
