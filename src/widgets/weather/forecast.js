// Weather from Open-Meteo (open-meteo.com): free, no account or key, and
// happy to be asked straight from a browser.

const CODES = {
  0: ["Clear", "clear"],
  1: ["Mainly clear", "mostly-clear"],
  2: ["Partly cloudy", "partly"],
  3: ["Cloudy", "cloudy"],
  45: ["Fog", "fog"],
  48: ["Freezing fog", "fog"],
  51: ["Light drizzle", "drizzle"],
  53: ["Drizzle", "drizzle"],
  55: ["Heavy drizzle", "drizzle"],
  56: ["Freezing drizzle", "drizzle"],
  57: ["Freezing drizzle", "drizzle"],
  61: ["Light rain", "rain"],
  63: ["Rain", "rain"],
  65: ["Heavy rain", "rain"],
  66: ["Freezing rain", "rain"],
  67: ["Freezing rain", "rain"],
  71: ["Light snow", "snow"],
  73: ["Snow", "snow"],
  75: ["Heavy snow", "snow"],
  77: ["Snow grains", "snow"],
  80: ["Showers", "rain"],
  81: ["Showers", "rain"],
  82: ["Heavy showers", "rain"],
  85: ["Snow showers", "snow"],
  86: ["Heavy snow showers", "snow"],
  95: ["Thunderstorm", "thunder"],
  96: ["Thunderstorm with hail", "thunder"],
  99: ["Thunderstorm with hail", "thunder"],
};

/** A WMO weather code in words, and which picture goes with it. */
export function weatherFor(code) {
  const [label, kind] = CODES[code] ?? ["Unknown", "cloudy"];
  return { label, kind };
}

export function forecastUrl({ latitude, longitude }, units = "celsius") {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: "temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m",
    hourly: "temperature_2m,weather_code,is_day,precipitation_probability",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset",
    timezone: "auto",
    forecast_days: "7",
    temperature_unit: units === "fahrenheit" ? "fahrenheit" : "celsius",
    wind_speed_unit: units === "fahrenheit" ? "mph" : "kmh",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

export function geocodeUrl(name) {
  const params = new URLSearchParams({ name, count: "6", format: "json" });
  return `https://geocoding-api.open-meteo.com/v1/search?${params}`;
}

/** Places that match a search, from Open-Meteo's geocoding. */
export function parsePlaces(response) {
  return (response?.results ?? []).map((place) => ({
    name: place.name,
    detail: [place.admin1, place.country].filter(Boolean).join(", "),
    latitude: place.latitude,
    longitude: place.longitude,
  }));
}

/** Open-Meteo's times are the place's own local time, like "2026-12-11T14:00". */
const hourOf = (time) => time.slice(0, 13);

/** Just what the card shows, from Open-Meteo's forecast. */
export function parseForecast(response, hours = 12) {
  const { current, hourly, daily } = response;
  const start = Math.max(
    0,
    hourly.time.findIndex((time) => hourOf(time) === hourOf(current.time))
  );
  return {
    units: {
      temperature: response.current_units?.temperature_2m ?? "°C",
      wind: response.current_units?.wind_speed_10m ?? "km/h",
    },
    current: {
      time: current.time,
      temperature: current.temperature_2m,
      feelsLike: current.apparent_temperature,
      code: current.weather_code,
      day: current.is_day === 1,
      wind: current.wind_speed_10m,
    },
    hours: hourly.time.slice(start, start + hours).map((time, index) => ({
      time,
      temperature: hourly.temperature_2m[start + index],
      code: hourly.weather_code[start + index],
      day: hourly.is_day[start + index] === 1,
      rain: hourly.precipitation_probability?.[start + index] ?? null,
    })),
    days: daily.time.map((date, index) => ({
      date,
      code: daily.weather_code[index],
      max: daily.temperature_2m_max[index],
      min: daily.temperature_2m_min[index],
      sunrise: daily.sunrise[index],
      sunset: daily.sunset[index],
    })),
  };
}

/** How long a day is from sunrise to sunset, in minutes, or null if the sun doesn't rise or set that day. */
export function daylight(day) {
  if (!day?.sunrise || !day?.sunset) return null;
  // Both are the place's local time: read them alike, as if UTC, to subtract them
  const minutes = Math.round((Date.parse(`${day.sunset}Z`) - Date.parse(`${day.sunrise}Z`)) / 60000);
  return minutes > 0 ? minutes : null;
}

/**
 * The sunrises and sunsets in the hours shown, each with the hour it comes
 * just after: { kind: "sunrise" | "sunset", time, after }. One that's
 * already happened this hour is left out.
 */
export function sunEvents(hours, days, now) {
  const events = [];
  for (const day of days) {
    for (const kind of ["sunrise", "sunset"]) {
      const time = day[kind];
      if (!time || (now && time < now)) continue;
      const after = hours.findIndex((hour) => hourOf(hour.time) === hourOf(time));
      if (after !== -1) events.push({ kind, time, after });
    }
  }
  return events.sort((a, b) => a.time.localeCompare(b.time));
}

/** Where this computer is, asked of the browser (which asks you, the first time). */
export function currentPosition(geolocation = globalThis.navigator?.geolocation) {
  return new Promise((resolve, reject) => {
    if (!geolocation) return reject(new Error("This browser can't tell where it is."));
    geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (error) =>
        reject(
          new Error(
            error.code === 1 ? "The browser wasn't allowed to say where it is." : "Couldn't find where you are."
          )
        ),
      { maximumAge: 30 * 60 * 1000, timeout: 15 * 1000 }
    );
  });
}
