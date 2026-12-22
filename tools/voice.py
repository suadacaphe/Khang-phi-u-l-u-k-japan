"""Development tool only (the game never runs it): records the Japanese voice of every letter and word.

    pip install pyopenjtalk-plus numpy     (and ffmpeg)
    python3 tools/voice.py                 records what has no sound yet
    python3 tools/voice.py all             records all of them again (after changing VOICE)

It stops when a word would be read differently from what data/words.json says.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
import pyopenjtalk

VOICE = {"speed": 0.8, "half_tone": 2.0}  # a little slow and high, like a kind spell
RATE = 48000
TRIM = "silenceremove=start_periods=1:start_threshold=-45dB"
SOFTEN = f"{TRIM},areverse,{TRIM},areverse,highpass=f=100,afade=t=in:d=0.01,apad=pad_dur=0.35,aecho=0.95:0.5:110|230:0.12|0.06"
LOUDNESS, HIGHEST = -20, -3  # dB: every word equally loud

root = Path(__file__).resolve().parent.parent
folder = root / "assets/audio/words"
folder.mkdir(parents=True, exist_ok=True)


def katakana(text):
    return "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in text)


def sounds(text):
    """The sounds as a list, without how long a vowel is written (おう = おー)."""
    return [p.lower() for p in pyopenjtalk.g2p(text).split() if p not in ("pau", "cl")]


for word in json.loads((root / "data/words.json").read_text())["words"]:
    target = folder / f"{word['id']}.m4a"
    if target.exists() and "all" not in sys.argv[1:]:
        continue
    plain = katakana(word["ja"])  # katakana: は alone is "ha", not "wa"
    if word["ja"] == "こんにちは":
        plain = "コンニチワ"
    text = word.get("kanji") or (plain if word["kind"] == "kana" else word["ja"])  # kanji carries the right melody
    if "".join(sounds(text)).replace("ou", "oo") != "".join(sounds(plain)).replace("ou", "oo"):
        sys.exit(f"{word['id']}: {text} is read {sounds(text)}, not {sounds(plain)}")
    wave, rate = pyopenjtalk.tts(text, **VOICE)
    raw = (wave / max(1, np.abs(wave).max()) * 0.7).astype(np.float32).tobytes()
    source = ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "-"]
    clean = subprocess.run([*source, "-af", SOFTEN, "-f", "f32le", "-"], input=raw, stdout=subprocess.PIPE, check=True).stdout
    samples = np.frombuffer(clean, np.float32)
    voiced = samples[np.abs(samples) > 0.01]
    gain = min(10 ** (LOUDNESS / 20) / np.sqrt((voiced**2).mean()), 10 ** (HIGHEST / 20) / np.abs(samples).max())
    subprocess.run([*source, "-c:a", "aac", "-b:a", "64k", "-y", str(target)], input=(samples * gain).tobytes(), check=True)
    print(word["id"], f"{len(samples) / RATE:.2f}s")
