import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { kv, KEYS } from '../../src/storage/db.ts';

describe('persistencia local (IndexedDB)', () => {
  it('guarda, lee y borra favoritas y preferencias', async () => {
    await kv.set(KEYS.favorites, ['a', 'b']);
    await kv.set(KEYS.settings, { theme: 'light' });
    expect(await kv.get(KEYS.favorites)).toEqual(['a', 'b']);
    expect(await kv.get(KEYS.settings)).toEqual({ theme: 'light' });
    await kv.del(KEYS.favorites);
    expect(await kv.get(KEYS.favorites)).toBeUndefined();
  });
  it('limpiar caché', async () => {
    await kv.set(KEYS.stations, { count: 1 });
    await kv.clear();
    expect(await kv.get(KEYS.stations)).toBeUndefined();
    expect(await kv.get(KEYS.settings)).toBeUndefined();
  });
});
