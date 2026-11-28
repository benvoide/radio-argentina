import type { ContentStatus } from '../../shared/types.ts';
import { IconMic, IconMusic, IconQuestion } from './icons.tsx';

const STYLES: Record<ContentStatus, { cls: string; label: string; Icon: typeof IconMusic }> = {
  music: { cls: 'bg-status-music-bg text-status-music-fg ring-status-music-ring', label: 'Música', Icon: IconMusic },
  program: { cls: 'bg-status-program-bg text-status-program-fg ring-status-program-ring', label: 'Programa', Icon: IconMic },
  unknown: { cls: 'bg-status-unknown-bg text-status-unknown-fg ring-status-unknown-ring', label: 'Desconocido', Icon: IconQuestion },
};

/** Estado con color + ícono + texto (no depende solo del color). */
export function StatusBadge({ status, expired }: { status: ContentStatus; expired?: boolean }) {
  const s = STYLES[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-pill px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ${s.cls}`} title={expired ? 'Los metadatos vencieron: no se sabe qué suena ahora' : undefined}>
      <s.Icon size={12} />
      {s.label}
    </span>
  );
}

export const STATUS_ICON = { music: IconMusic, program: IconMic, unknown: IconQuestion };
