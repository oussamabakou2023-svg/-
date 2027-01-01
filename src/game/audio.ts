import pistol from "../assets/sfx/pistol.mp3?inline";
import rifle1 from "../assets/sfx/rifle1.mp3?inline";
import rifle2 from "../assets/sfx/rifle2.mp3?inline";
import rifleFar from "../assets/sfx/rifle_far.mp3?inline";
import smg1 from "../assets/sfx/smg1.mp3?inline";
import smg2 from "../assets/sfx/smg2.mp3?inline";
import shotgun from "../assets/sfx/shotgun.mp3?inline";
import sniper from "../assets/sfx/sniper.mp3?inline";
import far from "../assets/sfx/far.mp3?inline";

const FILES: Record<string, string> = { pistol, rifle1, rifle2, rifle_far: rifleFar, smg1, smg2, shotgun, sniper, far };

export interface Listener {
  x: number;
  z: number;
  yaw: number;
}

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private noise!: AudioBuffer;
  private windGain: GainNode | null = null;
  private voices = 0;
  listener: Listener = { x: 0, z: 0, yaw: 0 };
  volume = 0.8;

  init() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 6;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(comp).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (const [name, url] of Object.entries(FILES)) {
      void fetch(url)
        .then((r) => r.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b))
        .then((b) => this.buffers.set(name, b))
        .catch(() => undefined);
    }
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx) this.master.gain.value = v;
  }

  /** returns [gain, pan, distance] relative to listener */
  private spatial(x?: number, z?: number): [number, number, number] {
    if (x === undefined || z === undefined) return [1, 0, 0];
    const dx = x - this.listener.x;
    const dz = z - this.listener.z;
    const d = Math.hypot(dx, dz);
    const right = dx * Math.cos(this.listener.yaw) - dz * Math.sin(this.listener.yaw);
    return [1 / (1 + d * 0.09), d > 0.5 ? (right / d) * 0.8 : 0, d];
  }

  private out(gain: number, pan: number, cutoff?: number): AudioNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.value = gain;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(this.master);
    if (!cutoff) return g;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = cutoff;
    f.connect(g);
    return f;
  }

  sample(name: string, vol = 1, x?: number, z?: number, rate = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const [g, pan, d] = this.spatial(x, z);
    if (d > 25 && (name.startsWith("rifle") || name.startsWith("smg"))) name = "rifle_far";
    const buf = this.buffers.get(name);
    if (!buf || this.voices > 18) return;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate * (0.95 + Math.random() * 0.1);
    s.connect(this.out(vol * g, pan, d > 8 ? Math.max(1200, 14000 - d * 300) : undefined));
    this.voices++;
    s.onended = () => this.voices--;
    s.start();
  }

  private burst(freq: number, dur: number, vol: number, type: BiquadFilterType = "bandpass", delay = 0, x?: number, z?: number, q = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const [g, pan] = this.spatial(x, z);
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const e = ctx.createGain();
    e.gain.setValueAtTime(vol, t);
    e.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(e).connect(this.out(g, pan));
    s.start(t, Math.random(), dur + 0.05);
  }

  tone(freq: number, dur: number, vol: number, type: OscillatorType = "sine", delay = 0, to?: number, x?: number, z?: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const [g, pan] = this.spatial(x, z);
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const e = ctx.createGain();
    e.gain.setValueAtTime(vol, t);
    e.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(e).connect(this.out(g, pan));
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  step(x?: number, z?: number, vol = 0.25) {
    this.burst(500 + Math.random() * 400, 0.09, vol, "lowpass", 0, x, z);
  }
  reload(dur: number) {
    this.burst(2500, 0.05, 0.5, "bandpass", dur * 0.15, undefined, undefined, 4);
    this.burst(900, 0.08, 0.6, "bandpass", dur * 0.55, undefined, undefined, 3);
    this.burst(3200, 0.04, 0.6, "bandpass", dur * 0.82, undefined, undefined, 5);
    this.burst(1800, 0.06, 0.5, "bandpass", dur * 0.88, undefined, undefined, 3);
  }
  click() {
    this.burst(3500, 0.03, 0.4, "bandpass", 0, undefined, undefined, 6);
  }
  swing() {
    this.burst(1200, 0.18, 0.35, "bandpass", 0, undefined, undefined, 1.5);
  }
  impact(x: number, z: number) {
    this.burst(1500 + Math.random() * 2500, 0.07, 0.35, "bandpass", 0, x, z, 2);
  }
  explosion(x: number, z: number) {
    this.burst(600, 1.4, 1.6, "lowpass", 0, x, z);
    this.burst(3000, 0.25, 0.9, "lowpass", 0, x, z);
    this.tone(90, 0.9, 1.2, "sine", 0, 28, x, z);
  }
  hit(head: boolean) {
    this.tone(head ? 1900 : 1100, head ? 0.18 : 0.06, head ? 0.25 : 0.18, "triangle");
    if (head) this.tone(2850, 0.22, 0.15, "sine", 0.02);
  }
  hurt() {
    this.tone(180, 0.2, 0.5, "sawtooth", 0, 70);
    this.burst(700, 0.15, 0.5, "lowpass");
  }
  beep(x?: number, z?: number) {
    this.tone(1400, 0.09, 0.35, "square", 0, undefined, x, z);
  }
  ui() {
    this.tone(660, 0.07, 0.15, "triangle", 0, 990);
  }
  pickup() {
    this.tone(520, 0.1, 0.25, "triangle");
    this.tone(780, 0.15, 0.25, "triangle", 0.08);
  }
  jingle(win: boolean) {
    const notes = win ? [392, 523, 659, 784] : [392, 330, 277, 196];
    notes.forEach((n, i) => this.tone(n, 0.45, 0.22, "triangle", i * 0.14));
  }

  say(text: string) {
    try {
      if (!("speechSynthesis" in window) || this.volume <= 0) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "ar-SA";
      u.volume = Math.min(1, this.volume);
      u.rate = 1.15;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {
      /* speech unsupported */
    }
  }

  wind(on: boolean) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (on && !this.windGain) {
      const s = ctx.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 320;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0.07;
      s.connect(f).connect(this.windGain).connect(this.master);
      s.start();
    }
    if (this.windGain) this.windGain.gain.value = on ? 0.07 : 0;
  }
}

export const audio = new AudioEngine();
