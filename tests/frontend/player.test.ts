import { describe, expect, it } from 'vitest';
import type { Station } from '../../shared/types.ts';
import { playbackCandidates, describeMediaError } from '../../src/features/player/candidates.ts';

const station = (streams: Partial<Station['streams'][number]>[]): Station => ({
  id: 'x', name: 'X', logo: null, description: null, frequency: null, type: 'fm', city: null, province: null, country: 'AR', website: null,
  genres: [], topics: [], language: null, sources: [], externalIds: {}, available: true, lastVerifiedAt: null,
  streams: streams.map((s) => ({ url: 'https://a.com/s', codec: null, bitrate: null, https: true, cors: null, ok: null, hls: false, ...s })),
});

describe('selección de streams y errores de reproducción', () => {
  it('prioriza streams verificados y descarta los caídos si hay alternativas', () => {
    const c = playbackCandidates(station([{ url: 'https://bad.com/s', ok: false }, { url: 'https://good.com/s', ok: true }]), true);
    expect(c.map((x) => x.url)).toEqual(['https://good.com/s']);
  });
  it('en HTTPS usa la variante https verificada de un stream http', () => {
    const c = playbackCandidates(station([{ url: 'http://a.com:8000/live', https: false, ok: true, httpsUpgrade: true }]), true);
    expect(c[0].url).toBe('https://a.com:8000/live');
  });
  it('en HTTPS deja los http sin variante al final', () => {
    const c = playbackCandidates(station([{ url: 'http://h.com/x', https: false, ok: true }, { url: 'https://s.com/y', ok: true }]), true);
    expect(c.map((x) => x.url)).toEqual(['https://s.com/y', 'http://h.com/x']);
  });
  it('si todos fallaron igual se intenta (puede haber vuelto)', () => {
    expect(playbackCandidates(station([{ ok: false }]), true)).toHaveLength(1);
  });
  it('mensajes de error en español', () => {
    expect(describeMediaError(4, 'https://a', true)).toMatch(/no soportado/);
    expect(describeMediaError(2, 'http://a', true)).toMatch(/HTTP/);
    expect(describeMediaError(2, 'https://a', true)).toMatch(/red/);
  });
});
