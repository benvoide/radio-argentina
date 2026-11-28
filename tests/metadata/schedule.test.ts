import { describe, expect, it } from 'vitest';
import { backoffSec, recommendedInterval, isDue, DEFAULT_SCHEDULE } from '../../shared/schedule.ts';

describe('caché adaptativa y backoff', () => {
  it('backoff exponencial con tope', () => {
    expect(backoffSec(60, 0, 3600)).toBe(60);
    expect(backoffSec(60, 1, 3600)).toBe(60);
    expect(backoffSec(60, 2, 3600)).toBe(120);
    expect(backoffSec(60, 4, 3600)).toBe(480);
    expect(backoffSec(60, 50, 3600)).toBe(3600);
  });
  it('emisoras sin soporte de metadatos: reintento diario', () => {
    expect(recommendedInterval({ consecutiveErrors: 0, consecutiveEmpty: 0, titleChanges: 0, hasMetadataSupport: false, online: true })).toBe(DEFAULT_SCHEDULE.noMetadataSec);
  });
  it('metadatos dinámicos: intervalo base', () => {
    expect(recommendedInterval({ consecutiveErrors: 0, consecutiveEmpty: 0, titleChanges: 5, hasMetadataSupport: true, online: true })).toBe(DEFAULT_SCHEDULE.baseDynamicSec);
  });
  it('fuera de línea con backoff', () => {
    const a = recommendedInterval({ consecutiveErrors: 1, consecutiveEmpty: 0, titleChanges: 0, hasMetadataSupport: null, online: false });
    const b = recommendedInterval({ consecutiveErrors: 3, consecutiveEmpty: 0, titleChanges: 0, hasMetadataSupport: null, online: false });
    expect(b).toBeGreaterThan(a);
  });
  it('vacíos repetidos espacian las consultas', () => {
    const r = recommendedInterval({ consecutiveErrors: 0, consecutiveEmpty: 5, titleChanges: 0, hasMetadataSupport: true, online: true });
    expect(r).toBeGreaterThan(DEFAULT_SCHEDULE.baseStaticSec);
  });
  it('isDue', () => {
    expect(isDue(null, Date.now())).toBe(true);
    expect(isDue(new Date(Date.now() + 60_000).toISOString(), Date.now())).toBe(false);
  });
});
