// All sound is synthesised with WebAudio: no audio files, no network. The context is created
// lazily on the first user gesture (start / jump), so autoplay policies never block the page,
// and every call is guarded so the game plays silently when audio is unavailable.

export function createSound() {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      context = new AudioContextClass();
    } catch {
      return null;
    }
    return context;
  }

  /** Unlock audio on a user gesture; call from a click / key handler. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone({ type = 'sine', from = 440, to = null, at = 0, dur = 0.15, vol = 0.12 }) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + at;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, now);
      if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), now + dur);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  function noise({ at = 0, dur = 0.15, vol = 0.15, low = 400 }) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + at;
      const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = low;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start(now);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    unlock,
    /** The turkey's gobble on start: five quick low blips, falling in pitch. */
    gobble() {
      for (let index = 0; index < 5; index += 1) {
        tone({ type: 'square', from: 320 - index * 28, to: 210 - index * 20, at: index * 0.07, dur: 0.08, vol: 0.07 });
      }
    },
    /** A springy boing on jump. */
    boing() {
      tone({ type: 'sine', from: 220, to: 640, dur: 0.16, vol: 0.12 });
    },
    /** A bright two-note chime on corn. */
    chime() {
      tone({ type: 'sine', from: 880, dur: 0.1, vol: 0.09 });
      tone({ type: 'sine', from: 1318, at: 0.07, dur: 0.14, vol: 0.09 });
    },
    /** A golden arpeggio for golden corn. */
    golden() {
      tone({ type: 'sine', from: 1046, dur: 0.09, vol: 0.09 });
      tone({ type: 'sine', from: 1318, at: 0.06, dur: 0.09, vol: 0.09 });
      tone({ type: 'sine', from: 1760, at: 0.12, dur: 0.16, vol: 0.1 });
    },
    /** A low thud plus the farmer's yell on a hit. */
    thud() {
      tone({ type: 'sine', from: 160, to: 48, dur: 0.22, vol: 0.18 });
      noise({ dur: 0.12, vol: 0.12, low: 300 });
      tone({ type: 'sawtooth', from: 300, to: 140, at: 0.05, dur: 0.28, vol: 0.06 });
    },
    /** A little ascending fanfare on escape. */
    fanfare() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((note, index) => {
        tone({ type: 'triangle', from: note, at: index * 0.11, dur: 0.22, vol: 0.11 });
      });
    },
  };
}
