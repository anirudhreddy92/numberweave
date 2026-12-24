// The "Knot the Number" game screen.
import { TARGET_LEVELS, replay, solve, targetStars, combine } from './target.js';
import { feedback } from './fx.js';

const $ = (id) => document.getElementById(id);

function button(className, text, onclick) {
  return Object.assign(document.createElement('button'), { className, textContent: text, onclick });
}

// game: { puzzle, levelId, steps, hints, over }. ui: { say, remember, finish, settings, tools }.
export function createTarget(game, ui) {
  const { numbers, target } = game.puzzle;
  const { ops } = TARGET_LEVELS[game.levelId];
  let first = null; // index of the chosen number
  let op = null;
  let hinted = null; // step the last hint suggested
  let fresh = null; // index of the number just made, to animate it

  const values = () => replay(numbers, game.steps);

  // The made number nearest the target; only results count, not the starting numbers.
  function closest() {
    const now = values();
    const made = [...new Set(game.steps.map(([, , j, to = j]) => to))].map((i) => now[i]).filter((v) => v !== null);
    return made.sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0] ?? null;
  }

  function clear() {
    first = op = hinted = null;
  }

  function render() {
    const now = values();
    $('goal').textContent = target;
    $('knots').replaceChildren(...now.map((value, i) => {
      const el = button('knot', value ?? '', () => tapNumber(i));
      if (value === null) {
        el.classList.add('gone');
        el.disabled = true;
      }
      if (i === first) el.classList.add('selected');
      if (hinted && (i === hinted[0] || i === hinted[2])) el.classList.add('hinted');
      if (i === fresh) el.classList.add('pop');
      return el;
    }));
    fresh = null;

    $('ops').replaceChildren(...ops.map((symbol) => {
      const el = button(symbol === op ? 'op selected' : 'op', symbol, () => tapOp(symbol));
      el.setAttribute('aria-pressed', symbol === op);
      return el;
    }));

    const replayed = [...numbers];
    $('steps').replaceChildren(...game.steps.map(([i, symbol, j, to = j]) => {
      const a = replayed[i];
      const b = replayed[j];
      const result = replayed[to] = combine(a, symbol, b);
      return Object.assign(document.createElement('li'), { textContent: `${a} ${symbol} ${b} = ${result}` });
    }));

    const best = closest();
    const stars = best === null || best === target ? 0 : targetStars(best, target, game.hints);
    $('settle').hidden = game.over || !stars;
    $('settle').textContent = `Finish with ${best} for ${'★'.repeat(stars)}`;
    $('undo').disabled = !game.steps.length || game.over;
  }

  function tapNumber(i) {
    if (game.over) return;
    if (first === null || op === null) {
      // A new result is already selected, so tapping it again must keep it selected.
      first = i;
      hinted = null;
      return render();
    }
    if (i === first) {
      clear();
      return render();
    }

    const now = values();
    // Order the two so that − and ÷ work whichever was tapped first.
    const [x, y] = now[first] >= now[i] ? [first, i] : [i, first];
    const result = combine(now[x], op, now[y]);
    if (result === null) {
      feedback('bad', ui.settings);
      ui.say(op === '÷' ? `${now[x]} ÷ ${now[y]} isn’t a whole number.` : 'That leaves nothing. Try another pair.');
      clear();
      return render();
    }

    // The result lands on the number tapped second, ready to use again.
    game.steps.push([x, op, y, i]);
    clear();
    first = fresh = i;
    ui.remember();

    if (result === target) {
      first = null;
      render();
      return ui.finish(targetStars(result, target, game.hints), result);
    }
    feedback('place', ui.settings);
    ui.say(`${result}. ${Math.abs(result - target)} away from ${target}.`);
    render();
  }

  function tapOp(symbol) {
    if (game.over) return;
    if (first === null) return ui.say('Pick a number first.');
    op = op === symbol ? null : symbol;
    hinted = null;
    render();
  }

  function undo() {
    if (game.over || !game.steps.length) return;
    game.steps.pop();
    clear();
    ui.say('Undone.');
    ui.remember();
    render();
  }

  // First tap names the next move; second tap makes it.
  function hint() {
    if (game.over) return;
    if (hinted) {
      const [i, symbol, j] = hinted;
      first = i;
      op = symbol;
      return tapNumber(j);
    }
    const path = solve(values(), target, ops);
    if (!path) return ui.say('The target can’t be reached from here. Try Undo.');
    game.hints++;
    clear();
    hinted = path[0];
    const now = values();
    ui.say(`Try ${now[hinted[0]]} ${hinted[1]} ${now[hinted[2]]}. Tap Hint again to do it.`);
    ui.remember();
    render();
  }

  $('settle').onclick = () => {
    const best = closest();
    ui.finish(targetStars(best, target, game.hints), best);
  };

  return { render, undo, hint };
}
