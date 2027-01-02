import * as G from './golf.js';
import { cheer } from './birdie.js';
import { deleteAccount, signOut, textCode } from './cloud/account.js';
import { save, uid } from './cloud/client.js';
import { club } from './cloud/clubhouse.js';
import { Live } from './cloud/live.js';
import {
  cheerBtn,
  clubKeep,
  clubPull,
  clubShow,
  clubhouse,
  dropPost,
  dueKey,
  postBtn,
  postOf,
  postOpen,
  postSheet,
} from './clubhouse.js';
import { $, dialog, main } from './dom.js';
import { esc } from './draw.js';
import { forecast } from './expected.js';
import { formatTemp, formatWind } from './format.js';
import { Photos } from './hole-photos.js';
import { saveWelcome } from './home.js';
import { HOW, heatCard } from './insights.js';
import { inviteUrl, join, lobby, lobbyTee, scoreFor, setLobby } from './live-rounds.js';
import { joinSheet } from './open-rounds.js';
import { penaltiesOf, penaltyRoom, penaltySheet } from './penalties.js';
import { addPhotos, sharePhoto, viewer } from './photo-views.js';
import { pictureSheet, setPicture, usePhotoAsPicture } from './pictures.js';
import { finish, setHole } from './play.js';
import { editQuick, ghinSheet } from './round-detail.js';
import { csv, roundRows } from './rounds.js';
import { cardSheet, changeTee, playerCard, recard } from './scorecard.js';
import { goTo, render } from './screen.js';
import { saveHcp, settings } from './settings.js';
import {
  begin,
  chosen,
  newSetup,
  addPlayersSheet,
  pickPlayer,
  playerSheet,
  rulesSheet,
  savePlayer,
  setTypedPlayers,
  typedPlayers,
} from './setup.js';
import { confirmSheet, leaveSheet, markPressed, openSheet, sheetHeader } from './sheets.js';
import { activeShot } from './shots.js';
import { sendCode, submitLogin, useCode, whileWorking } from './signin.js';
import {
  absHole,
  courses,
  currentRound,
  deleteDoc,
  duel,
  everyRow,
  everyone,
  findRound,
  liveRound,
  ownBall,
  profile,
  roundHistory,
  sameName,
  saveDoc,
  setProfile,
  state,
} from './state.js';
import { Store } from './store.js';
import { plannedCourse, teeSheet } from './tees.js';
import { toast } from './toast.js';
import { explain } from './validate.js';
import {
  checkWeather,
  fetchWeather,
  updateWeatherSheet,
  weatherControls,
  weatherKey,
  weatherSheet,
} from './weather.js';

/** Saves the par a hole starts at, when nobody has changed it. */
const savePar = () => {
  const step = $('#hole .step.par');
  if (step) actions.score(step.dataset.def);
};
const started = (h) => !!(h.tee || h.app || h.putts != null || h.pen || h.dist || h.sand || h.by?.some(Boolean));

const liking = new Set(); // posts whose like is on its way; another tap waits for the answer

export const actions = {
  leave: leaveSheet,
  course1: (v) => teeSheet(v),
  how: () =>
    openSheet(
      `${sheetHeader('<button class="tbtn" data-act="settings">Back</button>', 'How it works', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet how">${HOW}</div>`,
    ),
  mytee: (v) => {
    const [id, name] = v.split('|');
    const c = courses().find((c) => c.id === id);
    const t = c?.tees?.find((t) => sameName(t.name, name));
    if (!t) return;
    saveDoc('courses', { ...c, tee: t.name, rating: t.rating ?? c.rating, slope: t.slope ?? c.slope });
    markPressed('mytee', v);
    render();
  },
  settings,
  lobby: () => lobby(),
  joins: () => joinSheet(),
  joinround: (code) => join(code),
  phones: (v) => {
    state.setup.phones = v;
    setProfile({ phones: v });
    render();
  },
  resend: async () => {
    if (await whileWorking('Sending', () => textCode(state.texted))) toast('New code sent');
  },
  renumber: () => {
    state.texted = null;
    render();
    $('#at').focus();
  },
  door: (v) => {
    if ($('#ae')) state.typedE = $('#ae').value;
    state.door = v || null;
    render();
    scrollTo(0, 0);
  },
  share: async () => {
    const url = inviteUrl();
    if (navigator.share)
      try {
        return await navigator.share({
          title: 'Bay Hill Scramble',
          text: `Join my round at ${state.game.setup.course.name}`,
          url,
        });
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    } catch {
      $('#lerr').textContent = url;
    }
  },
  lside: (v) => {
    const p = state.game.players.find((p) => p.user_id === v);
    const was = p.side;
    p.side = was ? 0 : 1;
    lobby();
    Live.side(state.game.id, v, p.side).catch((e) => {
      p.side = was;
      if ($('#lobby')) {
        lobby();
        $('#lerr').textContent = explain(e);
      }
    });
  },
  lfirst: (v) => {
    state.firstId = v;
    lobby();
  },
  lvlobby: () => {
    const id = state.lobby;
    const stop = async () => {
      try {
        await Live.leave(id);
        setLobby(null);
        if (dialog.open) dialog.close();
        render();
      } catch (e) {
        if ($('#lerr')) $('#lerr').textContent = explain(e);
        else toast(explain(e));
      }
    };
    state.game && state.game.host === uid && state.game.players.length > 1
      ? confirmSheet('Call off this round?', 'Everyone who joined will be taken out.', [['Call it off', stop]])
      : stop();
  },
  livego: async (v, el) => {
    const d = state.game;
    if (d.setup.vs === true) {
      const n = d.players.filter((p) => p.side).length;
      if (n < 2 || d.players.length - n < 2) {
        $('#lerr').textContent = 'Each team needs two players.';
        return;
      }
    }
    el.disabled = true;
    el.textContent = 'Starting';
    try {
      await Live.start(
        d.id,
        d.setup.game === 'alt' ? (d.players.some((p) => p.user_id === state.firstId) ? state.firstId : d.host) : null,
      );
    } catch (e) {
      state.lobbyHtml = '';
      if ($('#lobby')) {
        lobby();
        $('#lerr').textContent = explain(e);
      }
    }
  },
  signout: () =>
    Store.sync === 'saved'
      ? signOut()
      : confirmSheet(
          'Some scores haven’t been sent yet',
          'They stay on this phone and are sent the next time you log in here.',
          [['Log out', () => signOut()]],
        ),
  delme: () =>
    confirmSheet('Delete your account?', 'Your rounds, stats and courses will be deleted for good.', [
      ['Delete account', () => deleteAccount().catch((e) => toast(explain(e)))],
    ]),
  close: () => dialog.close(),
  finish: () => finish(),
  past: () => {
    state.editing = null;
    state.setup = { ...newSetup('totals'), past: true };
    state.forceSetup = true;
    goTo('play');
  },
  start: (v) => {
    state.setup = { ...newSetup(), game: v };
    goTo('play');
  },
  startfc: () => {
    state.setup = liveRound()
      ? null
      : { ...newSetup(), nine: state.fc.nine || 'all', cid: courses().length ? plannedCourse().id : 'new' };
    goTo('play');
  },
  fcrain: (v) => {
    state.fc.rain = v;
    state.fc.mine = weatherKey(plannedCourse());
    markPressed('fcrain', v);
    forecast();
    updateWeatherSheet();
  },
  wrrain: (v) => {
    state.wr.rain = v;
    markPressed('wrrain', v);
  },
  mode: (v) => {
    state.setup.mode = v;
    render();
  },
  nine: (v) => {
    state.setup.nine = v;
    render();
  },
  fcnine: (v) => {
    state.fc.nine = v;
    if (state.setup) state.setup.nine = v;
    render();
  },
  tab: (v) => {
    state.tab = v;
    render();
  },
  clubauto: (v, el) => {
    const on = profile().club === false;
    setProfile({ club: on });
    el.setAttribute('aria-checked', on);
    if (!on) save(dueKey(), null);
  },
  pics: (v) => {
    state.picBack = v === 's';
    pictureSheet();
  },
  animal: (v) => setPicture('a:' + v),
  ghin: (v) => ghinSheet(v),
  seepost: (v) => postOpen(v),
  post: (v) => postSheet(v),
  postgo: async (v, el) => {
    const x = everyRow(roundHistory()).find((x) => x.r.id === v);
    el.disabled = true;
    el.textContent = 'Posting';
    try {
      await club.post(postOf(x));
      clubhouse.mine.push(v);
      dialog.close();
      toast('Posted to the Clubhouse');
      clubPull(true);
      const b = $('#postb');
      if (b) b.outerHTML = postBtn(v);
    } catch (e) {
      if (el.isConnected) {
        el.disabled = false;
        el.textContent = 'Post';
        $('#posterr').textContent =
          e.code === 'too_many'
            ? 'That’s ten posts today. Try again tomorrow.'
            : 'Can’t connect. Check your signal and try again.';
      }
    }
  },
  unpost: async (v, el) => {
    el.disabled = true;
    try {
      await club.unpost(v);
      clubhouse.mine = clubhouse.mine.filter((r) => r !== v);
      clubhouse.L = clubhouse.L.filter((p) => !(p.mine && p.round === v));
      clubKeep();
      if (dialog.open) dialog.close();
      clubShow();
      const b = $('#postb');
      if (b) b.outerHTML = postBtn(v);
      toast('Taken down');
    } catch (e) {
      el.disabled = false;
      toast(explain(e));
    }
  },
  cheer: async (v) => {
    const p = clubhouse.L.find((p) => p.id === v);
    if (!p || p.mine || liking.has(v)) return;
    const set = (on) => {
      p.cheered = on;
      p.cheers += on ? 1 : -1;
      clubShow();
      const b = $('#dlg .cheer');
      if (b) b.outerHTML = cheerBtn(p);
    };
    const on = !p.cheered;
    set(on);
    liking.add(v);
    try {
      await club.cheer(v, on);
      clubKeep();
    } catch (e) {
      set(!on);
      toast(explain(e));
    } finally {
      liking.delete(v);
    }
  },
  report: (v) =>
    confirmSheet('Report this post?', 'We’ll hide this golfer’s rounds from you.', [
      [
        'Report and hide',
        async () => {
          try {
            await club.report(v);
            toast('Reported and hidden');
            clubPull(true);
          } catch (e) {
            toast(explain(e));
          }
        },
      ],
    ]),
  clubmore: async (v, el) => {
    el.disabled = true;
    try {
      const M = await club.feed(clubhouse.L.at(-1).created_at);
      clubhouse.L.push(...M.filter((m) => !clubhouse.L.some((p) => p.id === m.id)));
      clubhouse.more = M.length === 30;
      clubShow();
    } catch (e) {
      el.disabled = false;
      toast(explain(e));
    }
  },
  golfer: (v) => {
    state.golfer = v || null;
    Object.assign(state, { insR: null, insC: null, heat: null });
    render();
  },
  insby: (v) => {
    state.insBy = v;
    state.heat = null;
    render();
    scrollTo(0, 0);
  },
  insr: (v) => {
    if (v) {
      state.insR = v;
      render();
    }
  },
  insc: (v) => {
    if (!v) return;
    Object.assign(state, { insC: v, heat: null });
    render();
  },
  insof: (v) => {
    state.golfer = null;
    state.insBy = 'round';
    state.insR = v;
    goTo('insights');
  },
  heat: (v) => {
    state.heat = +v;
    $('#heat').outerHTML = heatCard();
    $(`[data-k=heat${+v}]`)?.focus({ preventScroll: true });
  },
  units: (v) => {
    setProfile({ units: v });
    markPressed('units', v);
    render();
  },
  nextplayer: (v) => {
    savePar();
    actions.who(v);
  },
  nexthole: (v) => {
    savePar();
    actions.hole(v);
  },
  lasthole: () => {
    savePar();
    finish();
  },
  hole: (v) => {
    if (dialog.open) dialog.close();
    const r = currentRound();
    const from = state.hole;
    if (+v === from + 1 && started(r.holes[from])) savePar(); // the arrow only looks ahead, unless this hole has been filled in
    state.hole = +v;
    state.who = state.shot = null;
    render(true);
    if (state.hole === from + 1) cheer(r, from);
  },
  score: (v) => {
    const r = currentRound();
    const n = v === '' ? null : v === 'x' ? 'x' : Math.min(20, +v);
    if (duel(r) && state.who === 'foe')
      return setHole((h) => {
        h.foe = n;
        if (r.live) Live.send(r.live, absHole(r, state.hole), { score: n }, r.foes[0].id);
      });
    const id = ownBall(r) ? (state.who = $('.whos [aria-pressed=true]').dataset.v) : 'me';
    setHole((h) => {
      if (id === 'me') h.score = n;
      else {
        h.o = { ...h.o, [id]: n === 'x' && h.o?.[id] === 'x' ? null : n };
        if (r.live) scoreFor(r, h, id, n);
      }
    });
  },
  who: (v) => {
    state.who = v;
    render();
  },
  shot: (v) => {
    state.shot = +v;
    render();
  },
  by: (v) => {
    const h = currentRound().holes[state.hole];
    const k = activeShot(h);
    if (k < 0) return toast('Tap a shot on the hole first');
    state.shot = null;
    setHole((h) => {
      const b = Array.from({ length: Math.max(k + 1, h.by?.length || 0) }, (_, j) => h.by?.[j] || null);
      b[k] = b[k] === v ? null : v;
      h.by = b;
      if (k === G.strokeKinds(h).length - 1) h.gimme = null;
    });
  },
  gimme: () => {
    state.shot = null;
    setHole((h) => {
      const k = G.strokeKinds(h).length - 1;
      h.gimme = G.isGimme(h) ? null : true;
      if (h.gimme && h.by?.[k]) h.by = h.by.map((x, j) => (j === k ? null : x));
    });
  },
  game: (v) => {
    state.setup.game = v;
    render();
  },
  group: (v) => {
    state.setup.group = !!v;
    render();
  },
  vs: (v) => {
    state.setup.vs = !!v;
    if (v) {
      const L = chosen({ ...state.setup, game: 'scramble' });
      if (L.length > 1 && !L.some((m) => state.setup.picks[m.id]))
        L.slice(1).forEach((m) => {
          state.setup.picks[m.id] = 1;
        });
    }
    render();
  },
  pcard: (v) => playerCard(...v.split('|')),
  lead: (v) => {
    state.lead = v;
    if (dialog.open && $('#card')) recard();
    render();
  },
  rules: (v) => rulesSheet(v),
  first: (v) => {
    state.setup.first = v;
    render();
  },
  side: (v) => {
    state.setup.picks[v] = state.setup.picks[v] ? 0 : 1;
    render();
  },
  net: () => {
    state.setup.net = !state.setup.net;
    render();
  },
  newmate: () => addPlayersSheet(),
  pickmate: (v) => pickPlayer(v),
  editin: (v) => {
    state.cardY = dialog.scrollTop;
    state.back = 'card';
    playerSheet(everyone(currentRound()).find((p) => p.id === v));
  },
  editmate: (v) => {
    playerSheet(typedPlayers().find((m) => m.id === v));
  },
  delmate: (v) => {
    setTypedPlayers(typedPlayers().filter((m) => m.id !== v));
    if (state.setup) delete state.setup.picks[v];
    leaveSheet();
    render();
  },
  putts: (v) => setHole((h) => (h.putts = v === '' ? null : +v)),
  tee: (v) => {
    state.fly = 'tee';
    if (!profile().tapped) setProfile({ tapped: true });
    setHole((h) => (h.tee = h.tee === v ? null : v));
    state.fly = null;
  },
  app: (v) => {
    const g = G.isGir(currentRound().holes[state.hole]);
    if (g && v !== 'hit') return toast('Your score and putts say you hit this green');
    if (g === false && v === 'hit') return toast('Your score and putts say this green was missed in regulation');
    if (g) return;
    state.fly = 'app';
    if (!profile().tapped) setProfile({ tapped: true });
    setHole((h) => (h.app = h.app === v ? null : v));
    state.fly = null;
  },
  edit: (v) => {
    const r = findRound(v);
    if (r.quick) return editQuick(r);
    state.editing = v;
    state.hole = 0;
    goTo('play');
  },
  remove: (v) => {
    const r = findRound(v);
    dropPost(v);
    deleteDoc('rounds', v);
    if (r.from) setProfile({ dropped: [...(profile().dropped || []), v].slice(-50) });
    if (!r.live)
      setTimeout(() => {
        if (!findRound(v)) Photos.of(r).forEach((p) => Photos.drop(p.id));
      }, 15000);
    goTo('rounds');
    toast('Round deleted', () => {
      saveDoc('rounds', r);
      render();
    });
  },
  discard: () =>
    confirmSheet(
      'Discard this round?',
      currentRound().live
        ? 'It will be removed from your phone. The other players keep theirs.'
        : 'The holes you have scored so far will be deleted.',
      [
        [
          'Discard round',
          () => {
            const r = currentRound();
            deleteDoc('rounds', r.id);
            if (!r.live)
              setTimeout(() => {
                if (!findRound(r.id)) Photos.of(r).forEach((p) => Photos.drop(p.id));
              }, 15000);
            state.editing = null;
            goTo('home');
            toast('Round discarded', () => {
              saveDoc('rounds', r);
              render();
            });
          },
        ],
      ],
    ),
  wx: (v) => {
    state.wxId = v;
    state.wr = { temp: 70, wind: 0, rain: 'none', ...findRound(v).weather };
    openSheet(
      `${sheetHeader('<button class="tbtn" data-act="close">Cancel</button>', 'Weather', '<button class="tbtn strong" data-act="wxsave">Save</button>')}<div class="sheet wx">${weatherControls('wr', state.wr)}<button class="btn full" data-act="wxagain" data-v="${esc(v)}">Look it up again</button></div>`,
    );
    dialog.classList.add('short');
  },
  wxsave: () => {
    const r = findRound(state.wxId);
    const { temp, wind, rain } = state.wr;
    r.weather = { temp, wind, rain, src: 'you' };
    delete r.wxDue;
    saveDoc('rounds', r);
    dialog.close();
    render();
  },
  wxagain: (v) => {
    dialog.close();
    const r = findRound(v);
    if (r.weather?.src === 'you') {
      r.weather = r.wxStart ? { ...r.wxStart, src: 'start' } : null;
      saveDoc('rounds', r);
    }
    checkWeather(v, r.start ? 'after' : 'day');
  },
  wxnow: () => fetchWeather(plannedCourse(), true),
  wxsheet: () => weatherSheet(),
  card: () => cardSheet(),
  pens: () => penaltySheet(),
  photo: (v, el) => viewer(v, el.dataset.in),
  sharephoto: () => sharePhoto(),
  delphoto: () => {
    const { L, at } = state.view;
    const p = L[at];
    confirmSheet('Delete this photo?', 'It will be gone for everyone in the round.', [
      [
        'Delete photo',
        () => {
          Photos.drop(p.id);
          render();
          toast('Photo deleted');
        },
      ],
    ]);
  },
  penat: (v) => {
    setHole((h) => {
      h.penAt = v;
    });
    penaltySheet();
  },
  pen: (v) => {
    const [k, d] = v.split('.');
    setHole((h) => {
      if (+d > 0 && (h.pen || 0) >= penaltyRoom(h)) return;
      const P = { ...penaltiesOf(h) };
      P[k] = Math.max(0, (P[k] || 0) + +d);
      h.pens = P;
      h.pen = G.sum(Object.values(P));
    });
    penaltySheet();
    if (+d > 0) {
      document.body.classList.add('pop');
      setTimeout(() => document.body.classList.remove('pop'), 400);
    }
  },
  csv: async () => {
    try {
      await navigator.clipboard.writeText(csv());
      toast('Copied. Paste it into a spreadsheet.');
    } catch {
      toast('That didn’t go through. Try again.');
    }
  },
};

export const runAction = (el) => actions[el.dataset.act]?.(el.dataset.v, el);

export function startActions() {
  {
    let x0 = null;
    let y0;
    main.addEventListener(
      'touchstart',
      (e) => {
        x0 = e.touches.length === 1 && $('#hole') && !e.target.closest('.sh') ? e.touches[0].clientX : null;
        y0 = e.touches[0].clientY;
      },
      { passive: true },
    ); // swipe between holes
    main.addEventListener(
      'touchend',
      (e) => {
        if (x0 == null) return;
        const dx = e.changedTouches[0].clientX - x0;
        const dy = e.changedTouches[0].clientY - y0;
        if (Math.abs(dx) > 70 && Math.abs(dy) < 45) {
          const n = state.hole + (dx < 0 ? 1 : -1);
          if (n >= 0 && n < currentRound().holesN) actions.hole(n);
        }
      },
      { passive: true },
    );
  }
  document.addEventListener('click', (e) => {
    if (Date.now() - (state.dropped || 0) < 120 && e.target.closest('.sh')) return;
    const el = e.target.closest('[data-act]');
    if (el && !el.disabled) runAction(el);
    else if (e.target === dialog) dialog.close();
  });
  document.addEventListener('keydown', (e) => {
    const el = e.target.closest?.('.zone[role]');
    if (el && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      runAction(el);
    }
  });
  document.addEventListener('input', (e) => {
    const el = e.target;
    const d = el.dataset;
    if (d.wx) {
      const o = d.wx === 'fc' ? state.fc : state.wr;
      const k = el.id.slice(2);
      o[k] = +el.value;
      $('#' + el.id + 'o').textContent = k === 'wind' ? formatWind(o[k]) : formatTemp(o[k]);
      if (d.wx === 'fc') {
        state.fc.mine = weatherKey(plannedCourse());
        forecast();
        $('#wxnote').textContent = 'Set by you';
      }
    } else if (d.set) {
      const [a, b] = d.set.split('.');
      b ? (state.setup[a][b] = el.value) : (state.setup[a] = el.value);
    } else if (el.id === 'ac') {
      if (el.value.replace(/\D/g, '').length === 6) useCode();
    } else if (el.id === 'q') {
      state.q = el.value;
      $('#rlist').innerHTML = roundRows(roundHistory(), state.q.toLowerCase());
    }
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    const v = el.value;
    if (el.tagName === 'SELECT') el.blur(); // an iPhone opens the menu again if the redraw below gives it focus
    if (el.dataset.photo) return void addPhotos(el);
    if ('pic' in el.dataset) return void usePhotoAsPicture(el);
    if (el.id === 'sname') {
      setProfile({ name: v.trim() });
      render();
    }
    if (el.id === 'stee') {
      state.setup.tee = v;
      render();
    }
    if (el.dataset.ptee) {
      state.setup.tees = { ...state.setup.tees, [el.dataset.ptee]: v };
      render();
    }
    if (el.dataset.ltee) lobbyTee(el.dataset.ltee, v);
    if (el.dataset.rtee) changeTee(el.dataset.rtee, v);
    if (el.id === 'sdrives') state.setup.drives = +v;
    if (el.id === 'scourse') {
      state.setup.cid = v;
      state.setup.tee = '';
      state.setup.tees = {};
      render();
    }
    if (el.id === 'shcp') saveHcp(el);
    if (el.id === 'psand') setHole((h) => (h.sand = v || null));
    if (el.id === 'pdist') {
      setHole((h) => (h.dist = v || null));
    }
    if (el.id === 'fccourse') {
      state.fc.cid = v;
      state.fc.mine = null;
      render();
    } else if (el.id === 'insr') {
      state.insR = v;
      render();
    } else if (el.id === 'frange') {
      state.range = v;
      render();
    } else if (el.id === 'insc') {
      state.insC = v;
      state.heat = null;
      render();
    } else if (el.id === 'fwx') {
      state.fWx = v;
      render();
    } else if (el.id === 'metric') {
      state.metric = v;
      render();
    } else if (el.id === 'goal') {
      state.goals[state.golfer || 'me'] = +v;
      render();
    }
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'setup') begin();
    if (e.target.id === 'hcpf') {
      const n = $('#hh').value.trim().replace(',', '.');
      if (n === '' || !(+n >= -10 && +n <= 54)) $('#hherr').textContent = 'Enter a number up to 54.';
      else {
        $('#hh').blur();
        setProfile({ startHcp: +n });
        render(true);
      }
    }
    if (e.target.id === 'mf') savePlayer();
    if (e.target.id === 'authf') submitLogin();
    if (e.target.id === 'phonef') sendCode();
    if (e.target.id === 'codef') useCode();
    if (e.target.id === 'nmf') {
      const n = $('#nm').value.trim();
      const f = state.named;
      if (!n) $('#nmerr').textContent = 'Add your name.';
      else {
        setProfile({ name: n });
        state.named = null;
        f();
      }
    }
    if (e.target.id === 'welf') saveWelcome();
  });
}
