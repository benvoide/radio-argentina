/** Tipos compartidos entre scripts (Node) y frontend. */

export type ContentStatus = 'music' | 'program' | 'unknown';
export type StationType = 'am' | 'fm' | 'online';
export type Confidence = 'high' | 'medium' | 'low';

export interface StreamInfo {
  url: string;
  /** mp3 | aac | ogg | hls | unknown */
  codec: string | null;
  bitrate: number | null;
  https: boolean;
  /** true/false si fue verificado; null = no verificado */
  cors: boolean | null;
  /** resultado de la última verificación: true reachable con audio, false error, null no verificado */
  ok: boolean | null;
  hls: boolean;
  /** Error de la última verificación (texto corto) */
  error?: string | null;
  /** Si un stream http responde también por https (útil para GitHub Pages) */
  httpsUpgrade?: boolean | null;
  icy?: boolean | null;
  server?: 'icecast' | 'shoutcast' | 'other' | null;
  checkedAt?: string | null;
}

export interface Station {
  id: string;
  name: string;
  logo: string | null;
  description: string | null;
  frequency: string | null;
  type: StationType;
  city: string | null;
  province: string | null;
  country: 'AR';
  website: string | null;
  genres: string[];
  topics: string[];
  language: string | null;
  streams: StreamInfo[];
  sources: string[];
  externalIds: Record<string, string>;
  /** online = algún stream verificado responde; offline = todos fallaron; null = sin verificar */
  available: boolean | null;
  lastVerifiedAt: string | null;
}

export interface NowMetadata {
  raw: string | null;
  artist: string | null;
  track: string | null;
  program: string | null;
  genres: string[];
  topics: string[];
}

export interface StationStatus {
  stationId: string;
  status: ContentStatus;
  metadata: NowMetadata;
  /** icy | icecast-json | shoutcast-json | shoutcast-7 | none */
  source: string;
  confidence: Confidence;
  classificationReason: string;
  checkedAt: string;
  /** Fecha informada por la fuente (si existe) */
  sourceUpdatedAt: string | null;
  /** Primera vez que se observó este mismo texto (cambio real observado) */
  observedChangeAt: string | null;
  expiresAt: string;
  online: boolean;
}

export interface Capability {
  stationId: string;
  methods: string[];
  endpoints: string[];
  icy: boolean | null;
  icecast: boolean | null;
  shoutcast: boolean | null;
  cors: boolean | null;
  /** CORS del endpoint de metadatos (status-json) consultable desde el navegador */
  browserMetadataUrl: string | null;
  lastSuccessAt: string | null;
  consecutiveErrors: number;
  consecutiveEmpty: number;
  nextCheckAt: string | null;
  recommendedIntervalSec: number;
  lastTitle: string | null;
  lastTitleSince: string | null;
  titleChanges: number;
}

export interface DataManifest {
  app: 'radio-argentina';
  catalogVersion: string;
  statusVersion: string;
  generatedAt: string;
  catalogGeneratedAt: string;
  statusGeneratedAt: string;
  stationCount: number;
  files: Record<string, { sha256: string; bytes: number }>;
}

export interface StationsFile {
  generatedAt: string;
  count: number;
  sources: { id: string; name: string; enabled: boolean; count: number; error: string | null; license: string }[];
  stations: Station[];
}

export interface StatusFile {
  generatedAt: string;
  ttl: { musicSec: number; programSec: number; unknownSec: number };
  statuses: StationStatus[];
}

export interface ServerCapability {
  /** origen http(s)://host:puerto */
  origin: string;
  kind: 'icecast' | 'shoutcast' | 'other';
  statusJson: boolean | null;
  shoutcastJson: boolean | null;
  shoutcast7: boolean | null;
  cors: boolean | null;
  etag: string | null;
  lastModified: string | null;
  lastCheckedAt: string | null;
  consecutiveErrors: number;
}

export interface CapabilitiesFile {
  generatedAt: string;
  capabilities: Capability[];
  servers?: Record<string, ServerCapability>;
}

export type FormatLabel = 'solo-musica' | 'mayormente-musica' | 'mixta' | 'mayormente-hablada' | 'desconocido';
export type FormatConfidence = 'alta' | 'media' | 'baja';
export type StatusBasis = 'live' | 'habitual' | 'none';

export interface SocialLinks {
  instagram: string | null;
  facebook: string | null;
  source: string | null;
}

/** Clasificación de formato habitual (station-format.json). Independiente de status.json. */
export interface StationFormat {
  id: string;
  name?: string;
  musicProbability?: number;
  formatLabel: FormatLabel;
  confidence: FormatConfidence;
  reasons?: string;
  evidence?: string[];
  socialLinks?: SocialLinks | null;
  needsConfirmation?: boolean;
  method?: string;
  checkedAt?: string;
  available?: boolean | null;
}

export type StationFormatFile = StationFormat[] | { generatedAt?: string; stations: StationFormat[] };
