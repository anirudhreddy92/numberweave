// Screens for the six smaller games. Each create(host, game, ui) draws into `host` and returns
// { render, undo?, hint?, key?, tick? }. Progress to resume goes in game.state.
import * as P from './puzzles.js';
import { starsFor } from './progress.js';
import { feedback } from './fx.js';

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
export const button = (className, content, onclick) => el('button', { className, onclick }, content);

export function keypad(press) {
  return el('div', { className: 'keypad' },
    ...['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].map((k) => button(k === '✓' ? 'key enter' : 'key', k, () => press(k))));
}
export const keyName = (k) => (k === 'Backspace' ? '⌫' : k === 'Enter' ? '✓' : /^\d$/.test(k) ? k : null);

/* ---------- Speed Sprint ---------- */

function sprint(host, game, ui) {
  let score = 0;
  let asked = 0;
  let left = P.SPRINT_SECONDS;
  let running = false;
  let typed = '';
  let question = null;
  const missed = []; // { question, due } – come back a few questions later

  function nextQuestion() {
    asked++;
    const due = missed.findIndex((m) => m.due <= asked);
    question = due >= 0 ? missed.splice(due, 1)[0].question : P.sprintQuestion(game.levelId, Math.random);
    typed = '';
  }

  function press(k) {
    if (!running || game.over) return;
    if (k === '⌫') typed = typed.slice(0, -1);
    else if (k !== '✓') typed += k;
    // Answer as soon as enough digits are in, or when ✓ is pressed.
    if (typed && (k === '✓' || typed.length >= String(question.answer).length)) {
      if (Number(typed) === question.answer) {
        score++;
        feedback('good', ui.settings);
        ui.say('✔ Right!');
      } else {
        game.slips++;
        missed.push({ question, due: asked + 3 });
        feedback('bad', ui.settings);
        ui.say(`${question.text} = ${question.answer}. You’ll see it again.`);
      }
      nextQuestion();
    }
    render();
  }

  function render() {
    if (!running) {
      host.replaceChildren(
        el('p', { className: 'big-note', textContent: `How many sums can you do in ${P.SPRINT_SECONDS} seconds?` }),
        el('p', { textContent: `★ ${[...P.SPRINT_LEVELS[game.levelId].goals].reverse().join(' · ')} right for 1, 2, 3 stars` }),
        button('wide go', 'Start', () => { running = true; nextQuestion(); ui.say(''); render(); }));
      return;
    }
    host.replaceChildren(
      el('div', { className: 'scoreline' }, el('span', { textContent: `⏱ ${left}s` }), el('span', { textContent: `✔ ${score}` })),
      el('p', { className: 'question', textContent: `${question.text} =` }),
      el('p', { className: 'typed', textContent: typed || '?' }),
      keypad(press));
  }

  return {
    render,
    key: (k) => keyName(k) && press(keyName(k)),
    tick() {
      if (!running) return;
      left--;
      if (left > 0) return render();
      running = false;
      ui.finish(P.sprintStars(game.levelId, score), `${score} right in ${P.SPRINT_SECONDS} seconds`);
    },
  };
}

/* ---------- Sum Pyramid ---------- */

function pyramid(host, game, ui) {
  const { rows, values, sums, blanks } = game.puzzle;
  const state = game.state;
  state.filled ??= []; // bricks answered correctly
  let selected = null;
  let typed = '';
  let wrong = false;
  let hinted = null;

  const known = (i) => !blanks.includes(i) || state.filled.includes(i);
  const select = (i) => { selected = i; typed = ''; wrong = false; };
  select(blanks.find((i) => !known(i)));

  function solveBrick(i) {
    state.filled.push(i);
    ui.remember();
    hinted = null;
    select(blanks.find((b) => !known(b)) ?? null);
    render();
    if (selected === null) return ui.finish();
    feedback('good', ui.settings);
    ui.say('Yes! That brick fits.');
  }

  function press(k) {
    if (game.over || selected === null) return;
    if (k === '✓') {
      if (!typed) return;
      if (Number(typed) === values[selected]) return solveBrick(selected);
      game.slips++;
      wrong = true;
      feedback('bad', ui.settings);
      ui.say(`Not ${typed}. Each brick is the two below it added together.`);
      ui.remember();
    } else {
      if (wrong) { typed = ''; wrong = false; }
      typed = k === '⌫' ? typed.slice(0, -1) : (typed + k).slice(0, 4);
    }
    render();
  }

  function render() {
    let start = 0;
    const layers = [];
    for (let size = rows; size > 0; size--) {
      const from = start;
      layers.unshift(el('div', { className: 'layer' }, ...Array.from({ length: size }, (_, n) => {
        const i = from + n;
        if (known(i)) return el('div', { className: blanks.includes(i) ? 'brick solved' : 'brick', textContent: values[i] });
        const brick = button('brick blank', i === selected ? typed : '', () => { select(i); render(); });
        brick.classList.toggle('selected', i === selected);
        brick.classList.toggle('wrong', i === selected && wrong);
        brick.setAttribute('aria-label', 'Empty brick');
        return brick;
      })));
      start += size;
    }
    host.replaceChildren(el('div', { className: 'pyramid' }, ...layers), keypad(press));
  }

  return {
    render,
    key: (k) => keyName(k) && press(keyName(k)),
    hint() {
      if (game.over) return;
      if (hinted !== null) return solveBrick(hinted);
      for (const { numbers } of sums) {
        const open = numbers.filter((i) => !known(i));
        if (open.length !== 1) continue;
        const [a, b, top] = numbers;
        hinted = open[0];
        select(hinted);
        game.hints++;
        ui.say(hinted === top ? `Add the two below: ${values[a]} + ${values[b]}.`
          : `Take away: ${values[top]} − ${values[hinted === a ? b : a]}.`);
        ui.remember();
        return render();
      }
    },
  };
}

/* ---------- Make Ten ---------- */

function clearGrid(host, game, ui) {
  const { target, cols, rows, values, groups } = game.puzzle;
  const state = game.state;
  state.gone ??= []; // groups removed so far, in order
  let picked = [];
  let hinted = [];

  const now = () => {
    const gone = new Set(state.gone.flat());
    return values.map((v, i) => (gone.has(i) ? null : v));
  };
  const share = () => state.gone.flat().length / values.length;
  const partStars = () => Math.min(share() >= 0.8 ? 2 : share() >= 0.6 ? 1 : 0, 2);

  function tap(i) {
    if (game.over) return;
    const live = now();
    hinted = [];
    if (picked.includes(i)) {
      picked = picked.filter((c) => c !== i);
      if (!P.isTouching(picked, cols, rows)) picked = [];
    }
    else if (picked.length && !picked.some((c) => P.neighbours(c, cols, rows).includes(i))) picked = [i];
    else picked.push(i);

    const sum = picked.reduce((total, c) => total + live[c], 0);
    if (sum === target && picked.length > 1) {
      state.gone.push(picked);
      picked = [];
      ui.remember();
      if (state.gone.flat().length === values.length) {
        render();
        return ui.finish(starsFor(game.hints, 0), 'Grid cleared!');
      }
      feedback('good', ui.settings);
      ui.say(P.findGroup(now(), cols, rows, target) ? `${target}! Cleared.` : 'No groups left. Undo to try another way.');
    } else if (sum >= target || picked.length >= P.GROUP_LIMIT) {
      ui.say(sum > target ? `That makes ${sum} – over ${target}.` : `Up to ${P.GROUP_LIMIT} squares in a group.`);
      feedback('bad', ui.settings);
      picked = [];
    } else {
      ui.say(picked.length ? `${sum} so far, ${target - sum} to go.` : '');
    }
    render();
  }

  function render() {
    const live = now();
    const grid = el('div', { className: 'clear-grid' }, ...live.map((v, i) => {
      const cell = button('tile-cell', v ?? '', () => tap(i));
      if (v === null) { cell.disabled = true; cell.classList.add('gone'); }
      cell.classList.toggle('selected', picked.includes(i));
      cell.classList.toggle('hinted', hinted.includes(i));
      return cell;
    }));
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    const stuck = !game.over && !P.findGroup(live, cols, rows, target) && partStars() > 0;
    host.replaceChildren(el('p', { className: 'big-note', textContent: `Tap touching numbers that add to ${target}` }), grid);
    if (stuck) {
      host.append(button('wide go', `Finish with ${'★'.repeat(partStars())}`,
        () => ui.finish(partStars(), `Cleared ${Math.round(share() * 100)}% of the grid`)));
    }
  }

  return {
    render,
    canUndo: () => state.gone.length > 0,
    undo() {
      if (game.over || !state.gone.length) return;
      state.gone.pop();
      picked = hinted = [];
      ui.say('Undone.');
      ui.remember();
      render();
    },
    hint() {
      if (game.over) return;
      const live = now();
      const whole = groups.find((g) => g.every((c) => live[c] !== null));
      const found = whole ?? P.findGroup(live, cols, rows, target);
      if (!found) return ui.say('No groups left. Undo to try another way.');
      game.hints++;
      hinted = found;
      picked = [];
      ui.say('The dashed squares go together.');
      ui.remember();
      render();
    },
  };
}

/* ---------- Pattern Path ---------- */

function patterns(host, game, ui) {
  const { questions } = game.puzzle;
  const state = game.state;
  state.at ??= 0;
  const tried = new Set(); // wrong choices on this question
  let explained = false;

  function choose(value) {
    if (game.over) return;
    const q = questions[state.at];
    if (value !== q.answer) {
      game.slips++;
      tried.add(value);
      feedback('bad', ui.settings);
      ui.say('Not that one. How does each number change?');
    } else {
      state.at++;
      tried.clear();
      explained = false;
      ui.say(`Yes! ${q.rule}`);
      if (state.at === questions.length) return ui.finish();
      feedback('good', ui.settings);
    }
    ui.remember();
    render();
  }

  function render() {
    const q = questions[Math.min(state.at, questions.length - 1)];
    host.replaceChildren(
      el('p', { className: 'big-note', textContent: `Question ${Math.min(state.at + 1, questions.length)} of ${questions.length}: what comes next?` }),
      el('div', { className: 'path' }, ...[...q.terms, '?'].map((t) => el('span', { textContent: t }))),
      el('div', { className: 'choices' }, ...q.choices.map((c) => {
        const choice = button('choice', c, () => choose(c));
        choice.disabled = tried.has(c);
        return choice;
      })));
  }

  return {
    render,
    hint() {
      if (game.over) return;
      const q = questions[state.at];
      if (explained) return choose(q.answer);
      explained = true;
      game.hints++;
      ui.say(`${q.rule} Tap Hint again for the answer.`);
      ui.remember();
    },
  };
}

/* ---------- Cage Grid ---------- */

function cageGrid(host, game, ui) {
  const { n, cages, solution } = game.puzzle;
  const state = game.state;
  state.grid ??= Array(n * n).fill(0);
  const history = [];
  const cageOf = [];
  cages.forEach((cage) => cage.cells.forEach((c) => { cageOf[c] = cage; }));
  let selected = state.grid.indexOf(0);

  // Squares that break a rule: a repeat in a row or column, or a full cage with the wrong total.
  function conflicts() {
    const bad = new Set();
    state.grid.forEach((v, i) => {
      state.grid.forEach((w, j) => {
        if (i !== j && v && v === w && (i % n === j % n || Math.floor(i / n) === Math.floor(j / n))) bad.add(i);
      });
    });
    for (const { cells, op, target } of cages) {
      const filled = cells.map((c) => state.grid[c]);
      if (filled.every(Boolean) && P.cageValue(op, filled) !== target) cells.forEach((c) => bad.add(c));
    }
    return bad;
  }

  function put(value) {
    if (game.over || selected < 0 || state.grid[selected] === value) return;
    history.push([...state.grid]);
    state.grid[selected] = value;
    const bad = conflicts();
    ui.remember();
    if (value && bad.has(selected)) {
      game.slips++;
      feedback('bad', ui.settings);
      ui.say('That breaks a rule. Check the row, column and outlined group.');
    } else {
      ui.say('');
      feedback('place', ui.settings);
    }
    if (!bad.size && state.grid.every(Boolean)) {
      render();
      return ui.finish();
    }
    if (value && !bad.has(selected) && state.grid.includes(0)) selected = state.grid.indexOf(0);
    render();
  }

  function render() {
    const bad = conflicts();
    const grid = el('div', { className: 'cage-grid' }, ...state.grid.map((v, i) => {
      const cage = cageOf[i];
      const cell = button('cage-cell', el('span', { textContent: v || '' }), () => { selected = i; render(); });
      if (cage.cells[0] === i) cell.prepend(el('small', { textContent: `${cage.target}${cage.op}` }));
      const edge = (other, side) => { if (other === null || cageOf[other] !== cage) cell.classList.add(side); };
      edge(i >= n ? i - n : null, 'top');
      edge(i < n * (n - 1) ? i + n : null, 'bottom');
      edge(i % n ? i - 1 : null, 'left');
      edge(i % n < n - 1 ? i + 1 : null, 'right');
      cell.classList.toggle('selected', i === selected);
      cell.classList.toggle('wrong', bad.has(i));
      return cell;
    }));
    grid.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    host.replaceChildren(
      el('p', { className: 'big-note', textContent: `Use 1–${n} once in every row and column` }),
      grid,
      el('div', { className: 'digits' },
        ...Array.from({ length: n }, (_, i) => button('key', i + 1, () => put(i + 1))),
        button('key', '⌫', () => put(0))));
  }

  return {
    render,
    canUndo: () => history.length > 0,
    key: (k) => {
      if (k === 'Backspace') put(0);
      else if (Number(k) >= 1 && Number(k) <= n) put(Number(k));
    },
    undo() {
      if (game.over || !history.length) return;
      state.grid = history.pop();
      ui.say('Undone.');
      ui.remember();
      render();
    },
    hint() {
      if (game.over) return;
      const wrong = state.grid.findIndex((v, i) => v && v !== solution[i]);
      const at = wrong >= 0 ? wrong : state.grid[selected] === 0 ? selected : state.grid.indexOf(0);
      if (at < 0) return;
      game.hints++;
      selected = at;
      const { slips } = game;
      put(solution[at]);
      game.slips = slips;
      if (!game.over) {
        ui.say('I filled one square for you.');
        ui.remember();
      }
    },
  };
}

/* ---------- Fraction Match ---------- */

function match(host, game, ui) {
  const { cards } = game.puzzle;
  const state = game.state;
  state.done ??= []; // pair numbers matched
  let picked = null;
  let hinted = null;

  function tap(i) {
    if (game.over) return;
    if (picked === null || picked === i) {
      picked = picked === i ? null : i;
      return render();
    }
    if (cards[i].pair === cards[picked].pair) {
      state.done.push(cards[i].pair);
      picked = hinted = null;
      ui.remember();
      if (state.done.length === cards.length / 2) {
        render();
        return ui.finish();
      }
      feedback('good', ui.settings);
      ui.say('A match!');
    } else {
      game.slips++;
      feedback('bad', ui.settings);
      ui.say(`${cards[picked].text} and ${cards[i].text} are not equal.`);
      picked = null;
      ui.remember();
    }
    render();
  }

  // Draws n/d as a stacked fraction.
  const face = (text) => (text.includes('/')
    ? el('span', { className: 'fraction' }, ...text.split('/').map((part) => el('span', { textContent: part })))
    : text);

  function render() {
    host.replaceChildren(
      el('p', { className: 'big-note', textContent: 'Pair up the cards that are worth the same' }),
      el('div', { className: 'cards' }, ...cards.map((c, i) => {
        const card = button('card', face(c.text), () => tap(i));
        if (state.done.includes(c.pair)) { card.disabled = true; card.classList.add('done'); }
        card.classList.toggle('selected', i === picked);
        card.classList.toggle('hinted', c.pair === hinted);
        card.setAttribute('aria-label', c.text);
        return card;
      })));
  }

  return {
    render,
    hint() {
      if (game.over) return;
      const open = cards.find((c, i) => !state.done.includes(c.pair) && (picked === null || i === picked));
      if (!open) return;
      game.hints++;
      hinted = open.pair;
      ui.say('The dashed cards are a pair.');
      ui.remember();
      render();
    },
  };
}

/* ---------- registry ---------- */

export const MINI_GAMES = {
  sprint: {
    name: 'Speed Sprint', icon: '⏱️', levels: P.SPRINT_LEVELS, create: sprint, generate: () => ({}),
    help: ['Press Start, then type each answer.', 'You have 60 seconds. Sums you miss come back.'],
  },
  pyramid: {
    name: 'Sum Pyramid', icon: '🔺', levels: P.PYRAMID_LEVELS, create: pyramid, generate: P.generatePyramid,
    help: ['Each brick is the sum of the two below it.', 'Tap an empty brick, type its number, then ✓.'],
  },
  clear: {
    name: 'Make Ten', icon: '🔟', levels: P.CLEAR_LEVELS, create: clearGrid, generate: P.generateClear,
    help: ['Tap touching squares (not diagonal) that add to the target.', 'Clear the whole grid. Undo if you get stuck.'],
  },
  pattern: {
    name: 'Pattern Path', icon: '🔢', levels: P.PATTERN_LEVELS, create: patterns, generate: P.generatePatterns,
    help: ['Find the rule, then pick the number that comes next.'],
  },
  cage: {
    name: 'Cage Grid', icon: '🔲', levels: P.CAGE_LEVELS, create: cageGrid, generate: P.generateCages,
    help: ['Fill the grid so no number repeats in a row or column.',
      'Each outlined group must make its corner number using the sign shown. A group with no sign is just that number.'],
  },
  match: {
    name: 'Fraction Match', icon: '🍕', levels: P.MATCH_LEVELS, create: match, generate: P.generateMatch,
    help: ['Tap two cards with the same value, such as ½ and 50%.'],
  },
};
