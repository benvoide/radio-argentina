import { describe, expect, it } from 'vitest';
import { parseMammoliTsv, parseNacionales } from '../../scripts/collectors/mammoli-gist.ts';
import { normalizeRaw, isOutOfScope } from '../../scripts/normalization/station.ts';
import { safeHttpUrl, isIpPrivate } from '../../shared/url.ts';
import { parsePlaylist } from '../../shared/parsers.ts';
import { resolvePublic } from '../../scripts/lib/net.ts';
import { SOURCES } from '../../scripts/collectors/index.ts';

const TSV = `# Radios Argentinas
# === CABA ===
http://broadcastify.cdnstream1.com/45890\tAeroparque Torre/Ground\tCABA
https://streamer.fmfutura.com.ar/vivo.mp3\tRadio Futura - FM 90.5 mhz\tCABA
# === Uruguay ===
https://uy.example.com/x\tRadio Uruguaya\tUruguay
# === Argentina ===
https://sonicpanel.hostradios.com/8060/stream%22%20streamType=%22mp3%22\tCadena AM 1470\tArgentina
`;

describe('recolector gist Mammoli', () => {
  it('parsea TSV, excluye escáneres y emisoras extranjeras', () => {
    const r = parseMammoliTsv(TSV);
    expect(r.map((x) => x.name)).toEqual(['Radio Futura - FM 90.5 mhz', 'Cadena AM 1470']);
    expect(r[0].locationText).toBe('CABA');
  });
  it('limpia URLs con basura de atributos HTML', () => {
    const s = normalizeRaw(parseMammoliTsv(TSV)[1])!;
    expect(s.streams[0].url).toBe('https://sonicpanel.hostradios.com/8060/stream');
    expect(s.type).toBe('am');
    expect(s.frequency).toBe('1470 AM');
    expect(s.province).toBeNull();
  });
  it('parsea radios_nacionales.txt', () => {
    const r = parseNacionales('AMs Nacionales\n\nhttps://streammax.alsolnet.com/radiorivadavia      Rivadavia       630\n# https://x  comentado  1\n');
    expect(r).toHaveLength(1);
    expect(normalizeRaw(r[0])!.frequency).toBe('630 AM');
  });
});

describe('alcance del catálogo', () => {
  it('excluye TV, video y podcasts', () => {
    expect(isOutOfScope('Canal 9 TV')).toBe(true);
    expect(isOutOfScope('Radio X', [], 'AAC,H.264')).toBe(true);
    expect(isOutOfScope('Mi Podcast')).toBe(true);
    expect(isOutOfScope('Radio y TV Cosquín FM 100.1')).toBe(false);
  });
});

describe('configuración de fuentes', () => {
  it('cada fuente deshabilitada documenta el motivo', () => {
    for (const s of SOURCES.filter((x) => !x.enabled)) expect(s.collector.disabledReason).toBeTruthy();
    expect(SOURCES.filter((x) => x.enabled).map((x) => x.collector.id)).toEqual(['radio-browser', 'mammoli-gist']);
  });
});

describe('validación de URLs y SSRF', () => {
  it('rechaza esquemas no http, credenciales e IPs privadas', () => {
    expect(safeHttpUrl('ftp://x.com/a')).toBeNull();
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('http://user:pass@x.com/')).toBeNull();
    expect(safeHttpUrl('http://127.0.0.1:8000/')).toBeNull();
    expect(safeHttpUrl('http://192.168.1.10/')).toBeNull();
    expect(safeHttpUrl('http://localhost/')).toBeNull();
    expect(safeHttpUrl('https://ok.com.ar/stream?a=1&amp;b=2')).toBe('https://ok.com.ar/stream?a=1&b=2');
  });
  it('detecta rangos privados', () => {
    for (const ip of ['10.0.0.1', '172.16.5.4', '169.254.1.1', '100.64.0.1', '::1', 'fd00::1']) expect(isIpPrivate(ip)).toBe(true);
    expect(isIpPrivate('190.18.209.254')).toBe(false);
  });
  it('resolvePublic bloquea loopback (sin red)', async () => {
    await expect(resolvePublic('127.0.0.1')).rejects.toThrow('blocked-private-address');
    await expect(resolvePublic('localhost')).rejects.toThrow('blocked-private-address');
  });
});

describe('resolución de playlists', () => {
  it('PLS', () => {
    expect(parsePlaylist('[playlist]\nNumberOfEntries=2\nFile1=http://a.com:8000/;\nTitle1=x\nFile2=https://b.com/s\n')).toEqual({ kind: 'pls', urls: ['http://a.com:8000/;', 'https://b.com/s'] });
  });
  it('M3U', () => {
    expect(parsePlaylist('#EXTM3U\n#EXTINF:-1,Radio\nhttps://a.com/live.mp3\n', 'audio/x-mpegurl')).toEqual({ kind: 'm3u', urls: ['https://a.com/live.mp3'] });
  });
  it('HLS se marca como HLS (no se resuelve)', () => {
    expect(parsePlaylist('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=64000\nchunklist.m3u8\n').kind).toBe('hls');
  });
  it('HTML no es playlist', () => {
    expect(parsePlaylist('<html><body>hola</body></html>', 'text/html').kind).toBe('unknown');
  });
});
