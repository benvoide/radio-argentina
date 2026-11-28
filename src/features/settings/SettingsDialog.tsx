import { useEffect, useRef } from 'react';
import type { Settings } from '../../config/app.ts';
import { IconX } from '../../components/icons.tsx';

interface Props {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
  onClearCache: () => void;
  onReset: () => void;
  info: { catalog: string; status: string; stations: number; sources: { name: string; count: number; enabled: boolean; error: string | null }[] };
}

const row = 'flex items-center justify-between gap-4 py-2 border-b border-hairline';
const input = 'w-28 rounded-sm border border-hairline bg-surface px-2 py-1 text-[15px] text-ink';

export default function SettingsDialog({ settings: s, onChange, onClose, onClearCache, onReset, info }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const check = (k: keyof Settings, labelText: string) => (
    <label className={row}>
      <span>{labelText}</span>
      <input type="checkbox" className="h-4 w-4 accent-action" checked={Boolean(s[k])} onChange={(e) => onChange({ [k]: e.target.checked } as Partial<Settings>)} />
    </label>
  );
  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(560px,94vw)] rounded-sm border border-hairline bg-surface p-0 text-ink backdrop:bg-black/50" aria-labelledby="settings-title">
      <div className="flex items-center justify-between border-b border-hairline px-6 py-3">
        <h2 id="settings-title" className="font-display text-[21px] font-semibold tracking-[0.231px]">Configuración</h2>
        <button type="button" onClick={() => ref.current?.close()} aria-label="Cerrar" className="rounded-sm p-1 hover:bg-fill-hover"><IconX /></button>
      </div>
      <div className="max-h-[70vh] overflow-y-auto px-4 py-2 text-sm">
        <label className={row}>
          <span>Tema</span>
          <select className={input} value={s.theme} onChange={(e) => onChange({ theme: e.target.value as Settings['theme'] })}>
            <option value="dark">Oscuro</option>
            <option value="light">Claro</option>
          </select>
        </label>
        <label className={row}>
          <span>Volumen predeterminado</span>
          <input type="range" min={0} max={1} step={0.05} value={s.defaultVolume} onChange={(e) => onChange({ defaultVolume: Number(e.target.value) })} className="w-28 accent-random" />
        </label>
        {check('autoRefresh', 'Actualización automática de metadatos')}
        {check('onDemandOnly', 'Actualizar solo bajo demanda (radio seleccionada)')}
        <label className={row}>
          <span>Frecuencia de actualización local (s)</span>
          <input type="number" min={30} max={3600} className={input} value={s.refreshIntervalSec} onChange={(e) => onChange({ refreshIntervalSec: Math.max(30, Number(e.target.value) || 60) })} />
        </label>
        <label className={row}>
          <span>Máximo de peticiones simultáneas</span>
          <input type="number" min={1} max={12} className={input} value={s.maxConcurrent} onChange={(e) => onChange({ maxConcurrent: Math.min(12, Math.max(1, Number(e.target.value) || 4)) })} />
        </label>
        {check('showOffline', 'Mostrar radios fuera de línea')}
        {check('showUnknown', 'Mostrar radios con contenido desconocido')}
        <label className={row}>
          <span>Antigüedad máxima aceptable de metadatos (min, 0 = según expiración)</span>
          <input type="number" min={0} max={1440} className={input} value={s.maxMetadataAgeMin} onChange={(e) => onChange({ maxMetadataAgeMin: Math.max(0, Number(e.target.value) || 0) })} />
        </label>
        <div className="flex flex-wrap gap-2 py-3">
          <button type="button" onClick={onClearCache} className="rounded-pill border border-hairline px-[21px] py-[11px] text-[13px] font-medium text-action hover:bg-fill-hover am-press">Limpiar caché local</button>
          <button type="button" onClick={onReset} className="rounded-pill border border-hairline px-[21px] py-[11px] text-[13px] font-medium text-action hover:bg-fill-hover am-press">Restaurar configuración</button>
        </div>
        <div className="space-y-1 py-2 text-[12px] leading-[1.33] tracking-[-0.12px] text-ink-muted">
          <p>Catálogo: {info.stations} emisoras · generado {info.catalog || '—'}</p>
          <p>Estados: generados {info.status || '—'}</p>
          <p>Fuentes:</p>
          <ul className="list-inside list-disc">
            {info.sources.map((x) => (
              <li key={x.name}>{x.name}: {x.enabled ? (x.error ? `error (${x.error})` : `${x.count} registros`) : 'deshabilitada'}</li>
            ))}
          </ul>
          <p>Sin cuentas, sin publicidad, sin seguimiento. Los datos se guardan solo en este navegador.</p>
        </div>
      </div>
    </dialog>
  );
}
