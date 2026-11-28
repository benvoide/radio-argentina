import { useCallback, useEffect, useRef, useState } from 'react';
import type { Station } from '../../../shared/types.ts';
import { playbackCandidates, describeMediaError, type Candidate } from './candidates.ts';

export type PlayerState = 'idle' | 'loading' | 'playing' | 'paused' | 'buffering' | 'error';

const MAX_RECONNECTS = 2;

interface HlsLike {
  loadSource(u: string): void;
  attachMedia(m: HTMLMediaElement): void;
  destroy(): void;
  on(ev: string, cb: (e: unknown, d: { fatal?: boolean }) => void): void;
}

/** Reproductor único (una sola emisora a la vez), con streams alternativos, reconexión limitada y HLS diferido. */
export function usePlayer(initialVolume: number) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<HlsLike | null>(null);
  const candidatesRef = useRef<Candidate[]>([]);
  const idxRef = useRef(0);
  const reconnectsRef = useRef(0);
  const stationRef = useRef<Station | null>(null);
  const userPausedRef = useRef(false);
  const tryNextRef = useRef<() => Promise<void>>(async () => undefined);
  const [station, setStation] = useState<Station | null>(null);
  const [state, setState] = useState<PlayerState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [volume, setVolumeState] = useState(initialVolume);
  const [muted, setMuted] = useState(false);
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);
  const settleRef = useRef<((ok: boolean) => void) | null>(null);

  const settle = (ok: boolean) => {
    const fn = settleRef.current;
    settleRef.current = null;
    fn?.(ok);
  };

  const audio = useCallback(() => {
    if (!audioRef.current) {
      const a = new Audio();
      a.preload = 'none';
      a.crossOrigin = null;
      audioRef.current = a;
    }
    return audioRef.current;
  }, []);

  const cleanupHls = () => {
    hlsRef.current?.destroy();
    hlsRef.current = null;
  };

  const loadCandidate = useCallback(async (i: number) => {
    const a = audio();
    const c = candidatesRef.current[i];
    if (!c) return false;
    idxRef.current = i;
    setCurrentUrl(c.url);
    cleanupHls();
    setState('loading');
    setError(null);
    try {
      if (c.hls && !a.canPlayType('application/vnd.apple.mpegurl')) {
        const { default: Hls } = await import('hls.js');
        if (!Hls.isSupported()) throw new Error('HLS no soportado');
        const h = new Hls({ enableWorker: true, lowLatencyMode: false }) as unknown as HlsLike;
        hlsRef.current = h;
        h.on('hlsError', (_e, d) => {
          if (d?.fatal) a.dispatchEvent(new Event('error'));
        });
        h.loadSource(c.url);
        h.attachMedia(a);
      } else {
        a.src = c.url;
      }
      await a.play();
      return true;
    } catch (e) {
      if ((e as DOMException).name === 'NotAllowedError') {
        setState('paused');
        return true;
      }
      if ((e as DOMException).name === 'AbortError') return true;
      return false;
    }
  }, [audio]);

  const tryNext = useCallback(async () => {
    const next = idxRef.current + 1;
    if (next < candidatesRef.current.length) {
      if (!(await loadCandidate(next))) void tryNextRef.current();
      return;
    }
    if (reconnectsRef.current < MAX_RECONNECTS && candidatesRef.current.length) {
      reconnectsRef.current++;
      setState('buffering');
      await new Promise((r) => setTimeout(r, 1500 * reconnectsRef.current));
      if (stationRef.current && !userPausedRef.current) {
        if (!(await loadCandidate(0))) void tryNextRef.current();
      }
      return;
    }
    const a = audio();
    const url = candidatesRef.current[idxRef.current]?.url ?? '';
    setError(candidatesRef.current.length ? describeMediaError(a.error?.code, url, location.protocol === 'https:') : 'Esta emisora no tiene streams disponibles.');
    setState('error');
    cleanupHls();
    a.removeAttribute('src');
    a.load();
    settle(false);
  }, [audio, loadCandidate]);
  useEffect(() => {
    tryNextRef.current = tryNext;
  }, [tryNext]);

  useEffect(() => {
    const a = audio();
    const on = (ev: string, fn: () => void) => a.addEventListener(ev, fn);
    const handlers: [string, () => void][] = [
      ['playing', () => { setState('playing'); reconnectsRef.current = 0; settle(true); }],
      ['pause', () => setState((s) => (s === 'error' ? s : 'paused'))],
      ['waiting', () => setState('buffering')],
      ['stalled', () => setState('buffering')],
      ['error', () => { if (stationRef.current && !userPausedRef.current) void tryNextRef.current(); }],
      ['ended', () => { if (stationRef.current && !userPausedRef.current) void tryNextRef.current(); }],
    ];
    handlers.forEach(([e, f]) => on(e, f));
    return () => handlers.forEach(([e, f]) => a.removeEventListener(e, f));
  }, [audio]);

  useEffect(() => {
    const a = audio();
    a.volume = volume;
    a.muted = muted;
  }, [audio, volume, muted]);

  /** Reproduce una emisora (siempre a partir de una interacción del usuario). */
  const play = useCallback(async (st: Station) => {
    userPausedRef.current = false;
    stationRef.current = st;
    setStation(st);
    reconnectsRef.current = 0;
    candidatesRef.current = playbackCandidates(st, location.protocol === 'https:');
    if (!candidatesRef.current.length) {
      setError('Esta emisora no tiene streams disponibles.');
      setState('error');
      settle(false);
      return;
    }
    if (!(await loadCandidate(0))) void tryNextRef.current();
  }, [loadCandidate]);

  /** Selecciona sin reproducir (p. ej. última radio al abrir la app: no hay autoplay). */
  const select = useCallback((st: Station) => {
    stationRef.current = st;
    setStation(st);
    setState('idle');
  }, []);

  const pause = useCallback(() => {
    userPausedRef.current = true;
    const a = audio();
    a.pause();
    // Para radio en vivo, liberar la conexión al pausar
    cleanupHls();
    a.removeAttribute('src');
    a.load();
    setState('paused');
  }, [audio]);

  const toggle = useCallback(() => {
    if (!stationRef.current) return;
    if (state === 'playing' || state === 'buffering' || state === 'loading') pause();
    else void play(stationRef.current);
  }, [state, pause, play]);

  /** Reproduce y espera a 'playing' o a error (para reintentos de Radio al azar). */
  const playAndWait = useCallback(async (st: Station, timeoutMs = 10000): Promise<boolean> => {
    settle(false);
    return await new Promise<boolean>((resolve) => {
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (settleRef.current === finish) settleRef.current = null;
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      settleRef.current = finish;
      void play(st).then(() => {
        // Si play() ya dejó el estado en error de forma síncrona tras el await, settle() ya resolvió.
      });
    });
  }, [play]);

  return {
    station, state, error, volume, muted, currentUrl,
    play, pause, toggle, select, playAndWait,
    setVolume: (v: number) => setVolumeState(Math.min(1, Math.max(0, v))),
    toggleMute: () => setMuted((m) => !m),
    audioElement: audioRef,
  };
}
