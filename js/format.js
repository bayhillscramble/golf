import { profile } from './state.js';

export const formatDay = (d, o = { month: 'short', day: 'numeric' }) =>
  new Date(d + 'T12:00').toLocaleDateString(undefined, o);

export const signed = (x, d = 0) => {
  const r = +x.toFixed(d);
  return r === 0 ? (d ? (0).toFixed(d) : 'E') : (r > 0 ? '+' : '−') + Math.abs(r).toFixed(d);
};

export const percent = (x) => (x == null ? '–' : Math.round(x * 100) + '%');

export const oneDecimal = (x) => (x == null ? '–' : x.toFixed(1));

export const metric = () => profile().units === 'metric';

export const formatTemp = (t) => (metric() ? Math.round((t - 32) / 1.8) + '°C' : Math.round(t) + '°F');

export const formatWind = (w) => (metric() ? Math.round(w * 1.609) + ' km/h' : Math.round(w) + ' mph');

export const weatherText = (w) =>
  w
    ? `${formatTemp(w.temp ?? 70)}, ${(w.wind ?? 0) < 3 ? 'calm' : formatWind(w.wind) + ' wind'}${w.rain === 'light' ? ', light rain' : w.rain === 'heavy' ? ', heavy rain' : ''}`
    : '';

export const versusExpected = (x) =>
  x.vs == null
    ? ''
    : Math.abs(x.vs) < 0.5
      ? 'As expected'
      : `<span class="${x.vs < 0 ? 'up' : 'dn'}">${Math.abs(x.vs).toFixed(1)} ${x.vs < 0 ? 'better' : 'worse'}</span>`;

export const shortCourse = (n) => n.replace(/^Bay Hill (?=Ch)/, '');

export const timeAgo = (t) => {
  const m = (Date.now() - Date.parse(t)) / 6e4;
  return m < 2
    ? 'Just now'
    : m < 60
      ? `${Math.round(m)} min ago`
      : m < 1440
        ? `${Math.round(m / 60)} hr ago`
        : m < 2880
          ? 'Yesterday'
          : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export const formatClock = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export const scoreName = (s, par) =>
  s == null
    ? ''
    : s === 1
      ? 'Hole in one'
      : {
          '-3': 'Albatross',
          '-2': 'Eagle',
          '-1': 'Birdie',
          0: 'Par',
          1: 'Bogey',
          2: 'Double bogey',
          3: 'Triple bogey',
        }[s - par] || `${s - par} over`;
