import type { InterfaceEngineState } from '../theme/infinityEngine';

export type UiSoundKind = 'hover' | 'click' | 'switch' | 'save' | 'reset';

let audioCtx: AudioContext | null = null;

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playUiSound(
  kind: UiSoundKind,
  settings: Pick<InterfaceEngineState, 'soundEnabled' | 'soundVolume' | 'soundProfile'>,
): void {
  if (!settings.soundEnabled || settings.soundVolume <= 0.01) return;
  const ctx = ensureContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const vol = Math.min(0.22, Math.max(0.01, settings.soundVolume * 0.16));

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  const profile = settings.soundProfile;
  const baseFreq =
    profile === 'crystalline' ? 880 : profile === 'warm' ? 320 : 520;
  osc.type = profile === 'crystalline' ? 'sine' : profile === 'warm' ? 'triangle' : 'sine';

  if (kind === 'hover') {
    osc.frequency.setValueAtTime(baseFreq * 1.25, now);
    gain.gain.setValueAtTime(vol * 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.start(now);
    osc.stop(now + 0.05);
  } else if (kind === 'click') {
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.06);
    gain.gain.setValueAtTime(vol * 0.65, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.start(now);
    osc.stop(now + 0.08);
  } else if (kind === 'switch') {
    osc.frequency.setValueAtTime(baseFreq * 0.78, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.1);
    gain.gain.setValueAtTime(vol * 0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.start(now);
    osc.stop(now + 0.13);
  } else if (kind === 'save') {
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.setValueAtTime(baseFreq * 1.25, now + 0.06);
    osc.frequency.setValueAtTime(baseFreq * 1.5, now + 0.12);
    gain.gain.setValueAtTime(vol * 0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.start(now);
    osc.stop(now + 0.25);
  } else {
    osc.frequency.setValueAtTime(baseFreq * 1.1, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.58, now + 0.14);
    gain.gain.setValueAtTime(vol * 0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.start(now);
    osc.stop(now + 0.17);
  }
}
