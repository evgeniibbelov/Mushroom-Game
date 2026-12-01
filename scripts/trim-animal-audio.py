"""Shrinks public/assets/audio/*.mp3|ogg to what the game plays.

The game only ever plays up to four distinct, loudest 2-second windows of each recording (extractAnimalCalls in
src/sound.ts). This keeps those windows (same selection rule), separated by short silences, in mono, and re-encodes
under the same file name. Recordings that are already short are left alone. Originals are not kept: re-run
scripts/download-animal-audio.mjs to fetch them again.

Setup (once):  python3 -m venv .venv-voice && .venv-voice/bin/pip install soundfile numpy
Run:           .venv-voice/bin/python scripts/trim-animal-audio.py
"""
import sys
from pathlib import Path
import numpy as np
import soundfile as sf

CALL = 2.0          # seconds, animalCallDuration in src/wildlife.ts
WINDOWS = 4         # extractAnimalCalls default count
PAD = 0.2           # extra context kept on each side of a window
GAP = 0.6           # silence between kept windows so a later pick never straddles a seam
SKIP_BELOW = 14.0   # seconds: shorter files are not worth touching
BLOCK = 512

def pick_windows(mono: np.ndarray, rate: int):
    blocks = -(-len(mono) // BLOCK)
    energy = np.zeros(blocks + 1)
    for block in range(blocks):
        samples = mono[block * BLOCK:(block + 1) * BLOCK:16]
        energy[block + 1] = energy[block] + float(np.sum(samples ** 2))
    width = min(blocks, -(-int(rate * CALL) // BLOCK))
    taken, starts = [], []
    for _ in range(WINDOWS):
        best, best_energy = None, -1.0
        for block in range(0, blocks - width + 1):
            if any(abs(t - block * BLOCK) < rate * CALL * 0.75 for t in taken): continue
            level = energy[block + width] - energy[block]
            if level > best_energy: best, best_energy = block, level
        if best is None: break
        taken.append(best * BLOCK); starts.append(best * BLOCK)
    return sorted(starts)

root = Path(__file__).resolve().parent.parent / "public" / "assets" / "audio"
total_before = total_after = 0
for path in sorted(list(root.glob("*.mp3")) + list(root.glob("*.ogg"))):
    data, rate = sf.read(path, always_2d=True)
    before = path.stat().st_size
    if len(data) / rate <= SKIP_BELOW: print(f"{path.name}: {before/1e3:.0f} kB kept ({len(data)/rate:.1f} s)"); total_before += before; total_after += before; continue
    mono = data.mean(axis=1)
    pad, gap = int(PAD * rate), np.zeros(int(GAP * rate))
    pieces = []
    for start in pick_windows(mono, rate):
        pieces += [mono[max(0, start - pad):min(len(mono), start + int(CALL * rate) + pad)], gap]
    out = np.concatenate(pieces[:-1])
    kwargs = dict(format="MP3", bitrate_mode="VARIABLE", compression_level=0.3) if path.suffix == ".mp3" else dict(format="OGG", subtype="VORBIS", compression_level=0.4)
    sf.write(path, out, rate, **kwargs)
    after = path.stat().st_size; total_before += before; total_after += after
    print(f"{path.name}: {before/1e3:.0f} kB -> {after/1e3:.0f} kB ({len(data)/rate:.0f} s -> {len(out)/rate:.1f} s)")
print(f"total {total_before/1e6:.1f} MB -> {total_after/1e6:.1f} MB")
