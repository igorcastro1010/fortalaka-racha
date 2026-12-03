const day = 24 * 60 * 60 * 1000;
const localDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Fortaleza', month: 'numeric', year: 'numeric',
});

/** @param {Date} date */
function localMonthAndYear(date) {
  const parts = localDate.formatToParts(date);
  return {
    month: Number(parts.find(part => part.type === 'month')?.value),
    year: Number(parts.find(part => part.type === 'year')?.value),
  };
}

/** @param {Date} [date] */
export function isChristmasSeason(date = new Date()) {
  return localMonthAndYear(date).month === 12;
}

/** @param {Date} date */
export function nextChristmasChange(date) {
  const { month, year } = localMonthAndYear(date);
  const christmas = month === 12;
  const utcDate = Date.UTC(year, christmas ? 12 : 11, 1);
  // Find local midnight without assuming a fixed UTC offset for future years.
  let before = utcDate - day;
  let after = utcDate + day;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (isChristmasSeason(new Date(middle)) === christmas) before = middle;
    else after = middle;
  }
  return after;
}

/**
 * @param {string} file
 * @param {Date} [date]
 */
export function seasonalIconPath(file, date = new Date()) {
  return `/pwa/${isChristmasSeason(date) ? 'natal-v1-' : ''}${file}`;
}

/**
 * @param {'apple-touch-icon.png' | 'favicon.ico'} file
 * @param {Date} [date]
 */
export function seasonalIconRedirect(file, date = new Date()) {
  return new Response(null, {
    status: 307,
    headers: { Location: seasonalIconPath(file, date), 'Cache-Control': 'no-store' },
  });
}
