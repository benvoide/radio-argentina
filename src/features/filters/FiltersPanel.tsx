import type { Filters, SortKey, GroupKey } from './filterLogic.ts';
import type { StationType } from '../../../shared/types.ts';
import { SOURCE_LABEL } from '../../config/app.ts';

interface Props {
  filters: Filters;
  provinces: [string, number][];
  cities: [string, number][];
  sources: string[];
  onChange: (patch: Partial<Filters>) => void;
  onClear: () => void;
}

const label = 'block text-[11px] font-semibold uppercase tracking-wide text-ink-muted mb-1';
const select = 'w-full rounded-sm border border-hairline bg-surface px-2.5 py-1.5 text-[15px] text-ink';

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-pill px-2.5 py-1 text-[13px] ring-1 am-press ${on ? 'bg-ink text-canvas ring-ink' : 'bg-surface text-ink ring-hairline hover:bg-fill-hover'}`}>
      {children}
    </button>
  );
}

const SORTS: [SortKey, string][] = [
  ['name', 'Nombre'], ['province', 'Provincia'], ['city', 'Localidad'], ['frequency', 'Frecuencia'],
  ['updated', 'Actualización más reciente'], ['status', 'Estado actual'], ['favorites', 'Favoritas primero'], ['recent', 'Últimas escuchadas'],
];

export function FiltersPanel({ filters: f, provinces, cities, sources, onChange, onClear }: Props) {
  const toggleType = (t: StationType) => onChange({ types: f.types.includes(t) ? f.types.filter((x) => x !== t) : [...f.types, t] });
  return (
    <div className="space-y-3 text-sm">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="f-prov">Provincia</label>
          <select id="f-prov" className={select} value={f.provinces[0] ?? ''} onChange={(e) => onChange({ provinces: e.target.value ? [e.target.value] : [], cities: [] })}>
            <option value="">Todas las provincias</option>
            {provinces.map(([p, n]) => <option key={p} value={p}>{p} ({n})</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="f-city">Localidad</label>
          <select id="f-city" className={select} value={f.cities[0] ?? ''} onChange={(e) => onChange({ cities: e.target.value ? [e.target.value] : [] })}>
            <option value="">Todas las localidades</option>
            {cities.map(([c, n]) => <option key={c} value={c}>{c} ({n})</option>)}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <span className={label}>Tipo</span>
          <div className="flex gap-1.5">
            <Toggle on={f.types.includes('am')} onClick={() => toggleType('am')}>AM</Toggle>
            <Toggle on={f.types.includes('fm')} onClick={() => toggleType('fm')}>FM</Toggle>
            <Toggle on={f.types.includes('online')} onClick={() => toggleType('online')}>Online</Toggle>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Toggle on={f.favoritesOnly} onClick={() => onChange({ favoritesOnly: !f.favoritesOnly })}>♥ Favoritas</Toggle>
          <Toggle on={f.availableOnly} onClick={() => onChange({ availableOnly: !f.availableOnly })}>Stream disponible</Toggle>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={label} htmlFor="f-age">Antigüedad de metadatos</label>
          <select id="f-age" className={select} value={f.maxAgeMin} onChange={(e) => onChange({ maxAgeMin: Number(e.target.value) })}>
            <option value={0}>Cualquiera</option>
            <option value={5}>Menos de 5 min</option>
            <option value={15}>Menos de 15 min</option>
            <option value={60}>Menos de 1 hora</option>
            <option value={360}>Menos de 6 horas</option>
          </select>
        </div>
        <div>
          <label className={label} htmlFor="f-src">Fuente de información</label>
          <select id="f-src" className={select} value={f.sources[0] ?? ''} onChange={(e) => onChange({ sources: e.target.value ? [e.target.value] : [] })}>
            <option value="">Todas las fuentes</option>
            {sources.map((s) => <option key={s} value={s}>{s.startsWith('meta:') ? `Metadatos: ${s.slice(5)}` : `Catálogo: ${SOURCE_LABEL[s] ?? s}`}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="f-sort">Ordenar</label>
          <select id="f-sort" className={select} value={f.sort} onChange={(e) => onChange({ sort: e.target.value as SortKey })}>
            {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="f-group">Agrupar</label>
          <select id="f-group" className={select} value={f.group} onChange={(e) => onChange({ group: e.target.value as GroupKey })}>
            <option value="none">Sin agrupar</option>
            <option value="province">Por provincia</option>
            <option value="city">Por localidad</option>
          </select>
        </div>
      </div>
      <button type="button" onClick={onClear} className="w-full rounded-pill border border-hairline bg-surface px-[21px] py-[11px] text-[13px] font-medium text-action hover:bg-fill-hover am-press">
        Limpiar todos los filtros
      </button>
    </div>
  );
}
