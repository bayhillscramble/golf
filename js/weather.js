import * as G from './golf.js';
import { weatherAt } from './cloud/open-meteo.js';
import { repost } from './clubhouse.js';
import { $, dialog } from './dom.js';
import { forecast } from './expected.js';
import { formatClock, formatTemp, formatWind, weatherText } from './format.js';
import { CHEVRON, segmented } from './markup.js';
import { refresh } from './screen.js';
import { markPressed, openSheet, sheetHeader } from './sheets.js';
import { courses, findRound, saveDoc, state } from './state.js';
import { parText, plannedCourse } from './tees.js';
import { explain } from './validate.js';

export const weatherControls = (
  p,
  w,
) => `<div><span class="lab"><label for="${p}wind">Wind</label><output id="${p}windo">${formatWind(w.wind)}</output></span><input type="range" id="${p}wind" data-wx="${p}" min="0" max="35" value="${w.wind}"></div>
  <div><span class="lab"><label for="${p}temp">Temperature</label><output id="${p}tempo">${formatTemp(w.temp)}</output></span><input type="range" id="${p}temp" data-wx="${p}" min="30" max="105" value="${w.temp}"></div>
  <div><span class="lab">Rain</span>${segmented(
    p + 'rain',
    [
      ['none', 'Dry'],
      ['light', 'Light rain'],
      ['heavy', 'Heavy rain'],
    ],
    w.rain,
    'Rain',
  )}</div>`;

// The weather at the chosen course, kept for 45 minutes so flipping between courses doesn't look it up again
export const weatherKey = (c) => c.loc || c.name;

export const savedWeather = () => {
  try {
    return JSON.parse(localStorage.getItem('golf.wx') || '{}');
  } catch {
    return {};
  }
};

export const freshWeather = (c, min) => {
  const x = savedWeather()[weatherKey(c)];
  return x && Date.now() - x.t < min * 6e4 ? x : null;
};

export function applyWeather(c) {
  // called before each home draw and after a course change
  const k = weatherKey(c);
  if (!c.id || state.fc.mine === k) return;
  const x = freshWeather(c, 45);
  if (x)
    Object.assign(state.fc, {
      temp: G.clamp(x.w.temp, 30, 105),
      wind: G.clamp(x.w.wind, 0, 35),
      rain: x.w.rain,
      key: k,
      src: x,
      mine: null,
    });
  else if (state.fc.key !== k || state.fc.src)
    Object.assign(state.fc, { temp: 70, wind: 6, rain: 'none', key: k, src: null, mine: null });
}

export async function fetchWeather(c, force) {
  const k = weatherKey(c);
  state.wxT ||= {};
  state.wxGet ||= {};
  if (
    !c.id ||
    state.wxGet[k] ||
    (!force && (freshWeather(c, 45) || state.fc.mine === k || Date.now() - (state.wxT[k] || 0) < 6e5))
  )
    return;
  state.wxT[k] = Date.now();
  state.wxGet[k] = true;
  forecast();
  updateWeatherSheet();
  let w = null;
  let bad = '';
  try {
    w = await weatherAt(c);
  } catch (e) {
    bad = explain(e);
  }
  delete state.wxGet[k];
  if (w) {
    try {
      localStorage.setItem('golf.wx', JSON.stringify({ ...savedWeather(), [k]: { t: Date.now(), w } }));
    } catch {
      // no room on the phone; it is asked for again next time
    }
    if (state.fc.mine === k && force) state.fc.mine = null;
  }
  applyWeather(plannedCourse());
  forecast();
  updateWeatherSheet(w ? '' : bad || 'That didn’t go through. Try again.');
}

export const weatherLine = (c) =>
  state.wxGet?.[weatherKey(c)] ? '<i class="spin"></i>Getting the weather' : `${weatherText(state.fc)}${CHEVRON}`;

export function updateWeatherSheet(msg) {
  // the open weather sheet
  const n = $('#wxnote');
  const c = plannedCourse();
  if (!n) return;
  const busy = state.wxGet?.[weatherKey(c)];
  const x = state.fc.src;
  n.textContent = busy
    ? 'Checking'
    : msg || (state.fc.mine ? 'Set by you' : !x ? 'Not checked yet' : `Live, checked at ${formatClock(x.t)}`);
  $('#wxnow').textContent = busy ? 'Checking live weather' : 'Check live weather';
  $('#wxnow').disabled = !!busy;
  for (const [k, f] of [
    ['wind', formatWind],
    ['temp', formatTemp],
  ]) {
    $('#fc' + k).value = state.fc[k];
    $('#fc' + k + 'o').textContent = f(state.fc[k]);
  }
  markPressed('fcrain', state.fc.rain);
}

export function weatherSheet() {
  openSheet(
    `${sheetHeader('<span></span>', 'Weather', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet"><div class="wexp"><b id="wexp"></b><span>Expected score${parText(plannedCourse(), state.fc.nine)}</span></div><div class="wx">${weatherControls('fc', state.fc)}</div><button class="btn go wide" id="wxnow" data-act="wxnow">Check live weather</button><p class="foot2 mid" id="wxnote"></p></div>`,
  );
  dialog.classList.add('short');
  forecast();
  updateWeatherSheet();
}

export async function checkWeather(id, kind) {
  // kind: 'start', 'after' (the hours played) or 'day' (a round added later)
  if (state.wxBusy[id]) {
    if (kind === 'after') state.wxBusy[id] = 'after';
    return;
  } // a finish during the first check is picked up below
  const r = findRound(id);
  if (!r) return;
  state.wxBusy[id] = kind;
  state.wxTried[id] = true;
  refresh();
  const course = courses().find((c) => c.id === r.courseId) || { loc: r.loc };
  const at = (h) => new Date(r.date + 'T' + h).getTime();
  const hours = { start: [], after: [r.start, r.last], day: [at('09:00'), at('15:00')] }[kind];
  const w = await weatherAt(course, ...hours).catch(() => null);
  const again = state.wxBusy[id] !== kind;
  delete state.wxBusy[id];
  const now = findRound(id); // it may have changed or gone while we were looking
  if (now) {
    if (w && now.weather?.src !== 'you') {
      if (kind === 'start') now.wxStart = w;
      now.weather = { ...w, src: kind === 'start' ? 'start' : 'after' };
    }
    if (kind !== 'start') delete now.wxDue;
    if (w || kind !== 'start') saveDoc('rounds', now);
  }
  if (again) return checkWeather(id, 'after');
  if (kind !== 'start') repost(id);
  refresh();
}
