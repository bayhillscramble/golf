import { uid } from './cloud/client.js';
import { clubPull, clubView } from './clubhouse.js';
import { $, dialog, main } from './dom.js';
import { expected, forecast } from './expected.js';
import { Photos } from './hole-photos.js';
import { pullGolfers } from './golfers.js';
import { greeting, home, welcome } from './home.js';
import { insights } from './insights.js';
import { afterDraw } from './live-rounds.js';
import { fillPhotos } from './photo-views.js';
import { pullPictures } from './pictures.js';
import { playView } from './play.js';
import { detail } from './round-detail.js';
import { roundsView } from './rounds.js';
import { setupView } from './setup.js';
import { signIn } from './signin.js';
import { completeRounds, currentRound, everyone, findRound, isNewHere, roundHistory, state } from './state.js';
import { Store } from './store.js';
import { plannedCourse } from './tees.js';
import { hideToast, toast } from './toast.js';
import { drawTrend, setTrendRows } from './trends.js';
import { checkWeather, fetchWeather } from './weather.js';

export const fitBars = () => {
  const st = document.documentElement.style;
  const f = $('.fit');
  const n = $('#nav').offsetHeight;
  if (n) st.setProperty('--nav', n + 'px');
  if (f) st.setProperty('--top', f.getBoundingClientRect().top + scrollY + 'px');
};

export const refresh = () => {
  if (!state.drag && !dialog.open && !main.contains(document.activeElement?.closest('input,textarea,select'))) render();
  else state.stale = true;
};

export const goTo = (h) => {
  if (location.hash === '#' + h) render(true);
  else location.hash = h;
};

export const NAV = [
  ['home', 'Home', '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'],
  ['play', 'Play', '<path d="M8 21V3l10 4-10 4M4 21h9"/>'],
  ['rounds', 'Rounds', '<path d="M5 4h14v16H5zM5 9h14M10 9v11"/>'],
  ['insights', 'Insights', '<path d="M4 20h16M7 16v-4M12 16V6M17 16V9"/>'],
];

export const view = () => {
  const h = location.hash.slice(1);
  return ['home', 'expected', 'play', 'rounds', 'insights', 'club'].includes(h) || h.startsWith('round-') ? h : 'home';
};

const pageTitle = (v) =>
  ({
    home: 'Your details',
    expected: 'Expected score',
    play: state.setup?.past ? 'Add a past round' : 'New round',
    rounds: 'Rounds',
    insights: 'Insights',
    club: 'Clubhouse',
  })[v] || 'Scorecard';

export function render(top) {
  const v = view();
  const ae = document.activeElement;
  const k = ae?.dataset?.k;
  const id = ae?.id;
  const note = ['slow', 'lost'].includes(Store.state)
    ? `<div class="note"><span>Can’t reach your saved rounds right now. Anything you enter is kept on this device and sent when the connection returns.</span></div>`
    : '';
  $('#nav').innerHTML = NAV.map(
    ([h, n, p]) =>
      `<a href="#${h}" ${v === h || (h === 'play' && v === 'expected') || (h === 'rounds' && v.startsWith('round-')) || (h === 'home' && v === 'club') ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>${n}</a>`,
  ).join('');
  const up =
    v === 'expected'
      ? ['play', 'Play']
      : v.startsWith('round-')
        ? ['rounds', 'Rounds']
        : v === 'club'
          ? ['home', 'Home']
          : null;
  $('#back').innerHTML = up
    ? `<a href="#${up[0]}"><svg viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2L2 10l8 8"/></svg>${up[1]}</a>`
    : '';
  $('#title').innerHTML = v === 'home' && uid && !isNewHere() ? greeting() : `<h1>${pageTitle(v)}</h1>`;
  document.body.classList.toggle('sub', !!up);
  document.body.classList.toggle('front', v === 'home');
  document.body.classList.toggle('new', v === 'home' && Store.state !== 'loading' && isNewHere());
  document.body.classList.remove('door');
  if (!uid) {
    document.body.classList.add('new', 'door');
    main.innerHTML = signIn();
    fitBars();
    return;
  }
  if (Store.state === 'loading') return;
  document.body.classList.toggle('playing', v === 'play' && !state.forceSetup && !!currentRound()?.holes);
  const h = roundHistory();
  setTrendRows(completeRounds(h));
  main.innerHTML =
    note +
    (v === 'home'
      ? isNewHere()
        ? welcome()
        : home()
      : v === 'expected'
        ? expected()
        : v === 'rounds'
          ? roundsView()
          : v === 'insights'
            ? insights()
            : v === 'club'
              ? clubView()
              : v === 'play'
                ? state.forceSetup
                  ? setupView()
                  : playView()
                : detail(v.slice(6)));
  forecast();
  drawTrend();
  fitBars();
  afterDraw();
  fillPhotos();
  {
    const g = v.startsWith('round-') && findRound(v.slice(6));
    if (g?.live)
      pullPictures(
        g.live,
        everyone(g)
          .slice(1)
          .map((p) => p.id),
      );
  }
  if (v === 'play') Photos.pull();
  pullGolfers();
  if (v === 'home' || v === 'club' || v.startsWith('round-')) clubPull();
  if (v.startsWith('round-')) {
    const x = findRound(v.slice(6));
    if (x?.wxDue && !state.wxBusy[x.id] && !state.wxTried[x.id]) checkWeather(x.id, 'after');
  } // the app was closed before the second check finished
  if ((v === 'expected' || $('#hexp') || $('.texp')) && roundHistory().base != null) fetchWeather(plannedCourse());
  if (top === true) {
    if (v === 'play' && !$('#toast button') && Date.now() - (toast.at || 0) > 400) hideToast();
    if (state.y != null) state.y = 0;
    scrollTo(0, 0);
    if (k === 'next' || k === 'prev' || !k) return main.focus({ preventScroll: true });
  }
  const back = k
    ? $(`[data-k="${CSS.escape(k)}"]`, main)
    : id && main.contains(document.getElementById(id))
      ? document.getElementById(id)
      : null;
  back?.focus({ preventScroll: true });
}

// A page that is only just too tall closes up its gaps and fits, so nothing scrolls by a sliver
export function closeSmallGaps() {
  if (scrollY > 0 || dialog.open) return;
  const d = document.documentElement;
  const b = document.body.classList;
  b.remove('snug');
  const over = d.scrollHeight - innerHeight;
  if (innerHeight - $('#svh').offsetHeight > 20) return;
  if (over > 0 && over <= 60) {
    b.add('snug');
    if (d.scrollHeight > innerHeight) b.remove('snug');
  }
}

// Opened from the Home Screen, an iPhone can lay a short page out as if the status bar weren't there, which leaves a gap
// under the bottom bar. A page as tall as the screen avoids it.
function fillScreen() {
  if (!navigator.standalone) return;
  const upright = innerHeight > innerWidth;
  document.documentElement.style.minHeight = upright ? `${screen.height}px` : '';
}

export function startScreen() {
  fillScreen();
  addEventListener('resize', fillScreen);
  {
    const o = new ResizeObserver(fitBars);
    o.observe($('.top'));
    o.observe($('#nav'));
    addEventListener('resize', fitBars);
  }
  new ResizeObserver(closeSmallGaps).observe(main);
  addEventListener('resize', closeSmallGaps);
  addEventListener('hashchange', () => {
    if (view() !== 'play') {
      state.forceSetup = false;
      if (state.editing && findRound(state.editing)?.status === 'done') state.editing = null;
    }
    if (dialog.open) dialog.close();
    render(true);
  });
  Store.onchange = () => {
    const a = document.activeElement;
    if (main.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) {
      state.stale = true;
      return;
    }
    render();
  };
  dialog.addEventListener('close', () => {
    if (state.stale && !main.contains(document.activeElement?.closest('input,textarea,select'))) {
      state.stale = false;
      render();
    }
  });
  document.addEventListener('focusout', () =>
    setTimeout(() => {
      if (state.stale && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && view() !== 'play') {
        state.stale = false;
        render();
      }
    }, 250),
  );
  Store.onsync = (x) => ($('#sync').textContent = x === 'stuck' ? 'Offline' : '');
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ['home', 'club'].includes(view())) clubPull();
  });
}
