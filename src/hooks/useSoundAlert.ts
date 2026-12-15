import { useCallback, useEffect, useRef, useState } from 'react';

export type AlertTone = 'incoming' | 'accepted' | 'completed';

let sharedAudioCtx: AudioContext | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function useSoundAlert(defaultEnabled = true) {
  const [soundEnabled, setSoundEnabled] = useState(defaultEnabled);
  const soundEnabledRef = useRef(defaultEnabled);
  soundEnabledRef.current = soundEnabled;

  const unlockAudio = useCallback(() => {
    if (!soundEnabledRef.current) return;
    getOrCreateAudioContext();
  }, []);

  useEffect(() => {
    if (!soundEnabled || typeof window === 'undefined') return;
    const handleUnlock = () => {
      getOrCreateAudioContext();
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [soundEnabled]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEnabledRef.current = next;
      if (next) {
        getOrCreateAudioContext();
      }
      return next;
    });
  }, []);

  const playBeep = useCallback((tone: AlertTone = 'incoming') => {
    if (!soundEnabledRef.current) return;
    try {
      const ctx = getOrCreateAudioContext();
      if (!ctx) return;

      const scheduleNotes = () => {
        const now = ctx.currentTime + 0.01;
        const playNote = (
          freq: number,
          start: number,
          duration: number,
          volume = 0.22,
          wave: OscillatorType = 'triangle',
        ) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + duration + 0.02);
        };

        if (tone === 'incoming') {
          // Urgent double service-bell alert
          playNote(880, now, 0.14, 0.24, 'triangle');
          playNote(1174.66, now + 0.11, 0.18, 0.26, 'triangle');
          playNote(880, now + 0.34, 0.14, 0.24, 'triangle');
          playNote(1174.66, now + 0.45, 0.24, 0.26, 'triangle');
        } else if (tone === 'accepted') {
          // Pleasant two-note confirmation chime
          playNote(587.33, now, 0.14, 0.2, 'sine');
          playNote(880, now + 0.12, 0.28, 0.22, 'sine');
        } else {
          // Bright three-note completion chime
          playNote(659.25, now, 0.12, 0.2, 'sine');
          playNote(783.99, now + 0.1, 0.14, 0.2, 'sine');
          playNote(1046.5, now + 0.2, 0.32, 0.24, 'sine');
        }
      };

      if (ctx.state === 'suspended') {
        void ctx.resume().then(scheduleNotes).catch(() => {});
      } else {
        scheduleNotes();
      }
    } catch {
      // Ignore Web Audio errors when blocked by browser policy
    }
  }, []);

  const playChime = useCallback(() => {
    playBeep('incoming');
  }, [playBeep]);

  return { soundEnabled, toggleSound, unlockAudio, playBeep, playChime };
}
