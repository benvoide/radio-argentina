import { describe, expect, it } from 'vitest';
import type { Station } from '../../shared/types.ts';
import { dedupe, sameStation, streamKey } from '../../shared/dedupe.ts';

const st = (p: Partial<Station> & { id: string; name: string; urls?: string[] }): Station => ({
  logo: null, description: null, frequency: null, type: 'online', city: null, province: null, country: 'AR', website: null,
  genres: [], topics: [], language: null, sources: ['x'], externalIds: {}, available: null, lastVerifiedAt: null,
  ...p,
  streams: (p.urls ?? []).map((url) => ({ url, codec: null, bitrate: null, https: url.startsWith('https'), cors: null, ok: null, hls: false })),
});

describe('deduplicación', () => {
  it('streamKey normaliza protocolo, ; final y hosts de StreamTheWorld', () => {
    expect(streamKey('http://a.com:8000/stream/')).toBe(streamKey('http://a.com:8000/stream'));
    expect(streamKey('https://27603.live.streamtheworld.com/POP_PYTAAC.aac?x=1')).toBe(streamKey('https://14123.live.streamtheworld.com/POP_PYTAAC.aac'));
  });
  it('fusiona cuando comparten stream y conserva fuentes y streams', () => {
    const a = st({ id: 'a', name: 'FM La Tribu', urls: ['https://x.com/tribu'], sources: ['radio-browser'], genres: ['indie'] });
    const b = st({ id: 'b', name: 'FM La Tribu 88.5 Buenos Aires', urls: ['https://x.com/tribu', 'https://y.com/alt'], sources: ['mammoli-gist'], frequency: '88.5 FM', type: 'fm' });
    const { stations, merges } = dedupe([a, b]);
    expect(stations).toHaveLength(1);
    expect(stations[0].sources).toEqual(['radio-browser', 'mammoli-gist']);
    expect(stations[0].streams.map((s) => s.url)).toEqual(['https://x.com/tribu', 'https://y.com/alt']);
    expect(stations[0].frequency).toBe('88.5 FM');
    expect(merges[0].reason).toBe('shared-stream');
  });
  it('NO fusiona solo por nombre parecido', () => {
    const a = st({ id: 'a', name: 'Radio Nacional', urls: ['https://a.com/1'], province: 'Córdoba' });
    const b = st({ id: 'b', name: 'Radio Nacional', urls: ['https://b.com/2'], province: 'Mendoza' });
    expect(sameStation(a, b).same).toBe(false);
    const c = st({ id: 'c', name: 'Radio Nacional', urls: ['https://c.com/3'] });
    expect(sameStation(a, c).same).toBe(false);
  });
  it('frecuencias distintas nunca se fusionan', () => {
    const a = st({ id: 'a', name: 'FM Del Sol', frequency: '98.5 FM', urls: ['https://a.com/1'], website: 'https://delsol.com' });
    const b = st({ id: 'b', name: 'FM Del Sol', frequency: '100.1 FM', urls: ['https://b.com/1'], website: 'https://delsol.com' });
    expect(sameStation(a, b).same).toBe(false);
  });
  it('mismo sitio web + nombre similar', () => {
    const a = st({ id: 'a', name: 'Radio Futura', urls: ['https://a.com/1'], website: 'https://www.fmfutura.com.ar' });
    const b = st({ id: 'b', name: 'Radio Futura FM 90.5', urls: ['https://b.com/1'], website: 'https://fmfutura.com.ar/' });
    expect(sameStation(a, b)).toEqual({ same: true, reason: 'same-website' });
  });
});
