import type { Capability, Station, StationStatus } from '../../shared/types.ts';
import { parseIcecastStatus, matchIcecastMount } from '../../shared/parsers.ts';
import { classify, expiryFor } from '../../shared/classifier/classify.ts';
import { safeHttpUrl } from '../../shared/url.ts';

/**
 * Actualización bajo demanda desde el navegador. Solo consulta endpoints livianos que permiten CORS
 * (Icecast status-json con Access-Control-Allow-Origin). Agrupa por endpoint: una petición sirve a
 * todas las emisoras del mismo servidor. Si no se puede, se usa el último estado publicado.
 */
export interface LiveRequest {
  station: Station;
  cap: Capability;
}

export async function refreshLive(
  reqs: LiveRequest[],
  opts: { concurrency: number; signal: AbortSignal; previous: Map<string, StationStatus> },
): Promise<StationStatus[]> {
  const byUrl = new Map<string, LiveRequest[]>();
  for (const r of reqs) {
    const url = safeHttpUrl(r.cap.browserMetadataUrl);
    if (!url) continue;
    // En páginas HTTPS no se puede consultar HTTP (mixed content)
    if (location.protocol === 'https:' && url.startsWith('http:')) continue;
    byUrl.set(url, [...(byUrl.get(url) ?? []), r]);
  }
  const out: StationStatus[] = [];
  const urls = [...byUrl.keys()];
  let i = 0;
  const worker = async () => {
    while (i < urls.length && !opts.signal.aborted) {
      const url = urls[i++];
      try {
        const ctrl = AbortSignal.any([opts.signal, AbortSignal.timeout(8000)]);
        const res = await fetch(url, { signal: ctrl, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!res.ok) continue;
        const text = await res.text();
        if (text.length > 3_000_000) continue;
        const sources = parseIcecastStatus(JSON.parse(text));
        const now = new Date();
        for (const { station, cap } of byUrl.get(url)!) {
          const stream = station.streams.find((s) => s.ok) ?? station.streams[0];
          const m = stream ? matchIcecastMount(sources, stream.url) : null;
          if (!m) continue;
          const prev = opts.previous.get(station.id);
          const raw = m.title ?? null;
          const changed = !!raw && raw !== (prev?.metadata.raw ?? cap.lastTitle);
          const titleChanges = cap.titleChanges + (changed ? 1 : 0);
          const since = changed ? now.toISOString() : prev?.observedChangeAt ?? cap.lastTitleSince;
          const r = classify({
            raw,
            structured: { artist: m.artist ?? null, title: m.artist ? m.title ?? null : null },
            stationName: station.name,
            stationAliases: [m.server_name, m.server_description].filter((x): x is string => !!x),
            now,
            sameTitleSince: since,
            titleChanges,
            lastChangeAt: titleChanges > 0 ? since : null,
          });
          out.push({
            stationId: station.id, status: r.status, metadata: r.metadata, source: 'icecast-json (navegador)',
            confidence: r.confidence, classificationReason: r.reason, checkedAt: now.toISOString(), sourceUpdatedAt: null,
            observedChangeAt: raw ? since : null, expiresAt: expiryFor(r.status, now), online: true,
          });
        }
      } catch {
        /* CORS, red o JSON inválido: se mantiene el último estado publicado */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.concurrency, urls.length)) }, worker));
  return out;
}
