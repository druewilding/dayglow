// Every color on the page, worked out from the day's color with daily-color.
//
// The background is an aurora: big soft blobs of the day's color and the
// colors that go with it, drifting over a deep (or, in light mode, pale)
// background tinted with the day's hue. Cards are frosted glass over it.
//
// Glass lets the aurora show through, so text is checked against the worst
// case: the glass over the brightest blob in dark mode, or the darkest in
// light mode. That way it reads wherever a card ends up.

import { contrastColor, contrastRatio, getDailyPalette, oklch, readableOn, toOklch } from "daily-color";

const GLASS_ALPHA = { dark: 0.58, light: 0.62 };

function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function rgbToHex(rgb) {
  return "#" + rgb.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("");
}

/** a laid over b, with a showing `amount` (0–1) of itself. */
export function mix(a, b, amount) {
  const top = hexToRgb(a);
  const bottom = hexToRgb(b);
  return rgbToHex(top.map((part, index) => part * amount + bottom[index] * (1 - amount)));
}

export function rgba(hex, alpha) {
  return `rgb(${hexToRgb(hex).join(" ")} / ${alpha})`;
}

const hueOf = (hex) => toOklch(hex).h;

/** The day's palette, plus what the page needs, as plain values. */
export function buildTheme(date, mode) {
  const palette = getDailyPalette(date);
  const { c, h } = toOklch(palette.color);
  // Gray days get a bit of color, like the palette does
  const strength = Math.max(c, 0.11);
  const dark = mode === "dark";

  const background = dark ? oklch(0.17, 0.035, h) : oklch(0.965, 0.018, h);
  const auroraHues = [palette.color, palette.analogous[0], palette.triadic[0], palette.analogous[1]].map(hueOf);
  const aurora = auroraHues.map((hue) =>
    dark ? oklch(0.6, Math.min(strength, 0.17), hue) : oklch(0.84, Math.min(strength, 0.14), hue)
  );

  const glass = dark ? oklch(0.22, 0.03, h) : oklch(0.995, 0.006, h);
  const glassAlpha = GLASS_ALPHA[mode];
  const backdrops = [background, ...aurora].map((backdrop) => mix(glass, backdrop, glassAlpha));
  // The hardest backdrop to read on: the one with the least contrast against white text in dark mode, or black in light
  const extreme = dark ? "#ffffff" : "#000000";
  const hardest = backdrops.reduce((worst, backdrop) =>
    contrastRatio(backdrop, extreme) < contrastRatio(worst, extreme) ? backdrop : worst
  );

  const text = readableOn({ l: dark ? 0.97 : 0.22, c: 0.012, h }, hardest, 7);
  const muted = readableOn({ l: dark ? 0.82 : 0.42, c: 0.03, h }, hardest, 4.5);
  const faint = dark ? rgba("#ffffff", 0.14) : rgba(oklch(0.3, 0.04, h), 0.12);

  // Accents: the day's color and its friends, as strong as they can be while
  // still reading on the glass. Widgets take them in turn.
  const accentHues = [
    palette.color,
    palette.complementary,
    palette.triadic[0],
    palette.analogous[1],
    palette.triadic[1],
    palette.analogous[0],
  ].map(hueOf);
  const accents = accentHues.map((hue) =>
    readableOn({ l: dark ? 0.8 : 0.5, c: Math.max(strength, 0.13), h: hue }, hardest, 4.5)
  );

  const status = (hue) => readableOn({ l: dark ? 0.8 : 0.5, c: 0.16, h: hue }, hardest, 4.5);

  return {
    date,
    mode,
    palette,
    hue: h,
    background,
    aurora,
    glass,
    glassAlpha,
    backdrop: hardest,
    text,
    muted,
    faint,
    accent: accents[0],
    accents,
    // The day's color itself, for big fills, with text that reads on it
    fill: palette.color,
    onFill: contrastColor(palette.color),
    success: status(150),
    warning: status(75),
    danger: status(25),
  };
}

/** The theme as CSS custom properties, including klods' own tokens so its components match. */
export function themeVariables(theme) {
  const solidSurface = mix(theme.glass, theme.background, 0.92);
  return {
    "--dg-bg": theme.background,
    "--dg-aurora-1": theme.aurora[0],
    "--dg-aurora-2": theme.aurora[1],
    "--dg-aurora-3": theme.aurora[2],
    "--dg-aurora-4": theme.aurora[3],
    "--dg-glass": rgba(theme.glass, theme.glassAlpha),
    "--dg-glass-strong": rgba(theme.glass, Math.min(theme.glassAlpha + 0.25, 0.94)),
    "--dg-text": theme.text,
    "--dg-muted": theme.muted,
    "--dg-faint": theme.faint,
    "--dg-accent": theme.accent,
    ...Object.fromEntries(theme.accents.map((accent, index) => [`--dg-accent-${index + 1}`, accent])),
    "--dg-fill": theme.fill,
    "--dg-on-fill": theme.onFill,
    "--dg-success": theme.success,
    "--dg-warning": theme.warning,
    "--dg-danger": theme.danger,

    "--klods-color-bg": theme.background,
    "--klods-color-fg": theme.text,
    "--klods-color-muted": theme.muted,
    "--klods-color-surface": solidSurface,
    "--klods-color-surface-2": mix(theme.mode === "dark" ? "#ffffff" : "#000000", solidSurface, 0.06),
    "--klods-color-border": theme.faint,
    "--klods-color-accent": theme.accent,
    "--klods-color-accent-fg": contrastColor(theme.accent),
    "--klods-color-success": theme.success,
    "--klods-color-success-fg": contrastColor(theme.success),
    "--klods-color-warning": theme.warning,
    "--klods-color-warning-fg": contrastColor(theme.warning),
    "--klods-color-danger": theme.danger,
    "--klods-color-danger-fg": contrastColor(theme.danger),
    "--klods-color-info": theme.accents[2],
    "--klods-color-info-fg": contrastColor(theme.accents[2]),
  };
}

/** "dark" or "light": the one asked for, or the system's when it's "auto". */
export function resolveMode(setting, prefersDark) {
  if (setting === "dark" || setting === "light") return setting;
  return prefersDark ? "dark" : "light";
}

/** A favicon: a little glowing dot in the day's colors. */
export function faviconSvg(theme) {
  const [a, b] = [theme.palette.color, theme.palette.analogous[1]];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><radialGradient id="g" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></radialGradient></defs><circle cx="32" cy="32" r="28" fill="url(#g)"/></svg>`;
}
