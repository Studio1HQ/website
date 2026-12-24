/**
 * "Jingle Bells" (James Pierpont, 1857: out of copyright) as a music box with
 * sleigh bells, played by the browser itself, so there's no file to load or
 * license. music-button.tsx starts and stops it.
 */

/** Seconds per beat. */
const BEAT = 0.3;

/** Bars of "note:beats", four beats each: the verse, then the chorus. */
export const MELODY = `
G4:1 E5:1 D5:1 C5:1 | G4:3 G4:.5 G4:.5 | G4:1 E5:1 D5:1 C5:1 | A4:4
A4:1 F5:1 E5:1 D5:1 | B4:4 | G5:1 G5:1 F5:1 D5:1 | E5:4
G4:1 E5:1 D5:1 C5:1 | G4:4 | G4:1 E5:1 D5:1 C5:1 | A4:3 A4:1
A4:1 F5:1 E5:1 D5:1 | G5:1 G5:1 G5:1 G5:1 | A5:1 G5:1 F5:1 D5:1 | C5:2 G5:2
E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4
F5:1 F5:1 F5:1.5 F5:.5 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | E5:1 D5:1 D5:1 E5:1 | D5:2 G5:2
E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4
F5:1 F5:1 F5:1.5 F5:.5 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | G5:1 G5:1 F5:1 D5:1 | C5:4
`
  .trim()
  .split(/\s*[|\n]\s*/)
  .map((bar) =>
    bar.split(" ").map((note) => {
      const [name, beats] = note.split(":");
      return { name, beats: Number(beats) };
    }),
  );

/** One chord per bar. */
export const CHORDS = "C C C F F G G C C C C F F G G C C C C C F C D G C C C C F C G C".split(" ");

const CHORD_NOTES: Record<string, string[]> = {
  C: ["C3", "E4", "G4"],
  F: ["F3", "F4", "A4"],
  G: ["G3", "D4", "G4"],
  D: ["D3", "D4", "A4"],
};

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "A4" → 440. */
export function pitch(name: string) {
  return 440 * 2 ** ((STEPS[name[0]] - 9) / 12 + Number(name[1]) - 4);
}

/** How long once through takes, in seconds. */
export const LENGTH = MELODY.length * 4 * BEAT;

/** A plucked music-box tine: a pure tone and two higher ones that die sooner. */
function tine(audio: BaseAudioContext, out: AudioNode, at: number, frequency: number, volume: number, ring: number) {
  for (const [times, share, last] of [
    [1, 1, 1],
    [3, 0.22, 0.45],
    [5.4, 0.08, 0.2],
  ]) {
    const tone = audio.createOscillator();
    const level = audio.createGain();
    tone.frequency.value = frequency * times;
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(volume * share, at + 0.004);
    level.gain.exponentialRampToValueAtTime(0.0001, at + ring * last);
    tone.connect(level).connect(out);
    tone.start(at);
    tone.stop(at + ring * last + 0.02);
  }
}

/** One shake of the sleigh bells: a short breath of high noise. */
function shake(audio: BaseAudioContext, out: AudioNode, noise: AudioBuffer, at: number, volume: number) {
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const level = audio.createGain();
  source.buffer = noise;
  filter.type = "highpass";
  filter.frequency.value = 7500;
  level.gain.setValueAtTime(volume, at);
  level.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
  source.connect(filter).connect(level).connect(out);
  source.start(at, 0, 0.12);
}

function noiseFor(audio: BaseAudioContext) {
  const noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.12), audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
  return noise;
}

/** Lines up one bar (0 is the first), starting at `at`. */
function playBar(audio: BaseAudioContext, out: AudioNode, noise: AudioBuffer, bar: number, at: number) {
  let beat = 0;
  for (const { name, beats } of MELODY[bar]) {
    tine(audio, out, at + beat * BEAT, pitch(name) * 2, 0.2, 0.9 + beats * 0.25);
    beat += beats;
  }
  const [low, middle, high] = CHORD_NOTES[CHORDS[bar]];
  tine(audio, out, at, pitch(low), 0.16, 1.1);
  tine(audio, out, at + 2 * BEAT, pitch(middle), 0.07, 0.8);
  tine(audio, out, at + 2 * BEAT, pitch(high), 0.07, 0.8);
  for (let half = 0; half < 8; half++) shake(audio, out, noise, at + (half * BEAT) / 2, half % 2 ? 0.02 : 0.05);
}

/** The whole tune once, for checking what it sounds like. */
export function playOnce(audio: BaseAudioContext) {
  const noise = noiseFor(audio);
  for (let bar = 0; bar < MELODY.length; bar++) playBar(audio, audio.destination, noise, bar, bar * 4 * BEAT);
}

/**
 * Plays it round and round; returns how to stop. Browsers only let sound
 * start once the page has been clicked or typed in, so if this one is held
 * back it starts at the first click or key press instead (anywhere but
 * `skip`, the music button, which starts it itself). `onSound` hears when
 * the sound really starts and stops.
 */
export function playMusic(onSound?: (on: boolean) => void, skip?: string): () => void {
  const audio = new AudioContext();
  const out = audio.createGain();
  out.gain.value = 0.6;
  out.connect(audio.destination);
  const noise = noiseFor(audio);
  let bar = 0;
  let next = audio.currentTime + 0.1;
  // Two bars ahead, so a busy (or background) tab doesn't leave gaps.
  const fill = () => {
    if (next < audio.currentTime) next = audio.currentTime + 0.1;
    while (next < audio.currentTime + 8 * BEAT) {
      playBar(audio, out, noise, bar, next);
      bar = (bar + 1) % MELODY.length;
      next += 4 * BEAT;
    }
  };
  let stopped = false;
  const report = () => {
    if (!stopped) onSound?.(audio.state === "running");
  };
  const wake = (event: Event) => {
    if (skip && event.target instanceof Element && event.target.closest(skip)) return;
    void audio.resume().then(report, () => {});
  };
  const listen = (on: boolean) => {
    for (const type of ["pointerdown", "keydown"]) {
      if (on) window.addEventListener(type, wake, true);
      else window.removeEventListener(type, wake, true);
    }
  };
  audio.onstatechange = () => {
    report();
    listen(audio.state !== "running");
  };
  listen(true);
  void audio.resume().then(report, () => {});
  fill();
  const timer = setInterval(fill, 400);
  return () => {
    stopped = true;
    listen(false);
    audio.onstatechange = null;
    clearInterval(timer);
    out.gain.setTargetAtTime(0, audio.currentTime, 0.08);
    setTimeout(() => void audio.close(), 400);
  };
}
