import { Linking } from 'react-native';
import * as Location from 'expo-location';
import { applePlaces, type ApplePlace } from '../../modules/reset-places';

/**
 * Dónde se entrenó: gimnasios y localidades cercanas. En la app de iPhone compilada los
 * gimnasios salen de Apple Maps; en Android y Expo Go, de OpenStreetMap (gratis y sin clave).
 */

export interface Point { latitude: number; longitude: number }

export interface Place {
  id: string;
  name: string;
  /** Localidad o dirección, para distinguir dos con el mismo nombre. */
  detail: string | null;
  distanceKm: number;
}

export interface NearbyPlaces {
  here: Point;
  gyms: Place[];
  /** "Sierra de los Padres, Buenos Aires, Argentina": la más cercana primero. */
  towns: string[];
}

export type PlacesResult = { ok: true; places: NearbyPlaces } | { ok: false; reason: 'denied' | 'unavailable' | 'network' };

const OVERPASS_URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
/** OpenStreetMap rechaza los pedidos que no dicen de qué app son. */
const APP = 'Reset-Fitness-App/1.0';
const GYM_METERS = 15_000;
const TOWN_METERS = 12_000;
const MAX_WAIT_MS = 12_000;

export async function hasLocationPermission(): Promise<boolean> {
  try {
    return (await Location.getForegroundPermissionsAsync()).status === 'granted';
  } catch {
    return false;
  }
}

/** El sistema pregunta una sola vez: si ya se dijo que no, se cambia desde Ajustes. true = quedó habilitada. */
export async function allowLocation(): Promise<boolean> {
  const { status, canAskAgain } = await Location.requestForegroundPermissionsAsync();
  if (status === 'granted' && await Location.hasServicesEnabledAsync()) return true;
  if (status === 'granted' || !canAskAgain) await Linking.openSettings();
  return false;
}

function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2
    + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const joined = (parts: (string | null | undefined)[]): string => [...new Set(parts.filter(Boolean))].join(', ');

/** Nombres de un punto, del más preciso al más general. Nunca la calle: lo ven otras personas. */
export async function placeNames(point: Point): Promise<string[]> {
  const [address] = await Location.reverseGeocodeAsync(point).catch(() => []);
  if (!address) return [];
  const { district, city, subregion, region, country } = address;
  return [...new Set([district, city, subregion].flatMap((name) => (name ? [joined([name, region, country])] : [])))].slice(0, 3);
}

interface OsmElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

async function askOsm({ latitude, longitude }: Point): Promise<OsmElement[]> {
  // Tres decimales (unos 100 m): alcanza para buscar cerca sin mandar el punto exacto.
  const at = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  const gym = `(around:${GYM_METERS},${at})`;
  const query = `[out:json][timeout:10];(nwr["leisure"="fitness_centre"]["name"]${gym};nwr["amenity"="gym"]["name"]${gym};nwr["sport"~"fitness|crossfit"]["name"]${gym};nwr["name"~"gimnasio|gym",i]${gym};node["place"~"^(city|town|village|hamlet|suburb)$"]["name"](around:${TOWN_METERS},${at}););out center tags 300;`;
  for (const url of OVERPASS_URLS) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), MAX_WAIT_MS);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': APP },
        body: `data=${encodeURIComponent(query)}`,
        signal: abort.signal,
      });
      if (response.ok) return ((await response.json()) as { elements?: OsmElement[] }).elements ?? [];
    } catch {
      // El otro servidor.
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('osm');
}

function osmPlaces(elements: OsmElement[], here: Point): (Place & { town: boolean })[] {
  return elements.flatMap(({ type, id, tags = {}, ...at }) => {
    const latitude = at.lat ?? at.center?.lat;
    const longitude = at.lon ?? at.center?.lon;
    if (!tags.name || latitude === undefined || longitude === undefined) return [];
    const street = tags['addr:street'];
    return [{
      id: `${type}-${id}`,
      name: tags.name,
      detail: joined([street ? `${street} ${tags['addr:housenumber'] ?? ''}`.trim() : null, tags['addr:city']]) || null,
      distanceKm: distanceKm(here, { latitude, longitude }),
      town: !!tags.place,
    }];
  });
}

const applePlace = (here: Point) => (place: ApplePlace): Place => ({
  id: `${place.name}-${place.latitude}-${place.longitude}`,
  name: place.name,
  detail: joined([place.city, place.region]) || null,
  distanceKm: distanceKm(here, place),
});

/** Los más cercanos primero, sin repetir nombre. */
function closest<T extends Place>(places: T[], max: number): T[] {
  const names = new Set<string>();
  return [...places].sort((a, b) => a.distanceKm - b.distanceKm).filter(({ name }) => {
    const key = name.toLowerCase();
    return !names.has(key) && !!names.add(key);
  }).slice(0, max);
}

/** Pide permiso de ubicación (si hace falta) y busca qué hay cerca. */
export async function findNearbyPlaces(): Promise<PlacesResult> {
  let here: Point;
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted' || !await Location.hasServicesEnabledAsync()) return { ok: false, reason: 'denied' };
    const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 500 });
    here = (last ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords;
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  const [names, apple, osm] = await Promise.all([
    placeNames(here),
    applePlaces?.nearbyGyms(here.latitude, here.longitude, GYM_METERS).catch(() => null) ?? null,
    askOsm(here).then((elements) => osmPlaces(elements, here), () => null),
  ]);
  if (names.length === 0 && !apple && !osm) return { ok: false, reason: 'network' };
  // Todo lo de alrededor comparte provincia y país con el punto actual.
  const around = names.at(-1)?.split(', ').slice(1) ?? [];
  const towns = closest(osm?.filter((place) => place.town) ?? [], 8).map(({ name }) => joined([name, ...around]));
  const gyms = apple?.length ? apple.map(applePlace(here)) : osm?.filter((place) => !place.town) ?? [];
  return { ok: true, places: { here, gyms: closest(gyms, 40), towns: [...new Set([...names, ...towns])] } };
}

/** Busca por nombre en Apple Maps. null = acá no se puede. */
export async function searchPlaces(text: string, here: Point): Promise<Place[] | null> {
  if (!applePlaces) return null;
  const found = await applePlaces.search(text, here.latitude, here.longitude).catch(() => []);
  return found.map(applePlace(here)).slice(0, 15);
}
