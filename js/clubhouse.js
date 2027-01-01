import * as G from './golf.js';
import { load, save, uid } from './cloud/client.js';
import { club } from './cloud/clubhouse.js';
import { STARTERS } from './data/starters.js';
import { $, dialog } from './dom.js';
import { esc, mark } from './draw.js';
import { formatDay, signed, timeAgo, weatherText } from './format.js';
import { CHEVRON, factGrid } from './markup.js';
import { myPicture, nameNumber, pictureBadge, validPicture } from './pictures.js';
import { view } from './screen.js';
import { openSheet, sheetHeader } from './sheets.js';
import {
  GAMES,
  TEAMC,
  completeRounds,
  everyRow,
  findRound,
  hasNoOwnBall,
  oneBall,
  profile,
  roundHistory,
  setProfile,
  state,
} from './state.js';
import { Store } from './store.js';
import { toast } from './toast.js';
import { explain } from './validate.js';

export const clubhouse = (state.club = {
  L: [],
  mine: [],
  at: 0,
  got: false,
  more: false,
  ...(uid ? load('golf.club.' + uid, {}) : {}),
  busy: false,
});

export const clubKeep = () =>
  save('golf.club.' + uid, { L: clubhouse.L.slice(0, 30), mine: clubhouse.mine, got: true });

export const posted = (id) => clubhouse.mine.includes(id);

export const canPost = (x) =>
  !!(x && x.r.status === 'done' && !hasNoOwnBall(x.r) && x.t.complete && x.t.score && [9, 18].includes(x.r.holesN));

export const TAGS = {
  ace: () => 'Hole in one',
  eagle: () => 'Made an eagle',
  best: () => 'Best round yet',
  expected: (v) => `${(+v).toFixed(1)} better than expected`,
  birdies: (v) => `${Math.round(v)} birdies`,
};

export function callout(x) {
  // the one thing worth calling out, if there is one
  const { r, t } = x;
  const one = oneBall(r);
  const H = r.holes ? G.played(r) : [];
  const b = H.filter((h) => h.score < h.par).length;
  if (H.some((h) => h.score === 1)) return ['ace', null];
  if (H.some((h) => h.score - h.par <= -2)) return ['eagle', null];
  if (!one && r.holesN === 18) {
    const old = completeRounds(roundHistory()).filter(
      (y) => y.r.id !== r.id && y.r.holesN === 18 && y.r.date <= r.date,
    );
    if (old.length >= 3 && old.every((y) => y.t.score > t.score)) return ['best', t.score];
  }
  return !one && x.vs <= -4 ? ['expected', Math.min(99, -x.vs)] : b >= (one ? 6 : 3) ? ['birdies', b] : [null, null];
}

export const postOf = (x) => {
  const { r, t } = x;
  const [tag, val] = callout(x);
  const H = r.holes;
  return {
    round: r.id,
    name: (profile().name || 'Golfer').slice(0, 24),
    course: r.course.slice(0, 60),
    score: t.score,
    over: t.over,
    holes: r.holesN,
    game: oneBall(r) || r.game === 'best' ? r.game : null,
    played: r.date,
    marks: H ? H.map((h) => h.score - h.par) : null,
    tag,
    val: val == null ? null : Math.round(val * 10) / 10,
    more: {
      ...(H ? { pars: H.map((h) => h.par) } : {}),
      ...(r.nine === 'back' ? { from: 10 } : {}),
      tee: (r.tee || '').slice(0, 30),
      putts: t.putts,
      gir: t.gir == null ? null : [t.gir, t.girOf],
      fw: t.fw == null || oneBall(r) ? null : [t.fw, t.fwOf],
      pen: t.pen,
      wx: r.weather ? { temp: r.weather.temp, wind: r.weather.wind, rain: r.weather.rain } : null,
    },
  };
};

export const THUMB =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H4v-9zM7 11l4-7.500c1.600 0 2.600 1.200 2.300 2.800L12.800 10H18c1.400 0 2.300 1.200 2 2.500l-1.300 5.700c-.3 1.100-1.100 1.800-2.200 1.800H7"/></svg>';

export const tagOf = (p) => (p.tag && TAGS[p.tag] ? `<em>${TAGS[p.tag](p.val)}</em>` : '');

export const postBy = (p) => (p.mine ? 'You' : esc(p.name));

export const cheerBtn = (p) =>
  `<button class="cheer" data-act="cheer" data-v="${esc(p.id)}" data-k="cheer${esc(p.id)}" aria-pressed="${!!p.cheered}">${THUMB}Nice round${p.cheers ? `<b>${p.cheers}</b>` : ''}</button>`;

export const faceOf = (p) =>
  pictureBadge(
    p.mine ? myPicture() : validPicture(p.pic),
    p.name || 'Golfer',
    0,
    TEAMC[nameNumber(p.name || 'Golfer') % 5],
  );

/** The score on every hole, nine to a row, coloured by how it compares with par. */
function holeScores({ marks, more }) {
  const pars = more?.pars;
  if (!marks || !Array.isArray(pars) || pars.length !== marks.length) return '';
  const look = (m) => (m < 0 ? 'under' : m === 0 ? '' : m === 1 ? 'bogey' : 'worse');
  return `<span class="hs" aria-hidden="true">${marks.map((m, i) => `<i class="${look(m)}">${+pars[i] + m}</i>`).join('')}</span>`;
}

export function postCard(p) {
  // the whole card opens the round
  return `<article class="post"><button class="pb" data-act="seepost" data-v="${esc(p.id)}" data-k="post${esc(p.id)}"><span class="ph">${faceOf(p)}<span><b>${postBy(p)}</b><small>${p.eg ? 'Example' : timeAgo(p.created_at)}</small></span><span class="ps"><b>${p.score}</b><small>${p.over ? signed(p.over) : 'Even'}</small></span></span>
  <span class="pt">${tagOf(p)}<span>${p.game ? GAMES[p.game] + ', ' : ''}${esc(p.course)}${p.holes === 9 ? ', 9 holes' : ''}</span></span>
  ${holeScores(p)}</button>${p.eg || (p.mine && !p.cheers) ? '' : `<footer>${p.mine ? `<span class="cheer">${THUMB}<b>${p.cheers}</b></span>` : cheerBtn(p)}</footer>`}</article>`;
}

export function postFull(p) {
  // everything a post shares, and nothing else
  const m = p.more && typeof p.more === 'object' ? p.more : {};
  const M = p.marks;
  const P = Array.isArray(m.pars) && M && m.pars.length === M.length ? m.pars.map(Number) : null;
  const of = (a) => (Array.isArray(a) ? `${+a[0]} of ${+a[1]}` : null);
  const n = (f) => M.filter(f).length;
  const off = m.from === 10 ? 9 : 0;
  const half = (a, b, t) => {
    const H = P.slice(a, b);
    return H.length
      ? `<h3>${t}<span>${G.sum(H) + G.sum(M.slice(a, b))}</span></h3><div class="group sc9" style="--k:${H.length}"><div class="lb" aria-hidden="true"><small>Hole</small><small>Par</small><b>Score</b></div>${H.map((x, i) => `<div class="lb c" role="img" aria-label="Hole ${a + i + 1 + off}, par ${x}, scored ${x + M[a + i]}"><small>${a + i + 1 + off}</small><small>${x}</small><b>${mark(x + M[a + i], x)}</b></div>`).join('')}</div>`
      : '';
  };
  const facts = [
    ['Putts', m.putts == null ? null : +m.putts],
    ['Greens hit', of(m.gir)],
    ['Fairways hit', of(m.fw)],
    ['Penalties', m.pen == null ? null : +m.pen],
  ].filter((f) => f[1] != null);
  const wx =
    m.wx && typeof m.wx === 'object' ? weatherText({ temp: +m.wx.temp, wind: +m.wx.wind, rain: m.wx.rain }) : '';
  return `<div class="pf"><div class="num">${p.score}</div><p class="pov">${p.over ? `${Math.abs(p.over)} ${p.over < 0 ? 'under' : 'over'} par` : 'Even with par'}</p>${tagOf(p)}<h2 class="pfc">${esc(p.course)}</h2><p>${[p.game ? GAMES[p.game] : '', m.tee ? esc(m.tee) + ' tees' : '', p.played ? formatDay(p.played) : ''].filter(Boolean).join(', ')}${wx ? `<br>${esc(wx)}` : ''}</p></div>
  ${
    M
      ? `<div class="group mixrow">${[
          ['Under par', n((d) => d < 0)],
          ['Pars', n((d) => !d)],
          ['Bogeys', n((d) => d === 1)],
          ['Doubles+', n((d) => d > 1)],
        ]
          .map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`)
          .join('')}</div>`
      : ''
  }${P ? half(0, 9, off ? 'In' : 'Out') + half(9, 18, 'In') : ''}${facts.length ? `<div class="group pfx">${factGrid(facts)}</div>` : ''}`;
}

export function postOpen(id) {
  const p = [...clubhouse.L, ...EXAMPLES].find((p) => p.id === id);
  if (!p) return;
  openSheet(
    `${sheetHeader('<span></span>', p.mine ? 'Your round' : `${esc(p.name)}’s round`, '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet">${p.eg ? '<p class="foot2 mid">Example round</p>' : ''}${postFull(p)}${p.eg ? '' : p.mine ? `<button class="btn wide" data-act="unpost" data-v="${esc(p.round)}">Take it down</button>` : `<div class="pact">${cheerBtn(p)}<button class="more" data-act="report" data-v="${esc(p.id)}">Report</button></div>`}</div>`,
  );
}

// Shown, and marked as examples, only while nobody has posted
export const EXAMPLES = [
  {
    name: 'Alex',
    at: 'cbayhillcc',
    tag: 'best',
    marks: [0, 0, 1, -1, 0, 0, 1, 0, 0, 0, 1, 0, -1, 0, 0, 1, 0, 0],
    more: { tee: 'Blue', putts: 31, gir: [12, 18], fw: [9, 14], pen: 0, wx: { temp: 74, wind: 8, rain: 'none' } },
  },
  {
    name: 'Jordan',
    at: 'cseaburyoc',
    tag: 'eagle',
    marks: [1, 0, 1, 0, -2, 1, 0, 2, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0],
    more: { tee: 'White', putts: 33, gir: [7, 18], fw: [8, 14], pen: 2, wx: { temp: 66, wind: 15, rain: 'none' } },
  },
  {
    name: 'Riley',
    at: 'cseaburydu',
    game: 'scramble',
    tag: 'birdies',
    val: 7,
    marks: [-1, 0, 0, -1, 0, -1, 0, 0, -1, 0, 1, -1, 0, 0, -1, 0, -1, 0],
    more: { tee: 'Blue', putts: 28, gir: [16, 18], pen: 0, wx: { temp: 71, wind: 6, rain: 'none' } },
  },
].map((p, i) => {
  const c = STARTERS.find((c) => c.id === p.at);
  const over = G.sum(p.marks);
  return {
    ...p,
    id: 'eg' + i,
    eg: true,
    holes: 18,
    course: c.name,
    score: G.sum(c.pars) + over,
    over,
    more: { ...p.more, pars: c.pars },
  };
});

export function clubPicks() {
  // highlights first; recent rounds fill in when there are only a few
  const hot = clubhouse.L.filter((p) => p.tag || p.cheers >= 3).slice(0, 8);
  const rest = clubhouse.L.filter((p) => !hot.includes(p)).slice(0, Math.max(0, 4 - hot.length));
  return [...hot, ...rest];
}

export function clubStrip() {
  const real = clubPicks();
  const L = real.length ? real : clubhouse.got ? EXAMPLES : [];
  return `<div id="club"><div class="hd"><h2>Clubhouse</h2><a class="all" href="#club" aria-label="See all of the Clubhouse">See all${CHEVRON}</a></div>${L.length ? `<div class="posts ${L.length === 1 ? 'one' : ''}">${L.map((p) => postCard(p)).join('')}</div>` : ''}</div>`;
}

export function clubView() {
  const L = clubhouse.L;
  return `<section class="band" id="clubv">${L.length ? `<div class="feed">${L.map((p) => postCard(p)).join('')}</div>${clubhouse.more ? '<button class="btn wide mt-14" data-act="clubmore">Show more</button>' : ''}` : clubhouse.got ? `<div class="feed">${EXAMPLES.map((p) => postCard(p)).join('')}</div>` : `<div class="none"><p>${clubhouse.bad ? 'Can’t connect. Check your signal and try again.' : 'Opening the Clubhouse'}</p></div>`}</section>`;
}

export function clubShow() {
  // swap in new posts without moving anything else
  const a = $('#club');
  const b = $('#clubv');
  const k = document.activeElement?.dataset?.k;
  const put = (el, html) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    const x = $('.posts', el)?.scrollLeft;
    if (t.content.firstElementChild.outerHTML === el.outerHTML) return;
    el.replaceWith(t.content.firstElementChild);
    if (x) $('.posts').scrollLeft = x;
  };
  if (a) put(a, clubStrip());
  if (b) put(b, clubView());
  if (/^(cheer|post)/.test(k || '') && !dialog.open) $(`[data-k="${k}"]`)?.focus({ preventScroll: true });
}

export async function clubPull(force) {
  if (!force && Date.now() - clubhouse.at < 20000) return;
  if (clubhouse.busy) {
    clubhouse.again ||= !!force;
    return;
  }
  clubhouse.busy = true;
  clubhouse.at = Date.now();
  try {
    await clubTidy();
    const [L, M] = await Promise.all([club.feed(), club.mine()]);
    Object.assign(clubhouse, { L, mine: M, got: true, more: L.length === 30, bad: false });
    clubKeep();
  } catch {
    clubhouse.bad = true;
  }
  clubhouse.busy = false;
  clubShow();
  const b = $('#postb');
  if (b) b.outerHTML = postBtn(b.dataset.v);
  if (clubhouse.again) {
    clubhouse.again = false;
    clubPull(true);
  }
}

export const postBtn = (id) =>
  `<button class="btn wide" id="postb" data-act="post" data-v="${esc(id)}">${posted(id) ? 'Posted to the Clubhouse' : 'Post to the Clubhouse'}</button>`;

export function postSheet(id) {
  const x = everyRow(roundHistory()).find((x) => x.r.id === id);
  if (!canPost(x)) return;
  const on = posted(id);
  openSheet(
    `${sheetHeader('<button class="tbtn" data-act="close">Close</button>', on ? 'Your post' : 'Post this round', '<span></span>')}<div class="sheet"><p class="foot2 mid">${on ? 'Everyone who uses the app can see this.' : 'Everyone who uses the app will see this and your first name. Your notes, photos and other rounds stay private.'}</p>${postFull(postOf(x))}<p class="foot2 mid" id="posterr" role="alert"></p>${on ? `<button class="btn wide" data-act="unpost" data-v="${esc(id)}">Take it down</button>` : `<button class="btn go wide" data-act="postgo" data-v="${esc(id)}">Post</button>`}</div>`,
  );
}

// A posted round that is changed is posted again; one that is deleted is taken down once Undo has gone
export function repost(id) {
  if (posted(id)) {
    const x = everyRow(roundHistory()).find((x) => x.r.id === id);
    (canPost(x) ? club.post(postOf(x)) : club.unpost(id)).then(() => clubPull(true)).catch(() => {});
  }
}

export const goneKey = () => 'golf.unpost.' + uid;

export function dropPost(id) {
  if (!posted(id)) return;
  save(goneKey(), [...load(goneKey(), []), id]);
  setTimeout(() => clubPull(true), 6000);
}

// Finished rounds post by themselves once someone has said yes. Without a signal they wait here and go up later
export const dueKey = () => 'golf.topost.' + uid;

export function autoPost(id) {
  if (!canPost(everyRow(roundHistory()).find((x) => x.r.id === id))) return;
  const on = profile().club;
  if (on === false) return;
  const send = () => {
    save(dueKey(), [...new Set([...load(dueKey(), []), id])]);
    clubPull(true);
  };
  if (on) return send();
  setTimeout(
    () => {
      if (dialog.open || view() !== 'round-' + id) return;
      openSheet(
        `<h2 class="mid">Share your rounds?</h2><p class="mid mt-10 mb-18">Rounds you finish will show in the Clubhouse. Everyone who uses the app can see your first name and scorecard. You can change this in Settings.</p><div class="acts"><button class="btn go" data-i="1">Share my rounds</button><button class="btn" data-i="0">Keep them private</button></div>`,
      );
      dialog.querySelectorAll('[data-i]').forEach(
        (b) =>
          (b.onclick = () => {
            const yes = b.dataset.i === '1';
            dialog.close();
            setProfile({ club: yes });
            if (yes) send();
          }),
      );
    },
    $('#cheer') ? 2100 : 500,
  ); // after a birdie on the last hole has had its moment
}

export async function clubPost() {
  const L = load(dueKey(), []);
  if (!L.length || Store.state === 'loading') return;
  const find = (id) => everyRow(roundHistory()).find((x) => x.r.id === id);
  for (const id of L) {
    try {
      for (
        let sent = '', x;
        canPost((x = find(id))) && sent !== JSON.stringify(postOf(x)) && load(dueKey(), []).includes(id);
      ) {
        const p = postOf(x);
        sent = JSON.stringify(p);
        await club.post(p);
        if (!posted(id)) clubhouse.mine.push(id);
      } // again if the weather came in meanwhile
      if (posted(id) && findRound(id))
        toast('Posted to the Clubhouse', async () => {
          try {
            await club.unpost(id);
            clubPull(true);
          } catch (e) {
            toast(explain(e));
          }
        });
    } catch (e) {
      if (!e?.code || e.code === 'offline') throw e;
    }
    save(
      dueKey(),
      load(dueKey(), []).filter((x) => x !== id),
    );
  }
}

export async function clubTidy() {
  await clubPost();
  const L = load(goneKey(), []);
  if (!L.length || Store.state === 'loading') return;
  for (const id of L) if (!findRound(id)) await club.unpost(id);
  save(goneKey(), null);
}
