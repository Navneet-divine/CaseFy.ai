import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

const WEATHER_CODE_DESCRIPTIONS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Slight snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  95: 'Thunderstorm',
};

/**
 * Registers the `get_weather` tool onto the CaseFy MCP server.
 * Uses Open-Meteo (free, no API key required) for live current weather.
 */
export function registerWeatherTool(server: McpServer) {
  server.tool(
    'get_weather',
    'Get live, real-time current weather (temperature, feels like, humidity, wind, daily high/low) for any city.',
    {
      city: z.string().min(1).describe('City name, e.g. "Delhi", "Mumbai", "London"'),
    },
    async ({ city }) => {
      try {
        // 1. Geocode city name -> latitude & longitude
        const geoRes = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city.trim())}&count=1&language=en&format=json`
        );
        if (!geoRes.ok) {
          throw new Error(`Geocoding failed with status ${geoRes.status}`);
        }

        const geoData = (await geoRes.json()) as {
          results?: Array<{
            name: string;
            country?: string;
            admin1?: string;
            latitude: number;
            longitude: number;
          }>;
        };

        const place = geoData.results?.[0];
        if (!place) {
          return {
            content: [{ type: 'text', text: `Could not find location "${city}".` }],
          };
        }

        // 2. Fetch live current weather & today's high/low
        const weatherUrl =
          `https://api.open-meteo.com/v1/forecast` +
          `?latitude=${place.latitude}&longitude=${place.longitude}` +
          `&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code` +
          `&daily=temperature_2m_max,temperature_2m_min` +
          `&timezone=auto&forecast_days=1`;

        const weatherRes = await fetch(weatherUrl);
        if (!weatherRes.ok) {
          throw new Error(`Weather API failed with status ${weatherRes.status}`);
        }

        const weatherData = (await weatherRes.json()) as {
          current?: {
            time?: string;
            temperature_2m?: number;
            relative_humidity_2m?: number;
            apparent_temperature?: number;
            wind_speed_10m?: number;
            weather_code?: number;
          };
          daily?: {
            temperature_2m_max?: number[];
            temperature_2m_min?: number[];
          };
        };

        const cur = weatherData.current;
        if (!cur) {
          throw new Error('No current weather data returned.');
        }

        const condition =
          cur.weather_code !== undefined
            ? WEATHER_CODE_DESCRIPTIONS[cur.weather_code] || `Code ${cur.weather_code}`
            : 'Unknown';

        const locationLabel = [place.name, place.admin1, place.country]
          .filter(Boolean)
          .join(', ');

        const high = weatherData.daily?.temperature_2m_max?.[0];
        const low = weatherData.daily?.temperature_2m_min?.[0];

        const summary = [
          `Live Weather for ${locationLabel} (Observed: ${cur.time || 'now'})`,
          `- Temperature: ${cur.temperature_2m}°C (Feels like: ${cur.apparent_temperature}°C)`,
          `- Condition: ${condition}`,
          `- Humidity: ${cur.relative_humidity_2m}%`,
          `- Wind: ${cur.wind_speed_10m} km/h`,
          high !== undefined && low !== undefined ? `- Today's High / Low: ${high}°C / ${low}°C` : '',
          `- Source: Open-Meteo Live Weather API`,
        ]
          .filter(Boolean)
          .join('\n');

        return {
          content: [{ type: 'text', text: summary }],
        };
      } catch (error: any) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Weather lookup failed: ${error?.message || 'Unknown error'}`,
            },
          ],
        };
      }
    }
  );
}
