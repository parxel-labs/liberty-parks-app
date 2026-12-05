import { useCallback, useMemo } from 'react';
import { useSiteContent } from '@/contexts/useSiteContent';
import { amenityInfo, parks as defaultParks, type Amenity, type Park } from './parkData';

/**
 * The parks and their map pins, as edited in the site editor. Stored as one
 * JSON value under this key; parkData.ts is the default until an admin
 * publishes a change.
 */
export const PARKS_CONTENT_KEY = 'data.parks';

const defaultImages = new Map(defaultParks.map((p) => [p.id, p.image]));

function isCoord(value: unknown): value is { lat: number; lng: number } {
  const c = value as { lat?: unknown; lng?: unknown } | null;
  return (
    !!c &&
    typeof c.lat === 'number' &&
    typeof c.lng === 'number' &&
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lng) &&
    Math.abs(c.lat) <= 90 &&
    Math.abs(c.lng) <= 180
  );
}

function str(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.length <= max ? value : null;
}

/** Parse stored parks, dropping anything malformed rather than crashing the map. */
function parseParks(raw: string): Park[] | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(data)) return null;

  const parks: Park[] = [];
  const seen = new Set<string>();
  for (const item of data) {
    const p = item as Record<string, unknown>;
    const id = str(p?.id, 80);
    const name = str(p?.name, 200);
    if (!id || !name || seen.has(id) || !isCoord(p.coordinates)) continue;
    seen.add(id);

    const amenities: Amenity[] = [];
    for (const a of Array.isArray(p.amenities) ? p.amenities : []) {
      const am = a as Record<string, unknown>;
      const aid = str(am?.id, 120);
      const aname = str(am?.name, 200);
      const type = str(am?.type, 40);
      if (!aid || aname === null || !type || !(type in amenityInfo) || !isCoord(am.coordinates)) continue;
      amenities.push({ id: aid, name: aname, type: type as Amenity['type'], coordinates: am.coordinates });
    }

    const b = p.bounds as Park['bounds'] | undefined;
    const bounds =
      b && [b.north, b.south, b.east, b.west].every((n) => typeof n === 'number' && Number.isFinite(n)) ? b : undefined;

    parks.push({
      id,
      name,
      description: str(p.description, 5000) ?? '',
      address: str(p.address, 300) ?? '',
      coordinates: p.coordinates as Park['coordinates'],
      zoom: typeof p.zoom === 'number' && p.zoom >= 10 && p.zoom <= 22 ? p.zoom : undefined,
      bounds,
      image: defaultImages.get(id),
      amenities,
    });
  }
  return parks.length ? parks : null;
}

/** Images come from the code (or an EditableImage), not the stored data. */
function serializeParks(parks: Park[]): string {
  return JSON.stringify(
    parks.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      address: p.address,
      coordinates: p.coordinates,
      ...(p.zoom !== undefined ? { zoom: p.zoom } : {}),
      ...(p.bounds ? { bounds: p.bounds } : {}),
      amenities: p.amenities.map((a) => ({ id: a.id, type: a.type, name: a.name, coordinates: a.coordinates })),
    })),
  );
}

const DEFAULT_SERIALIZED = serializeParks(defaultParks);

export function useParks() {
  const { get, saveDraft } = useSiteContent();
  const raw = get(PARKS_CONTENT_KEY, '');

  const parks = useMemo(() => (raw ? parseParks(raw) ?? defaultParks : defaultParks), [raw]);

  const saveParks = useCallback(
    (next: Park[]) => {
      const json = serializeParks(next);
      return saveDraft(PARKS_CONTENT_KEY, json === DEFAULT_SERIALIZED ? null : json);
    },
    [saveDraft],
  );

  /** Replace one park by id. */
  const updatePark = useCallback(
    (id: string, change: (park: Park) => Park) => saveParks(parks.map((p) => (p.id === id ? change(p) : p))),
    [parks, saveParks],
  );

  return { parks, saveParks, updatePark };
}
