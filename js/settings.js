import { email } from './cloud/account.js';
import { $ } from './dom.js';
import { esc } from './draw.js';
import { CHEVRON, segmented } from './markup.js';
import { playerFace } from './pictures.js';
import { render } from './screen.js';
import { openSheet, sheetHeader } from './sheets.js';
import { myName, profile, setProfile } from './state.js';
import { courseItems } from './tees.js';

export function settings() {
  const p = profile();
  openSheet(`${sheetHeader('<span></span>', 'Settings', '<button class="tbtn strong" data-act="close">Done</button>')}<div class="sheet">
  <div class="group"><button class="item" data-act="pics" data-v="s">${playerFace([{ id: 'me', name: myName() }], 0)}<span class="grow"><b>Your picture</b></span>${CHEVRON}</button><label class="item" for="sname"><span class="grow"><b>Name</b></span><input id="sname" class="first-name inl" maxlength="24" autocomplete="given-name" autocapitalize="words" placeholder="Add" value="${esc(p.name)}"></label><label class="item" for="shcp"><span class="grow"><b>GHIN handicap</b></span><input id="shcp" class="inl" inputmode="decimal" maxlength="5" placeholder="Add" value="${esc(p.startHcp)}"></label></div><p id="seterr" class="foot2" role="alert"></p>
  <h3>Courses</h3>${courseItems()}
  <h3>Weather</h3>${segmented(
    'units',
    [
      ['us', '°F and mph'],
      ['metric', '°C and km/h'],
    ],
    p.units || 'us',
    'Units',
  )}
  <h3>Clubhouse</h3><div class="group"><button class="item" data-act="clubauto" role="switch" aria-checked="${p.club !== false}"><span class="grow">Post rounds I finish</span><i class="sw"></i></button></div><p class="foot2">Everyone with an account can see your finished rounds in Insights either way.</p>
  <h3>Account</h3><div class="group"><div class="item"><span class="grow">${esc(email)}</span></div><button class="item add" data-act="signout">Log out</button><button class="item del" data-act="delme">Delete account</button></div>
  <h3>More</h3><div class="group"><button class="item" data-act="how"><span class="grow">How the numbers work</span>${CHEVRON}</button></div></div>`);
}

export function saveHcp(el) {
  const v = el.value.trim().replace(',', '.');
  const n = v === '' ? null : Number(v);
  if (n != null && !(n >= -10 && n <= 54)) {
    $('#seterr').textContent = 'A handicap is a number up to 54.';
    return;
  }
  $('#seterr').textContent = n == null ? 'We’ll work it out from your rounds.' : 'Saved';
  setProfile({ startHcp: n });
  render();
}
