import {
  DEFAULT_RADIUS_KM,
  MAX_RESULTS_PER_SEARCH,
  parseAddress,
  scoreProspect,
  SECTORS,
} from "./prospects-shared";
import { METROPOLITAN_DEPARTMENTS, postalCodeInDepartment } from "./prospect-geography";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_maps";

// Google Places API (New) never returns more than 20 places per page, so a
// search of MAX_RESULTS_PER_SEARCH results is read page by page with a token.
const API_PAGE_SIZE = 20;
const MAX_PAGES = Math.ceil(MAX_RESULTS_PER_SEARCH / API_PAGE_SIZE);

// Le Pré-Saint-Gervais — home base, used when a town cannot be located.
const HOME = { latitude: 48.8869, longitude: 2.4064 };

export interface FoundProspect {
  external_id: string;
  company_name: string;
  sector: string;
  address: string | null;
  city: string | null;
  postal_code: string | null;
  website: string | null;
  phone: string | null;
  rating: number | null;
  reviews_count: number | null;
  latitude: number | null;
  longitude: number | null;
  score: number;
}

interface PlaceResult {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  websiteUri?: string;
  nationalPhoneNumber?: string;
  rating?: number;
  userRatingCount?: number;
  location?: { latitude?: number; longitude?: number };
}

function mapsKeys() {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const mapsKey = process.env["GOOGLE_MAPS_API_KEY"];
  if (!lovableKey || !mapsKey) {
    throw new Error(
      "La recherche de prospects n'est pas configurée (connexion Google Maps manquante).",
    );
  }
  return { lovableKey, mapsKey };
}

interface Point {
  latitude: number;
  longitude: number;
}

/** Great-circle distance in kilometres. */
function distanceKm(a: Point, b: Point): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}


/** Locates the centre of a town so the search radius can be applied around it. */
export async function geocodeArea(
  area: string,
): Promise<{ latitude: number; longitude: number }> {
  const { lovableKey, mapsKey } = mapsKeys();
  const url = new URL(`${GATEWAY_URL}/maps/api/geocode/json`);
  url.searchParams.set("address", `${area}, France`);
  url.searchParams.set("language", "fr");
  url.searchParams.set("region", "fr");

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": mapsKey,
      },
    });
    if (!response.ok) {
      const detail = await response.text();
      console.error(`Geocoding failed [${response.status}]: ${detail}`);
      throw new Error(`Impossible de localiser « ${area} » (${response.status}).`);
    }
    const payload = (await response.json()) as {
      results?: Array<{ geometry?: { location?: { lat?: number; lng?: number } } }>;
    };
    const point = payload.results?.[0]?.geometry?.location;
    if (typeof point?.lat === "number" && typeof point?.lng === "number") {
      return { latitude: point.lat, longitude: point.lng };
    }
    throw new Error(`Impossible de localiser « ${area} ».`);
  } catch (error) {
    console.error("geocoding error", error);
    if (error instanceof Error && error.message.startsWith("Impossible de localiser")) throw error;
    throw new Error(`Impossible de localiser « ${area} ».`);
  }
}

/**
 * Keeps only the places that really belong to the searched area. A department
 * search is checked on the returned postal code; a city search is checked on
 * the distance to the town centre, because locationBias is a hint, not a limit.
 */
export function placeMatchesArea(
  place: PlaceResult,
  center: Point,
  radiusKm: number,
  departmentCode?: string,
): boolean {
  if (departmentCode) {
    return postalCodeInDepartment(parseAddress(place.formattedAddress).postalCode, departmentCode);
  }
  const lat = place.location?.latitude;
  const lng = place.location?.longitude;
  if (typeof lat !== "number" || typeof lng !== "number") return true;
  return distanceKm(center, { latitude: lat, longitude: lng }) <= radiusKm;
}

/** Reads one page of Places text-search results plus the token for the next one. */
async function searchPlacesPage(
  textQuery: string,
  center: Point,
  radiusKm: number,
  useBias: boolean,
  pageToken?: string,
): Promise<{ places: PlaceResult[]; nextPageToken: string | null }> {
  const { lovableKey, mapsKey } = mapsKeys();

  const response = await fetch(`${GATEWAY_URL}/places/v1/places:searchText`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": mapsKey,
      "Content-Type": "application/json",
      "X-Goog-FieldMask": [
        "places.id",
        "places.displayName",
        "places.formattedAddress",
        "places.websiteUri",
        "places.nationalPhoneNumber",
        "places.rating",
        "places.userRatingCount",
        "places.location",
        "nextPageToken",
      ].join(","),
    },
    body: JSON.stringify({
      textQuery,
      languageCode: "fr",
      regionCode: "FR",
      pageSize: Math.min(API_PAGE_SIZE, MAX_RESULTS_PER_SEARCH),
      ...(pageToken ? { pageToken } : {}),
      ...(useBias
        ? { locationBias: { circle: { center, radius: Math.round(radiusKm * 1000) } } }
        : {}),
    }),
  });

  if (response.status === 403) {
    const body = await response.text();
    console.error(`Google Maps denied the search [403]: ${body}`);
    throw new Error(
      "Google Maps a refusé la recherche (clé restreinte). Vérifiez les restrictions de la clé côté Google Cloud.",
    );
  }

  if (!response.ok) {
    const body = await response.text();
    console.error(`Google Maps search failed [${response.status}]: ${body}`);
    throw new Error(`La recherche a échoué (${response.status}).`);
  }

  const payload = (await response.json()) as {
    places?: PlaceResult[];
    nextPageToken?: string;
  };
  return { places: payload.places ?? [], nextPageToken: payload.nextPageToken ?? null };
}

/** Searches real local businesses through the Google Maps connector gateway. */
export async function searchLocalBusinesses(
  sector: string,
  area: string,
  radiusKm: number = DEFAULT_RADIUS_KM,
  departmentCode?: string,
): Promise<{ prospects: FoundProspect[]; center: { latitude: number; longitude: number } }> {
  const sectorEntry = SECTORS.find((s) => s.value === sector);
  const phrase = sectorEntry ? sectorEntry.query : sector;
  const department = METROPOLITAN_DEPARTMENTS.find((entry) => entry.code === departmentCode);
  if (departmentCode && !department) throw new Error("Département métropolitain inconnu.");
  const searchArea = department ? `département ${department.nom}` : area;
  const textQuery = `${phrase} ${department ? "dans le" : "à"} ${searchArea}, France`;
  const center = await geocodeArea(searchArea);

  // Google returns at most 20 places per page: keep asking for pages until the
  // wanted number of companies in the area is reached or the pages run out.
  const kept: PlaceResult[] = [];
  const seen = new Set<string>();
  let pageToken: string | undefined;

  for (let page = 0; page < MAX_PAGES; page++) {
    const { places, nextPageToken } = await searchPlacesPage(
      textQuery,
      center,
      radiusKm,
      !department,
      pageToken,
    );

    for (const place of places) {
      if (!place.id || !place.displayName?.text) continue;
      if (seen.has(place.id)) continue;
      if (!placeMatchesArea(place, center, radiusKm, department?.code)) continue;
      seen.add(place.id);
      kept.push(place);
      if (kept.length >= MAX_RESULTS_PER_SEARCH) break;
    }

    if (kept.length >= MAX_RESULTS_PER_SEARCH || !nextPageToken) break;
    pageToken = nextPageToken;
  }

  const prospects = kept.map((p) => {
    const parsed = parseAddress(p.formattedAddress);
    const entry = {
      external_id: p.id as string,
      company_name: p.displayName?.text as string,
      sector,
      address: p.formattedAddress ?? null,
      city: parsed.city,
      postal_code: parsed.postalCode,
      website: p.websiteUri ?? null,
      phone: p.nationalPhoneNumber ?? null,
      rating: typeof p.rating === "number" ? Number(p.rating.toFixed(1)) : null,
      reviews_count: p.userRatingCount ?? null,
      latitude: typeof p.location?.latitude === "number" ? p.location.latitude : null,
      longitude: typeof p.location?.longitude === "number" ? p.location.longitude : null,
    };
    return {
      ...entry,
      score: scoreProspect({
        postalCode: entry.postal_code,
        website: entry.website,
        phone: entry.phone,
        email: null,
        reviewsCount: entry.reviews_count,
        sector,
      }),
    };
  });

  return { prospects, center };
}
