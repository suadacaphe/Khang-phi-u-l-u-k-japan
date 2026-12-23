"""Development tool only (the game never runs it): records the Japanese voice of every letter and word,
and for each letter a listening clip (<id>-listen.m4a): the letter, a word with it, the letter again.

The voice is VOICEVOX 九州そら (credit needed: see CREDITS.md). To set up:
    pip install numpy pyopenjtalk-plus     (for its dictionary; also ffmpeg)
    pip install the voicevox_core wheel    (github.com/VOICEVOX/voicevox_core, releases)
    one folder with 2.vvm (github.com/VOICEVOX/voicevox_vvm) and libvoicevox_onnxruntime.so.*
    (github.com/VOICEVOX/onnxruntime-builder)

    python3 tools/voice.py <folder>        records what has no sound yet
    python3 tools/voice.py <folder> all    records all of them again (after changing the voice)

It stops when a word would be read differently from what data/words.json says.
"""
import importlib.util, io, json, subprocess, sys, wave
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

MODEL, STYLE = "2.vvm", 16  # 九州そら, normal
RATE = 24000
ALONE, WORD = 0.6, 0.75  # speed: a letter by itself is held long, words are a little slow
PAUSE = 0.4  # seconds between the parts of a listening clip
LOUDNESS, HIGHEST = -17, -1.5  # dB: everything equally loud

root = Path(__file__).resolve().parent.parent
folder = root / "assets/audio/words"
folder.mkdir(parents=True, exist_ok=True)


def katakana(text):
    return "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in text)


def start(voice):
    """Each worker loads the voice once."""
    global speaker
    runtime = Onnxruntime.load_once(filename=str(next(Path(voice).rglob("libvoicevox_onnxruntime.so.*"))))
    dictionary = Path(importlib.util.find_spec("pyopenjtalk").origin).parent / "dictionary"
    speaker = Synthesizer(runtime, OpenJtalk(str(dictionary)), cpu_num_threads=1)
    with VoiceModelFile.open(str(next(Path(voice).rglob(MODEL)))) as model:
        speaker.load_voice_model(model)


VOWELS = {v: row for v, row in zip("アイウエオ", ("アカサタナハマヤラワガザダバパャ", "イキシチニヒミリギジビピ", "ウクスツヌフムユルグズブプュ", "エケセテネヘメレゲゼデベペ", "オコソトノホモヨロゴゾドボポョ"))}


def sounds(text):
    """The sounds, without how a sound is written: ヲ = オ, ヅ = ズ, トウ = トー = トオ."""
    out = ""
    for c in text.translate(str.maketrans("ヲヂヅ", "オジズ")):
        vowel = next((v for v, row in VOWELS.items() if out and out[-1] in row), "")
        out += vowel if c == "ー" or (c == "ウ" and vowel == "オ") or (c == "イ" and vowel == "エ") else c
    return out


def heard(query):
    return "".join(mora.text for phrase in query.accent_phrases for mora in phrase.moras)


def say(query, speed):
    """The voice without the silence around it, everything equally loud."""
    query.speed_scale = speed
    query.pre_phoneme_length, query.post_phoneme_length = 0.1 * speed, 0.15 * speed
    with wave.open(io.BytesIO(speaker.synthesis(query, STYLE))) as file:
        samples = np.frombuffer(file.readframes(file.getnframes()), np.int16) / 32768
    level = np.abs(samples) / np.abs(samples).max()
    loud = np.where(level > 0.02)[0]
    samples = samples[max(0, loud[0] - RATE // 35) : loud[-1] + RATE // 20].copy()
    samples[: RATE // 200] *= np.linspace(0, 1, RATE // 200)
    samples[-RATE // 50 :] *= np.linspace(1, 0, RATE // 50)
    voiced = samples[np.abs(samples) > 0.15 * np.abs(samples).max()]
    return samples * min(10 ** (LOUDNESS / 20) / np.sqrt((voiced**2).mean()), 10 ** (HIGHEST / 20) / np.abs(samples).max())


def letter(plain):
    return say(speaker.create_audio_query_from_kana(plain.translate(str.maketrans("ヲヂヅ", "オジズ")) + "'", STYLE), ALONE)


def save(name, samples):
    source = ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-"]
    subprocess.run([*source, "-c:a", "aac", "-b:a", "80k", "-y", str(folder / f"{name}.m4a")], input=samples.astype(np.float32).tobytes(), check=True)
    print(name, f"{len(samples) / RATE:.2f}s", flush=True)


silence = np.zeros(int(RATE * PAUSE))


def record(word):
    name = word["id"]
    if (folder / f"{name}.m4a").exists() and "all" not in sys.argv[2:]:
        return
    plain = "コンニチワ" if word["ja"] == "こんにちは" else katakana(word["ja"])  # katakana: は alone is "ha", not "wa"
    if word["kind"] == "word":
        text = word.get("kanji") or word["ja"]  # kanji carries the right melody
        query = speaker.create_audio_query(text, STYLE)
        if sounds(heard(query)) != sounds(plain):
            raise ValueError(f"{name}: {text} is read {heard(query)}, not {plain}")
        save(name, say(query, WORD))
        return
    alone = letter(plain)
    save(name, alone)
    # The listening clip, as Japanese people spell on the phone: か … かさ … か.
    parts = [alone]
    if "example" in word:
        example = word["example"].split(" (")[0].replace(" ", "")
        query = speaker.create_audio_query(example, STYLE)
        if sounds(heard(query)) != sounds(katakana(example)):
            query = speaker.create_audio_query(katakana(example), STYLE)
        if sounds(heard(query)) != sounds(katakana(example)):
            raise ValueError(f"{name}: {example} is read {heard(query)}")
        parts.append(say(query, WORD))
    parts.append(alone)
    save(f"{name}-listen", np.concatenate([part for one in parts for part in (one, silence)][:-1]))


if __name__ == "__main__":
    with Pool(initializer=start, initargs=(sys.argv[1],)) as pool:
        pool.map(record, json.loads((root / "data/words.json").read_text())["words"], chunksize=8)
