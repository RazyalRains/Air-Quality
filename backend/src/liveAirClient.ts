import { isIP } from "node:net";
import { z } from "zod";
import { UpstreamError } from "./aiClient.js";

export interface LiveAirReading {
  PM10: number;
  SO2: number;
  NO2: number;
  CO: number;
  O3: number;
  hour: number;
  month: number;
  locationName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  observedAt: string;
  locationAccuracy: "gps" | "ip";
  provider: string;
}

export interface LiveAirClient {
  fetchReading(params: {
    lat?: number;
    lon?: number;
    clientIp?: string;
  }): Promise<LiveAirReading>;
}

const geoIpSchema = z.object({
  latitude: z.coerce.number().finite().min(-90).max(90),
  longitude: z.coerce.number().finite().min(-180).max(180),
  city: z.string().optional(),
  region: z.string().optional(),
  country: z.string().optional(),
});

const reverseGeoSchema = z.object({
  city: z.string().optional(),
  locality: z.string().optional(),
  principalSubdivision: z.string().optional(),
  countryName: z.string().optional(),
});

const openMeteoAirSchema = z.object({
  timezone: z.string().min(1),
  current: z.object({
    time: z.string().regex(/^\d{4}-(\d{2})-\d{2}T(\d{2}):\d{2}/),
    pm10: z.number().finite().min(0),
    carbon_monoxide: z.number().finite().min(0),
    nitrogen_dioxide: z.number().finite().min(0),
    sulphur_dioxide: z.number().finite().min(0),
    ozone: z.number().finite().min(0),
  }),
});

function isPublicIp(rawIp: string | undefined): string | null {
  if (!rawIp) return null;
  const trimmed = rawIp.trim().replace(/^::ffff:/i, "");
  const version = isIP(trimmed);
  if (version === 0) return null;

  if (version === 4) {
    const parts = trimmed.split(".").map((n) => Number.parseInt(n, 10));
    const [a, b] = parts;
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return null;
    }
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  if (lower === "::1" || lower === "::" || lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd")) {
    return null;
  }
  return trimmed;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

async function fetchJson(url: string, timeoutMs: number): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

async function resolveIpLocation(clientIp?: string): Promise<{
  latitude: number;
  longitude: number;
  locationName: string;
}> {
  const publicIp = isPublicIp(clientIp);
  const url = publicIp
    ? `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(publicIp)}.json`
    : "https://get.geojs.io/v1/ip/geo.json";

  try {
    const raw = await fetchJson(url, 5000);
    const parsed = geoIpSchema.parse(raw);
    const locationName =
      [parsed.city || parsed.region, parsed.country].filter((s) => s && s.trim()).join(", ") ||
      "Your area";
    return {
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      locationName,
    };
  } catch {
    throw new UpstreamError(502, "Could not detect your approximate location.");
  }
}

async function reverseGeocode(lat: number, lon: number): Promise<string> {
  const fallback = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      String(lat)
    )}&longitude=${encodeURIComponent(String(lon))}&localityLanguage=en`;
    const raw = await fetchJson(url, 4000);
    const parsed = reverseGeoSchema.parse(raw);
    const primary = parsed.city || parsed.locality || parsed.principalSubdivision;
    const place = [primary, parsed.countryName].filter((s) => s && s.trim()).join(", ");
    return place || fallback;
  } catch {
    return fallback;
  }
}

export interface ResolvedLocation {
  latitude: number;
  longitude: number;
  locationName: string;
  locationAccuracy: "gps" | "ip";
}

export async function resolveLocation(params: {
  lat?: number;
  lon?: number;
  locationName?: string;
  clientIp?: string;
}): Promise<ResolvedLocation> {
  const { lat, lon, locationName, clientIp } = params;
  if (lat !== undefined && lon !== undefined) {
    const trimmed = locationName?.trim();
    return {
      latitude: lat,
      longitude: lon,
      locationName: trimmed || (await reverseGeocode(lat, lon)),
      locationAccuracy: "gps",
    };
  }

  const ipLoc = await resolveIpLocation(clientIp);
  return {
    ...ipLoc,
    locationAccuracy: "ip",
  };
}

export function createLiveAirClient(): LiveAirClient {
  return {
    async fetchReading({ lat, lon, clientIp }) {
      const location = await resolveLocation({ lat, lon, clientIp });

      const url = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
      url.searchParams.set("latitude", String(location.latitude));
      url.searchParams.set("longitude", String(location.longitude));
      url.searchParams.set(
        "current",
        "pm10,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone"
      );
      url.searchParams.set("timezone", "auto");

      let rawAir: unknown;
      try {
        rawAir = await fetchJson(url.toString(), 8000);
      } catch (err) {
        const timedOut =
          err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
        throw new UpstreamError(
          timedOut ? 504 : 502,
          timedOut
            ? "Live air-quality provider timed out."
            : "Live air-quality provider is unreachable."
        );
      }

      const parsed = openMeteoAirSchema.safeParse(rawAir);
      if (!parsed.success) {
        throw new UpstreamError(502, "Live air-quality readings are unavailable for this location.");
      }

      const timeMatch = parsed.data.current.time.match(/^\d{4}-(\d{2})-\d{2}T(\d{2}):\d{2}/);
      if (!timeMatch) {
        throw new UpstreamError(502, "Live air-quality readings are unavailable for this location.");
      }

      const month = Number.parseInt(timeMatch[1], 10);
      const hour = Number.parseInt(timeMatch[2], 10);

      return {
        PM10: round1(parsed.data.current.pm10),
        SO2: round1(parsed.data.current.sulphur_dioxide),
        NO2: round1(parsed.data.current.nitrogen_dioxide),
        CO: Math.round(parsed.data.current.carbon_monoxide),
        O3: round1(parsed.data.current.ozone),
        hour,
        month,
        locationName: location.locationName,
        latitude: location.latitude,
        longitude: location.longitude,
        timezone: parsed.data.timezone,
        observedAt: parsed.data.current.time,
        locationAccuracy: location.locationAccuracy,
        provider: "Open-Meteo Air Quality",
      };
    },
  };
}
