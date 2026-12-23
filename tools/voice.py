"""Development tool only (the game never runs it): records the Japanese voice of every letter and word,
and for each letter a listening clip (<id>-listen.m4a): the letter, a word with it, the letter again.

    pip install pyopenjtalk-plus numpy     (and ffmpeg)
    python3 tools/voice.py                 records what has no sound yet
    python3 tools/voice.py all             records all of them again (after changing the voice)

It stops when a word would be read differently from what data/words.json says.
"""
import json, subprocess, sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
import pyopenjtalk

RATE = 48000
ALONE, WORD = 0.38, 0.5  # speed: a letter by itself is very short in real speech, so it is held; words a little slow
PAUSE = 0.4  # seconds between the parts of a listening clip
# Clearer consonants. No echo: it blurs single sounds.
CLEAR = "highpass=f=70,treble=g=4:f=3500,acompressor=threshold=-24dB:ratio=2:attack=5:release=80:makeup=2"
LOUDNESS, HIGHEST = -17, -1.5  # dB: everything equally loud

root = Path(__file__).resolve().parent.parent
folder = root / "assets/audio/words"
folder.mkdir(parents=True, exist_ok=True)


def katakana(text):
    return "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in text)


def sounds(text):
    """The sounds as a list, without how long a vowel is written (おう = おー)."""
    return [p.lower() for p in pyopenjtalk.g2p(text).split() if p not in ("pau", "cl")]


def same(text, plain):
    one, two = ("".join(sounds(t)).replace("ou", "oo") for t in (text, plain))
    return one == two


def say(text, speed):
    """The voice without the silence around it. Soft beginnings (s, h, f) are kept: they tell は from あ."""
    wave, rate = pyopenjtalk.tts(text, speed=speed)
    assert rate == RATE
    wave = wave / np.abs(wave).max()
    size = RATE // 100
    level = np.array([np.sqrt((wave[i : i + size] ** 2).mean()) for i in range(0, len(wave) - size, size)])
    loud = np.where(level > 10 ** (-50 / 20))[0]
    wave = wave[max(0, (loud[0] - 3) * size) : (loud[-1] + 4) * size].copy()
    edge = size // 2
    wave[:edge] *= np.linspace(0, 1, edge)
    wave[-edge * 4 :] *= np.linspace(1, 0, edge * 4)
    return wave


def letter(plain):
    wave = say("ンン", ALONE / 2) if plain == "ン" else say(plain, ALONE)
    # The soft beginning (the breath of ふ, ひ, は, さ) gets louder, up to 14 dB, until the vowel starts.
    size = RATE // 100
    level = [20 * np.log10(np.sqrt((wave[i : i + size] ** 2).mean()) + 1e-6) for i in range(0, len(wave) - size, size)]
    vowel = next(i for i, one in enumerate(level) if one > max(level) - 8)
    lift = [min(14, max(0, (max(level) - 14 - one) * 0.7)) if i < vowel and one > -52 else 0 for i, one in enumerate(level)]
    return wave * 10 ** (np.interp(np.arange(len(wave)), (np.arange(len(level)) + 0.5) * size, lift) / 20)


def save(name, wave):
    raw = wave.astype(np.float32).tobytes()
    source = ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-"]
    clean = subprocess.run([*source, "-af", CLEAR, "-f", "f32le", "-"], input=raw, stdout=subprocess.PIPE, check=True).stdout
    samples = np.frombuffer(clean, np.float32)
    voiced = samples[np.abs(samples) > 0.02]
    gain = min(10 ** (LOUDNESS / 20) / np.sqrt((voiced**2).mean()), 10 ** (HIGHEST / 20) / np.abs(samples).max())
    subprocess.run([*source, "-c:a", "aac", "-b:a", "80k", "-y", str(folder / f"{name}.m4a")], input=(samples * gain).tobytes(), check=True)
    print(name, f"{len(samples) / RATE:.2f}s")


silence = np.zeros(int(RATE * PAUSE))
def record(word):
    name = word["id"]
    if (folder / f"{name}.m4a").exists() and "all" not in sys.argv[1:]:
        return
    plain = "コンニチワ" if word["ja"] == "こんにちは" else katakana(word["ja"])  # katakana: は alone is "ha", not "wa"
    if word["kind"] == "word":
        text = word.get("kanji") or word["ja"]  # kanji carries the right melody
        if not same(text, plain):
            raise SystemExit(f"{name}: {text} is read {sounds(text)}, not {sounds(plain)}")
        save(name, say(text, WORD))
        return
    alone = letter(plain)
    save(name, alone)
    # The listening clip, as Japanese people spell on the phone: か … かさ … か.
    parts = [alone]
    if "example" in word:
        example = word["example"].split(" (")[0].replace(" ", "")
        parts.append(say(example if "を" in example or same(example, katakana(example)) else katakana(example), WORD))
    parts.append(alone)
    save(f"{name}-listen", np.concatenate([part for one in parts for part in (one, silence)][:-1]))


if __name__ == "__main__":
    with Pool() as pool:
        pool.map(record, json.loads((root / "data/words.json").read_text())["words"], chunksize=8)
