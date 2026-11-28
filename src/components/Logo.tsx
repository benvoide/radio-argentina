import { useState } from 'react';
import { IconRadio } from './icons.tsx';

/** Logo con carga diferida; si falla o no existe, placeholder discreto. */
export function Logo({ src, name, size = 44 }: { src: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initials = name.replace(/^(radio|fm|am)\s+/i, '').slice(0, 2).toUpperCase();
  if (!src || failed) {
    return (
      <div className="flex shrink-0 items-center justify-center rounded-lg bg-cool text-[11px] font-bold text-ink-muted" style={{ width: size, height: size }} aria-hidden>
        {initials || <IconRadio size={16} />}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="shrink-0 rounded-lg bg-cool object-cover"
      style={{ width: size, height: size }}
    />
  );
}
