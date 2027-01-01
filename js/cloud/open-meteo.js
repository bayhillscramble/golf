// Weather at a course, from Open-Meteo: right now, or averaged over the hours played.

const UNITS = 'temperature_unit=fahrenheit&wind_speed_unit=mph&timeformat=unixtime&timezone=GMT';
const FIELDS = 'temperature_2m,wind_speed_10m,precipitation';
const HOUR = 3600e3;
const ARCHIVE_AFTER = 80 * 24 * HOUR; // the forecast service only looks back about three months

async function get(url) {
  const answer = await fetch(url).catch(() => null);
  if (!answer?.ok) throw { code: 'offline' };
  return answer.json();
}

const rainOf = (mmPerHour) => (mmPerHour >= 2 ? 'heavy' : mmPerHour >= 0.2 ? 'light' : 'none');
const isoDay = (time) => new Date(time).toISOString().slice(0, 10);

/** Returns { temp (°F), wind (mph), rain }, or null when there is no reading for those hours. */
export async function weatherAt(course, from, to) {
  if (course.lat == null) throw { code: 'no_place' };
  const where = `latitude=${course.lat}&longitude=${course.lon}&${UNITS}`;

  if (!from) {
    const { current } = await get(`https://api.open-meteo.com/v1/forecast?${where}&current=${FIELDS}`);
    if (!current) return null;
    const perHour = (current.precipitation * 3600) / (current.interval || 900);
    return {
      temp: Math.round(current.temperature_2m),
      wind: Math.round(current.wind_speed_10m),
      rain: rainOf(perHour),
    };
  }

  const service =
    Date.now() - from > ARCHIVE_AFTER ? 'archive-api.open-meteo.com/v1/archive' : 'api.open-meteo.com/v1/forecast';
  const days = `start_date=${isoDay(from)}&end_date=${isoDay(to)}`;
  const { hourly } = await get(`https://${service}?${where}&hourly=${FIELDS}&${days}`);
  const first = from - HOUR / 2;
  const last = Math.max(to, from + HOUR) + HOUR / 2;
  const played = (hourly?.time || [])
    .map((time, i) => ({ time: time * 1000, i }))
    .filter(({ time, i }) => time >= first && time <= last && hourly.temperature_2m[i] != null);
  if (!played.length) return null;
  const average = (field) => played.reduce((total, { i }) => total + (hourly[field][i] || 0), 0) / played.length;
  return {
    temp: Math.round(average('temperature_2m')),
    wind: Math.round(average('wind_speed_10m')),
    rain: rainOf(average('precipitation')),
  };
}
