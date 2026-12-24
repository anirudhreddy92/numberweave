// Screens for the learning games. Same shape as minigames.js: create(host, game, ui).
import * as L from './learn.js';
import { el, button, keypad, keyName } from './minigames.js';
import { starsFor } from './progress.js';
import { feedback } from './fx.js';

const fmt = (n) => n.toLocaleString('en-US');
const note = (text) => el('p', { className: 'big-note', textContent: text });

/* ---------- Fact Trainer ---------- */

function facts(host, game, ui) {
  const state = game.state;
  state.queue ??= L.pickFacts(ui.facts, game.levelId).map((f) => ({
    ...f,
    // Ask each fact one of the ways round: a×b, b×a, or backwards.
    form: Math.floor(Math.random() * 4),
  }));
  state.at ??= 0;
  let typed = '';
  let asked = Date.now();
  let shown = null; // the family just answered
  let hinted = false;

  function question({ op, a, b, form }) {
    const c = op === '+' ? a + b : a * b;
    const back = op === '+' ? '−' : '÷';
    if (form === 0) return { text: `${a} ${op} ${b}`, answer: c };
    if (form === 1) return { text: `${b} ${op} ${a}`, answer: c };
    return form === 2 ? { text: `${c} ${back} ${a}`, answer: b } : { text: `${c} ${back} ${b}`, answer: a };
  }

  function submit() {
    const fact = state.queue[state.at];
    const { text, answer } = question(fact);
    const right = Number(typed) === answer;
    L.recordFact(ui.facts, L.factKey(fact.op, fact.a, fact.b), right && !hinted, Date.now() - asked);
    shown = fact;
    typed = '';
    hinted = false;
    asked = Date.now();
    state.at++;
    if (right) {
      ui.say('✔ Right!');
    } else {
      game.slips++;
      ui.say(`${text} = ${answer}. ${L.trick(fact.op, fact.a, fact.b)}`);
      if (!fact.again) state.queue.push({ ...fact, again: true }); // once more before the end
    }
    ui.remember();
    if (state.at >= state.queue.length) {
      const known = state.queue.filter((f) => L.factStatus(ui.facts, L.factKey(f.op, f.a, f.b)) === 'known').length;
      return ui.finish(starsFor(game.hints, game.slips), known ? `${known} facts known by heart` : 'Come back tomorrow to lock them in');
    }
    feedback(right ? 'good' : 'bad', ui.settings);
    render();
  }

  function press(k) {
    if (game.over) return;
    if (k === '⌫') typed = typed.slice(0, -1);
    else if (k !== '✓') typed += k;
    if (typed && (k === '✓' || typed.length >= String(question(state.queue[state.at]).answer).length)) return submit();
    render();
  }

  function render() {
    const fact = state.queue[Math.min(state.at, state.queue.length - 1)];
    host.replaceChildren(
      note(`Fact ${Math.min(state.at + 1, state.queue.length)} of ${state.queue.length}`),
      el('p', { className: 'question', textContent: `${question(fact).text} =` }),
      el('p', { className: 'typed', textContent: typed || '?' }),
      keypad(press),
      el('p', { className: 'family', textContent: shown ? L.family(shown.op, shown.a, shown.b).map((s) => s.replaceAll(' ', '\u00a0')).join('  · ') : '' }));
  }

  return {
    render,
    key: (k) => keyName(k) && press(keyName(k)),
    hint() {
      if (game.over) return;
      const { op, a, b } = state.queue[state.at];
      if (!hinted) game.hints++;
      hinted = true;
      ui.say(L.trick(op, a, b));
    },
  };
}

/* ---------- Close Enough ---------- */

function estimate(host, game, ui) {
  const { questions } = game.puzzle;
  const state = game.state;
  state.at ??= 0;
  state.points ??= 0;
  let typed = '';
  let result = null; // feedback for the guess just made

  function press(k) {
    if (game.over || result) return;
    if (k === '⌫') typed = typed.slice(0, -1);
    else if (k !== '✓') typed = (typed + k).slice(0, 6);
    else if (typed) {
      const q = questions[state.at];
      const points = L.estimatePoints(Number(typed), q.exact);
      state.points += points;
      state.at++;
      result = { q, points, guess: Number(typed) };
      typed = '';
      feedback(points ? 'good' : 'bad', ui.settings);
      ui.remember();
    }
    render();
  }

  function next() {
    result = null;
    ui.say('');
    if (state.at >= questions.length) return ui.finish(L.estimateStars(state.points), `${state.points} of ${questions.length * 3} points`);
    render();
  }

  function render() {
    if (result) {
      const { q, points, guess } = result;
      host.replaceChildren(
        note(['Not close yet', 'Fairly close', 'Close!', 'Spot on!'][points]),
        el('p', { className: 'question', textContent: `${q.text} = ${fmt(q.exact)}` }),
        el('p', { textContent: `You said ${fmt(guess)} · ${'●'.repeat(points)}${'○'.repeat(3 - points)}` }),
        el('p', { textContent: q.how }),
        button('wide go', state.at >= questions.length ? 'Finish' : 'Next', next));
      return;
    }
    const q = questions[Math.min(state.at, questions.length - 1)];
    host.replaceChildren(
      note(`${Math.min(state.at + 1, questions.length)} of ${questions.length}: about how much?`),
      el('p', { className: 'question', textContent: `${q.text} ≈` }),
      el('p', { className: 'typed', textContent: typed ? fmt(Number(typed)) : '?' }),
      keypad(press));
  }

  return {
    render,
    key: (k) => (result ? k === 'Enter' && next() : keyName(k) && press(keyName(k))),
    hint() {
      if (game.over || result) return;
      game.hints++;
      ui.say(questions[state.at].how);
      ui.remember();
    },
  };
}

/* ---------- multiple choice: Round It and Sense Check ---------- */

// view(q) draws the question; choices(q) lists the answers to pick from.
function choiceGame({ prompt, view, choices }) {
  return (host, game, ui) => {
    const { questions } = game.puzzle;
    const state = game.state;
    state.at ??= 0;
    const tried = new Set();
    let explained = false;

    function choose(value) {
      if (game.over) return;
      const q = questions[state.at];
      if (value !== q.answer) {
        game.slips++;
        tried.add(value);
        feedback('bad', ui.settings);
        ui.say(q.why);
      } else {
        state.at++;
        tried.clear();
        explained = false;
        ui.say(`✔ ${q.why}`);
        if (state.at === questions.length) return ui.finish();
        feedback('good', ui.settings);
      }
      ui.remember();
      render();
    }

    function render() {
      const q = questions[Math.min(state.at, questions.length - 1)];
      host.replaceChildren(
        note(`${Math.min(state.at + 1, questions.length)} of ${questions.length}: ${prompt(q)}`),
        ...view(q),
        el('div', { className: 'choices' }, ...choices(q).map((c) => {
          const choice = button('choice', fmt(c), () => choose(c));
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
        ui.say(`${q.why} Tap Hint again for the answer.`);
        ui.remember();
      },
    };
  };
}

function numberLine(q) {
  const marker = el('i', { textContent: fmt(q.n) });
  marker.style.left = `${((q.n - q.low) / q.unit) * 100}%`;
  return el('div', { className: 'number-line' }, marker, el('b'));
}

const rounding = choiceGame({
  prompt: (q) => `round to the nearest ${fmt(q.unit)}`,
  view: (q) => [el('p', { className: 'question', textContent: fmt(q.n) }), numberLine(q)],
  choices: (q) => [q.low, q.high],
});

const sense = choiceGame({
  prompt: () => 'which could be right?',
  view: (q) => [el('p', { className: 'question', textContent: q.text })],
  choices: (q) => q.choices,
});

/* ---------- Trick Lab ---------- */

function tricks(host, game, ui) {
  const { questions } = game.puzzle;
  const state = game.state;
  state.at ??= 0;
  state.step ??= 0;
  let typed = '';

  function press(k) {
    if (game.over) return;
    const q = questions[state.at];
    const [, answer] = q.steps[state.step];
    if (k === '⌫') typed = typed.slice(0, -1);
    else if (k !== '✓') typed = (typed + k).slice(0, 6);
    if (typed && (k === '✓' || typed.length >= String(answer).length)) {
      if (Number(typed) === answer) {
        state.step++;
        ui.say('✔');
        if (state.step === q.steps.length) {
          ui.say(`✔ ${q.text} = ${fmt(answer)}`);
          state.step = 0;
          state.at++;
        }
        ui.remember();
        if (state.at === questions.length) return ui.finish();
        feedback('good', ui.settings);
      } else {
        game.slips++;
        feedback('bad', ui.settings);
        ui.say(`Not ${typed}. Try that step again.`);
        ui.remember();
      }
      typed = '';
    }
    render();
  }

  function render() {
    const q = questions[Math.min(state.at, questions.length - 1)];
    host.replaceChildren(
      note(`${Math.min(state.at + 1, questions.length)} of ${questions.length} · ${q.title}`),
      el('p', { className: 'question', textContent: q.text }),
      el('div', { className: 'trick-steps' }, ...q.steps.map(([ask, answer], i) =>
        el('p', { className: i === state.step ? 'now' : '', textContent: `${ask} = ${i < state.step ? fmt(answer) : i === state.step ? typed || '?' : '…'}` }))),
      keypad(press));
  }

  return {
    render,
    key: (k) => keyName(k) && press(keyName(k)),
    hint() {
      if (game.over) return;
      game.hints++;
      const [ask, answer] = questions[state.at].steps[state.step];
      ui.say(`${ask} = ${fmt(answer)}. Type it in.`);
      ui.remember();
    },
  };
}

/* ---------- registry ---------- */

export const LEARN_GAMES = {
  facts: {
    learn: true, name: 'Fact Trainer', icon: '🧠', levels: L.FACT_LEVELS, create: facts, generate: () => ({}),
    help: ['15 facts at a time. The ones you miss or answer slowly come back more often.',
      'Each fact is asked forwards and backwards. Your fact map is under the medal button and in the tables below.'],
  },
  estimate: {
    learn: true, name: 'Close Enough', icon: '🎈', levels: L.ESTIMATE_LEVELS, create: estimate, generate: L.generateEstimates,
    help: ['Don’t work it out exactly: round the numbers and type a close answer.',
      'Within 5% scores 3 points, within 10% scores 2, within 20% scores 1.'],
  },
  round: {
    learn: true, name: 'Round It', icon: '📏', levels: L.ROUND_LEVELS, create: rounding, generate: L.generateRounding,
    help: ['Pick the end of the number line the number is nearer to. Halfway rounds up.'],
  },
  sense: {
    learn: true, name: 'Sense Check', icon: '🔍', levels: L.SENSE_LEVELS, create: sense, generate: L.generateSense,
    help: ['Only one answer can be right. Look at its size and its last digit.'],
  },
  tricks: {
    learn: true, name: 'Trick Lab', icon: '✨', levels: L.TRICK_LEVELS, create: tricks, generate: L.generateTricks,
    help: ['Learn a shortcut and use it one step at a time.'],
  },
};
