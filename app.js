import { LEVELS, generate, apply } from './generator.js';

const $ = (id) => document.getElementById(id);
const STORE = 'numberweave';

const save = load();
let game = null;
let ticker = null;

function load() {
  try {
    return { days: [], current: {}, ...JSON.parse(localStorage.getItem(STORE)) };
  } catch {
    return { days: [], current: {} };
  }
}

function persist() {
  try {
    localStorage.setItem(STORE, JSON.stringify(save));
  } catch { /* storage blocked: play on without saving */ }
}

function dayString(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Consecutive days with a daily puzzle solved; today not being done yet doesn't break it.
function streak() {
  const done = new Set(save.days);
  let count = 0;
  for (let i = done.has(dayString()) ? 0 : -1; done.has(dayString(i)); i--) count++;
  return count;
}

function showHome() {
  clearInterval(ticker);
  game = null;
  $('game').hidden = true;
  $('home').hidden = false;
  const n = streak();
  $('streak').textContent = n ? `🔥 ${n}-day streak` : 'Solve a daily puzzle to start a streak.';

  $('levels').replaceChildren(...Object.entries(LEVELS).map(([id, level]) => {
    const card = document.createElement('section');
    card.className = 'level';
    card.innerHTML = `<h2>${level.name}</h2><p>${level.about}</p>
      <button class="daily">Today’s puzzle</button><button>Practice</button>`;
    const [daily, practice] = card.querySelectorAll('button');
    daily.onclick = () => start(id, dayString(), true);
    practice.onclick = () => start(id, randomSeed(), false);
    return card;
  }));
}

const randomSeed = () => Math.random().toString(36).slice(2, 10);

function start(levelId, seed, daily) {
  const puzzle = generate(levelId, seed);
  const slot = `${levelId}:${daily ? 'daily' : 'practice'}`;
  const saved = save.current[slot]?.seed === seed ? save.current[slot] : null;

  game = {
    levelId, seed, daily, slot, puzzle,
    byId: new Map(puzzle.cells.map((c) => [c.id, c])),
    placed: new Map(saved?.placed ?? []), // cell id -> tile index
    seconds: saved?.seconds ?? 0,
    hints: saved?.hints ?? 0,
    slips: saved?.slips ?? 0,
    selected: null,
    hinted: null,
    over: false,
  };
  selectNextEmpty();

  $('home').hidden = true;
  $('game').hidden = false;
  $('level-name').textContent = LEVELS[levelId].name;
  $('mode').textContent = daily ? `Daily · ${seed}` : 'Practice';
  say('Tap an empty square, then tap a number.');
  render();

  clearInterval(ticker);
  ticker = setInterval(() => {
    if (document.hidden || game.over) return;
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

const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const showTime = () => { $('timer').textContent = clock(game.seconds); };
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

function render() {
  const { puzzle } = game;
  const good = new Set();
  const bad = new Set();
  const related = new Set();
  for (const eq of puzzle.equations) {
    const s = status(eq);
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
    if (cell.blank) {
      if (value !== null) el.classList.add('filled');
      if (cell.id === game.selected) el.classList.add('selected');
      el.setAttribute('aria-label', value === null ? `Empty square, row ${cell.r + 1}, column ${cell.c + 1}` : `${value}, tap to remove`);
      el.onclick = () => tapCell(cell.id);
    }
    return el;
  }));

  const used = new Set(game.placed.values());
  $('tray').replaceChildren(...puzzle.tiles.map((value, i) => {
    const el = document.createElement('button');
    el.className = used.has(i) ? 'tile used' : 'tile';
    el.textContent = value;
    el.disabled = used.has(i);
    el.onclick = () => placeTile(i);
    return el;
  }));
  showTime();
}

function tapCell(id) {
  if (game.over) return;
  game.placed.delete(id);
  game.selected = id;
  game.hinted = null;
  remember();
  render();
}

function placeTile(index, cellId = game.selected) {
  if (game.over) return;
  if (cellId === null) return say('Tap a square on the board first.');
  game.placed.set(cellId, index);
  game.hinted = null;

  const touched = game.puzzle.equations.filter((eq) => eq.numbers.includes(cellId));
  const wrong = touched.find((eq) => status(eq) === 'bad');
  if (wrong) {
    game.slips++;
    const [a, b, c] = wrong.numbers.map(valueOf);
    say(`Check this one: ${a} ${wrong.op} ${b} is ${apply(a, wrong.op, b) % 1 === 0 ? apply(a, wrong.op, b) : 'not a whole number'}, not ${c}.`);
  } else {
    say(touched.some((eq) => status(eq) === 'good') ? 'Nice, that sum works!' : '');
  }

  selectNextEmpty();
  remember();
  render();
  if (game.puzzle.equations.every((eq) => status(eq) === 'good')) finish();
}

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
    const slot = eq.numbers.findIndex((id) => valueOf(id) === null);
    if (slot < 0 || eq.numbers.filter((id) => valueOf(id) === null).length !== 1) continue;
    game.hints++;
    game.selected = game.hinted = eq.numbers[slot];
    say(`${explain(eq, slot)} Tap Hint again to fill it.`);
    remember();
    return render();
  }
}

function finish() {
  game.over = true;
  clearInterval(ticker);
  if (game.daily && game.seed === dayString() && !save.days.includes(game.seed)) save.days.push(game.seed);
  delete save.current[game.slot];
  persist();

  const misses = game.hints + game.slips;
  const stars = misses === 0 ? 3 : misses <= 3 ? 2 : 1;
  $('stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  $('summary').textContent = `Time ${clock(game.seconds)} · ${count(game.hints, 'hint')} · ${count(game.slips, 'slip')}`;
  $('done').showModal();
}

$('back').onclick = showHome;
$('hint').onclick = hint;
$('restart').onclick = () => {
  delete save.current[game.slot];
  start(game.levelId, game.seed, game.daily);
};
$('next').onclick = () => {
  $('done').close();
  start(game.levelId, randomSeed(), false);
};
$('menu').onclick = () => {
  $('done').close();
  showHome();
};
$('done').addEventListener('cancel', (e) => e.preventDefault());

// Install button. Chrome, Edge and Android offer a prompt; elsewhere we say where the menu item is.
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

showHome();
