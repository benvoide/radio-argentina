import type { ContentStatus, Station, StationFormat, StationStatus, StatusBasis } from '../../../shared/types.ts';
import type { PlayerState } from './usePlayer.ts';
import { Logo } from '../../components/Logo.tsx';
import { IconExternal, IconHeart, IconHistory, IconMute, IconNext, IconPause, IconPlay, IconPrev, IconVolume } from '../../components/icons.tsx';
import { placeLabel, timeAgo, typeLabel } from '../../utils/format.ts';
import { CONFIDENCE_LABEL } from '../../../shared/formatStatus.ts';
import { StatusBadge } from '../../components/StatusBadge.tsx';

interface Props {
  station: Station | null;
  status: StationStatus | null;
  state: PlayerState;
  error: string | null;
  volume: number;
  muted: boolean;
  favorite: boolean;
  now: number;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onVolume: (v: number) => void;
  onMute: () => void;
  onFavorite: () => void;
  effective?: ContentStatus;
  statusBasis?: StatusBasis;
  format?: StationFormat | null;
  expired?: boolean;
}

const STATE_LABEL: Record<PlayerState, string> = {
  idle: 'Listo para reproducir', loading: 'Conectando…', playing: 'En vivo', paused: 'En pausa', buffering: 'Cargando buffer…', error: 'Error',
};

/** Reproductor persistente inferior. */
export function PlayerBar({ station, status, state, error, volume, muted, favorite, now, onToggle, onPrev, onNext, onVolume, onMute, onFavorite, effective = 'unknown', statusBasis = 'none', format = null, expired = false }: Props) {
  if (!station) {
    return (
      <div className="border-t border-hairline bg-nav px-4 py-3 text-center text-[13px] text-ink-muted backdrop-blur-xl">
        Elegí una emisora para empezar a escuchar.
      </div>
    );
  }
  const m = status?.metadata;
  const nowText = statusBasis === 'live'
    ? (effective === 'music' && m?.artist ? `${m.artist} — ${m.track}` : effective === 'program' && m?.program ? m.program : m?.raw)
    : null;
  const active = state === 'playing' || state === 'buffering' || state === 'loading';
  const btn = 'rounded-pill p-2 text-ink-secondary hover:bg-fill-hover am-press';
  return (
    <div className="border-t border-hairline bg-nav backdrop-blur-xl" role="region" aria-label="Reproductor">
      <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-3 py-2">
        <Logo src={station.logo} name={station.name} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-display text-[17px] font-semibold leading-[1.24] tracking-[-0.374px] text-ink">{station.name}</p>
            <span className="hidden sm:inline"><StatusBadge status={effective} expired={expired && statusBasis === 'live'} /></span>
          </div>
          <p className="truncate text-[12px] leading-[1.33] tracking-[-0.12px] text-ink-muted">
            {[station.frequency ?? typeLabel(station.type), placeLabel(station.city, station.province)].filter(Boolean).join(' · ')}
          </p>
          <p className="truncate text-[12px]" aria-live="polite">
            <span className={state === 'error' ? 'text-danger' : state === 'playing' ? 'text-status-music-fg' : 'text-ink-muted'}>
              {state === 'playing' && <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-current align-middle" />}
              {state === 'error' ? error : STATE_LABEL[state]}
            </span>
            {nowText && state !== 'error' && <span className="text-ink"> · <span className="font-semibold uppercase tracking-wide text-status-music-fg">Sonando ahora</span> {nowText} <span className="text-ink-muted">({timeAgo(status?.checkedAt, now)})</span></span>}
            {statusBasis === 'habitual' && state !== 'error' && (
              <span className="text-ink-muted"> · <IconHistory size={11} className="inline-block align-[-2px]" /> según formato habitual{format?.confidence ? ` · ${CONFIDENCE_LABEL[format.confidence]}` : ''}</span>
            )}
            {state === 'error' && station.website && (
              <a className="ml-2 text-action underline" href={station.website} target="_blank" rel="noopener noreferrer nofollow">Abrir sitio oficial</a>
            )}
          </p>
        </div>
        <div className="flex items-center gap-0.5">
          <button type="button" className={btn} onClick={onPrev} aria-label="Radio anterior"><IconPrev /></button>
          <button type="button" onClick={onToggle} aria-label={active ? 'Pausar' : 'Reproducir'} className="rounded-pill bg-ink p-3 text-canvas hover:opacity-90 am-press">
            {state === 'loading' || state === 'buffering' ? <span className="block h-[18px] w-[18px] animate-spin rounded-full border-2 border-current border-t-transparent" /> : active ? <IconPause /> : <IconPlay />}
          </button>
          <button type="button" className={btn} onClick={onNext} aria-label="Radio siguiente"><IconNext /></button>
          <button type="button" className={`${btn} ${favorite ? 'text-brand' : ''}`} onClick={onFavorite} aria-pressed={favorite} aria-label="Favorita"><IconHeart filled={favorite} /></button>
          {station.website && (
            <a className={`${btn} hidden sm:block`} href={station.website} target="_blank" rel="noopener noreferrer nofollow" aria-label="Sitio oficial"><IconExternal /></a>
          )}
          <div className="ml-1 hidden items-center gap-1 md:flex">
            <button type="button" className={btn} onClick={onMute} aria-label={muted ? 'Activar sonido' : 'Silenciar'}>{muted ? <IconMute /> : <IconVolume />}</button>
            <input type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume} onChange={(e) => onVolume(Number(e.target.value))} aria-label="Volumen" className="w-24 accent-random" />
          </div>
        </div>
      </div>
    </div>
  );
}
