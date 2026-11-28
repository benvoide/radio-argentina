import { useEffect, useMemo, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { View, GroupKey } from '../filters/filterLogic.ts';
import { StationRow } from './StationRow.tsx';

type Item = { kind: 'header'; label: string; count: number } | { kind: 'row'; view: View };

interface Props {
  views: View[];
  group: GroupKey;
  now: number;
  favorites: Set<string>;
  activeId: string | null;
  playing: boolean;
  onPlay: (id: string) => void;
  onFavorite: (id: string) => void;
  onVisibleChange: (ids: string[]) => void;
}

/** Listado virtualizado: solo se renderizan las filas visibles (soporta miles de emisoras). */
export function StationList({ views, group, now, favorites, activeId, playing, onPlay, onFavorite, onVisibleChange }: Props) {
  const parentRef = useRef<HTMLDivElement>(null);
  const items = useMemo<Item[]>(() => {
    if (group === 'none') return views.map((view) => ({ kind: 'row', view }));
    const out: Item[] = [];
    let last: string | null = null;
    let headerIdx = -1;
    for (const view of views) {
      const key = (group === 'province' ? view.station.province : view.station.city) ?? 'Sin dato de ubicación';
      if (key !== last) {
        headerIdx = out.push({ kind: 'header', label: key, count: 0 }) - 1;
        last = key;
      }
      (out[headerIdx] as { count: number }).count++;
      out.push({ kind: 'row', view });
    }
    return out;
  }, [views, group]);

  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (i) => (items[i].kind === 'header' ? 34 : 92),
    overscan: 8,
    getItemKey: (i) => {
      const it = items[i];
      return it.kind === 'header' ? `h:${it.label}` : it.view.station.id;
    },
  });
  const virtualItems = virtualizer.getVirtualItems();
  const first = virtualItems[0]?.index ?? 0;
  const last = virtualItems.at(-1)?.index ?? 0;

  useEffect(() => {
    const ids: string[] = [];
    for (let i = first; i <= last; i++) {
      const it = items[i];
      if (it?.kind === 'row') ids.push(it.view.station.id);
    }
    onVisibleChange(ids);
  }, [first, last, items, onVisibleChange]);

  useEffect(() => {
    parentRef.current?.scrollTo({ top: 0 });
  }, [views.length, group]);

  if (!views.length) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-center text-[17px] text-ink-muted">
        No hay emisoras que coincidan con los filtros actuales.
      </div>
    );
  }

  return (
    <div ref={parentRef} className="min-h-0 flex-1 overflow-y-auto" role="list" aria-label="Emisoras">
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualItems.map((vi) => {
          const it = items[vi.index];
          return (
            <div key={vi.key} data-index={vi.index} ref={virtualizer.measureElement} role="listitem" style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${vi.start}px)` }}>
              {it.kind === 'header' ? (
                <div className="sticky top-0 border-b border-hairline bg-nav px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink-secondary backdrop-blur-md">
                  {it.label} <span className="font-normal text-ink-muted">· {it.count}</span>
                </div>
              ) : (
                <StationRow view={it.view} now={now} favorite={favorites.has(it.view.station.id)} active={activeId === it.view.station.id} playing={playing && activeId === it.view.station.id} onPlay={onPlay} onFavorite={onFavorite} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
