import { memo } from 'react';
import type { View } from '../filters/filterLogic.ts';
import { Logo } from '../../components/Logo.tsx';
import { StatusBadge } from '../../components/StatusBadge.tsx';
import { IconExternal, IconFacebook, IconHeart, IconHistory, IconInstagram, IconPause, IconPlay } from '../../components/icons.tsx';
import { GENRE_LABEL, TOPIC_LABEL } from '../../../shared/categories.ts';
import { CONFIDENCE_LABEL } from '../../../shared/formatStatus.ts';
import { placeLabel, timeAgo, typeLabel } from '../../utils/format.ts';

interface Props {
  view: View;
  now: number;
  favorite: boolean;
  active: boolean;
  playing: boolean;
  onPlay: (id: string) => void;
  onFavorite: (id: string) => void;
}

function Chips({ ids, labels, habitual }: { ids: string[]; labels: Record<string, string>; habitual?: boolean }) {
  if (!ids.length) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {ids.slice(0, 4).map((id) => (
        <span key={id} className="rounded-sm bg-fill px-1.5 py-px text-[11px] text-ink-secondary">{labels[id] ?? id}</span>
      ))}
      {habitual && <span className="text-[10px] text-ink-muted">(habitual)</span>}
    </span>
  );
}

export const StationRow = memo(function StationRow({ view, now, favorite, active, playing, onPlay, onFavorite }: Props) {
  const { station: s, status, effective, expired, statusBasis, format } = view;
  const m = status?.metadata;
  const place = placeLabel(s.city, s.province);
  const liveNow = statusBasis === 'live';
  const habitual = statusBasis === 'habitual';
  const meta = [s.frequency ?? typeLabel(s.type), place].filter(Boolean).join(' · ');
  const social = format?.socialLinks;
  const nowLine = liveNow
    ? (effective === 'music' && m?.artist ? `${m.artist} — ${m.track}` : effective === 'program' && m?.program ? m.program : m?.raw)
    : null;
  return (
    <div className={`group flex gap-3 border-b border-hairline px-3 py-2.5 ${active ? 'bg-fill' : 'hover:bg-fill-hover'}`}>
      <button
        type="button"
        onClick={() => onPlay(s.id)}
        className="relative shrink-0 rounded-lg"
        aria-label={playing ? `Pausar ${s.name}` : `Reproducir ${s.name}`}
      >
        <Logo src={s.logo} name={s.name} />
        <span className={`absolute inset-0 flex items-center justify-center rounded-lg bg-black/55 text-white ${active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'}`}>
          {playing ? <IconPause size={18} /> : <IconPlay size={18} />}
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-[17px] font-semibold leading-[1.24] tracking-[-0.374px] text-ink" title={s.name}>{s.name}</h3>
            <p className="truncate text-[12px] leading-[1.33] tracking-[-0.12px] text-ink-muted">
              {meta || typeLabel(s.type)}
              {s.available === false && <span className="ml-2 text-warning">· fuera de línea</span>}
            </p>
          </div>
          <StatusBadge status={effective} expired={expired && liveNow} />
        </div>
        <div className="mt-1 min-h-[18px] text-[13px] leading-snug">
          {liveNow && nowLine && (
            <p className="truncate text-ink">
              <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wide text-status-music-fg">Sonando ahora</span>
              {effective === 'music' && m?.artist ? <><span className="font-medium">{m.artist}</span> — {m.track}</> : nowLine}
            </p>
          )}
          {habitual && (
            <p className="truncate text-ink-muted" title={format?.reasons ?? undefined}>
              <IconHistory size={12} className="mr-1 inline-block align-[-2px]" />
              según formato habitual
              {format?.confidence && <span className="text-[11px]"> · {CONFIDENCE_LABEL[format.confidence]}</span>}
            </p>
          )}
          {statusBasis === 'none' && (
            <p className="truncate text-ink-muted">
              {expired && m?.raw ? <>Último dato (puede no ser lo que suena ahora): <span className="italic">{m.raw}</span></> : 'Sin información sobre el contenido actual'}
            </p>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
          {liveNow && m && (m.genres.length > 0 || m.topics.length > 0) ? (
            <>
              <Chips ids={m.genres} labels={GENRE_LABEL} />
              <Chips ids={m.topics} labels={TOPIC_LABEL} />
            </>
          ) : (
            <>
              <Chips ids={s.genres} labels={GENRE_LABEL} habitual={s.genres.length > 0 && s.topics.length === 0} />
              <Chips ids={s.topics} labels={TOPIC_LABEL} habitual={s.topics.length > 0} />
            </>
          )}
          {status && liveNow && <span title={`Consultado: ${status.checkedAt}${status.observedChangeAt ? ` · Cambio observado: ${status.observedChangeAt}` : ''}`}>Actualizado {timeAgo(status.checkedAt, now)}</span>}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1">
        <button type="button" onClick={() => onFavorite(s.id)} aria-pressed={favorite} aria-label={favorite ? 'Quitar de favoritas' : 'Agregar a favoritas'} className={`rounded-sm p-1.5 hover:bg-fill-hover ${favorite ? 'text-brand' : 'text-ink-muted'}`}>
          <IconHeart size={16} filled={favorite} />
        </button>
        {social?.instagram && (
          <a href={social.instagram} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Instagram de ${s.name}`} className="rounded-sm p-1.5 text-ink-muted hover:bg-fill-hover hover:text-ink">
            <IconInstagram size={15} />
          </a>
        )}
        {social?.facebook && (
          <a href={social.facebook} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Facebook de ${s.name}`} className="rounded-sm p-1.5 text-ink-muted hover:bg-fill-hover hover:text-ink">
            <IconFacebook size={15} />
          </a>
        )}
        {s.website && (
          <a href={s.website} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Sitio oficial de ${s.name}`} className="rounded-sm p-1.5 text-ink-muted hover:bg-fill-hover hover:text-ink">
            <IconExternal size={15} />
          </a>
        )}
      </div>
    </div>
  );
});
