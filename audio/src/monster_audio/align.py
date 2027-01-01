"""Word timings for voices that give none (Kokoro's Hindi voices, Indic Parler-TTS).

The voice is clean synthetic speech, so a light aligner is enough: find where
speech is (frame energy), spread the words over the spoken time in proportion
to their length, then snap each boundary to the nearest pause. Works for any
language and script, with no extra model.
"""

from __future__ import annotations

import re
import unicodedata
import wave
from array import array
from pathlib import Path

FRAME = 0.01  # seconds


def read_wav(path: Path) -> tuple[list[float], int]:
    with wave.open(str(path)) as w:
        rate = w.getframerate()
        raw = w.readframes(w.getnframes())
        ch = w.getnchannels()
    data = array("h", raw)
    if ch > 1:
        data = data[::ch]
    return [s / 32768 for s in data], rate


def frame_energy(samples: list[float], rate: int) -> list[float]:
    n = max(1, int(rate * FRAME))
    out = []
    for i in range(0, len(samples) - n + 1, n):
        chunk = samples[i : i + n]
        out.append((sum(x * x for x in chunk) / n) ** 0.5)
    return out


def speech_mask(energy: list[float]) -> list[bool]:
    peak = max(energy) if energy else 0
    thr = max(peak * 0.04, 1e-4)
    mask = [e > thr for e in energy]
    # Close gaps shorter than 60 ms inside a word.
    gap = 0
    for i, v in enumerate(mask):
        if v:
            if 0 < gap <= 6:
                for j in range(i - gap, i):
                    mask[j] = True
            gap = 0
        else:
            gap += 1
    return mask


def weight(word: str) -> float:
    letters = [c for c in word if unicodedata.category(c)[0] in "LN"]
    # Combining marks (Hindi matras) add little time; base letters carry the weight.
    marks = sum(1 for c in word if unicodedata.category(c) in ("Mn", "Mc"))
    return max(1.0, len(letters) + 0.3 * marks)


def align(words: list[str], samples: list[float], rate: int) -> list[tuple[str, float, float]]:
    """Return (word, start, end) in seconds for each word."""
    if not words:
        return []
    energy = frame_energy(samples, rate)
    mask = speech_mask(energy)
    voiced = [i for i, v in enumerate(mask) if v]
    if not voiced:
        dur = len(samples) / rate
        step = dur / len(words)
        return [(w, round(i * step, 3), round((i + 1) * step, 3)) for i, w in enumerate(words)]
    first, last = voiced[0], voiced[-1] + 1
    # Pauses: unvoiced runs of 100 ms or more inside the speech.
    pauses = []
    run = None
    for i in range(first, last):
        if not mask[i]:
            run = i if run is None else run
        elif run is not None:
            if i - run >= 10:
                pauses.append((run, i))
            run = None
    # Map "spoken time" (speech frames only) to real frames.
    spoken = [i for i in range(first, last) if mask[i]]
    w = [weight(x) + (1.5 if re.search(r"[,;:।.!?]$", x) else 0) for x in words]
    total = sum(w)
    bounds = [first]
    acc = 0.0
    for k in range(len(words) - 1):
        acc += w[k]
        idx = spoken[min(len(spoken) - 1, int(len(spoken) * acc / total))]
        # Snap to a pause within 200 ms when there is one.
        near = [p for p in pauses if abs(p[0] - idx) <= 20 or abs(p[1] - idx) <= 20 or p[0] <= idx <= p[1]]
        if near:
            snapped = min(near, key=lambda p: min(abs(p[0] - idx), abs(p[1] - idx)))[0]
            # Only snap when it doesn't squeeze the word to under half its share.
            share = len(spoken) * w[k] / total
            if snapped - bounds[-1] >= share * 0.5:
                idx = snapped
        bounds.append(max(idx, bounds[-1] + 1))
    bounds.append(last)
    out = []
    prev_end = first
    resume = None
    for k, word in enumerate(words):
        # After a word that ended at a pause, the next word starts where the pause ends.
        start = resume if resume is not None else max(bounds[k], prev_end)
        end = max(bounds[k + 1], start + 1)
        resume = None
        # A word starts after a pause it falls in, and ends where a pause inside it begins.
        inside = next((p for p in pauses if p[0] <= start < p[1]), None)
        if inside:
            start = inside[1]
        cut = next((p for p in pauses if start < p[0] < end), None)
        if cut:
            end = cut[0]
            if k + 1 < len(words) and bounds[k + 1] > cut[1]:
                resume = cut[1]
        end = max(end, start + 5)
        out.append((word, round(start * FRAME, 3), round(end * FRAME, 3)))
        prev_end = end
    return out


def align_file(text: str, wav: Path) -> list[tuple[str, float, float]]:
    samples, rate = read_wav(wav)
    return align(re.findall(r"\S+", text), samples, rate)
