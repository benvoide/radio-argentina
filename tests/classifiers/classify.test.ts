import { describe, expect, it } from 'vitest';
import { classify, effectiveStatus, expiryFor } from '../../shared/classifier/classify.ts';

const now = new Date('2026-11-28T18:00:00Z');
const base = { stationName: 'FM Futura 90.5', now };

describe('clasificación de música', () => {
  it('artista - título', () => {
    const r = classify({ ...base, raw: 'Soda Stereo - Persiana Americana' });
    expect(r.status).toBe('music');
    expect(r.metadata).toMatchObject({ artist: 'Soda Stereo', track: 'Persiana Americana' });
    expect(r.confidence).toBe('medium');
  });
  it('confianza alta con cambios observados recientes', () => {
    const r = classify({ ...base, raw: 'Divididos - Ala Delta', titleChanges: 3, lastChangeAt: '2026-11-28T17:56:00Z' });
    expect(r).toMatchObject({ status: 'music', confidence: 'high' });
  });
  it('metadatos estructurados (Icecast artist/title)', () => {
    expect(classify({ ...base, raw: null, structured: { artist: 'Fito Páez', title: 'Mariposa Tecknicolor' } })).toMatchObject({ status: 'music', confidence: 'high', reason: 'structured-track-metadata' });
  });
  it('NO usa el género habitual como género actual', () => {
    expect(classify({ ...base, raw: 'Los Piojos - Tan solo' }).metadata.genres).toEqual([]);
  });
});

describe('clasificación de programas', () => {
  it('noticiero', () => {
    const r = classify({ ...base, raw: 'Noticiero Central - Primera edición' });
    expect(r.status).toBe('program');
    expect(r.metadata.topics).toContain('noticias');
  });
  it('programa en vivo con conductor', () => {
    expect(classify({ ...base, raw: 'La Mañana de Mitre - en vivo con Jorge Lanata' }).status).toBe('program');
  });
  it('partido de fútbol', () => {
    const r = classify({ ...base, raw: 'Boca vs River' });
    expect(r.status).toBe('program');
    expect(r.metadata.topics).toEqual(expect.arrayContaining(['deportes', 'futbol']));
  });
  it('temática política', () => {
    expect(classify({ ...base, raw: 'Programa: Análisis político con invitados' }).metadata.topics).toContain('politica');
  });
});

describe('desconocido', () => {
  const unknown = (raw: string | null, extra = {}) => classify({ ...base, raw, ...extra });
  it('sin metadatos / vacío', () => {
    expect(unknown(null).reason).toBe('no-metadata');
    expect(unknown('   ').reason).toBe('no-metadata');
    expect(unknown('-').status).toBe('unknown');
  });
  it('placeholders genéricos', () => {
    for (const t of ['Unknown', 'En Vivo', 'AutoDJ', 'Unknown - Unknown', 'Live']) expect(unknown(t).status).toBe('unknown');
  });
  it('nombre de la emisora o slogan', () => {
    expect(unknown('FM Futura 90.5').reason).toBe('station-name');
    expect(unknown('Radio Futura').reason).toBe('station-name');
    expect(unknown('La radio que te acompaña - 24 horas').reason).toBe('ad-or-slogan');
    expect(unknown('FM 104.5').status).toBe('unknown');
  });
  it('URLs, teléfonos, publicidad', () => {
    expect(unknown('www.fmfutura.com.ar').status).toBe('unknown');
    expect(unknown('Llamanos al 0291 455-1234').status).toBe('unknown');
    expect(unknown('Tanda publicitaria').reason).toBe('ad-or-slogan');
    expect(unknown('SPOT - Supermercado El Sol').status).toBe('unknown');
  });
  it('"A - B" no siempre es artista y canción', () => {
    expect(unknown('FM Futura - 90.5').status).toBe('unknown');
    expect(unknown('Lunes a viernes - 10 a 13 hs').status).toBe('unknown');
    expect(unknown('10:00 - Bloque musical').status).toBe('unknown');
    expect(unknown('Radio 2 - Rosario').status).toBe('unknown');
  });
  it('ambiguo: palabra de programa solo en el título de la posible canción', () => {
    expect(unknown('Charly García - Noticias de ayer').reason).toBe('ambiguous-program-or-track');
  });
  it('frase única sin separador', () => {
    expect(unknown('Hi-Fi Internet Stream').status).toBe('unknown');
  });
  it('metadatos estáticos (mismo texto >6 h sin cambios)', () => {
    expect(unknown('Los Piojos - Tan solo', { sameTitleSince: '2026-11-28T08:00:00Z', titleChanges: 0 }).reason).toBe('static-metadata');
    expect(unknown('Los Piojos - Tan solo', { sameTitleSince: '2026-11-28T17:00:00Z', titleChanges: 0 }).status).toBe('music');
  });
  it('fuera de línea', () => {
    expect(unknown('Soda Stereo - Musica ligera', { online: false }).reason).toBe('offline');
  });
  it('AM/FM no implican tipo de contenido', () => {
    expect(classify({ stationName: 'Radio Mitre AM 790', now, raw: null }).status).toBe('unknown');
  });
});

describe('expiración', () => {
  it('vence y pasa a desconocido', () => {
    const exp = expiryFor('music', now);
    expect(exp).toBe('2026-11-28T18:20:00.000Z');
    expect(effectiveStatus({ status: 'music', expiresAt: exp }, now.getTime() + 60_000)).toEqual({ status: 'music', expired: false });
    expect(effectiveStatus({ status: 'music', expiresAt: exp }, now.getTime() + 21 * 60_000)).toEqual({ status: 'unknown', expired: true });
    expect(effectiveStatus(null, now.getTime())).toEqual({ status: 'unknown', expired: false });
  });
  it('programas duran más que canciones', () => {
    expect(Date.parse(expiryFor('program', now))).toBeGreaterThan(Date.parse(expiryFor('music', now)));
  });
});

describe('casos reales observados en la PoC', () => {
  it('número de pista + "hablemos de" en el título de la canción no es programa', () => {
    const r = classify({ ...base, stationName: 'Alterna Radio', raw: '04 - Los Enanitos Verdes - Mejor No Hablemos de Amor' });
    expect(r).toMatchObject({ status: 'music', metadata: { artist: 'Los Enanitos Verdes', track: 'Mejor No Hablemos de Amor' } });
  });
  it('"Varios - Pop y Rock" no es una canción identificada', () => {
    expect(classify({ ...base, stationName: 'Emanuel Jireh', raw: 'Varios - Pop y Rock' }).status).toBe('unknown');
  });
  it('variante del nombre de la emisora', () => {
    expect(classify({ ...base, stationName: 'Alfa 91.5', raw: 'Fm alpha 91.5' }).status).toBe('unknown');
    expect(classify({ ...base, stationName: 'AM 1230 Creativa', raw: 'AM1230 CREATIVA' }).status).toBe('unknown');
  });
  it('slogan con WhatsApp', () => {
    expect(classify({ ...base, stationName: 'Alegría FM 99.7', raw: 'Cadena Alegria La Campeona Del Dial Whatsapp 351-349-2367' }).status).toBe('unknown');
  });
  it('"Hi-Fi Internet Stream" (texto por defecto del encoder)', () => {
    expect(classify({ ...base, stationName: 'Activa FM 93.5', raw: 'Hi-Fi Internet Stream' }).status).toBe('unknown');
  });
});

describe('prefijos y artistas genéricos', () => {
  it('"Suena: No Artist - X" no identifica una canción', () => {
    expect(classify({ ...base, stationName: 'Estacion XLW', raw: 'Suena: No Artist - LaPreviaXL 4' }).status).toBe('unknown');
  });
  it('"Ahora suena: Artista - Tema" sí', () => {
    expect(classify({ ...base, raw: 'Ahora suena: Fito Páez - Mariposa Tecknicolor' }).metadata.artist).toBe('Fito Páez');
  });
});
