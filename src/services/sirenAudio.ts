/**
 * Lightweight Web Audio API synthesizer for optional browser ambulance siren.
 * Starts muted by default so it never clashes with the physical Arduino buzzer.
 */
export class SirenAudioController {
  private ctx: AudioContext | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;
  private lfoTimer: number | null = null;
  private enabled = false;
  private emergencyActive = false;
  private hiTone = true;

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.ensureContext();
    }
    this.syncPlayback();
  }

  setEmergencyActive(active: boolean): void {
    if (this.emergencyActive === active) return;
    this.emergencyActive = active;
    this.syncPlayback();
  }

  private ensureContext(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private syncPlayback(): void {
    if (this.enabled && this.emergencyActive) {
      this.startSiren();
    } else {
      this.stopSiren();
    }
  }

  private startSiren(): void {
    this.ensureContext();
    if (!this.ctx || this.oscPrimary) return;

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.12);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(760, now);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(380, now);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc1.start(now);
    osc2.start(now);

    this.oscPrimary = osc1;
    this.oscHarmonic = osc2;
    this.gainNode = gain;
    this.hiTone = true;

    this.lfoTimer = window.setInterval(() => {
      if (!this.ctx || !this.oscPrimary || !this.oscHarmonic) return;
      this.hiTone = !this.hiTone;
      const t = this.ctx.currentTime;
      const targetFreq = this.hiTone ? 780 : 585;
      this.oscPrimary.frequency.setTargetAtTime(targetFreq, t, 0.035);
      this.oscHarmonic.frequency.setTargetAtTime(targetFreq * 0.5, t, 0.035);
    }, 420);
  }

  private stopSiren(): void {
    if (this.lfoTimer !== null) {
      window.clearInterval(this.lfoTimer);
      this.lfoTimer = null;
    }

    if (this.ctx && this.gainNode && this.oscPrimary) {
      const now = this.ctx.currentTime;
      const osc1 = this.oscPrimary;
      const osc2 = this.oscHarmonic;
      const gain = this.gainNode;

      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
        osc1.stop(now + 0.09);
        osc2?.stop(now + 0.09);
      } catch {
        // Ignore already stopped oscillators
      }
    }

    this.oscPrimary = null;
    this.oscHarmonic = null;
    this.gainNode = null;
  }

  dispose(): void {
    this.stopSiren();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
