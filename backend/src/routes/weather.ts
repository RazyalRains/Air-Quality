import { Router } from "express";
import type { WeatherClient } from "../weatherClient.js";
import { weatherQuerySchema } from "../validation.js";

export function createWeatherRouter(deps: { weather: WeatherClient }): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const query = weatherQuerySchema.parse(req.query);
    const snapshot = await deps.weather.fetchWeather({
      lat: query.lat,
      lon: query.lon,
      locationName: query.locationName,
      clientIp: req.ip,
    });
    res.json(snapshot);
  });

  return router;
}
