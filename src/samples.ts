import type { Voice, Cue } from './audio-voice.ts';
import type { engineTargets } from './audio-mix.ts';

// Start and duration in seconds in the gapless sound/drive.mp3 bank.
export const cuts = {
  crash: [0.05, 0.518854],
  nitro: [0.618854, 1.28775],
  metal: [1.956604, 0.267292]
} as const;
const seconds = {rev: 2.22, roadbed: 5.1, drive: 2.27390625};
type Layer = { source: AudioBufferSourceNode, gain: GainNode, filter: BiquadFilterNode };

// Each successful decode replaces only part of the corresponding synth layer.
// No fetch or decoder work is required in the physics or event callbacks.
export class DrivingSamples {
  private motor?: Layer;
  private road?: Layer;
  private bank?: AudioBuffer;

  constructor(private c: AudioContext, private bus: AudioNode) {
    void this.load('rev').then(b => this.motor = this.loop(b)).catch(() => {});
    void this.load('roadbed').then(b => this.road = this.loop(b)).catch(() => {});
    void this.load('drive').then(b => this.bank = b).catch(() => {});
  }

  private async load(name: keyof typeof seconds) {
    const response = await fetch(`${import.meta.env.BASE_URL}sound/${name}.mp3`);
    if (!response.ok) throw Error('Missing driving sample');
    const buffer = await this.c.decodeAudioData(await response.arrayBuffer());
    // Reject partial responses and decoders that leave MP3 padding in the loop.
    if (this.c.state === 'closed' || Math.abs(buffer.duration - seconds[name]) > .005)
      throw Error('Invalid driving sample');
    return buffer;
  }

  private loop(buffer: AudioBuffer): Layer {
    const source = this.c.createBufferSource(), gain = this.c.createGain();
    const filter = this.c.createBiquadFilter();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    filter.type = 'lowpass';
    source.connect(filter).connect(gain).connect(this.bus);
    source.start();
    return {source, gain, filter};
  }

  drive(v: ReturnType<typeof engineTargets>) {
    const t = this.c.currentTime;
    const motor = !!this.motor && v.vehicle !== 'volt';
    if (this.motor) {
      this.motor.gain.gain.setTargetAtTime(motor ? v.engine * 1.68 : 0, t, .065);
      this.motor.source.playbackRate.setTargetAtTime(.5 + v.freq / 128, t, .065);
      this.motor.filter.frequency.setTargetAtTime(750 + v.filter * 2.4, t, .085);
    }
    if (this.road) {
      this.road.gain.gain.setTargetAtTime(v.roll * 1.45, t, .065);
      this.road.filter.frequency.setTargetAtTime(450 + v.rollFrequency * 1.65, t, .08);
      this.road.source.playbackRate.setTargetAtTime(.7 + v.rollFrequency / 4000, t, .09);
    }
    return {motor, road: !!this.road};
  }

  stop() {
    for (const layer of [this.motor, this.road])
      layer?.gain.gain.setTargetAtTime(0, this.c.currentTime, this.c.state === 'running' ? .025 : 0);
  }

  play(voice: Voice, cue: Cue, strength: number) {
    if (!this.bank) return false;
    if (cue === 'boost') voice.sample(this.bank, cuts.nitro, .32, 1.24);
    else if (cue === 'collision' || cue === 'traffic-heavy' || cue === 'traffic-crash') {
      voice.sample(this.bank, strength < .36 ? cuts.metal : cuts.crash,
        .3 + .56 * strength, 1.15 - .29 * strength);
      // Keep the lower, longer body thump of a bus within the same pooled voice.
      if (cue === 'traffic-heavy') voice.tone(.004, .25 + strength * .1, 102, 31, .19, 'triangle');
    } else return false;
    return true;
  }
}
