import type { ContentStatus } from '../../../shared/types.ts';
import { STATUS_ICON } from '../../components/StatusBadge.tsx';

const ORDER: { id: ContentStatus; label: string; on: string }[] = [
  { id: 'music', label: 'Música', on: 'bg-status-music-fg text-white ring-status-music-fg' },
  { id: 'program', label: 'Programas', on: 'bg-status-program-fg text-white ring-status-program-fg' },
  { id: 'unknown', label: 'Desconocido', on: 'bg-status-unknown-fg text-white ring-status-unknown-fg' },
];
const OFF = 'bg-surface text-ink ring-hairline hover:bg-fill-hover';
const CHIP = 'inline-flex shrink-0 items-center gap-1.5 rounded-pill px-3 py-1.5 text-[13px] font-medium tracking-[-0.12px] ring-1 transition-colors am-press';

export function StatusChips({ selected, counts, total, onChange }: { selected: ContentStatus[]; counts: Record<ContentStatus, number>; total: number; onChange: (s: ContentStatus[]) => void }) {
  const toggle = (id: ContentStatus) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Estado del contenido actual">
      <button type="button" aria-pressed={!selected.length} onClick={() => onChange([])} className={`${CHIP} ${!selected.length ? 'bg-ink text-canvas ring-ink' : OFF}`}>
        Todas <span className="tabular-nums opacity-70">{total}</span>
      </button>
      {ORDER.map(({ id, label, on }) => {
        const Icon = STATUS_ICON[id];
        const active = selected.includes(id);
        return (
          <button key={id} type="button" aria-pressed={active} onClick={() => toggle(id)} className={`${CHIP} ${active ? on : OFF}`}>
            <Icon size={14} />
            {label} <span className="tabular-nums opacity-70">{counts[id]}</span>
          </button>
        );
      })}
    </div>
  );
}
