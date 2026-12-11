import { describe, expect, it, vi } from "vitest";

import { HttpError } from "../../../../src/core/http.js";
import { NeedsConnection } from "../../../../src/core/widget.js";
import {
  calendarApi,
  eventsPath,
  groupByDay,
  listCalendars,
  loadEvents,
  parseEvent,
} from "../../../../src/widgets/calendar/events.js";
import calendar, { eventState } from "../../../../src/widgets/calendar/index.js";
import eventsFixture from "../../../fixtures/google-calendar-events.json";

// These tests run in Copenhagen's time (see package.json), like the fixture's events
const now = new Date("2026-12-11T14:20:00+01:00");

function fakeGoogle(token = "ya29.token") {
  return { getToken: vi.fn(() => token), hasConnected: vi.fn(() => !!token), expire: vi.fn() };
}

describe("parseEvent", () => {
  it("reads a timed event with a meeting link", () => {
    const event = parseEvent(eventsFixture.items[1], 2);
    expect(event).toMatchObject({
      title: "Design review",
      allDay: false,
      location: "Room 3",
      meeting: "https://meet.google.com/abc-defg-hij",
      declined: false,
      calendarIndex: 2,
    });
    expect(event.start).toEqual(new Date("2026-12-11T14:00:00+01:00"));
  });

  it("finds video links from other services too", () => {
    expect(parseEvent(eventsFixture.items[2], 0).meeting).toBe("https://zoom.us/j/1");
  });

  it("reads an all-day event as local midnights", () => {
    const event = parseEvent(eventsFixture.items[4], 0);
    expect(event).toMatchObject({ allDay: true, start: new Date(2026, 11, 12), end: new Date(2026, 11, 13) });
  });

  it("knows when you've declined", () => {
    expect(parseEvent(eventsFixture.items[3], 0).declined).toBe(true);
  });

  it("gives untitled events a title", () => {
    expect(parseEvent({ start: { date: "2026-12-11" }, end: { date: "2026-12-12" } }, 0).title).toBe("(No title)");
  });
});

describe("calendarApi", () => {
  it("asks to connect when there's no token", async () => {
    const google = fakeGoogle(null);
    await expect(calendarApi("/x", { google, fetchJson: vi.fn() })).rejects.toMatchObject({
      service: "google",
      message: /Connect your Google account/,
    });
  });

  it("says when the sign-in has run out", async () => {
    const google = { ...fakeGoogle(null), hasConnected: () => true };
    await expect(calendarApi("/x", { google, fetchJson: vi.fn() })).rejects.toThrow(/run out/);
  });

  it("sends the token", async () => {
    const fetchJson = vi.fn().mockResolvedValue({});
    await calendarApi("/x", { google: fakeGoogle(), fetchJson });
    expect(fetchJson).toHaveBeenCalledWith(
      "https://www.googleapis.com/calendar/v3/x",
      expect.objectContaining({ headers: { Authorization: "Bearer ya29.token" } })
    );
  });

  it("forgets a token Google refuses, and asks to connect again", async () => {
    const google = fakeGoogle();
    const fetchJson = vi.fn().mockRejectedValue(new HttpError(401, "Invalid Credentials"));
    await expect(calendarApi("/x", { google, fetchJson })).rejects.toBeInstanceOf(NeedsConnection);
    expect(google.expire).toHaveBeenCalled();
  });

  it("passes other errors on", async () => {
    const fetchJson = vi.fn().mockRejectedValue(new HttpError(500, "Backend Error"));
    await expect(calendarApi("/x", { google: fakeGoogle(), fetchJson })).rejects.toThrow("Backend Error");
  });
});

describe("loading events", () => {
  it("asks for the days shown, one by one", () => {
    const path = eventsPath("me@example.com", new Date("2026-12-11T00:00:00Z"), new Date("2026-12-14T00:00:00Z"));
    expect(path).toMatch(/^\/calendars\/me%40example\.com\/events\?/);
    expect(path).toContain("singleEvents=true");
    expect(path).toContain("timeMin=2026-12-11T00%3A00%3A00.000Z");
  });

  it("merges calendars, in order, without cancelled or declined events", async () => {
    const fetchJson = vi
      .fn()
      .mockResolvedValueOnce(eventsFixture)
      .mockResolvedValueOnce({ items: [eventsFixture.items[0]] });
    const events = await loadEvents(
      { calendars: ["primary", "work"], days: 3, showDeclined: false, now },
      { google: fakeGoogle(), fetchJson }
    );
    expect(fetchJson).toHaveBeenCalledTimes(2);
    expect(events.map((event) => event.title)).toEqual([
      "Julefrokost 🎄",
      "Stand-up",
      "Stand-up",
      "Design review",
      "Pairing on dayglow",
      "Coffee with Aimee",
    ]);
    expect(events.map((event) => event.calendarIndex)).toEqual([0, 0, 1, 0, 0, 0]);
  });

  it("can show declined events", async () => {
    const events = await loadEvents(
      { calendars: [], days: 1, showDeclined: true, now },
      { google: fakeGoogle(), fetchJson: vi.fn().mockResolvedValue(eventsFixture) }
    );
    expect(events.map((event) => event.title)).toContain("Declined thing");
  });

  it("lists calendars, the main one first, then by name in the language asked for", async () => {
    const fetchJson = vi.fn().mockResolvedValue({
      items: [
        { id: "b", summary: "Birthdays" },
        { id: "me", summary: "Drue", primary: true },
        { id: "a", summary: "Work", summaryOverride: "Ärbejde" },
      ],
    });
    const labels = async (locale) =>
      (await listCalendars({ google: fakeGoogle(), fetchJson, locale })).map((c) => c.label);
    // In English, Ä sorts like A; in Danish, like Æ, after Z
    expect(await labels("en")).toEqual(["Drue", "Ärbejde", "Birthdays"]);
    expect(await labels("da")).toEqual(["Drue", "Birthdays", "Ärbejde"]);
  });
});

describe("groupByDay", () => {
  const events = eventsFixture.items.filter((item) => !item.status).map((item) => parseEvent(item, 0));

  it("puts events on their days, leaving out today's that are over", () => {
    const days = groupByDay(events, now, 3);
    expect(days.map((day) => day.date)).toEqual([
      new Date(2026, 11, 11),
      new Date(2026, 11, 12),
      new Date(2026, 11, 13),
    ]);
    expect(days[0].timed.map((event) => event.title)).toEqual([
      "Design review",
      "Pairing on dayglow",
      "Declined thing",
    ]);
    expect(days[1].allDay.map((event) => event.title)).toEqual(["Julefrokost 🎄"]);
    expect(days[1].timed.map((event) => event.title)).toEqual(["Coffee with Aimee"]);
    expect(days[2]).toMatchObject({ allDay: [], timed: [] });
  });
});

describe("eventState", () => {
  const event = { start: new Date("2026-12-11T14:00:00+01:00"), end: new Date("2026-12-11T15:00:00+01:00") };

  it("knows what's on now, and how far through it is", () => {
    expect(eventState(event, now)).toEqual({ state: "now", progress: 1 / 3 });
  });

  it("knows what's coming up soon", () => {
    expect(eventState(event, new Date("2026-12-11T13:15:00+01:00")).state).toBe("soon");
    expect(eventState(event, new Date("2026-12-11T12:15:00+01:00")).state).toBe("later");
  });
});

describe("the calendar card", () => {
  it("shows the days, with what's on now and a way to join it", () => {
    const root = document.createElement("div");
    const data = { events: eventsFixture.items.filter((item) => !item.status).map((item) => parseEvent(item, 0)) };
    const later = new Date("2026-12-11T14:45:00+01:00");
    calendar.render(root, { settings: { days: 2 }, data, now: later, locale: "en-GB" });
    expect([...root.querySelectorAll(".cal__heading")].map((h) => h.textContent)).toEqual(["Today", "Tomorrow"]);
    const current = root.querySelector(".cal__event--now");
    expect(current.querySelector(".cal__title").textContent).toBe("Design review");
    expect(current.querySelector(".cal__join").href).toBe("https://meet.google.com/abc-defg-hij");
    expect(current.querySelector(".cal__when").textContent).toBe("Now · 15 min left");
    expect(root.querySelector(".cal__event--soon .cal__when").textContent).toBe("in 45 min");
  });

  it("says when a day is free", () => {
    const root = document.createElement("div");
    calendar.render(root, { settings: { days: 1 }, data: { events: [] }, now, locale: "en-GB" });
    expect(root.querySelector(".cal__empty").textContent).toContain("Nothing else today");
  });
});
