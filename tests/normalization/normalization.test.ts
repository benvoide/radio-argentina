import { describe, expect, it } from 'vitest';
import { fold, nameKey, similarity, fixMojibake } from '../../shared/text.ts';
import { normalizeProvince, extractCity, inferFromName } from '../../shared/provinces.ts';
import { detectFrequency } from '../../scripts/normalization/station.ts';
import { normalizeTags, matchCategories, TOPICS } from '../../shared/categories.ts';

describe('normalización de nombres', () => {
  it('pliega acentos y mayúsculas', () => {
    expect(fold('  Radio  NACIÓN Córdoba ')).toBe('radio nacion cordoba');
  });
  it('nameKey quita ruido (radio/fm/frecuencia)', () => {
    expect(nameKey('FM La Tribu 88.5')).toBe('tribu');
    expect(nameKey('Radio Mitre AM 790')).toBe('mitre');
    expect(nameKey('عبدالباسط')).not.toBe('');
  });
  it('similaridad de nombres', () => {
    expect(similarity('cadena 3', 'cadena 3')).toBe(1);
    expect(similarity('continental', 'continentall')).toBeGreaterThan(0.9);
    expect(similarity('mitre', 'rivadavia')).toBeLessThan(0.3);
  });
  it('corrige mojibake UTF-8/latin1', () => {
    expect(fixMojibake('CanciÃ³n')).toBe('Canción');
  });
});

describe('geografía', () => {
  it('normaliza variantes de provincia de las fuentes', () => {
    expect(normalizeProvince('Ciudad Autonoma de Buenos Aires')).toBe('Ciudad Autónoma de Buenos Aires');
    expect(normalizeProvince('Córdoba(Argentina)')).toBe('Córdoba');
    expect(normalizeProvince('Provincia de Neuquen')).toBe('Neuquén');
    expect(normalizeProvince('Bahía Blanca, Pcia. de Buenos Aires')).toBe('Buenos Aires');
    expect(normalizeProvince('Rosario')).toBe('Santa Fe');
    expect(normalizeProvince('Argentina')).toBeNull();
  });
  it('extrae localidad', () => {
    expect(extractCity('Bahía Blanca, Pcia. de Buenos Aires')).toBe('Bahía Blanca');
    expect(extractCity('San Salvador de Jujuy')).toBe('San Salvador de Jujuy');
  });
  it('infiere ubicación del nombre solo con evidencia no ambigua', () => {
    expect(inferFromName('LU2 Radio Bahía Blanca AM 840')).toEqual({ province: 'Buenos Aires', city: 'Bahía Blanca' });
    expect(inferFromName('Radio America 1190')).toEqual({ province: null, city: null });
    expect(inferFromName('Radio Continental')).toEqual({ province: null, city: null });
  });
});

describe('frecuencia y tipo', () => {
  it('FM con decimales', () => expect(detectFrequency('Radio Futura - FM 90.5 mhz')).toEqual({ frequency: '90.5 FM', type: 'fm' }));
  it('AM', () => expect(detectFrequency('Radio El Mundo - AM 1070')).toEqual({ frequency: '1070 AM', type: 'am' }));
  it('online sin evidencia', () => expect(detectFrequency('Vorterix')).toEqual({ frequency: null, type: 'online' }));
  it('no confunde números fuera de banda', () => expect(detectFrequency('Radio 221').frequency).toBeNull());
});

describe('géneros y temáticas', () => {
  it('equivalencias inglés/español', () => {
    const r = normalizeTags(['News', 'Sports', 'Talk', 'Argentine Rock', 'Electronic']);
    expect(r.topics).toEqual(expect.arrayContaining(['noticias', 'deportes', 'general']));
    expect(r.genres).toEqual(expect.arrayContaining(['rock-nacional', 'electronica']));
    expect(r.genres).not.toContain('rock-internacional');
  });
  it('décadas solo como tag propio', () => {
    expect(normalizeTags(['80s']).genres).toContain('80s');
    expect(normalizeTags(['fm 80']).genres).not.toContain('80s');
  });
  it('variado solo si no hay algo más específico', () => {
    expect(normalizeTags(['music', 'cumbia']).genres).toEqual(['cumbia']);
  });
  it('temáticas en títulos de programa', () => {
    expect(matchCategories('Noticiero de la mañana: política y economía', TOPICS)).toEqual(expect.arrayContaining(['noticias', 'politica', 'economia']));
  });
});
