import { z } from "zod";
import { UpstreamError } from "./aiClient.js";
import { resolveLocation } from "./liveAirClient.js";

export interface WeatherHourPoint {
  time: string;
  label: string;
  period: "past" | "now" | "forecast";
  temperature: number;
  humidity: number;
  precipProb: number;
  precipitation: number;
  windSpeed: number;
  weatherCode: number;
  condition: string;
}

export interface WeatherSnapshot {
  locationName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  observedAt: string;
  locationAccuracy: "gps" | "ip";
  provider: string;
  current: {
    temperature: number;
    apparentTemperature: number;
    humidity: number;
    windSpeed: number;
    precipitation: number;
    weatherCode: number;
    condition: string;
  };
  summary: {
    past12hMinTemp: number;
    past12hMaxTemp: number;
    next12hMinTemp: number;
    next12hMaxTemp: number;
    next12hMaxPrecipProb: number;
    next12hAvgWind: number;
    expectation: string;
  };
  hourly: WeatherHourPoint[];
}

export interface WeatherClient {
  fetchWeather(params: {
    lat?: number;
    lon?: number;
    locationName?: string;
    clientIp?: string;
  }): Promise<WeatherSnapshot>;
}

const openMeteoWeatherSchema = z.object({
  timezone: z.string().min(1),
  current: z.object({
    time: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/),
    temperature_2m: z.number().finite(),
    relative_humidity_2m: z.number().finite(),
    apparent_temperature: z.number().finite(),
    wind_speed_10m: z.number().finite(),
    precipitation: z.number().finite(),
    weather_code: z.number().int(),
  }),
  hourly: z.object({
    time: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)).min(1),
    temperature_2m: z.array(z.number().finite()).min(1),
    relative_humidity_2m: z.array(z.number().finite()).min(1),
    precipitation_probability: z.array(z.number().finite().nullable()).min(1),
    precipitation: z.array(z.number().finite()).min(1),
    wind_speed_10m: z.array(z.number().finite()).min(1),
    weather_code: z.array(z.number().int()).min(1),
  }),
});

export function describeWeatherCode(code: number): string {
  if (code === 0) return "Clear sky";
  if (code === 1) return "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return code >= 80 ? "Rain showers" : "Rain";
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return code >= 85 ? "Snow showers" : "Snow";
  }
  if (code >= 95) return "Thunderstorm";
  return "Variable skies";
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function buildExpectation(
  currentTemp: number,
  nextPoints: WeatherHourPoint[],
  nextMin: number,
  nextMax: number,
  maxRainProb: number,
  avgWind: number
): string {
  const counts = new Map<string, number>();
  for (const pt of nextPoints) {
    counts.set(pt.condition, (counts.get(pt.condition) ?? 0) + 1);
  }
  const dominantCondition =
    Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Clear sky";

  const endTemp = nextPoints[nextPoints.length - 1]?.temperature ?? currentTemp;
  const delta = endTemp - currentTemp;
  const trendPhrase =
    delta >= 2
      ? `warming toward ${round1(nextMax)}°C`
      : delta <= -2
        ? `cooling toward ${round1(nextMin)}°C`
        : `holding steady between ${round1(nextMin)}°C and ${round1(nextMax)}°C`;

  const extras: string[] = [];
  if (maxRainProb >= 25) {
    extras.push(`up to ${Math.round(maxRainProb)}% rain chance`);
  }
  if (avgWind >= 25) {
    extras.push(`breezy winds averaging ${round1(avgWind)} km/h`);
  }

  const base = `${dominantCondition} expected over the next 12 hours, ${trendPhrase}`;
  return extras.length > 0 ? `${base} with ${extras.join(" and ")}.` : `${base}.`;
}

export function createWeatherClient(): WeatherClient {
  return {
    async fetchWeather({ lat, lon, locationName, clientIp }) {
      const location = await resolveLocation({ lat, lon, locationName, clientIp });

      const url = new URL("https://api.open-meteo.com/v1/forecast");
      url.searchParams.set("latitude", String(location.latitude));
      url.searchParams.set("longitude", String(location.longitude));
      url.searchParams.set(
        "current",
        "temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,precipitation,weather_code"
      );
      url.searchParams.set(
        "hourly",
        "temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,wind_speed_10m,weather_code"
      );
      url.searchParams.set("past_hours", "12");
      url.searchParams.set("forecast_hours", "13");
      url.searchParams.set("timezone", "auto");

      let raw: unknown;
      try {
        const res = await fetch(url.toString(), {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        raw = await res.json();
      } catch (err) {
        const timedOut =
          err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
        throw new UpstreamError(
          timedOut ? 504 : 502,
          timedOut ? "Weather provider timed out." : "Weather provider is unreachable."
        );
      }

      const parsed = openMeteoWeatherSchema.safeParse(raw);
      if (!parsed.success) {
        throw new UpstreamError(502, "Weather forecast data is unavailable for this location.");
      }

      const { current, hourly, timezone } = parsed.data;
      const len = hourly.time.length;
      if (
        hourly.temperature_2m.length !== len ||
        hourly.relative_humidity_2m.length !== len ||
        hourly.precipitation_probability.length !== len ||
        hourly.precipitation.length !== len ||
        hourly.wind_speed_10m.length !== len ||
        hourly.weather_code.length !== len
      ) {
        throw new UpstreamError(502, "Weather forecast series length mismatch.");
      }

      const currentHourIso = `${current.time.slice(0, 13)}:00`;
      const points: WeatherHourPoint[] = hourly.time.map((time, idx) => {
        const period: "past" | "now" | "forecast" =
          time < currentHourIso ? "past" : time === currentHourIso ? "now" : "forecast";
        const code = hourly.weather_code[idx];
        return {
          time,
          label: time.slice(11, 16),
          period,
          temperature: round1(hourly.temperature_2m[idx]),
          humidity: Math.round(hourly.relative_humidity_2m[idx]),
          precipProb: Math.round(hourly.precipitation_probability[idx] ?? 0),
          precipitation: round1(hourly.precipitation[idx]),
          windSpeed: round1(hourly.wind_speed_10m[idx]),
          weatherCode: code,
          condition: describeWeatherCode(code),
        };
      });

      const pastPoints = points.filter((p) => p.period === "past");
      const futurePoints = points.filter((p) => p.period === "forecast");
      const pastWindow = pastPoints.length > 0 ? pastPoints : points;
      const nextWindow =
        futurePoints.length > 0 ? futurePoints : points.filter((p) => p.period !== "past");
      const safeNextWindow = nextWindow.length > 0 ? nextWindow : points;

      const pastTemps = pastWindow.map((p) => p.temperature);
      const nextTemps = safeNextWindow.map((p) => p.temperature);
      const past12hMinTemp = round1(Math.min(...pastTemps));
      const past12hMaxTemp = round1(Math.max(...pastTemps));
      const next12hMinTemp = round1(Math.min(...nextTemps));
      const next12hMaxTemp = round1(Math.max(...nextTemps));
      const next12hMaxPrecipProb = Math.round(
        Math.max(...safeNextWindow.map((p) => p.precipProb))
      );
      const next12hAvgWind = round1(
        safeNextWindow.reduce((sum, p) => sum + p.windSpeed, 0) / safeNextWindow.length
      );

      const currentTemp = round1(current.temperature_2m);

      return {
        locationName: location.locationName,
        latitude: location.latitude,
        longitude: location.longitude,
        timezone,
        observedAt: current.time,
        locationAccuracy: location.locationAccuracy,
        provider: "Open-Meteo Forecast",
        current: {
          temperature: currentTemp,
          apparentTemperature: round1(current.apparent_temperature),
          humidity: Math.round(current.relative_humidity_2m),
          windSpeed: round1(current.wind_speed_10m),
          precipitation: round1(current.precipitation),
          weatherCode: current.weather_code,
          condition: describeWeatherCode(current.weather_code),
        },
        summary: {
          past12hMinTemp,
          past12hMaxTemp,
          next12hMinTemp,
          next12hMaxTemp,
          next12hMaxPrecipProb,
          next12hAvgWind,
          expectation: buildExpectation(
            currentTemp,
            safeNextWindow,
            next12hMinTemp,
            next12hMaxTemp,
            next12hMaxPrecipProb,
            next12hAvgWind
          ),
        },
        hourly: points,
      };
    },
  };
}
