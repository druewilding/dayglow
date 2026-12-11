// Reading Google Calendar's API (calendar/v3), with a read-only token from
// src/core/google.js.

import { addDays, parseDate, startOfDay } from "../../core/format.js";
import { HttpError } from "../../core/http.js";
import { NeedsConnection } from "../../core/widget.js";

const API = "https://www.googleapis.com/calendar/v3";

/** Calls the API with the token, and turns a refused token into "please reconnect". */
export async function calendarApi(path, { google, fetchJson, signal }) {
  const token = google.getToken();
  if (!token) {
    throw new NeedsConnection(
      "google",
      google.hasConnected() ? "Your Google sign-in has run out." : "Connect your Google account to see your calendar."
    );
  }
  try {
    return await fetchJson(`${API}${path}`, { signal, headers: { Authorization: `Bearer ${token}` } });
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      google.expire();
      throw new NeedsConnection("google", "Google asked to sign in again.");
    }
    throw error;
  }
}

/**
 * The calendars you can see, for the settings' list: the main one first, then
 * by name, sorted in `context.locale` (the browser's own language if none).
 */
export async function listCalendars(context) {
  const response = await calendarApi("/users/me/calendarList?minAccessRole=reader", context);
  return (response.items ?? [])
    .map((calendar) => ({
      value: calendar.id,
      label: calendar.summaryOverride || calendar.summary,
      primary: !!calendar.primary,
    }))
    .sort((a, b) => Number(b.primary) - Number(a.primary) || a.label.localeCompare(b.label, context.locale));
}

export function eventsPath(calendarId, from, to) {
  const params = new URLSearchParams({
    timeMin: from.toISOString(),
    timeMax: to.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "100",
  });
  return `/calendars/${encodeURIComponent(calendarId)}/events?${params}`;
}

/** An event, as the card needs it. All-day events start and end at local midnights, ending the day after. */
export function parseEvent(event, calendarIndex) {
  const allDay = !event.start?.dateTime;
  const start = allDay ? parseDate(event.start?.date) : new Date(event.start.dateTime);
  const end = allDay ? parseDate(event.end?.date) : new Date(event.end?.dateTime ?? event.start.dateTime);
  const video = event.conferenceData?.entryPoints?.find((entry) => entry.entryPointType === "video")?.uri;
  const self = event.attendees?.find((attendee) => attendee.self);
  return {
    id: event.id,
    title: event.summary || "(No title)",
    start,
    end,
    allDay,
    location: event.location ?? "",
    link: event.htmlLink ?? "",
    meeting: event.hangoutLink || video || "",
    declined: self?.responseStatus === "declined",
    calendarIndex,
  };
}

/** Every event from now until `days` days on, from every chosen calendar, in order. */
export async function loadEvents({ calendars, days, showDeclined, now }, context) {
  const from = startOfDay(now);
  const to = addDays(from, Math.max(1, days));
  const ids = calendars?.length ? calendars : ["primary"];
  const lists = await Promise.all(
    ids.map((id) => calendarApi(eventsPath(id, from, to), context).then((response) => response.items ?? []))
  );
  return lists
    .flatMap((items, index) =>
      items.filter((event) => event.status !== "cancelled").map((event) => parseEvent(event, index))
    )
    .filter((event) => event.start && (showDeclined || !event.declined))
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start);
}

/** The days the card shows, each with its all-day and timed events. */
export function groupByDay(events, now, days) {
  return Array.from({ length: Math.max(1, days) }, (_, index) => {
    const dayStart = addDays(startOfDay(now), index);
    const dayEnd = addDays(dayStart, 1);
    const onDay = events.filter((event) => event.start < dayEnd && event.end > dayStart);
    return {
      date: dayStart,
      allDay: onDay.filter((event) => event.allDay),
      timed: onDay.filter((event) => !event.allDay && (index > 0 || event.end > now)),
    };
  });
}
