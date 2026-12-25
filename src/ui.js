// Fruit Rush - menu + HUD layer (DOM + CSS only, zero dependencies).
// Importing this module has no side effects. createUI(root) builds everything inside `root`.
// Styles live in ui.css (the host page links it); all classes are prefixed fr-.

const SVGNS = 'http://www.w3.org/2000/svg';
let instances = 0;

const INK = '#1b0a33';

const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function ordinal(n) {
  const t = n % 100;
  if (t >= 11 && t <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
}

function fmtTime(sec) {
  if (sec == null || !isFinite(sec)) return '-:--.--';
  const cs = Math.max(0, Math.floor(sec * 100 + 1e-6));
  const m = Math.floor(cs / 6000);
  const s = Math.floor(cs / 100) % 60;
  const c = cs % 100;
  return m + ':' + (s < 10 ? '0' : '') + s + '.' + (c < 10 ? '0' : '') + c;
}

// ---- inline art -----------------------------------------------------------

const gt = (text, cls = '') =>
  `<span class="fr-gtw ${cls}"><span class="fr-gt" data-t="${esc(text)}">${esc(text)}</span></span>`;
const key = (label) => `<span class="fr-key">${label}</span>`;
const arrow = (deg) =>
  `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1 9.5 9h-9Z" fill="${INK}" transform="rotate(${deg} 5 5)"/></svg>`;

const hibiscus = (cls = '') =>
  `<svg class="fr-hib ${cls}" viewBox="-54 -54 108 108" aria-hidden="true">${[0, 72, 144, 216, 288]
    .map(
      (a) =>
        `<g transform="rotate(${a})"><path d="M0 2C-24-8-30-40-2-50 28-42 24-8 0 2Z" fill="#ff3d7f" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/><path d="M0-8V-36" stroke="#b3124f" stroke-width="2.5" stroke-linecap="round" fill="none"/></g>`
    )
    .join('')}<circle r="9" fill="#ffe14a" stroke="${INK}" stroke-width="3.5"/></svg>`;

const FROND = 'M0 0C22-28 64-28 90 10 60-6 28-4 0 0Z';
const palm = (cls) =>
  `<svg class="fr-palm ${cls}" viewBox="0 0 220 280" aria-hidden="true"><path d="M96 280C98 214 104 150 122 92l11 4C118 152 113 214 116 280Z"/>${[-78, -42, -6, 30]
    .map((a, i) => `<path transform="translate(126 94) rotate(${a}) scale(${i % 2 ? 0.95 : 1.1})" d="${FROND}"/>`)
    .join('')}${[-66, -28, 12]
    .map((a, i) => `<path transform="translate(126 94) scale(-1 1) rotate(${a}) scale(${i % 2 ? 1.1 : 0.95})" d="${FROND}"/>`)
    .join('')}<circle cx="122" cy="100" r="7"/><circle cx="133" cy="103" r="6"/></svg>`;

const ANGRY_FRUIT = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 24C42 8 56 2 66 6 64 16 58 22 50 24Z" fill="#3ddc59" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/><circle cx="50" cy="59" r="36" fill="#ff9a1f" stroke="${INK}" stroke-width="5"/><ellipse cx="34" cy="42" rx="10" ry="6" fill="#ffd27a" transform="rotate(-30 34 42)"/><path d="M27 48l17 8M73 48l-17 8" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><circle cx="38" cy="62" r="4.5" fill="${INK}"/><circle cx="62" cy="62" r="4.5" fill="${INK}"/><path d="M36 80q14-11 28 0" stroke="${INK}" stroke-width="5" stroke-linecap="round" fill="none"/></svg>`;

const FLAME = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M52 4C60 30 86 42 80 70 76 90 60 97 50 97S23 90 20 70C17 50 33 44 35 26 44 32 47 42 47 50 53 38 54 20 52 4Z" fill="#ff8a1f" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M51 50C56 62 66 66 64 78 62 88 56 91 50 91S38 88 36 78C35 70 42 66 43 58 47 60 49 64 50 67 52 62 52 56 51 50Z" fill="#ffe14a"/></svg>`;

const BURST = `<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0-11 3-4 10-7 6-1 11 3 4 4 5 11 0 6-5 11-4 4-11 3-6-1-10-7-3-4Z" fill="#ffe14a" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

const DIFFS = [
  {
    id: 'chill',
    name: 'Chill',
    c1: '#7df0e2',
    c2: '#0a7fc2',
    desc: 'Laid-back rivals out for a Sunday cruise. Perfect for learning the islands.',
    icon: `<svg viewBox="0 0 100 80" aria-hidden="true"><circle cx="68" cy="26" r="16" fill="#ffe14a" stroke="${INK}" stroke-width="5"/><path d="M6 56q11-14 22 0t22 0 22 0 22 0v18H6Z" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'spicy',
    name: 'Spicy',
    c1: '#ffd34a',
    c2: '#ff5a1f',
    desc: 'Rivals fight for every corner. The proper Island Grand Prix.',
    icon: `<svg viewBox="0 0 100 80" aria-hidden="true"><path d="M70 20C92 40 70 76 18 72 44 64 52 44 52 24 58 14 66 14 70 20Z" fill="#ff2e3e" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M52 24C54 12 62 6 74 6 74 14 70 20 70 20 64 16 58 18 52 24Z" fill="#3ddc59" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'volcano',
    name: 'Volcano',
    c1: '#ff6a5a',
    c2: '#7a0f2e',
    desc: 'No mercy, no brakes, lava-hot rivals. Bring sunscreen.',
    icon: `<svg viewBox="0 0 100 80" aria-hidden="true"><path d="M36 30C30 16 40 10 44 2 50 12 60 10 58 22 66 18 68 26 64 32Z" fill="#ffe14a" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M4 76 36 28h28l32 48Z" fill="#5a2a1a" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M36 28h28l4 8-8 10-6-8-8 14-6-12-8 4Z" fill="#ff5a1f" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/></svg>`,
  },
];

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Enter: 'confirm', NumpadEnter: 'confirm', Space: 'confirm',
  Escape: 'back',
};
const KEYMAP_KEY = { w: 'up', s: 'down', a: 'left', d: 'right', ' ': 'confirm', Enter: 'confirm', Escape: 'back', Esc: 'back' };

// ---------------------------------------------------------------------------

export function createUI(root) {
  if (!root) throw new Error('createUI(root): a root element is required');
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const uid = ++instances;

  const mk = (tag, cls, markup) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (markup != null) e.innerHTML = markup;
    return e;
  };
  const txt = (parent, s = '') => parent.appendChild(doc.createTextNode(s));
  const call = (fn, arg) => {
    if (typeof fn === 'function') {
      try { fn(arg); } catch (err) { console.error('[fruit-rush ui]', err); }
    }
  };
  const bump = (el, from = 1.35, ms = 300) => {
    if (el.animate) el.animate([{ scale: String(from) }, { scale: '1' }], { duration: ms, easing: 'cubic-bezier(.3,1.6,.5,1)' });
  };

  const el = mk('div', 'fr-ui');
  const ui = { el, onSound: null, onPreview: null, hud: {} };
  const snd = (name) => call(ui.onSound, name);

  // ---- layers -------------------------------------------------------------

  const hudEl = mk('div', 'fr-hud');
  hudEl.dataset.mode = 'drive';
  const toastsEl = mk('div', 'fr-toasts');
  const countEl = mk('div', 'fr-count');
  const titleEl = mk('div', 'fr-screen fr-title');
  const selectEl = mk('div', 'fr-screen fr-select');
  const resultsEl = mk('div', 'fr-screen fr-results');
  const pauseEl = mk('div', 'fr-screen fr-pause');
  const flashEl = mk('div', 'fr-flash');
  el.append(hudEl, toastsEl, countEl, titleEl, selectEl, resultsEl, pauseEl, flashEl);
  const screens = [titleEl, selectEl, resultsEl, pauseEl];

  // ---- menu input -----------------------------------------------------------

  let menu = null; // { key(action), extra?: { [code]: action } }

  function closeMenus() {
    menu = null;
    ui.pickingDriver=false;
    ui.driverTiles=null;
    for (const s of screens) s.classList.remove('fr-on');
  }
  function openScreen(screen, handler) {
    closeMenus();
    screen.classList.add('fr-on');
    menu = handler;
  }

  function onKeyDown(e) {
    if (!menu || e.ctrlKey || e.metaKey || e.altKey) return;
    const action = (menu.extra && menu.extra[e.code]) || KEYMAP[e.code] || KEYMAP_KEY[e.key];
    if (!action) return;
    // A menu owns these keys while it is open: the game underneath must not see them.
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat && (action === 'confirm' || action === 'back')) return;
    menu.key(action);
  }
  win.addEventListener('keydown', onKeyDown, true);

  // Vertical or horizontal list of buttons: any arrow moves, Enter/Space picks.
  function listMenu(items, { start = 0, onBack, extra } = {}) {
    let cur = -1;
    const set = (i, quiet) => {
      i = (i + items.length) % items.length;
      if (i === cur) return;
      if (cur >= 0) items[cur].el.classList.remove('fr-sel');
      cur = i;
      items[i].el.classList.add('fr-sel');
      if (!quiet) snd('select');
    };
    items.forEach((it, i) => {
      it.el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') set(i); });
      it.el.addEventListener('click', (e) => {
        e.stopPropagation();
        set(i, true);
        snd('confirm');
        it.act();
      });
    });
    set(start, true);
    return {
      extra,
      key(a) {
        if (a === 'confirm') { snd('confirm'); items[cur].act(); }
        else if (a === 'back') { if (onBack) { snd('select'); onBack(); } }
        else if (a === 'up' || a === 'left') set(cur - 1);
        else set(cur + 1);
      },
    };
  }

  // ---- title ----------------------------------------------------------------

  const logoWord = (w, off) =>
    `<span class="fr-logo-w">${[...w].map((ch, i) => `<span class="fr-l" style="--i:${i + off}">${gt(ch)}</span>`).join('')}</span>`;
  const cs = (keys, text) => `<div class="fr-cs"><span class="fr-cs-k">${keys}</span><span class="fr-cs-t">${text}</span></div>`;
  const csn = (n, text) => `<div class="fr-cs"><span class="fr-cs-n">${n}</span><span class="fr-cs-t">${text}</span></div>`;
  titleEl.innerHTML =
    `<div class="fr-title-rays"></div>${palm('fr-palm-l')}${palm('fr-palm-r')}` +
    `<div class="fr-logo">${hibiscus()}${logoWord('FRUIT', 0)}${logoWord('RUSH', 5)}${hibiscus()}</div>` +
    `<div class="fr-sub"><div class="fr-sub-in">Island Grand Prix</div></div>` +
    `<div class="fr-press">Press Enter</div><div class="fr-hint">${key('H')} how to play</div>` +
    `<div class="fr-cheat"><div class="fr-cheat-in">` +
    `<div class="fr-cheat-col"><div class="fr-cheat-h">How to drive</div>` +
    cs(key('W') + key(arrow(0)), 'Gas') +
    cs(key('S') + key(arrow(180)), 'Brake / reverse') +
    cs(key('A') + key('D') + key(arrow(270)) + key(arrow(90)), 'Steer') +
    cs(key('Shift') + key('Space'), 'Drift-hop') +
    cs(key('P') + key('Esc') + key('M'), 'Pause &nbsp;/&nbsp; mute') +
    `</div><div class="fr-cheat-col"><div class="fr-cheat-h">Rage meter</div>` +
    csn(1, 'Collect <b>tiki coins</b> to fill the <b>Rage Meter</b>') +
    csn(2, `Full? Hit ${key('E')} to <b>eject!</b>`) +
    csn(3, 'Sprint to a rival on foot') +
    csn(4, `Mash ${key('Space')} to <b>smash their kart</b>`) +
    csn(5, `${key('E')} to jump back in`) +
    `</div></div></div><div class="fr-title-strip fr-checker"></div>`;

  let titleGo = null;
  titleEl.addEventListener('click', () => { if (titleGo) titleGo(); });
  addEventListener('keydown', (e) => { if (e.code === 'KeyH' && titleEl.classList.contains('fr-on')) titleEl.classList.toggle('fr-help'); });

  ui.showTitle = ({ onStart } = {}) => {
    titleGo = () => {
      snd('confirm');
      closeMenus();
      call(onStart);
    };
    titleEl.classList.remove('fr-help');
    openScreen(titleEl, { key(a) { if (a === 'confirm') titleGo(); } });
  };

  // ---- character / vehicle / difficulty select ---------------------------------

  ui.showSelect = ({ characters = [], vehicles = [], onConfirm, onBack } = {}) => {
    const lists = [characters, vehicles, DIFFS];
    const idx = [0, 0, 1];
    const liveCast = characters.length === 8 && characters.every(c => c.liveDriver);
    let step = 0;

    selectEl.textContent = '';
    const panel = mk('div', 'fr-sel-panel');
    const inn = mk('div', 'fr-sel-in');
    panel.append(inn, mk('div', 'fr-sel-deco', hibiscus()));
    panel.lastChild.firstChild.setAttribute('class', '');
    selectEl.append(panel);

    const head = mk('div', 'fr-sel-head');
    const titleBox = mk('div', 'fr-sel-title');
    const crumbsBox = mk('div', 'fr-crumbs');
    const crumbs = ['Driver', 'Kart', 'Heat'].map((label, i) => {
      const c = mk('div', 'fr-crumb');
      c.dataset.label = `${i + 1} ${label}`;
      crumbsBox.append(c);
      return c;
    });
    head.append(titleBox, crumbsBox);

    const stepsBox = mk('div', 'fr-steps');
    const tiles = [[], [], []];
    const stepEls = [];

    const makeTile = (item, c1, c2, s, i) => {
      const t = mk('div', 'fr-tile');
      if (c1) t.style.setProperty('--c1', c1);
      if (c2) t.style.setProperty('--c2', c2);
      if (item.liveDriver) {
        t.classList.add('fr-portrait');
        t.setAttribute('aria-label',item.name);
        t.setAttribute('role','button');
      } else if (item.thumb) {
        const img = mk('img', 'fr-tile-img');
        img.alt = '';
        img.draggable = false;
        img.src = item.thumb;
        t.append(img);
      } else {
        const ph = mk('div', 'fr-tile-ph');
        ph.textContent = String(item.name || '?').trim().charAt(0) || '?';
        t.append(ph);
      }
      const nm = mk('div', 'fr-tile-name');
      nm.textContent = item.name || '';
      t.append(nm);
      wire(t, s, i);
      tiles[s].push(t);
      return t;
    };
    const wire = (t, s, i) => {
      t.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && step === s) highlight(s, i); });
      t.addEventListener('click', () => {
        if (step !== s) return;
        // touch: first tap highlights, second tap confirms. mouse: hover already highlighted it.
        if (idx[s] !== i) highlight(s, i);
        else confirm();
      });
    };

    // step 0: characters
    const s0 = mk('div', 'fr-step');
    const g0 = mk('div', 'fr-grid');
    characters.forEach((c, i) => g0.append(makeTile(c, c.shirtColor, c.accentColor, 0, i)));
    const i0 = mk('div', 'fr-info');
    const chName = mk('div', 'fr-info-name');
    const chTag = mk('div', 'fr-info-tag');
    i0.append(chName, chTag);
    s0.append(g0, i0);

    // step 1: vehicles
    const s1 = mk('div', 'fr-step');
    const g1 = mk('div', 'fr-grid');
    vehicles.forEach((v, i) => {
      const cols = v.colors || [];
      g1.append(makeTile(v, cols[0], cols[1] || cols[0], 1, i));
    });
    const i1 = mk('div', 'fr-info');
    const vRow = mk('div', 'fr-info-row');
    const vLeft = mk('div', 'fr-veh-l');
    const vName = mk('div', 'fr-info-name');
    vLeft.append(vName);
    const statsBox = mk('div', 'fr-stats');
    const STAT_KEYS = [['speed', 'Speed'], ['accel', 'Accel'], ['handling', 'Handling'], ['weight', 'Weight']];
    const statEls = STAT_KEYS.map(([, label]) => {
      const row = mk('div', 'fr-statbar');
      const l = mk('div', 'fr-statbar-l');
      l.textContent = label;
      const track = mk('div', 'fr-statbar-t');
      const fill = mk('div', 'fr-statbar-f');
      track.append(fill);
      const val = mk('div', 'fr-statbar-v');
      row.append(l, track, val);
      statsBox.append(row);
      return { fill, val };
    });
    vRow.append(vLeft, statsBox);
    i1.append(vRow);
    s1.append(g1, i1);

    // step 2: difficulty
    const s2 = mk('div', 'fr-step');
    const picked = mk('div', 'fr-picked');
    const dRow = mk('div', 'fr-diffs');
    DIFFS.forEach((d, i) => {
      const t = mk('div', 'fr-tile fr-diff', d.icon);
      t.style.setProperty('--c1', d.c1);
      t.style.setProperty('--c2', d.c2);
      const n = mk('div', 'fr-diff-n');
      n.textContent = d.name;
      t.append(n);
      wire(t, 2, i);
      tiles[2].push(t);
      dRow.append(t);
    });
    const i2 = mk('div', 'fr-info fr-diff-d');
    const dTag = mk('div', 'fr-info-tag');
    i2.append(dTag);
    s2.append(picked, dRow, i2);

    stepEls.push(s0, s1, s2);
    stepsBox.append(s0, s1, s2);

    const foot = mk('div', 'fr-sel-foot');
    const backBtn = mk('div', 'fr-btn fr-btn-sm');
    backBtn.textContent = 'Back';
    const okBtn = mk('div', 'fr-btn fr-btn-sm');
    okBtn.textContent = 'OK!';
    const hint = mk('div', 'fr-hint');
    hint.textContent = 'Arrows / WASD + Enter';
    foot.append(backBtn, hint, okBtn);
    backBtn.addEventListener('click', () => back());
    okBtn.addEventListener('click', () => confirm());

    inn.append(head, stepsBox, foot);

    const TITLES = ['Pick your driver', 'Pick your ride', 'How hot?'];

    function preview() {
      call(ui.onPreview, {
        characterId: characters[idx[0]] ? characters[idx[0]].id : null,
        vehicleId: vehicles[idx[1]] ? vehicles[idx[1]].id : null,
      });
    }

    function setStats(v, fromZero) {
      const stats = (v && v.stats) || {};
      STAT_KEYS.forEach(([k], i) => {
        const n = Math.max(0, Math.min(5, Number(stats[k]) || 0));
        const w = n * 20 + '%';
        statEls[i].val.textContent = n;
        if (fromZero) {
          statEls[i].fill.style.transition = 'none';
          statEls[i].fill.style.width = '0%';
          win.requestAnimationFrame(() => win.requestAnimationFrame(() => {
            statEls[i].fill.style.transition = '';
            statEls[i].fill.style.width = w;
          }));
        } else {
          statEls[i].fill.style.width = w;
        }
      });
    }

    function refreshInfo(fromZero) {
      const c = characters[idx[0]];
      const v = vehicles[idx[1]];
      if (step === 0) {
        chName.textContent = c ? c.name : '';
        chName.style.color = (c && c.accentColor) || '';
        chTag.textContent = c ? c.tagline || '' : '';
      } else if (step === 1) {
        vName.textContent = v ? v.name : '';
        setStats(v, fromZero);
      } else {
        picked.innerHTML = `<span>Driver</span> <b>${esc(c ? c.name : '-')}</b> &nbsp; <span>Kart</span> <b>${esc(v ? v.name : '-')}</b>`;
        dTag.textContent = DIFFS[idx[2]].desc;
      }
    }

    function refreshCrumbs() {
      const names = [characters[idx[0]] && characters[idx[0]].name, vehicles[idx[1]] && vehicles[idx[1]].name, null];
      crumbs.forEach((c, i) => {
        c.className = 'fr-crumb' + (i === step ? ' fr-cur' : i < step ? ' fr-done' : '');
        c.textContent = i < step && names[i] ? `${i + 1} ${names[i]}` : c.dataset.label;
      });
    }

    function highlight(s, i, quiet) {
      const list = tiles[s];
      if (!list.length) return;
      if (idx[s] === i && list[i].classList.contains('fr-sel')) return;
      list[idx[s]] && list[idx[s]].classList.remove('fr-sel');
      idx[s] = i;
      list[i].classList.add('fr-sel');
      if (s === 0 && liveCast) {
        ui.driverIndex=i;
        list.forEach((el,k)=>el.setAttribute('aria-pressed',String(k===i)));
      }
      if (s === step) refreshInfo(false);
      if (!quiet) {
        snd('select');
        if (s === 1 || (s === 0 && !liveCast)) preview();
      }
    }

    function setStep(s) {
      step = s;
      ui.pickingDriver = liveCast && s===0;
      ui.driverTiles = ui.pickingDriver ? tiles[0] : null;
      panel.classList.toggle('fr-cast', liveCast && s === 0);
      stepEls.forEach((e, i) => e.classList.toggle('fr-on', i === s));
      titleBox.innerHTML = gt(TITLES[s]);
      refreshCrumbs();
      refreshInfo(true);
    }

    function move(a) {
      const n = tiles[step].length;
      if (!n) return;
      const cols = step === 2 ? n : step === 0 && liveCast && win.matchMedia('(max-aspect-ratio: 1/1)').matches ? 2 : 4;
      const rows = Math.ceil(n / cols);
      let i = idx[step];
      const row = Math.floor(i / cols);
      const col = i % cols;
      if (a === 'left') i = col > 0 ? i - 1 : Math.min(n - 1, row * cols + cols - 1);
      else if (a === 'right') i = col < cols - 1 && i + 1 < n ? i + 1 : row * cols;
      else if (rows > 1) i = Math.min(n - 1, ((row + (a === 'up' ? -1 : 1) + rows) % rows) * cols + col);
      highlight(step, i);
    }

    function confirm() {
      if (!lists[step].length) return;
      snd('confirm');
      if (step < 2) {
        if (step!==0 || !liveCast) bump(tiles[step][idx[step]], 1.25, 220);
        if (step === 0 && liveCast) preview();
        setStep(step + 1);
        return;
      }
      closeMenus();
      call(onConfirm, {
        characterId: characters[idx[0]] ? characters[idx[0]].id : null,
        vehicleId: vehicles[idx[1]] ? vehicles[idx[1]].id : null,
        difficulty: DIFFS[idx[2]].id,
      });
    }

    function back() {
      snd('select');
      if (step > 0) { setStep(step - 1); return; }
      closeMenus();
      call(onBack);
    }

    for (let s = 0; s < 3; s++) highlight(s, idx[s], true);
    openScreen(selectEl, {
      key(a) {
        if (a === 'confirm') confirm();
        else if (a === 'back') back();
        else move(a);
      },
    });
    setStep(0);
    preview();
  };

  // ---- countdown ----------------------------------------------------------------

  let countTimer = 0;
  ui.showCountdown = (n) => {
    win.clearTimeout(countTimer);
    if (n == null || n < 0) { countEl.classList.remove('fr-on'); return; }
    const go = n === 0;
    countEl.innerHTML = `<div class="fr-count-n ${go ? 'fr-go' : 'fr-c' + n}">${gt(go ? 'GO!' : String(n))}</div>`;
    countEl.classList.add('fr-on');
    if (go) countTimer = win.setTimeout(() => countEl.classList.remove('fr-on'), 1000);
  };

  // ---- HUD ------------------------------------------------------------------------

  ui.showHUD = (on) => { hudEl.classList.toggle('fr-on', !!on); };

  hudEl.innerHTML =
    `<div class="fr-vig"></div>` +
    `<div class="fr-pos"><span class="fr-pos-n"></span><span class="fr-pos-s"></span><span class="fr-pos-t"></span></div>` +
    `<div class="fr-rank"></div>` +
    `<div class="fr-top"><div class="fr-top-in">` +
    `<div class="fr-lap"><div class="fr-stat-l">Lap</div><div class="fr-stat-v"><span class="fr-lap-n"></span><small class="fr-lap-t"></small></div></div>` +
    `<div class="fr-time"><div class="fr-stat-l">Time</div><div class="fr-stat-v fr-time-v"></div></div>` +
    `<div class="fr-best"><div class="fr-stat-l">Best lap</div><div class="fr-stat-v fr-best-v"></div></div>` +
    `</div></div>` +
    `<div class="fr-map"><svg viewBox="0 0 100 100"></svg></div>` +
    `<div class="fr-speedo"><svg viewBox="0 0 200 200"><defs><linearGradient id="fr-sg${uid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a6f03a"/><stop offset=".5" stop-color="#ffe14a"/><stop offset="1" stop-color="#ff2e3e"/></linearGradient></defs>` +
    `<circle class="fr-speedo-disc" cx="100" cy="100" r="96"/>` +
    `<path class="fr-speedo-bg" d="M44.8 155.2A78 78 0 1 1 155.2 155.2"/>` +
    `<path class="fr-speedo-arc" pathLength="100" stroke="url(#fr-sg${uid})" stroke-dashoffset="100" d="M44.8 155.2A78 78 0 1 1 155.2 155.2"/>` +
    Array.from({ length: 10 }, (_, i) => `<path class="fr-speedo-tick" d="M100 8v9" transform="rotate(${-135 + i * 30} 100 100)"/>`).join('') +
    `</svg><div class="fr-speed-n"></div><div class="fr-speed-u">km/h</div></div>` +
    `<div class="fr-boost">${FLAME}<div><div class="fr-boost-l">Boost</div><div class="fr-bar"><div class="fr-bar-fill"></div></div></div></div>` +
    `<div class="fr-rage"><div class="fr-rage-l">Rage meter</div><div class="fr-rage-num"></div><div class="fr-rage-tube"><div class="fr-rage-fill"></div></div><div class="fr-rage-icon">${ANGRY_FRUIT}</div></div>` +
    `<div class="fr-mid fr-eject"><div class="fr-eject-in">Press ${key('E')} to eject!</div></div>` +
    `<div class="fr-mid fr-target"><div class="fr-target-l">Smash it!</div><div class="fr-target-n"></div><div class="fr-bar"><div class="fr-bar-fill"></div></div></div>` +
    `<div class="fr-mid fr-wrong"><div class="fr-wrong-in">Wrong way</div></div>` +
    `<div class="fr-mid fr-foot"><div class="fr-foot-run">Run!</div><div class="fr-foot-keys">${key('Space')} = smash<i></i>${key('E')} = back to kart</div><div class="fr-foot-row"><div class="fr-bar"><div class="fr-bar-fill"></div></div><div class="fr-foot-sec"></div></div></div>` +
    `<div class="fr-mid fr-wreck"><div class="fr-wreck-in">Wrecked!</div></div>`;

  const q = (sel) => hudEl.querySelector(sel);
  const H = {
    pos: q('.fr-pos'),
    posN: txt(q('.fr-pos-n')),
    posS: txt(q('.fr-pos-s')),
    posT: txt(q('.fr-pos-t')),
    rank: q('.fr-rank'),
    lap: q('.fr-lap'),
    lapN: txt(q('.fr-lap-n')),
    lapT: txt(q('.fr-lap-t')),
    time: q('.fr-time-v'),
    best: q('.fr-best-v'),
    map: q('.fr-map'),
    mapSvg: q('.fr-map svg'),
    speedo: q('.fr-speedo'),
    arc: q('.fr-speedo-arc'),
    speedN: txt(q('.fr-speed-n')),
    boost: q('.fr-boost'),
    boostFill: q('.fr-boost .fr-bar-fill'),
    rage: q('.fr-rage'),
    rageFill: q('.fr-rage-fill'),
    rageNum: txt(q('.fr-rage-num')),
    rageIcon: q('.fr-rage-icon'),
    eject: q('.fr-eject'),
    foot: q('.fr-foot'),
    footFill: q('.fr-foot .fr-bar-fill'),
    footSec: txt(q('.fr-foot-sec')),
    target: q('.fr-target'),
    targetN: txt(q('.fr-target-n')),
    targetBar: q('.fr-target .fr-bar'),
    targetFill: q('.fr-target .fr-bar-fill'),
    wrong: q('.fr-wrong'),
  };

  // Fixed-width character cells so a running clock does not jitter; only changed cells are written.
  function digits(host) {
    let cells = [];
    let last = '';
    return (str) => {
      if (str === last) return;
      if (str.length !== last.length) {
        host.textContent = '';
        cells = [];
        for (let i = 0; i < str.length; i++) {
          const ch = str[i];
          const span = mk('span', ch === ':' || ch === '.' ? 'fr-dp' : 'fr-d');
          cells.push(txt(span, ch));
          host.append(span);
        }
      } else {
        for (let i = 0; i < str.length; i++) if (str[i] !== last[i]) cells[i].data = str[i];
      }
      last = str;
    };
  }
  const setTime = digits(H.time);
  const setBest = digits(H.best);

  const c = {}; // last values written to the DOM
  ui.hud.maxSpeed = 140; // km/h at which the speedometer arc is full

  ui.hud.update = (s) => {
    if (!s) return;
    let v;

    if ((v = s.position) !== undefined && v !== c.position) {
      c.position = v;
      H.posN.data = v;
      H.posS.data = ordinal(v);
      H.pos.dataset.p = v <= 3 ? v : 0;
      bump(H.pos);
    }
    if ((v = s.total) !== undefined && v !== c.total) {
      c.total = v;
      H.posT.data = '/' + v;
    }

    if (s.lap !== undefined || s.laps !== undefined) {
      const lap = s.lap !== undefined ? s.lap : c.lap;
      const laps = s.laps !== undefined ? s.laps : c.laps;
      if (lap !== c.lap || laps !== c.laps) {
        if (lap !== c.lap) H.lapN.data = lap;
        if (laps !== c.laps) H.lapT.data = '/' + laps;
        c.lap = lap;
        c.laps = laps;
        const fin = laps > 1 && lap >= laps;
        if (fin !== c.final) { c.final = fin; H.lap.classList.toggle('fr-final', fin); }
      }
    }

    if ((v = s.time) !== undefined) {
      const k = v == null ? -1 : Math.floor(v * 100 + 1e-6);
      if (k !== c.timeK) { c.timeK = k; setTime(fmtTime(v)); }
    }
    if ((v = s.bestLap) !== undefined && v !== c.bestLap) {
      c.bestLap = v;
      setBest(fmtTime(v));
    }

    if ((v = s.speed) !== undefined) {
      const kmh = Math.max(0, Math.round(v || 0));
      if (kmh !== c.speed) {
        c.speed = kmh;
        H.speedN.data = kmh;
        const f = clamp01(kmh / (ui.hud.maxSpeed || 140));
        H.arc.style.strokeDashoffset = (100 - f * 100).toFixed(1);
        const zero = kmh === 0;
        if (zero !== c.speedZero) { c.speedZero = zero; H.speedo.classList.toggle('fr-zero', zero); }
        const max = f >= 1;
        if (max !== c.speedMax) { c.speedMax = max; H.speedo.classList.toggle('fr-max', max); }
      }
    }

    if (s.points !== undefined || s.pointsNeeded !== undefined) {
      const p = s.points !== undefined ? s.points : c.points;
      const need = s.pointsNeeded !== undefined ? s.pointsNeeded : c.need;
      if (p !== c.points || need !== c.need) {
        const grew = p > c.points;
        c.points = p;
        c.need = need;
        H.rageNum.data = (p || 0) + '/' + (need || 0);
        H.rageFill.style.clipPath = `inset(0 ${(100 - clamp01((p || 0) / (need || 1)) * 100).toFixed(1)}% 0 0)`;
        if (grew) bump(H.rageIcon, 1.3, 260);
      }
    }
    if ((v = s.ejectReady) !== undefined && !!v !== c.eject) {
      c.eject = !!v;
      H.rage.classList.toggle('fr-ready', c.eject);
      H.eject.classList.toggle('fr-on', c.eject);
    }

    if ((v = s.mode) !== undefined && v !== c.mode) {
      c.mode = v;
      hudEl.dataset.mode = v || 'drive';
    }

    if (c.mode === 'onfoot' && s.onFootTime !== undefined) {
      const t = Math.max(0, s.onFootTime || 0);
      const max = s.onFootMax !== undefined ? s.onFootMax : c.footMax;
      c.footMax = max;
      const f = clamp01(t / (max || 1));
      const fq = Math.round(f * 250);
      if (fq !== c.footQ) { c.footQ = fq; H.footFill.style.transform = `scaleX(${fq / 250})`; }
      const tenths = Math.ceil(t * 10);
      if (tenths !== c.footT) { c.footT = tenths; H.footSec.data = (tenths / 10).toFixed(1); }
      const low = f < 0.3;
      if (low !== c.footLow) { c.footLow = low; H.foot.classList.toggle('fr-low', low); }
    }

    if (s.targetHealth !== undefined || s.targetName !== undefined) {
      const hp = s.targetHealth !== undefined ? s.targetHealth : c.targetHp;
      const show = hp != null;
      if (show !== c.targetOn) { c.targetOn = show; H.target.classList.toggle('fr-on', show); }
      if (s.targetName !== undefined && s.targetName !== c.targetName) {
        c.targetName = s.targetName;
        H.targetN.data = s.targetName == null ? '' : s.targetName;
      }
      if (show) {
        const hq = Math.round(clamp01(hp) * 100);
        if (hq !== c.targetQ) {
          const hit = c.targetQ !== undefined && hq < c.targetQ && c.targetHp != null;
          c.targetQ = hq;
          H.targetFill.style.transform = `scaleX(${hq / 100})`;
          if (hit && H.targetBar.animate) {
            H.targetBar.animate(
              [{ translate: '-2% 0' }, { translate: '2% 6%' }, { translate: '-1% -4%' }, { translate: '0 0' }],
              { duration: 160 }
            );
          }
        }
      }
      c.targetHp = hp;
    }

    if ((v = s.wrongWay) !== undefined && !!v !== c.wrong) {
      c.wrong = !!v;
      H.wrong.classList.toggle('fr-on', c.wrong);
    }

    if ((v = s.boost) !== undefined) {
      const bq = Math.round(clamp01(v || 0) * 60);
      if (bq !== c.boostQ) {
        if (bq > 0 !== c.boostQ > 0) H.boost.classList.toggle('fr-on', bq > 0);
        c.boostQ = bq;
        H.boostFill.style.transform = `scaleX(${bq / 60})`;
      }
    }
  };

  // ---- live ranking (rows are keyed by name and slide to their new place) -------------

  const rankRows = new Map();
  let rankGen = 0;
  ui.hud.setRanking = (list) => {
    list = list || [];
    rankGen++;
    const seen = new Set();
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      let k = String(r.name);
      while (seen.has(k)) k += '#';
      seen.add(k);
      let row = rankRows.get(k);
      if (!row) {
        const e = mk('div', 'fr-rank-row');
        const n = mk('span', 'fr-rank-n');
        const chip = mk('span', 'fr-rank-chip');
        const name = mk('span', 'fr-rank-name');
        const x = mk('span', 'fr-rank-x');
        x.textContent = 'X';
        e.append(n, chip, name, x);
        row = { e, n: txt(n), name: txt(name), i: -1 };
        rankRows.set(k, row);
        H.rank.append(e);
      }
      row.gen = rankGen;
      if (row.i !== i) {
        row.i = i;
        row.n.data = i + 1;
        row.e.style.transform = `translateY(${i * 100}%)`;
      }
      if (row.label !== r.name) { row.label = r.name; row.name.data = r.name; }
      if (row.color !== r.color) { row.color = r.color; row.e.style.setProperty('--c', r.color || '#fff'); }
      const cls = 'fr-rank-row' + (r.isPlayer ? ' fr-me' : '') + (r.wrecked ? ' fr-wrecked' : '');
      if (row.cls !== cls) { row.cls = cls; row.e.className = cls; }
    }
    if (rankRows.size > list.length) {
      for (const [k, row] of rankRows) {
        if (row.gen !== rankGen) { row.e.remove(); rankRows.delete(k); }
      }
    }
  };

  // ---- minimap ------------------------------------------------------------------------

  const map = { k: 1, ox: 0, oz: 0, layer: null, dots: [] };
  ui.hud.setMinimap = ({ outline = [], islands = [] } = {}) => {
    map.dots = [];
    map.layer = null;
    if (!outline.length) { H.map.classList.remove('fr-on'); H.mapSvg.textContent = ''; return; }
    const bbox = (pts) => {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const p of pts) {
        if (p[0] < x0) x0 = p[0];
        if (p[0] > x1) x1 = p[0];
        if (p[1] < z0) z0 = p[1];
        if (p[1] > z1) z1 = p[1];
      }
      return [x0, z0, x1, z1];
    };
    let b = bbox(outline);
    const trackSpan = Math.max(b[2] - b[0], b[3] - b[1]) || 1;
    const all = bbox(outline.concat(...islands));
    // include the islands in the fit unless they are much bigger than the track
    if (Math.max(all[2] - all[0], all[3] - all[1]) <= trackSpan * 1.6) b = all;
    const pad = 11;
    const k = (100 - pad * 2) / (Math.max(b[2] - b[0], b[3] - b[1]) || 1);
    map.k = k;
    map.ox = 50 - ((b[0] + b[2]) / 2) * k;
    map.oz = 50 - ((b[1] + b[3]) / 2) * k;
    const P = (pts) => pts.map((p) => (p[0] * k + map.ox).toFixed(1) + ',' + (p[1] * k + map.oz).toFixed(1)).join(' ');
    const sx = outline[0][0] * k + map.ox;
    const sz = outline[0][1] * k + map.oz;
    H.mapSvg.innerHTML =
      `<defs><clipPath id="fr-mc${uid}"><rect x="2" y="2" width="96" height="96" rx="13"/></clipPath></defs>` +
      `<rect class="fr-map-bg" x="2" y="2" width="96" height="96" rx="13"/>` +
      `<g clip-path="url(#fr-mc${uid})">` +
      islands.map((isle) => `<polygon class="fr-map-isle" points="${P(isle)}"/>`).join('') +
      `<polygon class="fr-map-tk0" points="${P(outline)}"/><polygon class="fr-map-tk1" points="${P(outline)}"/>` +
      `<rect class="fr-map-start" x="${(sx - 2.4).toFixed(1)}" y="${(sz - 2.4).toFixed(1)}" width="4.8" height="4.8" transform="rotate(45 ${sx.toFixed(1)} ${sz.toFixed(1)})"/>` +
      `</g><g class="fr-map-dots"></g>`;
    map.layer = H.mapSvg.querySelector('.fr-map-dots');
    H.map.classList.add('fr-on');
  };

  ui.hud.setMinimapDots = (list) => {
    if (!map.layer) return;
    list = list || [];
    const dots = map.dots;
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      let dot = dots[i];
      if (!dot) {
        const e = doc.createElementNS(SVGNS, 'circle');
        e.setAttribute('class', 'fr-map-dot');
        e.setAttribute('r', '3');
        map.layer.appendChild(e);
        dot = dots[i] = { e, me: false, on: true };
      }
      if (!dot.on) { dot.on = true; dot.e.style.display = ''; }
      const pos = (d.x * map.k + map.ox).toFixed(1) + ' ' + (d.z * map.k + map.oz).toFixed(1);
      if (pos !== dot.pos) { dot.pos = pos; dot.e.setAttribute('transform', `translate(${pos})`); }
      if (d.color !== dot.color) { dot.color = d.color; dot.e.setAttribute('fill', d.color || '#fff'); }
      const me = !!d.isPlayer;
      if (me !== dot.me) {
        dot.me = me;
        dot.e.setAttribute('class', me ? 'fr-map-dot fr-me' : 'fr-map-dot');
        dot.e.setAttribute('r', me ? '4' : '3');
      }
      if (me && map.layer.lastChild !== dot.e) map.layer.appendChild(dot.e); // player drawn on top
    }
    for (let i = list.length; i < dots.length; i++) {
      if (dots[i].on) { dots[i].on = false; dots[i].e.style.display = 'none'; }
    }
  };

  // ---- toasts + flash ---------------------------------------------------------------------

  const MAX_TOASTS = 3;
  let toastQueue = [];
  const toastLive = new Set();

  function pumpToasts() {
    while (toastLive.size < MAX_TOASTS && toastQueue.length) {
      const t = toastQueue.shift();
      // a long backlog plays faster so announcements never lag far behind the action
      const dur = Math.max(0.5, toastQueue.length > 2 ? Math.min(t.duration, 0.8) : t.duration);
      const e = mk('div', 'fr-toast');
      e.textContent = t.text;
      if (t.color) e.style.setProperty('--c', t.color);
      e.style.animationDelay = `0s, ${(dur - 0.3).toFixed(2)}s`;
      const item = { e, timer: 0 };
      item.timer = win.setTimeout(() => {
        e.remove();
        toastLive.delete(item);
        pumpToasts();
      }, dur * 1000);
      toastLive.add(item);
      toastsEl.append(e);
    }
  }
  function clearToasts() {
    toastQueue = [];
    for (const item of toastLive) { win.clearTimeout(item.timer); item.e.remove(); }
    toastLive.clear();
  }

  ui.toast = (text, { color, duration = 1.6 } = {}) => {
    toastQueue.push({ text: String(text), color, duration: Number(duration) > 0 ? Number(duration) : 1.6 });
    pumpToasts();
  };

  let flashAnim = null;
  ui.flash = (color = '#fff', duration = 0.25) => {
    flashEl.style.background = color;
    if (flashAnim) flashAnim.cancel();
    if (flashEl.animate) {
      flashAnim = flashEl.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: Math.max(0.03, duration) * 1000, easing: 'ease-out' });
    }
  };

  // ---- pause ------------------------------------------------------------------------------

  ui.showPause = ({ onResume, onRestart, onQuit } = {}) => {
    pauseEl.innerHTML =
      `<div class="fr-pause-strip fr-checker"></div><div class="fr-pause-strip fr-checker"></div>` +
      `<div class="fr-pause-in"><div class="fr-pause-t">${gt('Paused')}</div></div>`;
    const box = pauseEl.querySelector('.fr-pause-in');
    const pick = (fn) => () => { closeMenus(); call(fn); };
    const items = [['Resume', onResume], ['Restart race', onRestart], ['Quit to menu', onQuit]].map(([label, fn]) => {
      const b = mk('div', 'fr-btn');
      b.textContent = label;
      box.append(b);
      return { el: b, act: pick(fn) };
    });
    const hint = mk('div', 'fr-hint');
    hint.textContent = 'Arrows / WASD move  -  Enter OK  -  Esc / P resume';
    box.append(hint);
    openScreen(pauseEl, listMenu(items, { onBack: pick(onResume), extra: { KeyP: 'back' } }));
  };
  ui.hidePause = () => {
    if (!pauseEl.classList.contains('fr-on')) return;
    pauseEl.classList.remove('fr-on');
    menu = null;
  };

  // ---- results ----------------------------------------------------------------------------

  ui.showResults = ({ results = [], onRestart, onMenu } = {}) => {
    resultsEl.textContent = '';
    const inn = mk('div', 'fr-res-in');
    const me = results.find((r) => r.isPlayer);
    const head = mk('div', 'fr-res-head', `<div class="fr-res-t">${gt('Race results')}</div>`);
    const sub = mk('div', 'fr-res-sub');
    sub.textContent = !me ? '' : me.time == null ? 'Did not finish!' : me.place === 1 ? 'You won! Big kahuna!' : `You finished ${me.place}${ordinal(me.place)}!`;
    head.append(sub);
    const cols = mk('div', 'fr-res-cols', `<div class="fr-res-c1">Place</div><div class="fr-res-c2">Driver</div><div class="fr-res-c3">Smashed</div><div class="fr-res-c4">Time</div>`);
    const list = mk('div', 'fr-res-list');
    results.forEach((r, i) => {
      const row = mk('div', 'fr-res-row' + (r.isPlayer ? ' fr-me' : ''));
      row.style.setProperty('--i', i);
      row.style.setProperty('--c', r.color || '#fff');
      const c1 = mk('div', 'fr-res-c1');
      c1.textContent = r.place + ordinal(r.place);
      const c2 = mk('div', 'fr-res-c2', '<i></i>');
      const nm = mk('span');
      nm.textContent = r.name;
      c2.append(nm);
      const n = r.smashed || 0;
      const c3 = mk('div', 'fr-res-c3', n > 0 ? BURST : '');
      txt(c3, n > 0 ? 'x' + n : '-');
      const c4 = mk('div', 'fr-res-c4' + (r.time == null ? ' fr-dnf' : ''));
      c4.textContent = r.time == null ? 'DNF' : fmtTime(r.time);
      row.append(c1, c2, c3, c4);
      list.append(row);
    });
    const btns = mk('div', 'fr-res-btns');
    const pick = (fn) => () => { closeMenus(); call(fn); };
    const items = [['Race again', onRestart], ['Main menu', onMenu]].map(([label, fn]) => {
      const b = mk('div', 'fr-btn');
      b.textContent = label;
      btns.append(b);
      return { el: b, act: pick(fn) };
    });
    const hint = mk('div', 'fr-hint');
    hint.textContent = 'Arrows / WASD move  -  Enter OK';
    inn.append(head, cols, list, btns, hint);
    resultsEl.append(inn);
    openScreen(resultsEl, listMenu(items, { onBack: pick(onMenu) }));
  };

  // ---- misc -------------------------------------------------------------------------------

  ui.hideAll = () => {
    closeMenus();
    ui.showHUD(false);
    win.clearTimeout(countTimer);
    countEl.classList.remove('fr-on');
    clearToasts();
    if (flashAnim) flashAnim.cancel();
  };

  ui.destroy = () => {
    ui.hideAll();
    win.removeEventListener('keydown', onKeyDown, true);
    el.remove();
  };

  root.appendChild(el);
  return ui;
}
