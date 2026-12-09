type AudioContextConstructor = typeof AudioContext;

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: AudioContextConstructor;
}

let sharedAudioContext: AudioContext | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const AudioContextCtor =
      window.AudioContext ??
      (window as WindowWithWebkitAudio).webkitAudioContext;
    if (!AudioContextCtor) {
      return null;
    }
    if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
      sharedAudioContext = new AudioContextCtor();
    }
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function scheduleTone(
  context: AudioContext,
  frequency: number,
  startTime: number,
  durationSeconds: number,
): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(frequency, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(0.18, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSeconds);

  oscillator.connect(gain);
  gain.connect(context.destination);

  oscillator.start(startTime);
  oscillator.stop(startTime + durationSeconds + 0.01);
}

export function unlockRestChimeAudio(): void {
  try {
    const context = getOrCreateAudioContext();
    if (!context) {
      return;
    }
    if (context.state === 'suspended') {
      void context.resume().catch(() => {});
    }
  } catch {
    return;
  }
}

export function playRestChime(): void {
  try {
    const context = getOrCreateAudioContext();
    if (!context) {
      return;
    }
    if (context.state === 'suspended') {
      void context.resume().catch(() => {});
    }
    const now = context.currentTime;
    scheduleTone(context, 880, now, 0.22);
    scheduleTone(context, 1174.66, now + 0.14, 0.26);
  } catch {
    return;
  }
}
