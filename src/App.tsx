import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Capability, StationStatus, StationsFile, ContentStatus } from '../shared/types.ts';
import { DEFAULT_SETTINGS, type Settings } from './config/app.ts';
import { kv, KEYS } from './storage/db.ts';
import { loadCached, syncData, type LoadedData } from './services/data.ts';
import { refreshLive } from './services/liveMetadata.ts';
import { applyFilters, availableCategories, buildViews, countByStatus, countHiddenFilters, EMPTY_FILTERS, sortViews, type Filters } from './features/filters/filterLogic.ts';
import { StatusChips } from './features/filters/StatusChips.tsx';
import { SubFilters } from './features/filters/SubFilters.tsx';
import { FiltersPanel } from './features/filters/FiltersPanel.tsx';
import { StationList } from './features/stations/StationList.tsx';
import { PlayerBar } from './features/player/PlayerBar.tsx';
import { usePlayer } from './features/player/usePlayer.ts';
import { pickUniform, randomPool } from './features/player/randomStation.ts';
import { useDebounced } from './hooks/useDebounced.ts';
import { IconFilter, IconMoon, IconSearch, IconSettings, IconShuffle, IconSun, IconX } from './components/icons.tsx';
import { timeAgo } from './utils/format.ts';

const SettingsDialog = lazy(() => import('./features/settings/SettingsDialog.tsx'));

export default function App() {
  const [data, setData] = useState<LoadedData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [history, setHistory] = useState<Record<string, number>>({});
  const [live, setLive] = useState<Map<string, StationStatus>>(new Map());
  const [now, setNow] = useState(() => Date.now());
  const [ready, setReady] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [randomMsg, setRandomMsg] = useState<string | null>(null);
  const [randomBusy, setRandomBusy] = useState(false);
  const lastRandomId = useRef<string | null>(null);
  const randomGen = useRef(0);
  const filtersRef = useRef<HTMLDivElement>(null);
  const [visibleIds, setVisibleIds] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounced(query, 200);
  const player = usePlayer(DEFAULT_SETTINGS.defaultVolume);
  const restoredRef = useRef(false);

  // ---- Carga inicial: preferencias + caché local inmediata + sincronización con manifest ----
  useEffect(() => {
    const ctrl = new AbortController();
    (async () => {
      const [s, f, fav, hist, vol] = await Promise.all([
        kv.get<Settings>(KEYS.settings), kv.get<Filters>(KEYS.filters), kv.get<string[]>(KEYS.favorites),
        kv.get<Record<string, number>>(KEYS.history), kv.get<number>(KEYS.volume),
      ]);
      const merged = { ...DEFAULT_SETTINGS, ...s };
      setSettings(merged);
      if (f) {
        setFilters({ ...EMPTY_FILTERS, ...f });
        setQuery(f.query ?? '');
      }
      setFavorites(new Set(fav ?? []));
      setHistory(hist ?? {});
      player.setVolume(vol ?? merged.defaultVolume);
      setReady(true);
      const cached = await loadCached();
      if (cached) setData(cached);
      try {
        setData(await syncData(cached, ctrl.signal));
      } catch (e) {
        if (!cached) setLoadError((e as Error).message);
      }
    })();
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-sincroniza periódicamente (solo descarga lo que cambió según manifest.json)
  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
    }, 30_000);
    const t2 = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setData((d) => {
        if (d) void syncData(d).then(setData).catch(() => undefined);
        return d;
      });
    }, 5 * 60_000);
    return () => {
      clearInterval(t);
      clearInterval(t2);
    };
  }, []);

  // ---- Persistencia ----
  useEffect(() => { if (ready) void kv.set(KEYS.settings, settings); }, [settings, ready]);
  useEffect(() => { if (ready) void kv.set(KEYS.filters, { ...filters, query: debouncedQuery }); }, [filters, debouncedQuery, ready]);
  useEffect(() => { if (ready) void kv.set(KEYS.favorites, [...favorites]); }, [favorites, ready]);
  useEffect(() => { if (ready) void kv.set(KEYS.history, history); }, [history, ready]);
  useEffect(() => { if (ready) void kv.set(KEYS.volume, player.volume); }, [player.volume, ready]);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', settings.theme === 'dark' ? '#000000' : '#f5f5f7');
  }, [settings.theme]);

  const stations = useMemo(() => data?.stations.stations ?? [], [data]);
  const stationById = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);
  const capById = useMemo(() => new Map<string, Capability>((data?.caps.capabilities ?? []).map((c) => [c.stationId, c])), [data]);
  const statusById = useMemo(() => {
    const m = new Map<string, StationStatus>((data?.status.statuses ?? []).map((s) => [s.stationId, s]));
    for (const [id, s] of live) {
      const prev = m.get(id);
      if (!prev || Date.parse(s.checkedAt) >= Date.parse(prev.checkedAt)) m.set(id, s);
    }
    return m;
  }, [data, live]);

  // Restaurar última radio (sin reproducir: no hay autoplay)
  useEffect(() => {
    if (restoredRef.current || !stations.length) return;
    restoredRef.current = true;
    void kv.get<string>(KEYS.lastStation).then((id) => {
      const st = id ? stationById.get(id) : undefined;
      if (st) player.select(st);
    });
  }, [stations, stationById, player]);

  // ---- Vistas, filtros y conteos ----
  const formatById = useMemo(() => new Map((data?.formats ?? []).map((f) => [f.id, f])), [data]);
  const views = useMemo(() => buildViews(stations, statusById, now, settings.maxMetadataAgeMin, formatById), [stations, statusById, now, settings.maxMetadataAgeMin, formatById]);
  const effFilters = useMemo(() => ({ ...filters, query: debouncedQuery }), [filters, debouncedQuery]);
  const ctx = useMemo(() => ({ now, favorites, history, showOffline: settings.showOffline, showUnknown: settings.showUnknown, maxMetadataAgeMin: settings.maxMetadataAgeMin }), [now, favorites, history, settings]);
  const withoutStatus = useMemo(() => applyFilters(views, effFilters, ctx, { ignoreStatus: true }), [views, effFilters, ctx]);
  const counts = useMemo(() => countByStatus(withoutStatus), [withoutStatus]);
  const filtered = useMemo(() => sortViews(withoutStatus.filter((v) => !effFilters.statuses.length || effFilters.statuses.includes(v.effective)), effFilters, ctx), [withoutStatus, effFilters, ctx]);
  const catBase = useMemo(() => applyFilters(views, { ...effFilters, genres: [], topics: [] }, ctx), [views, effFilters, ctx]);
  const genreOptions = useMemo(() => availableCategories(catBase.filter((v) => !filters.statuses.length || filters.statuses.includes(v.effective) && v.effective !== 'program'), 'genres', true), [catBase, filters.statuses]);
  const topicOptions = useMemo(() => availableCategories(catBase.filter((v) => !filters.statuses.length || filters.statuses.includes(v.effective) && v.effective !== 'music'), 'topics', true), [catBase, filters.statuses]);
  const provinces = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of views) if (v.station.province) m.set(v.station.province, (m.get(v.station.province) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'));
  }, [views]);
  const cities = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of views) if (v.station.city && (!filters.provinces.length || filters.provinces.includes(v.station.province ?? ''))) m.set(v.station.city, (m.get(v.station.city) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'));
  }, [views, filters.provinces]);
  const sourceOptions = useMemo(() => {
    const s = new Set<string>();
    for (const st of stations) st.sources.forEach((x) => s.add(x));
    for (const st of statusById.values()) if (st.source && st.source !== 'none' && st.source !== 'error') s.add(`meta:${st.source}`);
    return [...s].sort();
  }, [stations, statusById]);

  const patchFilters = useCallback((p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p })), []);
  const clearFilters = useCallback(() => {
    setFilters(EMPTY_FILTERS);
    setQuery('');
  }, []);

  // ---- Reproducción ----
  const activeId = player.station?.id ?? null;
  const isPlaying = player.state === 'playing' || player.state === 'buffering' || player.state === 'loading';
  const playStation = useCallback((id: string) => {
    const st = stationById.get(id);
    if (!st) return;
    if (player.station?.id === id && (player.state === 'playing' || player.state === 'buffering' || player.state === 'loading')) {
      player.pause();
      return;
    }
    void player.play(st);
    void kv.set(KEYS.lastStation, id);
    setHistory((h) => {
      const entries = Object.entries({ ...h, [id]: Date.now() }).sort((a, b) => b[1] - a[1]).slice(0, 200);
      return Object.fromEntries(entries);
    });
  }, [stationById, player]);
  const step = useCallback((dir: 1 | -1) => {
    if (!filtered.length) return;
    const i = filtered.findIndex((v) => v.station.id === activeId);
    const next = filtered[(i + dir + filtered.length) % filtered.length];
    playStation(next.station.id);
  }, [filtered, activeId, playStation]);
  const toggleFavorite = useCallback((id: string) => setFavorites((f) => {
    const n = new Set(f);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  }), []);

  const rememberStation = useCallback((id: string) => {
    void kv.set(KEYS.lastStation, id);
    setHistory((h) => {
      const entries = Object.entries({ ...h, [id]: Date.now() }).sort((a, b) => b[1] - a[1]).slice(0, 200);
      return Object.fromEntries(entries);
    });
  }, []);

  const playRandom = useCallback(async () => {
    const gen = ++randomGen.current;
    setRandomBusy(true);
    setRandomMsg(null);
    const pageHttps = location.protocol === 'https:';
    const remaining = [...randomPool(filtered, pageHttps, lastRandomId.current)];
    if (!remaining.length) {
      setRandomMsg('No hay emisoras disponibles para reproducir con los filtros actuales.');
      setRandomBusy(false);
      return;
    }
    const maxTries = Math.min(4, remaining.length);
    for (let i = 0; i < maxTries; i++) {
      if (gen !== randomGen.current) return;
      const pick = pickUniform(remaining);
      if (!pick) break;
      const id = pick.station.id;
      lastRandomId.current = id;
      remaining.splice(remaining.findIndex((v) => v.station.id === id), 1);
      rememberStation(id);
      const ok = await player.playAndWait(pick.station, 10000);
      if (gen !== randomGen.current) return;
      if (ok) {
        setRandomBusy(false);
        setRandomMsg(null);
        return;
      }
    }
    if (gen !== randomGen.current) return;
    setRandomMsg('No se pudo reproducir una emisora al azar. Probá de nuevo o cambiá los filtros.');
    setRandomBusy(false);
  }, [filtered, player, rememberStation]);

  // ---- Media Session ----
  const currentStatus = activeId ? statusById.get(activeId) ?? null : null;
  const currentView = useMemo(() => (activeId ? views.find((v) => v.station.id === activeId) ?? null : null), [views, activeId]);
  useEffect(() => {
    if (!('mediaSession' in navigator) || !player.station) return;
    const m = currentStatus?.metadata;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: m?.track ?? m?.program ?? player.station.name,
      artist: m?.artist ?? player.station.name,
      album: [player.station.frequency, player.station.city, player.station.province].filter(Boolean).join(' · '),
      artwork: player.station.logo ? [{ src: player.station.logo }] : [],
    });
    const h: [MediaSessionAction, () => void][] = [
      ['play', () => player.toggle()], ['pause', () => player.pause()], ['previoustrack', () => step(-1)], ['nexttrack', () => step(1)],
    ];
    for (const [a, fn] of h) {
      try { navigator.mediaSession.setActionHandler(a, fn); } catch { /* no soportado */ }
    }
  }, [player, currentStatus, step]);

  // ---- Actualización bajo demanda desde el navegador (solo endpoints con CORS) ----
  const liveRef = useRef(live);
  useEffect(() => { liveRef.current = live; }, [live]);
  const runLive = useCallback(async (ids: string[], signal: AbortSignal) => {
    const reqs = ids.map((id) => ({ station: stationById.get(id)!, cap: capById.get(id)! })).filter((r) => r.station && r.cap?.browserMetadataUrl);
    if (!reqs.length) return;
    const res = await refreshLive(reqs, { concurrency: settings.maxConcurrent, signal, previous: statusById });
    if (res.length && !signal.aborted) setLive((m) => {
      const n = new Map(m);
      for (const s of res) n.set(s.stationId, s);
      return n;
    });
  }, [stationById, capById, settings.maxConcurrent, statusById]);
  const runLiveRef = useRef(runLive);
  useEffect(() => { runLiveRef.current = runLive; }, [runLive]);

  useEffect(() => {
    if (!settings.autoRefresh || settings.onDemandOnly) return;
    const ctrl = new AbortController();
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      const ids = [...new Set([...visibleIds, ...[...favorites].slice(0, 30)])];
      void runLiveRef.current(ids, ctrl.signal);
    };
    const first = setTimeout(tick, 1500);
    const t = setInterval(tick, settings.refreshIntervalSec * 1000);
    return () => { ctrl.abort(); clearTimeout(first); clearInterval(t); };
  }, [visibleIds, favorites, settings.autoRefresh, settings.onDemandOnly, settings.refreshIntervalSec]);

  useEffect(() => {
    if (!activeId || !settings.autoRefresh && !settings.onDemandOnly) return;
    const ctrl = new AbortController();
    void runLiveRef.current([activeId], ctrl.signal);
    const t = setInterval(() => void runLiveRef.current([activeId], ctrl.signal), settings.currentRefreshSec * 1000);
    return () => { ctrl.abort(); clearInterval(t); };
  }, [activeId, settings.autoRefresh, settings.onDemandOnly, settings.currentRefreshSec]);

  const onVisibleChange = useCallback((ids: string[]) => setVisibleIds((prev) => (prev.length === ids.length && prev.every((x, i) => x === ids[i]) ? prev : ids)), []);

  const activeFilterCount = countHiddenFilters(filters);
  const total = withoutStatus.length;
  const lastUpdate = data?.status.generatedAt || data?.manifest?.statusGeneratedAt;
  const stFile: StationsFile | undefined = data?.stations;

  useEffect(() => {
    if (!showFilters) return;
    const onPtr = (e: MouseEvent) => {
      if (filtersRef.current && !filtersRef.current.contains(e.target as Node)) setShowFilters(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowFilters(false); };
    document.addEventListener('mousedown', onPtr);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPtr);
      document.removeEventListener('keydown', onKey);
    };
  }, [showFilters]);

  const panel = (
    <FiltersPanel filters={filters} provinces={provinces} cities={cities} sources={sourceOptions} onChange={patchFilters} onClear={clearFilters} />
  );

  return (
    <div className="flex h-dvh flex-col bg-parchment text-ink">
      <header className="border-b border-hairline bg-nav backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1400px] items-center gap-2.5 px-4 py-2.5">
          <h1 className="shrink-0 font-display text-[17px] font-semibold tracking-[-0.374px] sm:text-[21px] sm:tracking-[0.231px]">
            <span className="text-brand">●</span> Radio<span className="hidden sm:inline"> Argentina</span>
          </h1>
          <div className="relative min-w-0 flex-1">
            <IconSearch size={16} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar radio, ciudad, frecuencia, artista, programa…"
              aria-label="Buscar emisoras"
              className="w-full rounded-pill border border-hairline bg-fill py-2 pl-8 pr-8 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-action-focus focus:bg-surface"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Borrar búsqueda" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-sm p-1 text-ink-muted hover:text-ink"><IconX size={14} /></button>
            )}
          </div>
          <button type="button" onClick={() => setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))} aria-label="Cambiar tema" title="Tema claro/oscuro" className="rounded-pill p-2 text-ink hover:bg-fill-hover am-press">
            {settings.theme === 'dark' ? <IconSun /> : <IconMoon />}
          </button>
          <button type="button" onClick={() => setShowSettings(true)} aria-label="Configuración" title="Configuración" className="rounded-pill p-2 text-ink hover:bg-fill-hover am-press">
            <IconSettings />
          </button>
        </div>
      </header>
      <div className="am-brand-line" aria-hidden />

      <div className="mx-auto flex min-h-0 w-full max-w-[1400px] flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="space-y-2.5 border-b border-hairline px-4 py-2.5">
            <div ref={filtersRef} className="space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <div className="min-w-0 flex-1"><StatusChips selected={filters.statuses} counts={counts} total={total} onChange={(statuses: ContentStatus[]) => patchFilters({ statuses })} /></div>
                  <button
                    type="button"
                    onClick={() => setShowFilters((s) => !s)}
                    className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-pill px-3 py-1.5 text-[13px] font-medium ring-1 am-press ${showFilters ? 'bg-ink text-canvas ring-ink' : 'bg-surface text-ink ring-hairline hover:bg-fill-hover'}`}
                    aria-label="Filtros"
                    aria-expanded={showFilters}
                    aria-controls="filters-panel"
                  >
                    <IconFilter size={14} />
                    Filtros
                    {activeFilterCount > 0 && <span className="rounded-pill bg-random px-1.5 text-[10px] font-bold leading-4 text-white">{activeFilterCount}</span>}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void playRandom()}
                  disabled={randomBusy || !data}
                  aria-label="Radio al azar"
                  className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-pill bg-random px-7 py-3 text-[17px] font-semibold text-white hover:bg-random-hover disabled:cursor-wait disabled:opacity-70 am-press sm:w-auto sm:py-2.5 sm:text-[15px]"
                >
                  <IconShuffle size={18} />
                  {randomBusy ? 'Buscando…' : 'Radio al azar'}
                </button>
              </div>
              {randomMsg && <p role="alert" className="text-[13px] text-warning">{randomMsg}</p>}
              {showFilters && (
                <div id="filters-panel" className="max-h-[min(75dvh,40rem)] space-y-3 overflow-y-auto rounded-sm border border-hairline bg-surface p-6">
                  <SubFilters statuses={filters.statuses} genres={genreOptions} topics={topicOptions} selectedGenres={filters.genres} selectedTopics={filters.topics} onGenres={(genres) => patchFilters({ genres })} onTopics={(topics) => patchFilters({ topics })} />
                  {panel}
                </div>
              )}
            </div>
            <div className="flex items-center justify-between text-[12px] leading-[1.33] tracking-[-0.12px] text-ink-muted">
              <span aria-live="polite"><strong className="tabular-nums text-ink">{filtered.length}</strong> emisoras</span>
              <span title={lastUpdate ?? ''}>
                {data?.error ? 'Sin conexión: datos guardados · ' : ''}Estados actualizados {timeAgo(lastUpdate, now)}
              </span>
              {(activeFilterCount > 0 || filters.statuses.length > 0 || query) && (
                <button type="button" onClick={clearFilters} className="text-action underline hover:opacity-80">Limpiar filtros</button>
              )}
            </div>
          </div>
          {!data && !loadError && <div className="flex flex-1 items-center justify-center text-[17px] text-ink-muted">Cargando catálogo…</div>}
          {loadError && !data && <div className="flex flex-1 items-center justify-center p-6 text-center text-[17px] text-danger">No se pudo cargar el catálogo ({loadError}).</div>}
          {data && (
            <StationList views={filtered} group={filters.group} now={now} favorites={favorites} activeId={activeId} playing={isPlaying} onPlay={playStation} onFavorite={toggleFavorite} onVisibleChange={onVisibleChange} />
          )}
        </main>
      </div>

      <PlayerBar
        station={player.station} status={currentStatus} state={player.state} error={player.error} volume={player.volume} muted={player.muted}
        favorite={!!activeId && favorites.has(activeId)} now={now}
        effective={currentView?.effective ?? 'unknown'} statusBasis={currentView?.statusBasis ?? 'none'} format={currentView?.format ?? null} expired={currentView?.expired ?? false}
        onToggle={player.toggle} onPrev={() => step(-1)} onNext={() => step(1)} onVolume={player.setVolume} onMute={player.toggleMute}
        onFavorite={() => activeId && toggleFavorite(activeId)}
      />

      {showSettings && (
        <Suspense fallback={null}>
          <SettingsDialog
            settings={settings}
            onChange={(p) => setSettings((s) => ({ ...s, ...p }))}
            onClose={() => setShowSettings(false)}
            onClearCache={async () => {
              await kv.clear();
              if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k);
              location.reload();
            }}
            onReset={() => setSettings(DEFAULT_SETTINGS)}
            info={{
              catalog: stFile?.generatedAt ?? '', status: data?.status.generatedAt ?? '', stations: stFile?.count ?? 0,
              sources: (stFile?.sources ?? []).filter((x) => x.enabled).map((x) => ({ name: x.name, count: x.count, enabled: x.enabled, error: x.error })),
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
