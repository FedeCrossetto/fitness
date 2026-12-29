import { Linking } from 'react-native';
import * as Location from 'expo-location';

/**
 * Gimnasios cercanos vía OpenStreetMap (Overpass API) — gratis y sin API key.
 * Se piden permisos de ubicación primero; sin permiso no hay listado.
 */

export interface NearbyGym {
  id: string;
  name: string;
  /** Distancia en km desde la ubicación actual. */
  distanceKm: number;
  address: string | null;
}

export type GymSearchResult =
  | { ok: true; gyms: NearbyGym[] }
  | { ok: false; reason: 'denied' | 'unavailable' | 'network' };

// Mirrors de Overpass: kumi suele responder bastante más rápido que el principal.
const OVERPASS_URLS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

/** true si el permiso de ubicación ya fue concedido (sin mostrar el prompt). */
export async function hasLocationPermission(): Promise<boolean> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

/** El sistema pregunta una sola vez: si ya dijo que no, se cambia desde Ajustes. true = se puede volver a preguntar. */
export async function canAskForLocation(): Promise<boolean> {
  const { status, canAskAgain } = await Location.getForegroundPermissionsAsync();
  if (status === 'granted' || canAskAgain) return true;
  await Linking.openSettings();
  return false;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function buildAddress(tags: Record<string, string>): string | null {
  const street = tags['addr:street'];
  const num = tags['addr:housenumber'];
  const city = tags['addr:city'];
  const parts = [street ? `${street}${num ? ` ${num}` : ''}` : null, city].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

/** Pide permiso de ubicación y devuelve gimnasios en un radio de 4 km, por cercanía. */
export async function findNearbyGyms(): Promise<GymSearchResult> {
  let coords: { latitude: number; longitude: number };
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return { ok: false, reason: 'denied' };
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    coords = position.coords;
  } catch {
    return { ok: false, reason: 'unavailable' };
  }

  const { latitude, longitude } = coords;
  const query = `
[out:json][timeout:12];
(
  node["leisure"="fitness_centre"](around:4000,${latitude},${longitude});
  way["leisure"="fitness_centre"](around:4000,${latitude},${longitude});
  node["sport"="fitness"](around:4000,${latitude},${longitude});
);
out center 40;
`.trim();

  try {
    let json: { elements?: OverpassElement[] } | null = null;
    for (const url of OVERPASS_URLS) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(query)}`,
        });
        if (!res.ok) continue;
        json = (await res.json()) as { elements?: OverpassElement[] };
        break;
      } catch {
        // probar el siguiente mirror
      }
    }
    if (!json) throw new Error('overpass_unreachable');
    const seen = new Set<string>();
    const gyms = (json.elements ?? [])
      .map((el): NearbyGym | null => {
        const name = el.tags?.name;
        if (!name) return null;
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        if (lat == null || lon == null) return null;
        const key = name.toLowerCase();
        if (seen.has(key)) return null;
        seen.add(key);
        return {
          id: `${el.type}-${el.id}`,
          name,
          distanceKm: haversineKm(latitude, longitude, lat, lon),
          address: el.tags ? buildAddress(el.tags) : null,
        };
      })
      .filter((g): g is NearbyGym => g !== null)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 25);
    return { ok: true, gyms };
  } catch {
    return { ok: false, reason: 'network' };
  }
}
