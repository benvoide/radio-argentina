import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseIcyMetadataBlock, extractFirstIcyBlock, parseIcecastStatus, matchIcecastMount, parseShoutcastJson, parseShoutcast7 } from '../../shared/parsers.ts';

const fx = (f: string) => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../fixtures/real', f), 'utf8'));

/** Construye un flujo sintético: N bytes de relleno (no es audio real) + bloque de metadatos ICY. */
function icyStream(metaint: number, meta: string): Uint8Array {
  const text = new TextEncoder().encode(meta);
  const blocks = Math.ceil(text.length / 16);
  const out = new Uint8Array(metaint + 1 + blocks * 16 + 100);
  out[metaint] = blocks;
  out.set(text, metaint + 1);
  return out;
}

describe('metadatos ICY', () => {
  it('parsea StreamTitle con comillas internas y StreamUrl', () => {
    expect(parseIcyMetadataBlock("StreamTitle='Los Redondos - Jijiji (Live) l'amour';StreamUrl='http://x.com';\0\0")).toEqual({ title: "Los Redondos - Jijiji (Live) l'amour", url: 'http://x.com' });
  });
  it('StreamTitle vacío → null', () => {
    expect(parseIcyMetadataBlock("StreamTitle='';").title).toBeNull();
  });
  it('lee solo hasta el primer bloque de metadatos', () => {
    const s = icyStream(16000, "StreamTitle='Soda Stereo - Persiana Americana';");
    expect(extractFirstIcyBlock(s.subarray(0, 15000), 16000).done).toBe(false);
    const r = extractFirstIcyBlock(s, 16000);
    expect(r.done).toBe(true);
    expect(parseIcyMetadataBlock(r.block!).title).toBe('Soda Stereo - Persiana Americana');
    expect(r.needed).toBe(16000 + 1 + 48);
  });
  it('bloque de longitud 0 = sin metadatos en este intervalo', () => {
    const s = new Uint8Array(8200);
    expect(extractFirstIcyBlock(s, 8192)).toEqual({ done: true, block: '', needed: 8193 });
  });
  it('decodifica latin1 cuando no es UTF-8 válido', () => {
    const bytes = new Uint8Array([...new TextEncoder().encode("StreamTitle='Canci"), 0xf3, ...new TextEncoder().encode("n';")]);
    const s = new Uint8Array(10 + 1 + 32);
    s[10] = 2;
    s.set(bytes, 11);
    expect(parseIcyMetadataBlock(extractFirstIcyBlock(s, 10).block!).title).toBe('Canción');
  });
});

describe('Icecast status-json (respuestas reales)', () => {
  it('servidor compartido con varios mountpoints: una consulta sirve a todas las emisoras', () => {
    const src = parseIcecastStatus(fx('icecast-icecast.grupoamericainterior.com.ar.json'));
    expect(src.length).toBe(8);
    const m = matchIcecastMount(src, 'https://icecast.grupoamericainterior.com.ar/fmnihuil');
    expect(m?.listenurl).toContain('/fmnihuil');
    expect(matchIcecastMount(src, 'https://icecast.grupoamericainterior.com.ar/otra')).toBeNull();
  });
  it('mountpoint con título', () => {
    const src = parseIcecastStatus(fx('icecast-radio.elfarodecarilo.com.json'));
    const m = matchIcecastMount(src, 'https://radio.elfarodecarilo.com/stream');
    expect(m?.title).toBe('Reggae Soul Beat — u_98673jp944');
    expect(m?.server_name).toBe('El Faro de Cariló Radio');
  });
  it('una sola fuente (objeto, no array)', () => {
    expect(parseIcecastStatus(fx('icecast-icecast.zeclogiccloud.com.de.json'))).toHaveLength(1);
  });
  it('respuestas inválidas', () => {
    expect(parseIcecastStatus(null)).toEqual([]);
    expect(parseIcecastStatus({ icestats: {} })).toEqual([]);
  });
});

describe('SHOUTcast', () => {
  it('v2 JSON', () => {
    expect(parseShoutcastJson({ songtitle: 'Charly García - Demoliendo hoteles', servertitle: 'FM X', streamstatus: 1 })?.songtitle).toBe('Charly García - Demoliendo hoteles');
    expect(parseShoutcastJson({ foo: 1 })).toBeNull();
  });
  it('v1 /7.html', () => {
    expect(parseShoutcast7('<html><body>12,1,40,500,10,128,Fito Paez - Mariposa Tecknicolor, live</body></html>')?.songtitle).toBe('Fito Paez - Mariposa Tecknicolor, live');
    expect(parseShoutcast7('<html><body>Not Found</body></html>')).toBeNull();
  });
});
