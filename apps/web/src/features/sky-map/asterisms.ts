import type { MapPoint } from "./projection.js";

// HYG Database 4.1 (Astronexus and HYG contributors), CC BY-SA 4.0.
// Original paths over selected HYG IDs. See resources/catalogs/README.md.
const paths = [
  { name: "Otava", ids: [53905, 53754, 57828, 59592, 53905] },
  { name: "Otava", ids: [59592, 62757, 65173, 67088] },
  { name: "Orionin vyö", ids: [25865, 26246, 26662] },
  { name: "Kesäkolmio", ids: [90979, 101767, 97338, 90979] },
] as const;

export const asterismNames: readonly string[] = [...new Set(paths.map(path => path.name))];
export type AsterismSegment = { name: string; from: MapPoint; to: MapPoint };

export function asterismSegments(points: readonly MapPoint[]): AsterismSegment[] {
  const visible = new Map(points.map(point => [point.id, point]));
  const segments: AsterismSegment[] = [];
  for (const { name, ids } of paths) {
    let from: MapPoint | undefined;
    for (const id of ids) {
      const to = visible.get(`hyg-${id}`);
      if (from && to) segments.push({ name, from, to });
      from = to;
    }
  }
  return segments;
}
