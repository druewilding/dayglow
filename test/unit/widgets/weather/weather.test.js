import { describe, expect, it, vi } from "vitest";

import { NeedsSetup } from "../../../../src/core/widget.js";
import {
  currentPosition,
  daylight,
  forecastUrl,
  parseForecast,
  parsePlaces,
  sunEvents,
  weatherFor,
} from "../../../../src/widgets/weather/forecast.js";
import { sunIcon, weatherIcon } from "../../../../src/widgets/weather/icons.js";
import weather, { clockTime, duration } from "../../../../src/widgets/weather/index.js";
import forecastFixture from "../../../fixtures/open-meteo-forecast.json";
import geocodingFixture from "../../../fixtures/open-meteo-geocoding.json";

describe("weatherFor", () => {
  it("puts weather codes into words and pictures", () => {
    expect(weatherFor(0)).toEqual({ label: "Clear", kind: "clear" });
    expect(weatherFor(63)).toEqual({ label: "Rain", kind: "rain" });
    expect(weatherFor(95).kind).toBe("thunder");
    expect(weatherFor(1234)).toEqual({ label: "Unknown", kind: "cloudy" });
  });

  it("has a picture for every kind, by day and night", () => {
    for (const kind of ["clear", "mostly-clear", "partly", "cloudy", "fog", "drizzle", "rain", "snow", "thunder"]) {
      for (const day of [true, false]) {
        expect(weatherIcon(kind, day, "Label")).toMatch(
          /^<svg class="wx-icon wx-icon--[\w-]+" viewBox="0 0 64 64" role="img" aria-label="Label">.+<\/svg>$/
        );
      }
    }
    expect(weatherIcon("clear", true)).toContain('aria-hidden="true"');
  });
});

describe("Open-Meteo", () => {
  it("asks for the place, in the units chosen", () => {
    const url = new URL(forecastUrl({ latitude: 55.67, longitude: 12.56 }, "fahrenheit"));
    expect(url.hostname).toBe("api.open-meteo.com");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      latitude: "55.67",
      longitude: "12.56",
      temperature_unit: "fahrenheit",
      wind_speed_unit: "mph",
      timezone: "auto",
    });
  });

  it("reads the forecast, starting the hours from now", () => {
    const forecast = parseForecast(forecastFixture);
    expect(forecast.current).toEqual({
      time: "2026-12-11T14:15",
      temperature: 6.4,
      feelsLike: 3.1,
      code: 2,
      day: true,
      wind: 18.2,
    });
    expect(forecast.hours[0]).toEqual({ time: "2026-12-11T14:00", temperature: 6.4, code: 2, day: true, rain: 10 });
    expect(forecast.hours).toHaveLength(12);
    expect(forecast.days).toHaveLength(7);
    expect(forecast.days[3]).toMatchObject({ date: "2026-12-14", code: 71, max: 2, min: -2 });
    expect(forecast.units).toEqual({ temperature: "°C", wind: "km/h" });
  });

  it("reads places", () => {
    expect(parsePlaces(geocodingFixture)[0]).toEqual({
      name: "Copenhagen",
      detail: "Capital Region, Denmark",
      latitude: 55.67594,
      longitude: 12.56553,
    });
    expect(parsePlaces({})).toEqual([]);
  });
});

describe("sunrise and sunset", () => {
  const hours = ["13", "14", "15", "16"].map((hour) => ({ time: `2026-12-11T${hour}:00` }));

  it("knows how long the day is", () => {
    expect(daylight({ sunrise: "2026-12-11T08:30", sunset: "2026-12-11T15:36" })).toBe(426);
  });

  it("has no daylight when the sun doesn't rise or set", () => {
    expect(daylight({ sunrise: null, sunset: null })).toBeNull();
    expect(daylight({ sunrise: "2026-12-11T12:00", sunset: "2026-12-11T12:00" })).toBeNull();
    expect(daylight(undefined)).toBeNull();
  });

  it("finds the hour each sunrise and sunset comes after", () => {
    const days = [{ sunrise: "2026-12-11T08:30", sunset: "2026-12-11T15:30" }];
    expect(sunEvents(hours, days)).toEqual([{ kind: "sunset", time: "2026-12-11T15:30", after: 2 }]);
  });

  it("leaves out one that's already happened this hour", () => {
    const days = [{ sunrise: "2026-12-11T08:30", sunset: "2026-12-11T13:10" }];
    expect(sunEvents(hours, days, "2026-12-11T13:20")).toEqual([]);
    expect(sunEvents(hours, days, "2026-12-11T13:05")).toHaveLength(1);
  });

  it("writes times and lengths of time", () => {
    expect(clockTime("2026-12-11T08:05", "en-GB")).toBe("08:05");
    expect(duration(426)).toBe("7 h 6 min");
    expect(duration(420)).toBe("7 h");
    expect(duration(45)).toBe("45 min");
  });

  it("draws the sun going up, or down", () => {
    expect(sunIcon("sunrise", "Sunrise")).toContain('aria-label="Sunrise"');
    expect(sunIcon("sunrise")).not.toBe(sunIcon("sunset"));
  });
});

describe("currentPosition", () => {
  it("asks the browser where it is", async () => {
    const geolocation = { getCurrentPosition: (yes) => yes({ coords: { latitude: 1, longitude: 2 } }) };
    expect(await currentPosition(geolocation)).toEqual({ latitude: 1, longitude: 2 });
  });

  it("explains when the browser wasn't allowed to say", async () => {
    const geolocation = { getCurrentPosition: (_, no) => no({ code: 1 }) };
    await expect(currentPosition(geolocation)).rejects.toThrow(/wasn't allowed/);
  });
});

describe("the weather card", () => {
  it("asks for a place when it has none", async () => {
    await expect(weather.load({ settings: { location: null }, fetchJson: vi.fn() })).rejects.toBeInstanceOf(NeedsSetup);
  });

  it("loads the forecast for its place", async () => {
    const fetchJson = vi.fn().mockResolvedValue(forecastFixture);
    const data = await weather.load({
      settings: { location: { name: "Copenhagen", latitude: 55.67, longitude: 12.56 }, units: "celsius" },
      fetchJson,
    });
    expect(fetchJson.mock.calls[0][0]).toContain("latitude=55.67");
    expect(data.current.temperature).toBe(6.4);
  });

  it("shows now, the next hours and the week", () => {
    const root = document.createElement("div");
    weather.render(root, { settings: {}, data: parseForecast(forecastFixture), locale: "en-GB" });
    expect(root.querySelector(".weather__temp").textContent).toBe("6°");
    expect(root.querySelector(".weather__summary").textContent).toBe("Partly cloudy");
    expect(root.querySelectorAll(".weather__hour:not(.weather__hour--sun)")).toHaveLength(12);
    expect(root.querySelector(".weather__hour .weather__when").textContent).toBe("Now");
    expect(root.querySelectorAll(".weather__day")).toHaveLength(7);
  });

  it("shows today's sunrise, sunset and daylight", () => {
    const root = document.createElement("div");
    weather.render(root, { settings: {}, data: parseForecast(forecastFixture), locale: "en-GB" });
    expect(root.querySelector(".weather__sun").textContent).toBe("08:3015:307 h of daylight");
    expect(root.querySelector(".weather__sun [aria-label=Sunrise]")).not.toBeNull();
  });

  it("slots the sunset in among the hours, just after the hour it's in", () => {
    const root = document.createElement("div");
    weather.render(root, { settings: {}, data: parseForecast(forecastFixture), locale: "en-GB" });
    const when = [...root.querySelectorAll(".weather__hour .weather__when")].map((item) => item.textContent);
    expect(when.slice(0, 4)).toEqual(["Now", "15", "15:30", "16"]);
    expect(root.querySelector(".weather__hour--sun").textContent).toContain("Sunset");
  });

  it("is named after its place", () => {
    expect(weather.title({ location: { name: "Aarhus" } })).toBe("Aarhus");
    expect(weather.title({ location: null })).toBe("Weather");
  });
});
