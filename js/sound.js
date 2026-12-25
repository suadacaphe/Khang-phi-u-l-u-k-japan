// Music, effects and the spoken words. What they sound like is data (data/sounds.json);
// the words are recordings (assets/audio/words/<word id>.m4a).
const SWITCH = "khang-sound"; // remembers on this iPad if the sound was turned off
const LISTENING = "khang-listening"; // remembers on this iPad if questions to listen to were turned off
const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const STEPS_PER_BAR = 8;

const semitone = (name) => SEMITONES[name[0]] + (name[1] === "#" ? 1 : 0);
const toHz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const noteHz = (note) => toHz(12 * (Number(note.at(-1)) + 1) + semitone(note));

/** "C5:2 -:1" -> [{ hz, start, length }] in steps; silences are left out. */
function readNotes(line, start = 0) {
  const notes = [];
  for (const part of line.split(" ")) {
    const [note, steps] = part.split(":"), length = Number(steps);
    if (note !== "-") notes.push({ hz: noteHz(note), start, length });
    start += length;
  }
  return notes;
}

function noiseBuffer(context) {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** One sound: a tone, or a hiss when noise is set. `start` is in the time of the context. */
function playLayer(context, out, hiss, { wave, noise, from, to = from, time, volume, attack = 0.006 }, start) {
  const gain = context.createGain(), source = noise ? context.createBufferSource() : context.createOscillator();
  let sliding = source.frequency;
  if (noise) {
    const filter = context.createBiquadFilter();
    filter.type = "bandpass"; filter.Q.value = 0.8;
    source.buffer = hiss; source.loop = true; source.connect(filter); filter.connect(gain);
    sliding = filter.frequency;
  } else { source.type = wave; source.connect(gain); }
  sliding.setValueAtTime(from, start);
  if (to !== from) sliding.exponentialRampToValueAtTime(to, start + time);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(time, attack * 2));
  gain.connect(out);
  source.start(start);
  source.stop(start + time + 0.05);
}

/** Every sound of one round of a song: [{ layer, start }] in seconds. */
function readSong({ bpm, chords, tracks }) {
  const step = 60 / bpm / 2, sounds = [];
  const add = (start, length, layer) => sounds.push({ start: start * step, layer: { ...layer, time: layer.time ?? length * step * 1.15 } });
  const drums = {
    k: { wave: "sine", from: 130, to: 45, time: 0.16 },
    s: { noise: true, from: 1800, to: 1200, time: 0.13 },
    h: { noise: true, from: 7000, time: 0.04 },
  };
  chords.forEach((chord, bar) => {
    const root = semitone(chord), third = chord.endsWith("m") ? 3 : 4, tones = [0, third, 7, 12];
    for (const { wave, volume, melody, pattern, octave, drums: beat } of tracks) {
      const first = bar * STEPS_PER_BAR;
      if (melody) for (const { hz, start, length } of readNotes(melody[bar], first)) add(start, length, { wave, from: hz, volume, attack: 0.015 });
      if (pattern) pattern.split(" ").forEach((tone, i) => { if (tone !== "-") add(first + i, 2, { wave, from: toHz(12 * (octave + 1) + root + tones[tone]), volume }); });
      if (beat) [...beat].forEach((drum, i) => { if (drums[drum]) add(first + i, 1, { ...drums[drum], volume: volume * (drum === "h" ? 0.5 : 1) }); });
    }
  });
  return { sounds, seconds: chords.length * STEPS_PER_BAR * step };
}

/** Plays the song twice into memory. The second round, with the tail of the first in it, then loops without a seam. */
export async function renderSong(song) {
  const rate = 22050, { sounds, seconds } = readSong(song);
  const context = new OfflineAudioContext(1, Math.ceil(seconds * 2 * rate), rate), hiss = noiseBuffer(context);
  for (const round of [0, 1]) for (const { layer, start } of sounds) playLayer(context, context.destination, hiss, layer, start + round * seconds);
  return { buffer: await context.startRendering(), seconds };
}

export function createSound({ volumes, effects, songs }) {
  let on = true;
  try { on = localStorage.getItem(SWITCH) !== "off"; } catch { /* private window */ }
  let listening = true;
  try { listening = localStorage.getItem(LISTENING) !== "off"; } catch { /* private window */ }
  const showListening = () => document.body.classList.toggle("no-listening", !listening); // a question already on the screen changes too (style.css)
  showListening();
  // "playback": heard even when the iPad is set to silent, like a video.
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* older iPad */ }
  const Context = window.AudioContext ?? window.webkitAudioContext;
  const context = new Context();
  const group = (volume, out) => { const gain = context.createGain(); gain.gain.value = volume; gain.connect(out); return gain; };
  const all = group(on ? 1 : 0, context.destination);
  const musicOut = group(volumes.music, all), effectsOut = group(volumes.effects, all), voiceOut = group(volumes.voice, all);
  const hiss = noiseBuffer(context), rendered = {}, words = {};
  let wanted = null, playing = null, voice = null; // voice = the recording being said

  // A browser allows sound only after the first touch; a phone call or the lock button can stop it again.
  const wake = () => { if (context.state !== "running" && document.visibilityState === "visible") context.resume().catch(() => {}); };
  for (const type of ["pointerdown", "pointerup", "touchend", "keydown"]) window.addEventListener(type, wake, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") context.suspend().catch(() => {}); else wake(); });

  function play(name) {
    if (!on || context.state !== "running") return;
    const now = context.currentTime + 0.005;
    for (const { notes, step, at = 0, ...layer } of effects[name]) {
      if (!notes) playLayer(context, effectsOut, hiss, layer, now + at);
      else for (const { hz, start, length } of readNotes(notes)) playLayer(context, effectsOut, hiss, { ...layer, from: hz, time: length * step * 1.4 }, now + at + start * step);
    }
  }

  /** Starts a song (it goes on when it is already playing), or silence for null. */
  async function music(name) {
    if (name === wanted) return;
    wanted = name;
    stopMusic();
    if (!name) return;
    const { buffer, seconds } = await (rendered[name] ??= renderSong(songs[name]));
    if (wanted !== name) return; // something else was asked for meanwhile
    const source = context.createBufferSource(), gain = group(1, musicOut);
    source.buffer = buffer; source.loop = true; source.loopStart = seconds; source.loopEnd = seconds * 2;
    source.connect(gain); source.start();
    playing = { source, gain };
  }

  function stopMusic() {
    if (!playing) return;
    const { source, gain } = playing;
    playing = null;
    gain.gain.setTargetAtTime(0, context.currentTime, 0.12);
    source.stop(context.currentTime + 0.6);
  }

  function loadWord(id) {
    return words[id] ??= fetch(`assets/audio/words/${id}.m4a`)
      .then((answer) => { if (!answer.ok) throw new Error(`${id}: ${answer.status}`); return answer.arrayBuffer(); })
      .then((bytes) => new Promise((done, failed) => context.decodeAudioData(bytes, done, failed)))
      .catch((problem) => { console.warn("word without sound", problem); delete words[id]; return null; });
  }

  /** Says the word; the music makes room. Done when it was said (at once if there is no sound). */
  async function speak(id) {
    if (!on || context.state !== "running") return;
    const buffer = await loadWord(id);
    if (!buffer) return;
    const now = context.currentTime, source = context.createBufferSource();
    voice?.stop(); // one voice at a time
    voice = source;
    source.buffer = buffer; source.connect(voiceOut); source.start();
    musicOut.gain.cancelScheduledValues(now);
    musicOut.gain.setTargetAtTime(volumes.music * volumes.duck, now, 0.04);
    musicOut.gain.setTargetAtTime(volumes.music, now + buffer.duration, 0.25);
    await new Promise((done) => setTimeout(done, buffer.duration * 1000));
  }

  /** Whether speak() will be heard: sound is on and the recording is there. */
  const canSay = async (id) => on && context.state === "running" && Boolean(await loadWord(id));

  return {
    play, music, speak, canSay, context,
    prepareWords: (ids) => { for (const id of ids) loadWord(id); },
    isOn: () => on,
    /** Whether battles and the forge may ask what must be heard (his choice in the settings; the sound itself stays as it is). */
    isListening: () => listening,
    toggleListening() {
      listening = !listening;
      showListening();
      try { localStorage.setItem(LISTENING, listening ? "on" : "off"); } catch { /* private window */ }
    },
    toggle() {
      on = !on;
      all.gain.setTargetAtTime(on ? 1 : 0, context.currentTime, 0.03);
      try { localStorage.setItem(SWITCH, on ? "on" : "off"); } catch { /* private window */ }
      return on;
    },
  };
}
