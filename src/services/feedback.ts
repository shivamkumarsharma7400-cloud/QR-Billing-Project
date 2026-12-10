import { ScannerSettings } from '../types/pos';

const SCAN_BEEP_AUDIO_URL =
  '/assets/aistudio/freesound_community-store-scanner-beep-90395_fef38e83.mp3';

let audioCtx: AudioContext | null = null;
let preloadedScanAudio: HTMLAudioElement | null = null;
let decodedBeepBuffer: AudioBuffer | null = null;
let bufferLoadStarted = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Preloads the attached store-scanner beep MP3 so rapid scans play with zero delay.
 */
export function preloadScanAudio(): void {
  if (typeof window === 'undefined') return;
  if (!preloadedScanAudio) {
    const el = new Audio(SCAN_BEEP_AUDIO_URL);
    el.preload = 'auto';
    el.volume = 0.9;
    preloadedScanAudio = el;
  }
  if (!bufferLoadStarted) {
    bufferLoadStarted = true;
    const ctx = getAudioContext();
    if (ctx) {
      fetch(SCAN_BEEP_AUDIO_URL)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) decodedBeepBuffer = decoded;
        })
        .catch(() => {});
    }
  }
}

function playFallbackSynthTone(kind: 'success' | 'unknown'): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    if (kind === 'success') {
      osc.frequency.setValueAtTime(1680, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else {
      osc.frequency.setValueAtTime(400, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    }
  } catch {
    // Ignore audio restrictions
  }
}

/**
 * Plays the real attached store-scanner beep MP3 on successful barcode scans,
 * plus haptic vibration on supported Android devices.
 */
export function triggerScanFeedback(
  settings: ScannerSettings,
  kind: 'success' | 'unknown' = 'success'
): void {
  if (settings.hapticEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(kind === 'success' ? 35 : [45, 55, 45]);
    } catch {
      // Ignore if vibration blocked
    }
  }

  if (!settings.soundEnabled) return;

  if (kind === 'unknown') {
    playFallbackSynthTone('unknown');
    return;
  }

  // Prefer zero-latency decoded Web Audio buffer of the attached MP3
  const ctx = getAudioContext();
  if (ctx && decodedBeepBuffer) {
    try {
      const source = ctx.createBufferSource();
      source.buffer = decodedBeepBuffer;
      const gain = ctx.createGain();
      gain.gain.value = 0.9;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(0);
      return;
    } catch {
      // Fall through to HTMLAudioElement
    }
  }

  // Secondary path: HTMLAudioElement playing the attached MP3 directly
  try {
    preloadScanAudio();
    const audio = new Audio(SCAN_BEEP_AUDIO_URL);
    audio.volume = 0.9;
    const playPromise = audio.play();
    if (playPromise) {
      playPromise.catch(() => {
        playFallbackSynthTone('success');
      });
    }
  } catch {
    playFallbackSynthTone('success');
  }
}
