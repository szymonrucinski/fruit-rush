// Fruit Rush audio: sound effects, engine and ambience are synthesised with the
// Web Audio API. Music is a "car radio" of recorded tracks (assets/music, see
// CREDITS.md) streamed through the same master chain, with the original
// procedural songs below kept as the fallback when a file cannot be played.
// No side effects on import; the AudioContext is created in resume().
// Every public method is safe to call at any time and never throws.

// ---------------------------------------------------------------------------
// Radio tracks. All by Kevin MacLeod (incompetech.com), CC BY 4.0.
// role: 'race' = shuffled playlist, 'menu' / 'results' = looped single track.
// gain evens out loudness between tracks (measured integrated LUFS -> about -16).
// ---------------------------------------------------------------------------

const LICENCE = 'CC BY 4.0';
const LICENCE_URL = 'http://creativecommons.org/licenses/by/4.0/';
const track = (file, title, role, gain) => ({
  id: file.replace(/\.\w+$/, ''), title, artist: 'Kevin MacLeod', file, role, gain,
  licence: LICENCE, licenceUrl: LICENCE_URL, source: 'https://incompetech.com/music/royalty-free/music.html',
  url: new URL('../assets/music/' + file, import.meta.url).href,
});

export const TRACKS = [
  track('surf-shimmy.mp3', 'Surf Shimmy', 'race', 0.79),
  track('malt-shop-bop.mp3', 'Malt Shop Bop', 'race', 1.23),
  track('ready-aim-fire.mp3', 'Ready Aim Fire', 'race', 0.53),
  track('surf-inspector.mp3', 'Surf Inspector', 'race', 0.56),
  track('sax-rock-and-roll.mp3', 'Sax, Rock, and Roll', 'race', 0.85),
  track('sock-hop.mp3', 'Sock Hop', 'menu', 1.06),
  track('feelin-good.mp3', 'Feelin Good', 'results', 1.25),
];

const XFADE = 1.0;          // seconds of crossfade between radio tracks
const LOAD_TIMEOUT = 8;     // seconds a track may take to start before we give up on it

// ---------------------------------------------------------------------------
// Music data (original compositions). Melody tokens are "Note:len" where len is
// in 16th notes; "-" is a rest. Every bar must add up to 16.
// ---------------------------------------------------------------------------

const SONGS = {
  // "Pineapple Drift" - D major, 150 BPM, 32 bars (A 16 + B 16)
  race: {
    bpm: 150, swing: 0, key: 'D major', voice: 'steel',
    chords: [
      // A
      'D', 'D', 'G', 'A', 'D', 'Bm', 'G', 'A',
      'D', 'D', 'G', 'A', 'Bm', 'G', 'A', 'D',
      // B
      'G', 'A', 'F#m', 'Bm', 'G', 'A', 'D', 'D',
      'Em', 'A', 'F#m', 'Bm', 'G', 'Em', 'A', 'A',
    ],
    melody: [
      // A1
      'F#5:2 A5:2 D6:3 B5:3 A5:2 F#5:2 -:2',
      'A5:3 F#5:3 D5:2 E5:2 F#5:2 A5:4',
      'G5:2 B5:2 D6:3 B5:3 G5:2 B5:2 -:2',
      'C#6:3 B5:3 A5:2 E5:2 A5:2 C#6:4',
      'F#5:2 A5:2 D6:3 B5:3 A5:2 F#5:2 -:2',
      'B5:3 D6:3 F#6:2 E6:2 D6:2 B5:4',
      'G5:2 B5:2 D6:2 E6:2 D6:2 B5:2 G5:2 B5:2',
      'A5:3 C#6:3 E6:6 -:4',
      // A2
      'F#5:2 A5:2 D6:3 B5:3 A5:2 F#5:2 -:2',
      'A5:3 F#5:3 D5:2 F#5:2 A5:2 D6:4',
      'G5:2 B5:2 D6:3 E6:3 D6:2 B5:2 -:2',
      'C#6:2 E6:2 C#6:2 A5:2 B5:2 C#6:2 E6:4',
      'F#6:3 D6:3 B5:2 D6:2 F#6:2 D6:4',
      'E6:3 D6:3 B5:2 G5:2 B5:2 D6:4',
      'C#6:2 B5:2 A5:2 B5:2 C#6:2 E6:2 A5:2 C#6:2',
      'D6:3 A5:3 F#5:2 D5:4 -:4',
      // B1
      'B5:4 D6:4 G5:2 A5:2 B5:4',
      'C#6:4 E6:4 A5:2 B5:2 C#6:4',
      'A5:3 C#6:3 F#6:4 E6:2 C#6:4',
      'D6:3 B5:3 F#5:6 -:4',
      'B5:4 D6:4 G5:2 A5:2 B5:4',
      'C#6:4 E6:4 G6:2 E6:2 C#6:4',
      'F#6:3 E6:3 D6:2 A5:2 D6:2 F#6:4',
      'F#6:2 E6:2 D6:2 B5:2 A5:4 -:4',
      // B2
      'G5:2 B5:2 E6:4 D6:2 B5:2 G5:4',
      'A5:2 C#6:2 E6:4 D6:2 C#6:2 A5:4',
      'F#5:2 A5:2 C#6:4 B5:2 A5:2 F#5:4',
      'B5:3 D6:3 F#6:6 -:4',
      'G6:3 F#6:3 E6:2 D6:2 B5:2 D6:4',
      'E6:3 D6:3 B5:2 G5:2 B5:2 E6:4',
      'A5:2 B5:2 C#6:2 D6:2 E6:2 F#6:2 G6:2 A6:2',
      'A6:4 E6:2 C#6:2 A5:4 -:4',
    ],
  },
  // "Hammock Hour" - F major, 100 BPM, 16 bars, light swing
  menu: {
    bpm: 100, swing: 0.16, key: 'F major', voice: 'marimba',
    chords: [
      'Fmaj7', 'Dm7', 'Gm7', 'C7', 'Fmaj7', 'Am7', 'Bbmaj7', 'C7',
      'Fmaj7', 'Dm7', 'Gm7', 'C7', 'Fmaj7', 'Am7', 'Bbmaj7', 'C7',
    ],
    melody: [
      'A5:4 C6:4 A5:2 F5:6',
      '-:2 D5:2 F5:2 A5:2 G5:4 F5:4',
      'Bb5:4 D6:4 Bb5:2 G5:6',
      '-:2 E5:2 G5:2 Bb5:2 A5:4 G5:4',
      'A5:4 C6:4 E6:2 C6:6',
      '-:2 C6:2 A5:2 G5:2 E5:4 G5:4',
      'F5:2 A5:2 Bb5:2 D6:2 C6:4 A5:4',
      'G5:6 E5:2 C5:4 -:4',
      'C6:6 A5:2 F5:4 A5:4',
      'D6:4 C6:2 A5:2 F5:4 -:4',
      'Bb5:6 G5:2 D5:4 G5:4',
      'Bb5:4 A5:2 G5:2 E5:4 -:4',
      '-:2 F5:2 A5:2 C6:2 E6:4 C6:4',
      'E6:4 C6:2 A5:2 G5:4 E5:4',
      'D6:3 C6:3 Bb5:2 A5:4 F5:4',
      'G5:4 Bb5:4 C6:4 -:4',
    ],
  },
  // "Coconut Podium" - C major, 120 BPM, 8 bars
  results: {
    bpm: 120, swing: 0, key: 'C major', voice: 'marimba',
    chords: ['C', 'F', 'C', 'G', 'Am', 'F', 'G', 'C'],
    melody: [
      'E5:2 G5:2 C6:4 G5:2 E5:2 G5:4',
      'F5:2 A5:2 C6:4 A5:2 F5:2 A5:4',
      'E5:2 G5:2 C6:2 E6:2 D6:2 C6:2 G5:4',
      'D6:3 B5:3 G5:2 B5:4 -:4',
      'A5:2 C6:2 E6:4 C6:2 A5:2 C6:4',
      'A5:2 C6:2 F6:4 E6:2 D6:2 C6:4',
      'B5:2 D6:2 G6:3 F6:3 D6:2 B5:4',
      'C6:3 G5:3 E5:2 C6:4 -:4',
    ],
  },
};

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUALITIES = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10],
};

function noteToMidi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return null;
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

function parseChord(name) {
  const m = /^([A-G])([#b]?)(.*)$/.exec(name) || [0, 'C', '', ''];
  const root = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  const iv = QUALITIES[m[3]] || QUALITIES[''];
  const pcs = iv.map((i) => (root + i) % 12);
  // ukulele-range voicing: first four chord tones from C4 upward
  const uke = [];
  for (let n = 60; n < 84 && uke.length < 4; n++) if (pcs.includes(n % 12)) uke.push(n);
  let bass = 36 + root; if (bass < 38) bass += 12; // D2..C#3
  return { name, root, third: iv[1], bass, uke, ukeF: uke.map(midiToFreq) };
}

function compileSong(src) {
  const bars = src.chords.length;
  const lead = new Array(bars * 16).fill(null);
  const leadNotes = []; const barLens = [];
  for (let b = 0; b < bars; b++) {
    let pos = 0; const names = [];
    for (const tok of (src.melody[b] || '').split(/\s+/)) {
      if (!tok) continue;
      const [n, l] = tok.split(':'); const len = Math.max(1, Number(l) || 1);
      if (n !== '-') {
        const midi = noteToMidi(n);
        if (midi != null && pos < 16) lead[b * 16 + pos] = { name: n, midi, f: midiToFreq(midi), len };
      }
      names.push(tok); pos += len;
    }
    leadNotes.push(names); barLens.push(pos);
  }
  return {
    bpm: src.bpm, swing: src.swing, key: src.key, voice: src.voice, bars, steps: bars * 16,
    chords: src.chords.map(parseChord), lead, leadNotes, barLens,
  };
}

let compiled = null;
function tracks() {
  if (!compiled) {
    compiled = {};
    for (const k of Object.keys(SONGS)) compiled[k] = compileSong(SONGS[k]);
  }
  return compiled;
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

const LOOKAHEAD = 0.12;        // seconds scheduled ahead when visible
const LOOKAHEAD_HIDDEN = 1.3;  // background tabs get ~1 Hz timers
const TICK_MS = 25;
const MAX_SFX = 14;            // simultaneous one-shots

// ---------------------------------------------------------------------------

export function createAudio() {
  let ctx = null, comp = null, master = null;
  let musicBus = null, sfxBus = null, engBus = null, surfBus = null;
  let noiseBuf = null, timer = null, dead = false;
  let muted = false, volume = 0.8, intensity = 0;
  let wanted = null;   // requested track name
  let cur = null;      // { name, def, gain, step, nextTime }
  const cleanups = []; // { t, nodes }
  const sfxEnds = []; const lastSfx = {};
  const eng = { on: false, nodes: null, last: -1, prevOn: false, offSince: -1, lastCall: 0 };
  const srf = { nodes: null, amount: 0, zeroSince: -1 };
  // radio: two persistent <audio> decks (crossfade A <-> B), cur = deck that should be heard
  const rad = { ready: false, ok: false, bus: null, shelf: null, decks: [], cur: null,
    queue: [], last: null, forced: null, failed: new Set(), info: null };
  let api = null;

  // ---- low level voices ---------------------------------------------------

  function env(p, t, peak, a, hold, rel) {
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(peak, t + a);
    if (hold > 0) p.setValueAtTime(peak, t + a + hold);
    p.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
  }
  function release(src, nodes, end) {
    src.stop(end);
    src.onended = () => { for (const n of nodes) { try { n.disconnect(); } catch (e) { /* gone */ } } };
  }
  const hz = (f) => clamp(f, 20, 18000);

  // Oscillator voice. o: type f f2 bend t a hold rel g lp lp2 q vibR vibD
  function osc(dest, o) {
    const a = o.a ?? 0.004, hold = o.hold ?? 0, rel = o.rel ?? 0.1, t = o.t;
    const total = a + hold + rel, end = t + total + 0.03;
    const os = ctx.createOscillator(); os.type = o.type || 'sine';
    os.frequency.setValueAtTime(hz(o.f), t);
    if (o.f2) os.frequency.exponentialRampToValueAtTime(hz(o.f2), t + (o.bend || total));
    const g = ctx.createGain(); env(g.gain, t, o.g ?? 0.2, a, hold, rel);
    const nodes = [os, g];
    let last = os;
    if (o.lp) {
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = o.q ?? 0.8;
      fl.frequency.setValueAtTime(hz(o.lp), t);
      if (o.lp2) fl.frequency.exponentialRampToValueAtTime(hz(o.lp2), t + total);
      last.connect(fl); last = fl; nodes.push(fl);
    }
    last.connect(g); g.connect(dest);
    if (o.vibR) {
      const l = ctx.createOscillator(); l.frequency.value = o.vibR;
      const lg = ctx.createGain(); lg.gain.value = o.vibD ?? 10;
      l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(end); nodes.push(l, lg);
    }
    os.start(t); release(os, nodes, end);
    return end;
  }

  // Filtered noise voice. o: type(filter) f f2 q t a hold rel g
  function noise(dest, o) {
    const a = o.a ?? 0.002, hold = o.hold ?? 0, rel = o.rel ?? 0.1, t = o.t;
    const total = a + hold + rel, end = t + total + 0.03;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = o.type || 'bandpass'; fl.Q.value = o.q ?? 1;
    fl.frequency.setValueAtTime(hz(o.f || 1000), t);
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(hz(o.f2), t + total);
    const g = ctx.createGain(); env(g.gain, t, o.g ?? 0.2, a, hold, rel);
    s.connect(fl); fl.connect(g); g.connect(dest);
    s.start(t, Math.random() * 1.5); release(s, [s, fl, g], end);
    return end;
  }

  // Two-operator FM voice. o: f ratio index idxRel t a hold rel g
  function fm(dest, o) {
    const a = o.a ?? 0.003, hold = o.hold ?? 0, rel = o.rel ?? 0.3, t = o.t;
    const end = t + a + hold + rel + 0.03, f = hz(o.f);
    const car = ctx.createOscillator(); car.frequency.setValueAtTime(f, t);
    const mod = ctx.createOscillator(); mod.frequency.setValueAtTime(hz(f * (o.ratio ?? 2)), t);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime((o.index ?? 1) * f, t);
    mg.gain.exponentialRampToValueAtTime(Math.max(0.01, f * 0.02), t + (o.idxRel ?? 0.1));
    const g = ctx.createGain(); env(g.gain, t, o.g ?? 0.2, a, hold, rel);
    mod.connect(mg); mg.connect(car.frequency); car.connect(g); g.connect(dest);
    mod.start(t); mod.stop(end); car.start(t); release(car, [car, mod, mg, g], end);
    return end;
  }

  // ---- instruments --------------------------------------------------------

  function steel(dest, t, f, dur, g) { // steel pan: FM body plus a ringing octave partial
    const rel = clamp(dur * 1.6, 0.22, 0.6);
    fm(dest, { t, f, ratio: 2, index: 1.3, idxRel: 0.14, rel, g: g * 0.82 });
    osc(dest, { t, f: f * 2.005, rel: rel * 0.6, g: g * 0.18 });
  }
  function marimba(dest, t, f, dur, g) {
    fm(dest, { t, f, ratio: 4, index: 0.9, idxRel: 0.035, rel: clamp(dur * 1.5, 0.2, 0.55), g });
  }
  function bell(dest, t, f, rel, g) {
    fm(dest, { t, f, ratio: 3.01, index: 1.1, idxRel: rel * 0.5, rel, g });
  }
  function strum(dest, t, freqs, up, g, len) { // ukulele: four plucked strings through one filter
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 1.2;
    fl.frequency.setValueAtTime(4200, t); fl.frequency.exponentialRampToValueAtTime(1100, t + len);
    fl.connect(dest);
    const nodes = [fl]; let lastOsc = null;
    const n = freqs.length;
    for (let i = 0; i < n; i++) {
      const st = t + (up ? n - 1 - i : i) * 0.009;
      const os = ctx.createOscillator(); os.type = 'triangle'; os.frequency.setValueAtTime(freqs[i], st);
      const gg = ctx.createGain(); env(gg.gain, st, g, 0.003, 0, len);
      os.connect(gg); gg.connect(fl); os.start(st); os.stop(t + len + 0.08);
      nodes.push(os, gg); lastOsc = os;
    }
    if (lastOsc) lastOsc.onended = () => { for (const x of nodes) { try { x.disconnect(); } catch (e) { /* gone */ } } };
  }
  function bass(dest, t, midi, dur, g) {
    const f = midiToFreq(midi);
    osc(dest, { t, type: 'triangle', f, a: 0.006, hold: dur * 0.35, rel: Math.max(0.08, dur * 0.6), g });
    osc(dest, { t, type: 'square', f, a: 0.006, rel: Math.max(0.08, dur * 0.7), g: g * 0.22, lp: 900, lp2: 300 });
  }
  function kick(dest, t, g) { osc(dest, { t, f: 150, f2: 45, bend: 0.09, a: 0.002, rel: 0.2, g }); }
  function snare(dest, t, g) {
    noise(dest, { t, type: 'bandpass', f: 1900, q: 0.7, rel: 0.11, g });
    osc(dest, { t, type: 'triangle', f: 340, f2: 210, rel: 0.06, g: g * 0.6 });
  }
  function rim(dest, t, g) { osc(dest, { t, type: 'square', f: 820, a: 0.001, rel: 0.035, g, lp: 3000 }); }
  function shaker(dest, t, g) { noise(dest, { t, type: 'highpass', f: 6500, q: 0.5, a: 0.006, rel: 0.045, g }); }
  function conga(dest, t, f, g) { osc(dest, { t, f: f * 1.18, f2: f, bend: 0.04, a: 0.002, rel: 0.17, g }); }

  // ---- sequencer ----------------------------------------------------------
  // Peak gains inside a track (race, worst case all at once):
  //   kick .22 + snare .13 + shaker .04 + conga .10 + bass .20 + uke 4x.035
  //   + lead .20 + layer .07 = 1.10, times musicBus 0.7 = 0.77 before the limiter.
  //   One-shots peak at 0.3 to 0.6 on a 0.95 bus, the lead at 0.14, so sfx sit on top.

  const ARP = [0, 2, 1, 3, 2, 1, 3, 2];

  function playStep(m, step, t, sd) {
    const d = m.def, out = m.gain, bar = (step / 16) | 0, s = step & 15, ch = d.chords[bar];
    const ev = d.lead[step];
    if (ev) (d.voice === 'steel' ? steel : marimba)(out, t, ev.f, ev.len * sd, d.voice === 'steel' ? 0.2 : 0.17);
    const layer = clamp((intensity - 0.3) / 0.7, 0, 1);
    if (layer > 0.02) { // final-lap layer: sparkling 16th arpeggio and driving shaker
      osc(out, { t, type: 'square', f: ch.ukeF[ARP[step & 7] % ch.ukeF.length] * 2, a: 0.002, rel: 0.07, g: 0.045 * layer, lp: 5000 });
      if (s & 1) shaker(out, t, 0.025 * layer);
    }
    if (m.name === 'race') stepRace(out, bar, s, ch, t, sd);
    else if (m.name === 'menu') stepMenu(out, bar, s, ch, t, sd);
    else stepResults(out, bar, s, ch, t, sd);
  }

  function stepRace(out, bar, s, ch, t, sd) {
    const B = bar >= 16, fill = (bar & 7) === 7 && s >= 8;
    // ukulele: off-beat skank in A, island strum in B
    if (!B) {
      if (s === 2 || s === 6 || s === 10 || s === 14) strum(out, t, ch.ukeF, false, 0.035, 0.16);
      else if (s === 11) strum(out, t, ch.ukeF, true, 0.02, 0.09);
    } else if (s === 0 || s === 4 || s === 12) strum(out, t, ch.ukeF, false, s === 0 ? 0.035 : 0.03, 0.2);
    else if (s === 6 || s === 10 || s === 14) strum(out, t, ch.ukeF, true, 0.028, 0.13);
    // bass
    const r = ch.bass;
    if (!B) {
      if (s === 0) bass(out, t, r, sd * 3, 0.2);
      else if (s === 6) bass(out, t, r + 12, sd * 2, 0.16);
      else if (s === 8) bass(out, t, r + 7, sd * 3, 0.18);
      else if (s === 12) bass(out, t, r, sd * 2, 0.18);
      else if (s === 14) bass(out, t, r + 7, sd * 2, 0.15);
    } else if (s === 0) bass(out, t, r, sd * 4, 0.2);
    else if (s === 4) bass(out, t, r + 12, sd * 2, 0.15);
    else if (s === 6) bass(out, t, r, sd * 2, 0.17);
    else if (s === 10) bass(out, t, r + 7, sd * 2, 0.17);
    else if (s === 12) bass(out, t, r + 12, sd * 2, 0.15);
    else if (s === 14) bass(out, t, r + ch.third, sd * 2, 0.15);
    // drums
    if (s === 0 || s === 8 || (!B && s === 10) || (B && (s === 3 || s === 11))) kick(out, t, s === 0 ? 0.22 : 0.19);
    if (s === 4 || s === 12) { if (!fill) snare(out, t, 0.13); }
    if (!(s & 1)) shaker(out, t, (s & 3) === 2 ? 0.04 : 0.022);
    if (fill) {
      const hit = { 8: 330, 10: 330, 11: 247, 12: 330, 14: 247, 15: 220 }[s];
      if (hit) conga(out, t, hit, 0.1);
    } else if ((bar & 7) === 3) {
      if (s === 13) conga(out, t, 247, 0.08); else if (s === 15) conga(out, t, 330, 0.09);
    } else if (B) {
      if (s === 7) conga(out, t, 330, 0.06); else if (s === 15) conga(out, t, 247, 0.06);
    }
  }

  function stepMenu(out, bar, s, ch, t, sd) {
    if (s === 0 || s === 8) strum(out, t, ch.ukeF, false, 0.036, 0.5);
    else if (s === 6 || s === 14) strum(out, t, ch.ukeF, true, 0.024, 0.22);
    else if (s === 12) strum(out, t, ch.ukeF, false, 0.026, 0.3);
    if (s === 0) bass(out, t, ch.bass, sd * 6, 0.18);
    else if (s === 8) bass(out, t, ch.bass + 7, sd * 4, 0.14);
    else if (s === 14) bass(out, t, ch.bass, sd * 2, 0.11);
    if (s === 0 || s === 10) kick(out, t, 0.13);
    if (s === 4 || s === 12) rim(out, t, 0.05);
    if (!(s & 1)) shaker(out, t, (s & 3) === 2 ? 0.028 : 0.014);
    if ((bar & 7) === 7 && (s === 13 || s === 15)) conga(out, t, s === 13 ? 247 : 330, 0.06);
  }

  function stepResults(out, bar, s, ch, t, sd) {
    if (s === 4 || s === 12) strum(out, t, ch.ukeF, false, 0.035, 0.22);
    else if (s === 2 || s === 6 || s === 10 || s === 14) strum(out, t, ch.ukeF, true, 0.026, 0.12);
    if (s === 0) bass(out, t, ch.bass, sd * 3, 0.2);
    else if (s === 6) bass(out, t, ch.bass + 7, sd * 2, 0.16);
    else if (s === 8) bass(out, t, ch.bass + 12, sd * 3, 0.17);
    else if (s === 14) bass(out, t, ch.bass + 7, sd * 2, 0.15);
    if (s === 0 || s === 8) kick(out, t, 0.2);
    if (s === 4 || s === 12) snare(out, t, 0.1);
    if (!(s & 1)) shaker(out, t, (s & 3) === 2 ? 0.035 : 0.018);
    if ((bar & 3) === 3 && (s === 11 || s === 14 || s === 15)) conga(out, t, s === 14 ? 247 : 330, 0.08);
  }

  function startTrack(name) {
    const now = ctx.currentTime;
    if (cur) {
      const old = cur.gain;
      old.gain.cancelScheduledValues(now);
      old.gain.setTargetAtTime(0, now, 0.13); // about 0.5 s to silence
      cleanups.push({ t: now + 0.9 + LOOKAHEAD_HIDDEN, nodes: [old] });
      cur = null;
    }
    if (!name) return;
    const def = tracks()[name]; if (!def) return;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(1, now + 0.5);
    g.connect(musicBus);
    cur = { name, def, gain: g, step: 0, nextTime: now + 0.06 };
  }

  function tick() {
    if (!ctx || dead) return;
    const now = ctx.currentTime;
    for (let i = cleanups.length - 1; i >= 0; i--) {
      if (cleanups[i].t <= now) {
        const c = cleanups[i]; cleanups.splice(i, 1);
        if (c.fn) { try { c.fn(); } catch (e) { /* keep going */ } }
        for (const n of c.nodes || []) { try { n.disconnect(); } catch (e) { /* gone */ } }
      }
    }
    radioTick(now);
    if (eng.on && now - eng.lastCall > 0.6) engineSet(false, 0, 0); // caller stopped updating
    if (eng.nodes && !eng.on && eng.offSince >= 0 && now - eng.offSince > 1.5) killEngine();
    if (srf.nodes && srf.zeroSince >= 0 && now - srf.zeroSince > 4) killSurf();
    const m = cur;
    if (!m || ctx.state === 'suspended' || ctx.state === 'closed') return;
    const sd = 15 / (m.def.bpm * (1 + 0.08 * intensity)); // one 16th
    if (m.nextTime < now - 0.02) { // we were stalled: skip ahead, keep song position, play nothing late
      const skip = Math.ceil((now + 0.02 - m.nextTime) / sd);
      m.step = (m.step + skip) % m.def.steps; m.nextTime += skip * sd;
    }
    const hidden = typeof document !== 'undefined' && document.hidden;
    const horizon = now + (hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD);
    let guard = 0;
    while (m.nextTime < horizon && guard++ < 48) {
      const t = Math.max(now, m.nextTime) + ((m.step & 1) ? m.def.swing * sd : 0);
      playStep(m, m.step, t, sd);
      m.step = (m.step + 1) % m.def.steps; m.nextTime += sd;
    }
  }

  // ---- radio (recorded tracks) -----------------------------------------------
  // Deck states: idle -> loading -> playing -> fading -> idle; 'blocked' = play() was
  // refused by the autoplay policy and is retried on the next resume().

  function ensureRadio() {
    if (rad.ready) return rad.ok;
    rad.ready = true;
    if (typeof Audio === 'undefined' || !ctx.createMediaElementSource) return false;
    rad.shelf = ctx.createBiquadFilter(); rad.shelf.type = 'highshelf'; rad.shelf.frequency.value = 3200;
    rad.bus = ctx.createGain();
    rad.bus.connect(rad.shelf); rad.shelf.connect(musicBus);
    for (let i = 0; i < 2; i++) {
      const el = new Audio(); el.preload = 'auto';
      const src = ctx.createMediaElementSource(el);
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(g); g.connect(rad.bus);
      const deck = { el, g, track: null, role: null, state: 'idle', token: 0, since: 0, kick: 0 };
      el.addEventListener('ended', safe(() => { if (rad.cur === deck && deck.state === 'playing') radioAdvance(); }));
      el.addEventListener('error', safe(() => { if (el.error) radioFailed(deck, deck.token); }));
      rad.decks.push(deck);
    }
    rad.ok = true;
    applyIntensity();
    return true;
  }

  function applyIntensity() {
    if (!rad.ok) return;
    const now = ctx.currentTime;
    rad.bus.gain.setTargetAtTime(0.82 + 0.18 * intensity, now, 0.25);   // a little louder...
    rad.shelf.gain.setTargetAtTime(4 * intensity, now, 0.25);           // ...and brighter on the final lap
  }

  function chooseTrack(role) {
    if (rad.forced) { const t = rad.forced; rad.forced = null; if (!rad.failed.has(t.id)) return t; }
    const pool = TRACKS.filter((t) => t.role === role && !rad.failed.has(t.id));
    if (!pool.length) return null;
    if (role !== 'race') return pool[0];
    for (;;) {
      if (!rad.queue.length) { // reshuffle, never the same track twice in a row
        const q = pool.slice();
        for (let i = q.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [q[i], q[j]] = [q[j], q[i]]; }
        if (q.length > 1 && q[0] === rad.last) q.push(q.shift());
        rad.queue = q;
      }
      const t = rad.queue.shift();
      if (!rad.failed.has(t.id)) return t;
    }
  }

  function deckOff(deck) { // fade a deck out and park it
    if (!deck || deck.state === 'idle') return;
    const now = ctx.currentTime, tok = deck.token;
    if (deck.state !== 'playing') { // nothing audible yet
      deck.state = 'idle'; deck.g.gain.cancelScheduledValues(now); deck.g.gain.setValueAtTime(0, now);
      try { deck.el.pause(); } catch (e) { /* fine */ }
      return;
    }
    deck.state = 'fading';
    deck.g.gain.cancelScheduledValues(now);
    deck.g.gain.setTargetAtTime(0, now, XFADE * 0.3);
    cleanups.push({ t: now + XFADE * 1.6, fn: () => {
      if (deck.token !== tok || deck.state !== 'fading') return;
      deck.state = 'idle'; deck.el.pause();
    } });
  }

  function radioStop() { const d = rad.cur; rad.cur = null; rad.info = null; deckOff(d); }

  function radioPlay(tr, role) {
    const now = ctx.currentTime, old = rad.cur;
    rad.cur = null; deckOff(old);
    const free = rad.decks.filter((d) => d !== old);
    const deck = free.find((d) => d.state === 'idle') || free[0];
    deck.token++; deck.track = tr; deck.role = role; deck.state = 'loading'; deck.since = now;
    deck.fadeIn = old && old.state === 'fading' ? XFADE : 0.35;
    deck.g.gain.cancelScheduledValues(now); deck.g.gain.setValueAtTime(0, now);
    try { deck.el.pause(); } catch (e) { /* fine */ }
    deck.el.loop = role !== 'race';
    deck.el.src = tr.url;
    rad.cur = deck;
    radioTryPlay(deck);
  }

  function radioTryPlay(deck) {
    const tok = deck.token;
    deck.state = 'loading'; deck.since = ctx.currentTime;
    let pr = null;
    try { pr = deck.el.play(); } catch (e) { radioFailed(deck, tok); return; }
    if (pr && pr.then) pr.then(safe(() => radioStarted(deck, tok)), safe((e) => radioRejected(deck, tok, e)));
    else radioStarted(deck, tok);
  }

  function radioStarted(deck, tok) {
    if (tok !== deck.token || rad.cur !== deck || deck.state !== 'loading') return;
    const now = ctx.currentTime, tr = deck.track;
    deck.state = 'playing';
    deck.g.gain.cancelScheduledValues(now); deck.g.gain.setValueAtTime(0, now);
    deck.g.gain.linearRampToValueAtTime(tr.gain, now + deck.fadeIn);
    if (cur) startTrack(null); // procedural stand-in no longer needed
    if (tr.role === 'race') { rad.last = tr; playSfx('tune', { volume: 0.55 }); }
    rad.info = { title: tr.title, artist: tr.artist, file: tr.file, licence: tr.licence, role: tr.role, id: tr.id };
    const cb = api && api.onTrackChange;
    if (typeof cb === 'function') { try { cb({ ...rad.info }); } catch (e) { /* listener's problem */ } }
  }

  function proceduralFallback(name) {
    if (name && (!cur || cur.name !== name)) startTrack(name);
  }

  function radioRejected(deck, tok, err) {
    if (tok !== deck.token || rad.cur !== deck || deck.state !== 'loading') return;
    if (err && err.name === 'NotAllowedError') { // autoplay policy: wait for the next gesture
      deck.state = 'blocked'; proceduralFallback(wanted);
      return;
    }
    radioFailed(deck, tok);
  }

  function radioFailed(deck, tok) { // file missing, undecodable or too slow: never try it again
    if (tok !== deck.token || rad.cur !== deck || deck.state === 'idle' || deck.state === 'fading') return;
    rad.failed.add(deck.track.id);
    deckOff(deck); rad.cur = null; rad.info = null;
    playWanted();
  }

  function radioAdvance() { // next track of the race playlist
    const tr = chooseTrack('race');
    if (tr) radioPlay(tr, 'race'); else { radioStop(); proceduralFallback(wanted); }
  }

  // Start whatever `wanted` asks for: a radio track if one is playable, else the procedural song.
  function playWanted() {
    const name = wanted;
    if (!name) { radioStop(); if (cur) startTrack(null); return; }
    const tr = ensureRadio() ? chooseTrack(name) : null;
    if (tr) {
      if (cur && cur.name !== name) startTrack(null);
      radioPlay(tr, name);
    } else { radioStop(); proceduralFallback(name); }
  }

  function radioTick(now) {
    const d = rad.cur; if (!d) return;
    const el = d.el;
    if (d.state === 'loading') {
      if (now - d.since > LOAD_TIMEOUT) radioFailed(d, d.token);
    } else if (d.state === 'playing') {
      if (d.role === 'race' && isFinite(el.duration) && el.duration > 10 && el.duration - el.currentTime < XFADE + 0.25) {
        radioAdvance(); // crossfade into the next track just before this one ends
      } else if (el.paused && !el.ended && now - d.kick > 1) { // paused from outside (media keys etc.)
        d.kick = now; const pr = el.play(); if (pr && pr.catch) pr.catch(() => {});
      }
    }
  }

  // ---- engine and ambience --------------------------------------------------

  function buildEngine() {
    const n = {};
    n.o1 = ctx.createOscillator(); n.o1.type = 'sawtooth'; n.o1.frequency.value = 58;
    n.o2 = ctx.createOscillator(); n.o2.type = 'square'; n.o2.frequency.value = 117;
    n.g1 = ctx.createGain(); n.g1.gain.value = 0.6;
    n.g2 = ctx.createGain(); n.g2.gain.value = 0.25;
    n.lp = ctx.createBiquadFilter(); n.lp.type = 'lowpass'; n.lp.Q.value = 4; n.lp.frequency.value = 500;
    n.am = ctx.createGain(); n.am.gain.value = 0.55; // putt-putt amplitude wobble
    n.lfo = ctx.createOscillator(); n.lfo.type = 'square'; n.lfo.frequency.value = 29;
    n.lfoG = ctx.createGain(); n.lfoG.gain.value = 0.4;
    n.ns = ctx.createBufferSource(); n.ns.buffer = noiseBuf; n.ns.loop = true;
    n.bp = ctx.createBiquadFilter(); n.bp.type = 'bandpass'; n.bp.Q.value = 1.2; n.bp.frequency.value = 500;
    n.grit = ctx.createGain(); n.grit.gain.value = 0;
    n.out = ctx.createGain(); n.out.gain.value = 0;
    n.o1.connect(n.g1); n.o2.connect(n.g2); n.g1.connect(n.lp); n.g2.connect(n.lp);
    n.lp.connect(n.am); n.lfo.connect(n.lfoG); n.lfoG.connect(n.am.gain);
    n.ns.connect(n.bp); n.bp.connect(n.grit); n.grit.connect(n.am);
    n.am.connect(n.out); n.out.connect(engBus);
    n.o1.start(); n.o2.start(); n.lfo.start(); n.ns.start();
    eng.nodes = n;
  }
  function killGroup(n, sources) {
    for (const k of sources) { try { n[k].stop(); } catch (e) { /* not started */ } }
    for (const k of Object.keys(n)) { try { n[k].disconnect(); } catch (e) { /* gone */ } }
  }
  function killEngine() { killGroup(eng.nodes, ['o1', 'o2', 'lfo', 'ns']); eng.nodes = null; eng.offSince = -1; }

  function engineSet(on, speed, throttle) {
    on = !!on; eng.on = on;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (on) eng.lastCall = now;
    if (on && !eng.nodes) buildEngine();
    if (!eng.nodes) return;
    if (on === eng.prevOn && now - eng.last < 0.03) return; // at most ~30 updates per second
    eng.last = now; eng.prevOn = on;
    if (on) eng.offSince = -1; else if (eng.offSince < 0) eng.offSince = now;
    const n = eng.nodes, k = 0.06;
    const s = clamp(num(speed, 0), 0, 1), th = clamp(num(throttle, 0), 0, 1);
    const f = 58 + 150 * Math.pow(s, 0.85) + 14 * th;
    n.o1.frequency.setTargetAtTime(f, now, k);
    n.o2.frequency.setTargetAtTime(f * 2.01, now, k);
    n.lfo.frequency.setTargetAtTime(f / 2, now, k);
    n.lfoG.gain.setTargetAtTime(0.42 - 0.28 * s, now, k);
    n.lp.frequency.setTargetAtTime(500 + 1600 * s + 1400 * th, now, k);
    n.bp.frequency.setTargetAtTime(f * 8, now, k);
    n.grit.gain.setTargetAtTime(0.3 * th * (0.4 + 0.6 * s), now, k);
    n.out.gain.setTargetAtTime(on ? 0.11 + 0.06 * th + 0.02 * s : 0, now, on ? 0.05 : 0.12);
  }

  function buildSurf() {
    const n = {};
    n.ns = ctx.createBufferSource(); n.ns.buffer = noiseBuf; n.ns.loop = true;
    n.lp = ctx.createBiquadFilter(); n.lp.type = 'lowpass'; n.lp.Q.value = 0.5; n.lp.frequency.value = 750;
    n.wash = ctx.createGain(); n.wash.gain.value = 0.55;
    n.lfo = ctx.createOscillator(); n.lfo.frequency.value = 0.11; // one wave every ~9 s
    n.lfoA = ctx.createGain(); n.lfoA.gain.value = 0.4;
    n.lfoF = ctx.createGain(); n.lfoF.gain.value = 380;
    n.bp = ctx.createBiquadFilter(); n.bp.type = 'bandpass'; n.bp.Q.value = 0.6; n.bp.frequency.value = 2600;
    n.hiss = ctx.createGain(); n.hiss.gain.value = 0.14;
    n.out = ctx.createGain(); n.out.gain.value = 0;
    n.ns.connect(n.lp); n.lp.connect(n.wash); n.wash.connect(n.out);
    n.lfo.connect(n.lfoA); n.lfoA.connect(n.wash.gain); n.lfo.connect(n.lfoF); n.lfoF.connect(n.lp.frequency);
    n.ns.connect(n.bp); n.bp.connect(n.hiss); n.lfoA.connect(n.hiss.gain); n.hiss.connect(n.out);
    n.out.connect(surfBus);
    n.ns.start(); n.lfo.start();
    srf.nodes = n;
  }
  function killSurf() { killGroup(srf.nodes, ['ns', 'lfo']); srf.nodes = null; srf.zeroSince = -1; }
  function surfSet(a) {
    a = clamp(num(a, 0), 0, 1); srf.amount = a;
    if (!ctx) return;
    if (a > 0 && !srf.nodes) buildSurf();
    if (!srf.nodes) return;
    const now = ctx.currentTime;
    if (a > 0) srf.zeroSince = -1; else if (srf.zeroSince < 0) srf.zeroSince = now;
    srf.nodes.out.gain.setTargetAtTime(a * 0.16, now, 0.4);
  }

  // ---- one-shots ------------------------------------------------------------
  // Each builder gets (out, t, p) with p the pitch multiplier and returns its length in seconds.

  const N = (n) => midiToFreq(noteToMidi(n));
  function run(o, t, p, notes, step, fn) { notes.forEach((n, i) => fn(o, t + i * step, N(n) * p, i)); }

  const SFX = {
    select(o, t, p) { osc(o, { t, type: 'triangle', f: 880 * p, f2: 1175 * p, rel: 0.06, g: 0.26 }); return 0.1; },
    confirm(o, t, p) {
      marimba(o, t, 659 * p, 0.2, 0.3); marimba(o, t + 0.07, 988 * p, 0.3, 0.3);
      return 0.5;
    },
    countdown(o, t, p) {
      osc(o, { t, type: 'triangle', f: 440 * p, a: 0.005, hold: 0.14, rel: 0.08, g: 0.3 });
      osc(o, { t, f: 880 * p, a: 0.005, hold: 0.1, rel: 0.08, g: 0.1 });
      return 0.3;
    },
    go(o, t, p) {
      osc(o, { t, type: 'triangle', f: 880 * p, a: 0.005, hold: 0.45, rel: 0.15, g: 0.28 });
      osc(o, { t, f: 1760 * p, a: 0.005, hold: 0.3, rel: 0.2, g: 0.08 });
      run(o, t + 0.05, p, ['A5', 'C#6', 'E6', 'A6'], 0.075, (d, tt, f, i) => bell(d, tt, f, i === 3 ? 0.5 : 0.2, 0.2));
      return 0.9;
    },
    pickup(o, t, p) {
      marimba(o, t, 1319 * p, 0.15, 0.3); marimba(o, t + 0.06, 1976 * p, 0.3, 0.3);
      return 0.5;
    },
    boost(o, t, p) {
      noise(o, { t, type: 'bandpass', f: 300 * p, f2: 3600 * p, q: 1.4, a: 0.08, hold: 0.1, rel: 0.45, g: 0.45 });
      osc(o, { t, type: 'sawtooth', f: 110 * p, f2: 520 * p, a: 0.05, hold: 0.1, rel: 0.4, g: 0.14, lp: 1800 });
      return 0.7;
    },
    bump(o, t, p) {
      osc(o, { t, f: 150 * p, f2: 50 * p, bend: 0.12, a: 0.002, rel: 0.17, g: 0.5 });
      noise(o, { t, type: 'lowpass', f: 900 * p, rel: 0.07, g: 0.3 });
      return 0.25;
    },
    wall(o, t, p) {
      osc(o, { t, f: 95 * p, f2: 40 * p, a: 0.002, rel: 0.2, g: 0.45 });
      noise(o, { t, type: 'bandpass', f: 1100 * p, f2: 600 * p, q: 2.5, a: 0.01, hold: 0.08, rel: 0.2, g: 0.35 });
      return 0.35;
    },
    splash(o, t, p) {
      noise(o, { t, type: 'lowpass', f: 3200 * p, f2: 350 * p, q: 0.7, a: 0.02, hold: 0.08, rel: 0.6, g: 0.5 });
      osc(o, { t, f: 320 * p, f2: 70 * p, a: 0.004, rel: 0.25, g: 0.35 });
      for (let i = 0; i < 4; i++) noise(o, { t: t + 0.18 + i * 0.07 + Math.random() * 0.03, type: 'bandpass', f: (2500 + Math.random() * 2500) * p, q: 6, rel: 0.05, g: 0.12 });
      return 0.8;
    },
    respawn(o, t, p) {
      osc(o, { t, f: 280 * p, f2: 1300 * p, a: 0.003, rel: 0.12, g: 0.3 });
      run(o, t + 0.08, p, ['E6', 'A6', 'C#7', 'E7'], 0.055, (d, tt, f) => bell(d, tt, f, 0.3, 0.14));
      return 0.6;
    },
    drift(o, t, p) {
      osc(o, { t, type: 'sawtooth', f: 1050 * p, f2: 880 * p, a: 0.02, hold: 0.12, rel: 0.16, g: 0.09, lp: 3200, q: 6, vibR: 23, vibD: 45 });
      osc(o, { t, type: 'triangle', f: 1130 * p, f2: 960 * p, a: 0.02, hold: 0.12, rel: 0.16, g: 0.09 });
      noise(o, { t, type: 'bandpass', f: 2400 * p, q: 3, a: 0.02, hold: 0.1, rel: 0.15, g: 0.12 });
      return 0.35;
    },
    ejectReady(o, t, p) {
      run(o, t, p, ['C5', 'E5', 'G5', 'C6', 'E6', 'G6'], 0.06, (d, tt, f) => {
        osc(d, { t: tt, type: 'square', f, a: 0.003, rel: 0.09, g: 0.11, lp: 4500 });
        bell(d, tt, f * 2, 0.15, 0.08);
      });
      const e = t + 0.36;
      for (const n of ['C6', 'E6', 'G6', 'C7']) bell(o, e, N(n) * p, 0.55, 0.09);
      noise(o, { t, type: 'bandpass', f: 800 * p, f2: 7000 * p, q: 2, a: 0.3, rel: 0.25, g: 0.14 });
      return 1.0;
    },
    eject(o, t, p) {
      noise(o, { t, type: 'lowpass', f: 5000, f2: 250, a: 0.001, rel: 0.28, g: 0.6 });
      osc(o, { t, f: 220 * p, f2: 40 * p, a: 0.001, rel: 0.22, g: 0.5 });
      osc(o, { t: t + 0.03, f: 480 * p, f2: 3000 * p, a: 0.03, hold: 0.45, rel: 0.3, g: 0.17, vibR: 11, vibD: 25 });
      noise(o, { t: t + 0.03, type: 'bandpass', f: 1500 * p, f2: 5500 * p, q: 1.5, a: 0.04, hold: 0.3, rel: 0.4, g: 0.16 });
      return 0.85;
    },
    land(o, t, p) {
      osc(o, { t, f: 115 * p, f2: 45 * p, a: 0.002, rel: 0.14, g: 0.4 });
      noise(o, { t, type: 'bandpass', f: 2200 * p, f2: 1200 * p, q: 0.8, a: 0.004, rel: 0.2, g: 0.22 });
      return 0.25;
    },
    punch(o, t, p) {
      const v = p * (0.88 + Math.random() * 0.26);
      osc(o, { t, f: 190 * v, f2: 45 * v, bend: 0.11, a: 0.001, rel: 0.16, g: 0.6 });
      noise(o, { t, type: 'bandpass', f: (950 + Math.random() * 400) * v, q: 0.8, a: 0.001, rel: 0.075, g: 0.5 });
      noise(o, { t, type: 'highpass', f: 3500, a: 0.001, rel: 0.02, g: 0.2 });
      return 0.22;
    },
    crack(o, t, p) {
      for (const dt of [0, 0.028, 0.065, 0.12]) {
        noise(o, { t: t + dt + Math.random() * 0.012, type: 'highpass', f: (2400 + Math.random() * 2600) * p, q: 2, a: 0.001, rel: 0.03, g: dt ? 0.25 : 0.4 });
      }
      osc(o, { t, type: 'triangle', f: 720 * p, f2: 260 * p, a: 0.001, rel: 0.05, g: 0.3 });
      return 0.22;
    },
    explode(o, t, p) {
      osc(o, { t, f: 125 * p, f2: 30 * p, a: 0.002, rel: 0.7, g: 0.55 });                           // boom
      noise(o, { t, type: 'lowpass', f: 1400 * p, f2: 80, a: 0.002, rel: 0.8, g: 0.45 });
      noise(o, { t, type: 'bandpass', f: 500 * p, f2: 1900 * p, q: 4, a: 0.01, hold: 0.05, rel: 0.25, g: 0.4 }); // splat
      osc(o, { t: t + 0.02, f: 420 * p, f2: 140 * p, a: 0.005, rel: 0.18, g: 0.25 });
      for (let i = 0; i < 7; i++) {                                                                 // clatter
        osc(o, { t: t + 0.2 + i * 0.1 + Math.random() * 0.05, type: 'triangle', f: (800 + Math.random() * 1700) * p, a: 0.001, rel: 0.05, g: 0.16 * (1 - i / 9) });
      }
      return 1.1;
    },
    ko(o, t, p) {
      osc(o, { t, f: 1650 * p, f2: 330 * p, a: 0.02, hold: 0.7, rel: 0.2, g: 0.24, vibR: 7, vibD: 22 });
      osc(o, { t, type: 'triangle', f: 3300 * p, f2: 660 * p, a: 0.02, hold: 0.7, rel: 0.2, g: 0.04 });
      osc(o, { t: t + 0.92, f: 180 * p, f2: 90 * p, a: 0.002, rel: 0.12, g: 0.3 });
      return 1.15;
    },
    lap(o, t, p) {
      run(o, t, p, ['D5', 'F#5', 'A5', 'D6'], 0.08, (d, tt, f, i) => steel(d, tt, f, i === 3 ? 0.3 : 0.1, 0.26));
      return 0.75;
    },
    finalLap(o, t, p) {
      run(o, t, p, ['A5', 'A5', 'A5', 'D6', 'A5', 'D6', 'F#6'], 0.085, (d, tt, f, i) => {
        osc(d, { t: tt, type: 'square', f, a: 0.003, hold: i === 6 ? 0.2 : 0.03, rel: i === 6 ? 0.25 : 0.05, g: 0.12, lp: 5000 });
        bell(d, tt, f, i === 6 ? 0.4 : 0.1, 0.1);
      });
      return 1.1;
    },
    finish(o, t, p) {
      const brass = (tt, n, hold, g) => {
        const f = N(n) * p;
        osc(o, { t: tt, type: 'sawtooth', f, a: 0.02, hold, rel: 0.12, g, lp: 2600, lp2: 1300 });
        bell(o, tt, f * 2, Math.max(0.15, hold + 0.1), g * 0.5);
      };
      brass(t, 'D5', 0.08, 0.13); brass(t + 0.15, 'F#5', 0.08, 0.13); brass(t + 0.3, 'A5', 0.08, 0.13);
      brass(t + 0.45, 'D6', 0.24, 0.14);
      brass(t + 0.8, 'B5', 0.09, 0.13); brass(t + 0.95, 'D6', 0.09, 0.13); brass(t + 1.1, 'E6', 0.09, 0.13);
      for (const n of ['A5', 'D6', 'F#6']) brass(t + 1.25, n, 0.6, 0.085);
      osc(o, { t: t + 1.25, f: 150, f2: 45, bend: 0.1, a: 0.002, rel: 0.25, g: 0.3 });
      noise(o, { t: t + 1.25, type: 'highpass', f: 5000, a: 0.003, rel: 0.7, g: 0.1 });
      return 2.05;
    },
    lose(o, t, p) {
      const wah = (tt, n, hold) => {
        const f = N(n) * p;
        osc(o, { t: tt, type: 'sawtooth', f, f2: f * 0.94, a: 0.04, hold, rel: 0.12, g: 0.2, lp: 500, lp2: 1100, q: 3, vibR: 5.5, vibD: f * 0.012 });
      };
      wah(t, 'F4', 0.22); wah(t + 0.4, 'E4', 0.22); wah(t + 0.8, 'Eb4', 0.22); wah(t + 1.2, 'D4', 0.7);
      return 2.1;
    },
    tune(o, t, p) { // car radio retune: static burst, a heterodyne whistle and two clicks
      noise(o, { t, type: 'bandpass', f: 2600 * p, f2: 1200 * p, q: 0.6, a: 0.01, hold: 0.16, rel: 0.12, g: 0.2 });
      noise(o, { t, type: 'highpass', f: 5200, q: 0.5, a: 0.005, hold: 0.1, rel: 0.1, g: 0.07 });
      osc(o, { t: t + 0.02, f: 2900 * p, f2: 520 * p, bend: 0.14, a: 0.01, hold: 0.06, rel: 0.1, g: 0.05 });
      osc(o, { t: t + 0.15, f: 700 * p, f2: 1900 * p, bend: 0.09, a: 0.01, hold: 0.03, rel: 0.07, g: 0.04 });
      noise(o, { t, type: 'lowpass', f: 1500, a: 0.001, rel: 0.012, g: 0.3 });
      noise(o, { t: t + 0.27, type: 'lowpass', f: 1800, a: 0.001, rel: 0.012, g: 0.25 });
      return 0.35;
    },
    overtake(o, t, p) {
      osc(o, { t, f: 1047 * p, a: 0.003, rel: 0.05, g: 0.18 });
      osc(o, { t: t + 0.055, f: 1568 * p, a: 0.003, rel: 0.08, g: 0.18 });
      return 0.2;
    },
  };

  function playSfx(name, opts) {
    const build = Object.prototype.hasOwnProperty.call(SFX, name) ? SFX[name] : null;
    if (!ctx || !build || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    if (lastSfx[name] !== undefined && now - lastSfx[name] < 0.02) return; // same frame repeat
    for (let i = sfxEnds.length - 1; i >= 0; i--) if (sfxEnds[i] <= now) sfxEnds.splice(i, 1);
    if (sfxEnds.length >= MAX_SFX) return;
    lastSfx[name] = now;
    opts = opts || {};
    const out = ctx.createGain(); out.gain.value = clamp(num(opts.volume, 1), 0, 1);
    const nodes = [out];
    const pan = clamp(num(opts.pan, 0), -1, 1);
    if (pan !== 0 && ctx.createStereoPanner) {
      const pn = ctx.createStereoPanner(); pn.pan.value = pan;
      out.connect(pn); pn.connect(sfxBus); nodes.push(pn);
    } else out.connect(sfxBus);
    const len = build(out, now + 0.005, clamp(num(opts.pitch, 1), 0.25, 4));
    sfxEnds.push(now + len);
    cleanups.push({ t: now + len + 0.3, nodes });
  }

  // ---- context --------------------------------------------------------------

  function applyMaster() {
    if (master) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.02);
  }

  function init() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) { dead = true; return false; }
    ctx = new AC();
    const len = Math.floor(ctx.sampleRate * 2);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    comp = ctx.createDynamicsCompressor(); // limiter-ish
    comp.threshold.value = -6; comp.knee.value = 6; comp.ratio.value = 12;
    comp.attack.value = 0.003; comp.release.value = 0.18;
    master = ctx.createGain(); master.gain.value = muted ? 0 : volume;
    comp.connect(master); master.connect(ctx.destination);
    const bus = (g) => { const n = ctx.createGain(); n.gain.value = g; n.connect(comp); return n; };
    musicBus = bus(0.7); sfxBus = bus(0.95); engBus = bus(1); surfBus = bus(1);
    timer = setInterval(() => { try { tick(); } catch (e) { /* never throw from the timer */ } }, TICK_MS);
    if (timer && timer.unref) timer.unref();
    return true;
  }

  const safe = (fn, fallback) => (...args) => {
    try { return fn(...args); } catch (e) { return typeof fallback === 'function' ? fallback() : fallback; }
  };

  api = {
    resume: safe(() => {
      if (dead) return false;
      if (!ctx && !init()) return false;
      if (ctx.state === 'suspended' && ctx.resume) { const pr = ctx.resume(); if (pr && pr.catch) pr.catch(() => {}); }
      const d = rad.cur;
      if (d && d.state === 'blocked') radioTryPlay(d);            // autoplay was refused: try again
      else if (wanted && !d && (!cur || cur.name !== wanted)) playWanted();
      if (srf.amount > 0) surfSet(srf.amount);
      return true;
    }, false),
    setMuted: safe((m) => { muted = !!m; if (ctx) applyMaster(); }),
    toggleMute: safe(() => { muted = !muted; if (ctx) applyMaster(); return muted; }, () => muted),
    setVolume: safe((v) => { volume = clamp(num(v, volume), 0, 1); if (ctx) applyMaster(); }),
    music: safe((name) => {
      name = name || null;
      if (name && !Object.prototype.hasOwnProperty.call(SONGS, name)) return; // unknown: ignore
      if (name === wanted) return;
      wanted = name; rad.forced = null;
      if (ctx) playWanted();
    }),
    setMusicIntensity: safe((v) => { intensity = clamp(num(v, 0), 0, 1); if (ctx) applyIntensity(); }),
    // radio
    nextTrack: safe(() => { // skip to the next track of the race playlist
      if (ctx && wanted === 'race' && rad.ok && rad.cur) radioAdvance();
      return rad.info ? { ...rad.info } : null;
    }, null),
    playTrack: safe((id) => { // play one specific track (by id, file or title) in its own role
      const tr = TRACKS.find((t) => t.id === id || t.file === id || t.title === id);
      if (!tr) return false;
      wanted = tr.role; rad.forced = tr;
      if (ctx) playWanted();
      return true;
    }, false),
    nowPlaying: safe(() => (rad.info ? { ...rad.info } : null), null),
    onTrackChange: null, // assign (info) => void; called whenever a recorded track starts
    tracks: TRACKS,
    engine: safe((on, speed = 0, throttle = 0) => engineSet(on, speed, throttle)),
    surf: safe((a) => surfSet(a)),
    sfx: safe((name, opts = {}) => playSfx(name, opts)),
    // extras (not required by the game)
    sfxNames: Object.keys(SFX),
    get muted() { return muted; },
    get ready() { return !!ctx; },
    _tracks: tracks, // compiled song data, for tests and tooling
    _seek: safe((t) => { const d = rad.cur; if (d && d.state === 'playing') d.el.currentTime = Math.max(0, t); }), // preview/tests
    _radio: () => ({ // debug view of the radio, for the preview page and tests
      wanted, procedural: cur ? cur.name : null, state: rad.cur ? rad.cur.state : null,
      track: rad.cur && rad.cur.track ? rad.cur.track.id : null,
      time: rad.cur ? rad.cur.el.currentTime : 0, duration: rad.cur ? rad.cur.el.duration : 0,
      failed: [...rad.failed],
    }),
  };
  return api;
}
