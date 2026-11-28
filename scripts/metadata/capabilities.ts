import type { Capability } from '../../shared/types.ts';

export function emptyCap(stationId: string): Capability {
  return { stationId, methods: [], endpoints: [], icy: null, icecast: null, shoutcast: null, cors: null, browserMetadataUrl: null, lastSuccessAt: null, consecutiveErrors: 0, consecutiveEmpty: 0, nextCheckAt: null, recommendedIntervalSec: 900, lastTitle: null, lastTitleSince: null, titleChanges: 0 };
}
