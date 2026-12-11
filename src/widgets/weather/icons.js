// Little weather pictures, drawn in the theme's colors: the sun in its warm
// yellow, clouds in the text color, rain in the card's accent.

const CLOUD = "M19 47h27a10 10 0 0 0 1.2-19.9 14 14 0 0 0-26.8-3.4A11.7 11.7 0 0 0 19 47z";
const RAYS = Array.from({ length: 8 }, (_, index) => {
  const angle = (index * Math.PI) / 4;
  const [x1, y1, x2, y2] = [16, 16, 22, 22].map((r, i) =>
    (32 + r * (i % 2 ? Math.sin(angle) : Math.cos(angle))).toFixed(1)
  );
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
}).join("");

const sun = (transform = "") =>
  `<g class="wx-sun" transform="${transform}"><circle cx="32" cy="32" r="11"/><g class="wx-rays">${RAYS}</g></g>`;
const moon = (transform = "") =>
  `<path class="wx-moon" transform="${transform}" d="M40 14a19 19 0 1 0 12 30A16 16 0 0 1 40 14z"/>`;
const cloud = (transform = "") => `<path class="wx-cloud" transform="${transform}" d="${CLOUD}"/>`;
const lines = (count, length, slant) =>
  Array.from({ length: count }, (_, index) => {
    const x = 22 + index * 9;
    return `<line x1="${x}" y1="51" x2="${x - slant}" y2="${51 + length}"/>`;
  }).join("");

const pictures = {
  clear: (day) => (day ? sun() : moon()),
  "mostly-clear": (day) => (day ? sun() : moon()) + cloud("translate(18 20) scale(0.55)"),
  partly: (day) =>
    (day ? sun("translate(-8 -8) scale(0.85)") : moon("translate(-6 -8) scale(0.8)")) +
    cloud("translate(4 6) scale(0.9)"),
  cloudy: () => cloud("translate(-6 -8) scale(0.7)") + cloud("translate(4 4) scale(0.9)"),
  fog: () =>
    cloud("translate(2 -6) scale(0.9)") +
    '<g class="wx-fog"><line x1="14" y1="50" x2="50" y2="50"/><line x1="20" y1="56" x2="44" y2="56"/></g>',
  drizzle: () => cloud("translate(0 -6)") + `<g class="wx-rain wx-rain--light">${lines(3, 4, 1)}</g>`,
  rain: () => cloud("translate(0 -6)") + `<g class="wx-rain">${lines(3, 9, 3)}</g>`,
  snow: () =>
    cloud("translate(0 -6)") +
    '<g class="wx-snow"><circle cx="22" cy="53" r="2.2"/><circle cx="32" cy="58" r="2.2"/><circle cx="42" cy="53" r="2.2"/></g>',
  thunder: () => cloud("translate(0 -8)") + '<path class="wx-bolt" d="M34 40l-8 12h6l-3 10 10-14h-6l3-8z"/>',
};

/** An SVG for a kind of weather (see weatherFor in codes.js), by day or night. */
export function weatherIcon(kind, day = true, label = "") {
  const draw = pictures[kind] ?? pictures.cloudy;
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="wx-icon wx-icon--${kind}" viewBox="0 0 64 64" ${a11y}>${draw(day)}</svg>`;
}

// The sun half over the horizon, with an arrow saying which way it's going
const HALF_RAYS = [-150, -120, -90, -60, -30]
  .map((degrees) => {
    const angle = (degrees * Math.PI) / 180;
    const [x1, y1, x2, y2] = [17, 17, 22, 22].map((r, i) =>
      ((i % 2 ? 44 : 32) + r * (i % 2 ? Math.sin(angle) : Math.cos(angle))).toFixed(1)
    );
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  })
  .join("");

/** An SVG of the sun rising or setting. */
export function sunIcon(kind, label = "") {
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  const arrow = kind === "sunrise" ? "M32 17V5M26 11l6-6 6 6" : "M32 5v12M26 11l6 6 6-6";
  return (
    `<svg class="wx-icon wx-icon--${kind}" viewBox="0 0 64 64" ${a11y}>` +
    `<g class="wx-sun"><path d="M19 44a13 13 0 0 1 26 0z"/><g class="wx-rays">${HALF_RAYS}</g></g>` +
    '<line class="wx-horizon" x1="8" y1="46" x2="56" y2="46"/>' +
    `<path class="wx-arrow" d="${arrow}"/></svg>`
  );
}
