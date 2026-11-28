import type { ContentStatus } from '../../../shared/types.ts';
import { GENRE_LABEL, TOPIC_LABEL } from '../../../shared/categories.ts';

interface Props {
  statuses: ContentStatus[];
  genres: [string, number][];
  topics: [string, number][];
  selectedGenres: string[];
  selectedTopics: string[];
  onGenres: (g: string[]) => void;
  onTopics: (t: string[]) => void;
}

function ChipRow({ title, note, items, labels, selected, onChange, tone }: { title: string; note?: string; items: [string, number][]; labels: Record<string, string>; selected: string[]; onChange: (x: string[]) => void; tone: string }) {
  if (!items.length) return null;
  return (
    <div className="flex items-start gap-2">
      <div className="w-24 shrink-0 pt-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
        {title}
        {note && <div className="text-[10px] font-normal normal-case tracking-normal text-ink-muted">{note}</div>}
      </div>
      <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        {items.map(([id, n]) => {
          const on = selected.includes(id);
          return (
            <button key={id} type="button" aria-pressed={on} onClick={() => onChange(on ? selected.filter((x) => x !== id) : [...selected, id])} className={`shrink-0 rounded-pill px-2.5 py-1 text-[12px] ring-1 am-press ${on ? tone : 'bg-transparent text-ink-secondary ring-hairline hover:bg-fill-hover'}`}>
              {labels[id] ?? id} <span className="tabular-nums opacity-60">{n}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Subfiltros dinámicos según los estados seleccionados. */
export function SubFilters({ statuses, genres, topics, selectedGenres, selectedTopics, onGenres, onTopics }: Props) {
  const all = statuses.length === 0;
  const music = statuses.includes('music');
  const program = statuses.includes('program');
  const unknown = statuses.includes('unknown');
  const showGenres = all || music || unknown;
  const showTopics = all || program || unknown;
  const habitualNote = unknown || all ? 'habituales de la emisora' : music && !program ? 'incluye habituales' : undefined;
  return (
    <div className="space-y-1.5">
      {showGenres && <ChipRow title="Géneros" note={habitualNote} items={genres} labels={GENRE_LABEL} selected={selectedGenres} onChange={onGenres} tone="bg-status-music-bg text-status-music-fg ring-status-music-ring" />}
      {showTopics && <ChipRow title="Temáticas" note={unknown || all ? 'habituales de la emisora' : 'incluye habituales'} items={topics} labels={TOPIC_LABEL} selected={selectedTopics} onChange={onTopics} tone="bg-status-program-bg text-status-program-fg ring-status-program-ring" />}
      {(unknown || all) && (selectedGenres.length > 0 || selectedTopics.length > 0) && (
        <p className="text-[11px] text-ink-muted">Para radios sin metadatos actuales se usan géneros y temáticas habituales: no indican necesariamente lo que suena ahora.</p>
      )}
    </div>
  );
}
