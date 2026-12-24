import { LEVELS, generate, apply } from './generator.js';
import { STAGES, BADGES, blankSave, dayString, streak, starsFor, nextStage, totalStars, record, earned } from './progress.js';
import { feedback, confetti } from './fx.js';

const $ = (id) => document.getElementById(id);
const STORE = 'numberweave';
const HUES = { sprout: '#7ee081', explorer: '#5fd0f3', builder: '#ffc857', master: '#ff8fb1' };

const save = load();
let game = null;
let ticker = null;

function load() {
  try {
    return blankSave(JSON.parse(localStorage.getItem(STORE)) ?? {});
  } catch {
    return blankSave();
  }
}

function persist() {
  try {
    localStorage.setItem(STORE, JSON.stringify(save));
  } catch { /* storage blocked: play on without saving */ }
}

const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const randomSeed = () => Math.random().toString(36).slice(2, 10);

function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

/* ---------- screens ---------- */

function show(screen) {
  for (const id of ['home', 'stages', 'game']) $(id).hidden = id !== screen;
  window.scrollTo(0, 0);
}

function leaveGame() {
  clearInterval(ticker);
  cancelDrag();
  game = null;
}

function showHome() {
  leaveGame();
  show('home');
  $('streak').textContent = `🔥 ${streak(save.days)}`;
  $('total-stars').textContent = `⭐ ${totalStars(save)}`;

  $('levels').replaceChildren(...Object.entries(LEVELS).map(([id, level]) => {
    const journey = make('button', { className: 'journey', textContent: `▶ Journey · stage ${nextStage(save, id)}`, onclick: () => showStages(id) });
    const daily = make('button', { textContent: save.current[`${id}:daily`]?.seed === dayString() ? 'Resume daily' : 'Daily puzzle', onclick: () => start(id, 'daily', dayString()) });
    const practice = make('button', { textContent: 'Practice', onclick: () => start(id, 'practice', randomSeed()) });
    const card = make('section', { className: 'level' },
      make('h2', { textContent: level.name }), make('p', { textContent: level.about }), journey, daily, practice);
    card.style.setProperty('--hue', HUES[id]);
    return card;
  }));
}

function showStages(levelId) {
  leaveGame();
  show('stages');
  const done = save.stars[levelId] ?? {};
  const next = nextStage(save, levelId);
  $('stages-name').textContent = `${LEVELS[levelId].name} journey`;
  $('stages-sub').textContent = `${Object.values(done).reduce((a, b) => a + b, 0)} of ${STAGES * 3} stars`;
  $('stage-grid').replaceChildren(...Array.from({ length: STAGES }, (_, i) => {
    const n = i + 1;
    const open = n <= next || done[n];
    const el = make('button', { className: n === next && !done[n] ? 'stage next' : 'stage', disabled: !open, onclick: () => startStage(levelId, n) },
      make('span', { textContent: open ? n : '🔒' }), make('small', { textContent: done[n] ? starText(done[n]) : '' }));
    el.setAttribute('aria-label', `Stage ${n}${done[n] ? `, ${done[n]} stars` : open ? '' : ', locked'}`);
    return el;
  }));
}

const startStage = (levelId, n) => start(levelId, 'stage', `stage-${n}`, n);

/* ---------- playing ---------- */

function start(levelId, mode, seed, stage = 0) {
  leaveGame();
  const puzzle = generate(levelId, seed);
  const slot = `${levelId}:${mode}`;
  const saved = save.current[slot]?.seed === seed ? save.current[slot] : null;

  game = {
    levelId, mode, seed, stage, slot, puzzle,
    byId: new Map(puzzle.cells.map((c) => [c.id, c])),
    placed: new Map(saved?.placed ?? []), // cell id -> tile index
    seconds: saved?.seconds ?? 0,
    hints: saved?.hints ?? 0,
    slips: saved?.slips ?? 0,
    history: [],
    selected: null,
    hinted: null,
    over: false,
  };
  selectNextEmpty();

  show('game');
  $('level-name').textContent = LEVELS[levelId].name;
  $('mode').textContent = { daily: `Daily · ${seed}`, practice: 'Practice', stage: `Journey · stage ${stage}` }[mode];
  say('Drag a number onto a square, or tap it.');
  render();

  ticker = setInterval(() => {
    if (document.hidden || game.over || document.querySelector('dialog[open]')) return;
    game.seconds++;
    showTime();
    remember();
  }, 1000);
}

function remember() {
  save.current[game.slot] = {
    seed: game.seed, placed: [...game.placed],
    seconds: game.seconds, hints: game.hints, slips: game.slips,
  };
  persist();
}

const showTime = () => {
  $('timer').textContent = clock(game.seconds);
  $('timer').hidden = !save.settings.timer;
};
const say = (text) => { $('message').textContent = text; };

function valueOf(id) {
  const cell = game.byId.get(id);
  if (!cell.blank) return cell.value;
  return game.placed.has(id) ? game.puzzle.tiles[game.placed.get(id)] : null;
}

function status(eq) {
  const [a, b, c] = eq.numbers.map(valueOf);
  if (a === null || b === null || c === null) return 'open';
  return apply(a, eq.op, b) === c ? 'good' : 'bad';
}

function selectNextEmpty() {
  game.selected = game.puzzle.cells.find((c) => c.blank && !game.placed.has(c.id))?.id ?? null;
}

// pop / shake: ids of cells to animate after this change.
function render({ pop = new Set(), shake = new Set() } = {}) {
  const { puzzle } = game;
  const good = new Set();
  const bad = new Set();
  const related = new Set();
  let solved = 0;
  for (const eq of puzzle.equations) {
    const s = status(eq);
    if (s === 'good') solved++;
    if (s !== 'open') eq.cells.forEach((id) => (s === 'good' ? good : bad).add(id));
    if (eq.cells.includes(game.selected)) eq.cells.forEach((id) => related.add(id));
  }

  const board = $('board');
  board.style.setProperty('--cols', puzzle.cols);
  board.replaceChildren(...puzzle.cells.map((cell) => {
    const el = document.createElement(cell.blank ? 'button' : 'div');
    const value = valueOf(cell.id);
    el.className = 'cell';
    el.textContent = value ?? '';
    el.style.gridArea = `${cell.r + 1} / ${cell.c + 1}`;
    if (bad.has(cell.id)) el.classList.add('bad');
    else if (good.has(cell.id)) el.classList.add('good');
    if (related.has(cell.id)) el.classList.add('related');
    if (pop.has(cell.id)) el.classList.add('pop');
    if (shake.has(cell.id)) el.classList.add('shake');
    if (cell.blank) {
      el.dataset.id = cell.id;
      if (value !== null) el.classList.add('filled');
      if (cell.id === game.selected) el.classList.add('selected');
      el.setAttribute('aria-label', value === null ? `Empty square, row ${cell.r + 1}, column ${cell.c + 1}` : `${value}, tap to remove`);
      el.onclick = () => tapCell(cell.id);
    }
    return el;
  }));

  const used = new Set(game.placed.values());
  $('tray').replaceChildren(...puzzle.tiles.map((value, i) => {
    const el = make('button', { className: used.has(i) ? 'tile used' : 'tile', textContent: value, disabled: used.has(i) });
    el.onpointerdown = (e) => beginDrag(e, i);
    el.onclick = (e) => { if (e.detail === 0) placeTile(i); }; // keyboard; pointers are handled by the drag code
    return el;
  }));

  const bar = $('progress');
  bar.firstElementChild.style.width = `${(solved / puzzle.equations.length) * 100}%`;
  bar.setAttribute('aria-valuemax', puzzle.equations.length);
  bar.setAttribute('aria-valuenow', solved);
  $('undo').disabled = !game.history.length || game.over;
  showTime();
}

// Call before any change to the board so Undo can bring it back.
const snapshot = () => game.history.push(new Map(game.placed));

function tapCell(id) {
  if (game.over) return;
  if (game.placed.has(id)) {
    snapshot();
    game.placed.delete(id);
    remember();
  }
  game.selected = id;
  game.hinted = null;
  render();
}

function undo() {
  if (game.over || !game.history.length) return;
  game.placed = game.history.pop();
  game.hinted = null;
  selectNextEmpty();
  say('Undone.');
  remember();
  render();
}

function placeTile(index, cellId = game.selected) {
  if (game.over) return;
  if (cellId === null) return say('Tap a square on the board first.');
  snapshot();
  game.placed.set(cellId, index);
  game.hinted = null;

  const touched = game.puzzle.equations.filter((eq) => eq.numbers.includes(cellId));
  const wrong = touched.filter((eq) => status(eq) === 'bad');
  const right = touched.filter((eq) => status(eq) === 'good');
  const cellsOf = (list) => new Set(list.flatMap((eq) => eq.cells));
  const solved = game.puzzle.equations.every((eq) => status(eq) === 'good');

  if (wrong.length) {
    game.slips++;
    const [a, b, c] = wrong[0].numbers.map(valueOf);
    const real = apply(a, wrong[0].op, b);
    say(`Check this one: ${a} ${wrong[0].op} ${b} is ${Number.isInteger(real) ? real : 'not a whole number'}, not ${c}.`);
  } else {
    say(right.length > 1 ? 'Double weave! Two sums at once.' : right.length ? 'Nice, that sum works!' : '');
  }
  if (!solved) feedback(wrong.length ? 'bad' : right.length ? 'good' : 'place', save.settings);

  selectNextEmpty();
  remember();
  render({ pop: cellsOf(right), shake: cellsOf(wrong) });
  if (solved) finish();
}

/* ---------- drag and drop (a press without movement counts as a tap) ---------- */

let drag = null;

function beginDrag(e, index) {
  if (game.over || drag || e.button !== 0) return;
  drag = { index, id: e.pointerId, x: e.clientX, y: e.clientY, ghost: null, over: null };
}

function cellUnder(e) {
  return document.elementFromPoint(e.clientX, e.clientY - 30)?.closest('button.cell') ?? null;
}

function cancelDrag() {
  drag?.ghost?.remove();
  drag?.over?.classList.remove('over');
  drag = null;
}

document.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.ghost) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
    drag.ghost = make('div', { className: 'ghost', textContent: game.puzzle.tiles[drag.index] });
    document.body.append(drag.ghost);
  }
  drag.ghost.style.left = `${e.clientX}px`;
  drag.ghost.style.top = `${e.clientY}px`;
  drag.over?.classList.remove('over');
  drag.over = cellUnder(e);
  drag.over?.classList.add('over');
});

document.addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const { index, ghost } = drag;
  const target = ghost ? cellUnder(e)?.dataset.id : undefined;
  cancelDrag();
  if (!ghost) placeTile(index);
  else if (target) placeTile(index, target);
});
document.addEventListener('pointercancel', cancelDrag);

/* ---------- hints ---------- */

// How to find the number in position `slot` of a op b = c.
function explain(eq, slot) {
  const [a, b, c] = eq.numbers.map((id, i) => (i === slot ? '?' : valueOf(id)));
  const sum = `${a} ${eq.op} ${b} = ${c}`;
  const inverse = { '+': '−', '−': '+', '×': '÷', '÷': '×' }[eq.op];
  if (slot === 2) return `${sum}. Work out ${a} ${eq.op} ${b}.`;
  if (slot === 0) return `${sum}. Undo the ${eq.op}: work out ${c} ${inverse} ${b}.`;
  if (eq.op === '+' || eq.op === '×') return `${sum}. Undo the ${eq.op}: work out ${c} ${inverse} ${a}.`;
  return `${sum}. Work out ${a} ${eq.op} ${c}.`;
}

// First tap explains the next step; second tap fills it in.
function hint() {
  if (game.over) return;

  const wrong = [...game.placed.keys()].find((id) => valueOf(id) !== game.byId.get(id).value);
  if (wrong) {
    snapshot();
    game.hints++;
    game.placed.delete(wrong);
    game.selected = wrong;
    game.hinted = null;
    say('I took back a number that didn’t belong there.');
    remember();
    return render();
  }

  if (game.hinted) {
    const id = game.hinted;
    const used = new Set(game.placed.values());
    const index = game.puzzle.tiles.findIndex((v, i) => !used.has(i) && v === game.byId.get(id).value);
    return placeTile(index, id);
  }

  for (const eq of game.puzzle.equations) {
    const missing = eq.numbers.filter((id) => valueOf(id) === null);
    if (missing.length !== 1) continue;
    game.hints++;
    game.selected = game.hinted = missing[0];
    say(`${explain(eq, eq.numbers.indexOf(missing[0]))} Tap Hint again to fill it.`);
    remember();
    return render();
  }
}

function finish() {
  game.over = true;
  clearInterval(ticker);
  delete save.current[game.slot];
  const badges = record(save, game);
  persist();
  render({ pop: new Set(game.puzzle.cells.map((c) => c.id)) });

  const stars = starsFor(game.hints, game.slips);
  $('done-title').textContent = ['Solved!', 'Well done!', 'Brilliant!'][stars - 1];
  $('stars').replaceChildren(...[...starText(stars)].map((s, i) => {
    const el = make('span', { textContent: s });
    el.style.animationDelay = `${0.2 + i * 0.18}s`;
    return el;
  }));
  const time = save.settings.timer ? `Time ${clock(game.seconds)} · ` : '';
  $('summary').textContent = `${time}${count(game.hints, 'hint')} · ${count(game.slips, 'slip')}`;
  $('new-badges').replaceChildren(...badges.map((b) => make('div', { className: 'badge-new', textContent: `${b.icon} New badge: ${b.name}` })));
  $('next').textContent = game.mode === 'stage'
    ? (game.stage < STAGES ? `Stage ${game.stage + 1}` : 'All stages')
    : 'New puzzle';

  feedback('win', save.settings);
  const solvedGame = game;
  setTimeout(() => {
    if (game !== solvedGame) return; // left the screen while the board was celebrating
    $('done').showModal();
    confetti($('done'));
  }, 600);
}

/* ---------- dialogs ---------- */

function fillStats() {
  const { stats } = save;
  const fastest = Object.values(stats.best);
  const figures = [
    [stats.solved, 'puzzles solved'],
    [streak(save.days), 'day streak'],
    [stats.perfect, 'three-star solves'],
    [fastest.length ? clock(Math.min(...fastest)) : '–', 'fastest solve'],
  ];
  $('numbers').replaceChildren(...figures.map(([value, label]) =>
    make('div', {}, make('b', { textContent: value }), label)));

  const done = new Set(save.days);
  $('calendar').replaceChildren(...Array.from({ length: 28 }, (_, i) => {
    const day = dayString(i - 27);
    const el = make('i', { textContent: Number(day.slice(8)), className: done.has(day) ? 'on' : '', title: day });
    el.setAttribute('aria-label', `${day}${done.has(day) ? ', solved' : ''}`);
    return el;
  }));

  const have = new Set(earned(save).map((b) => b.id));
  $('badges').replaceChildren(...BADGES.map((b) =>
    make('li', { className: have.has(b.id) ? '' : 'locked' },
      make('span', { textContent: b.icon }), make('strong', { textContent: b.name }), make('br'), b.about)));
}

for (const button of document.querySelectorAll('[data-open]')) {
  button.onclick = () => {
    cancelDrag();
    if (button.dataset.open === 'stats') fillStats();
    $(button.dataset.open).showModal();
  };
}

function applySettings() {
  document.documentElement.dataset.theme = save.settings.theme;
  document.querySelector('meta[name="theme-color"]').content =
    { night: '#1b1445', paper: '#fdf6e9', ocean: '#06283d' }[save.settings.theme];
  if (game) showTime();
}

for (const input of document.querySelectorAll('[data-setting]')) {
  const key = input.dataset.setting;
  const prop = input.type === 'checkbox' ? 'checked' : 'value';
  input[prop] = save.settings[key];
  input.onchange = () => {
    save.settings[key] = input[prop];
    persist();
    applySettings();
  };
}

/* ---------- buttons ---------- */

for (const button of document.querySelectorAll('[data-home]')) button.onclick = showHome;
$('back').onclick = () => (game.mode === 'stage' ? showStages(game.levelId) : showHome());
$('hint').onclick = hint;
$('undo').onclick = undo;
$('restart').onclick = () => {
  delete save.current[game.slot];
  start(game.levelId, game.mode, game.seed, game.stage);
};
$('next').onclick = () => {
  $('done').close();
  const { levelId, mode, stage } = game;
  if (mode !== 'stage') start(levelId, 'practice', randomSeed());
  else if (stage < STAGES) startStage(levelId, stage + 1);
  else showStages(levelId);
};
$('menu').onclick = () => {
  $('done').close();
  showHome();
};
$('done').addEventListener('cancel', (e) => e.preventDefault());
document.addEventListener('keydown', (e) => {
  if (game && (e.ctrlKey || e.metaKey) && e.key === 'z') undo();
});

/* ---------- install ---------- */

// Chrome, Edge and Android offer a prompt; elsewhere we say where the menu item is.
let installPrompt = null;
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
$('install').hidden = installed;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  $('install').hidden = false;
});
window.addEventListener('appinstalled', () => {
  $('install').hidden = $('install-help').hidden = true;
});

$('install').onclick = async () => {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null; // a prompt can only be used once
    return;
  }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  $('install-help').textContent = ios
    ? 'In Safari, tap Share, then “Add to Home Screen”.'
    : 'Open your browser menu and choose “Install app” or “Add to Home screen”.';
  $('install-help').hidden = false;
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

applySettings();
showHome();
