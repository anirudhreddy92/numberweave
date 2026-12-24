// Fact tables, and breaking big sums down into facts from those tables.
import { factKey, factStatus, family, trick } from './learn.js';

const PLACES = ['Ones', 'Tens', 'Hundreds', 'Thousands', 'Ten thousands', 'Hundred thousands', 'Millions'];
const fmt = (n) => n.toLocaleString('en-US');
const digits = (n) => String(n).split('').reverse().map(Number);

// 4,078 -> [4000, 70, 8]
export function parts(n) {
  return digits(n).map((d, i) => d * 10 ** i).filter(Boolean).reverse();
}
const spread = (n) => `${fmt(n)} = ${parts(n).map(fmt).join(' + ') || 0}`;

function add(a, b) {
  const x = digits(a);
  const y = digits(b);
  const steps = [spread(a), spread(b)];
  let carry = 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = x[i] ?? 0;
    const q = y[i] ?? 0;
    const sum = p + q + carry;
    const extra = carry ? ` (+ 1 carried) = ${sum}` : '';
    carry = sum >= 10 ? 1 : 0;
    steps.push(`${PLACES[i]}: ${p} + ${q} = ${p + q}${extra} → write ${sum % 10}${carry ? ', carry 1' : ''}`);
  }
  if (carry) steps.push('Write the last carried 1 in front.');
  return { answer: a + b, steps, check: `${fmt(a + b)} − ${fmt(b)} = ${fmt(a)}` };
}

function subtract(a, b) {
  if (a < b) {
    const flipped = subtract(b, a);
    return {
      answer: a - b,
      steps: [`${fmt(b)} is bigger, so work out ${fmt(b)} − ${fmt(a)} and put a minus sign in front.`, ...flipped.steps],
      check: `${fmt(a - b)} + ${fmt(b)} = ${fmt(a)}`,
    };
  }
  const x = digits(a);
  const y = digits(b);
  const steps = [spread(a), spread(b)];
  let borrowed = 0;
  for (let i = 0; i < x.length; i++) {
    const q = y[i] ?? 0;
    let top = x[i] - borrowed;
    const lent = borrowed ? ` (${x[i]} lent 1)` : '';
    borrowed = top < q ? 1 : 0;
    const borrow = borrowed ? `borrow 10, ` : '';
    top += borrowed * 10;
    steps.push(`${PLACES[i]}${lent}: ${borrow}${top} − ${q} = ${top - q}, because ${q} + ${top - q} = ${top}`);
  }
  return { answer: a - b, steps, check: `${fmt(a - b)} + ${fmt(b)} = ${fmt(a)}` };
}

function multiply(a, b) {
  const steps = [spread(a), spread(b)];
  const products = [];
  for (const p of parts(a)) {
    for (const q of parts(b)) {
      const lead = (n) => Number(String(n)[0]);
      const zeros = String(p).length + String(q).length - 2;
      const tail = zeros ? `, then add ${zeros} zero${zeros === 1 ? '' : 's'}` : '';
      products.push(p * q);
      steps.push(`${fmt(p)} × ${fmt(q)}: ${lead(p)} × ${lead(q)} = ${lead(p) * lead(q)}${tail} → ${fmt(p * q)}`);
    }
  }
  if (products.length > 1) steps.push(`Add the pieces: ${products.map(fmt).join(' + ')} = ${fmt(a * b)}`);
  return { answer: a * b, steps, check: b ? `${fmt(a * b)} ÷ ${fmt(b)} = ${fmt(a)}` : 'Anything times 0 is 0.' };
}

function divide(a, b) {
  if (!b) return { answer: null, steps: ['You can’t divide by 0: no number times 0 gets you back.'], check: '' };
  const steps = [];
  let rest = 0;
  for (const d of String(a)) {
    rest = rest * 10 + Number(d);
    const q = Math.floor(rest / b);
    steps.push(`How many ${fmt(b)}s in ${fmt(rest)}? ${q}, because ${fmt(b)} × ${q} = ${fmt(b * q)}. Left over: ${fmt(rest - b * q)}`);
    rest -= b * q;
  }
  const answer = Math.floor(a / b);
  steps.push(`Read the digits in order: ${fmt(answer)}${rest ? ` remainder ${fmt(rest)}` : ''}`);
  return { answer, remainder: rest, steps, check: `${fmt(answer)} × ${fmt(b)}${rest ? ` + ${fmt(rest)}` : ''} = ${fmt(a)}` };
}

export const breakdown = (a, op, b) => ({ '+': add, '−': subtract, '×': multiply, '÷': divide })[op](a, b);

/* ---------- screen ---------- */

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// A square table coloured by how well each fact is known. Tapping one shows its family and a trick.
export function factGrid(op, size, facts, note) {
  const value = (a, b) => (op === '+' ? a + b : a * b);
  const numbers = Array.from({ length: size }, (_, i) => i + 1);
  let marked = null;
  const table = el('table', {},
    el('tr', {}, el('th', { textContent: op }), ...numbers.map((n) => el('th', { textContent: n }))),
    ...numbers.map((a) => el('tr', {}, el('th', { textContent: a }), ...numbers.map((b) => {
      const status = factStatus(facts, factKey(op, a, b));
      const cell = el('td', { textContent: value(a, b), tabIndex: 0, className: status });
      const pick = () => {
        marked?.classList.remove('on');
        marked = cell;
        cell.classList.add('on');
        note.textContent = `${family(op, a, b).map((s) => s.replaceAll(' ', '\u00a0')).join('  · ')}\n💡 ${trick(op, a, b)}`;
      };
      cell.onclick = pick;
      cell.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
      return cell;
    }))));
  return el('div', { className: 'table-wrap' }, table);
}

export const mapKey = () => el('p', { className: 'map-key' },
  ...[['known', 'Known'], ['learning', 'Learning'], ['weak', 'Practise']].map(([cls, text]) => el('span', { className: cls, textContent: text })));

function tableSection(title, op, size, facts, hint) {
  const note = el('p', { className: 'fact', textContent: hint });
  return el('details', {}, el('summary', { textContent: title }), note, factGrid(op, size, facts, note), mapKey());
}

function worker() {
  const field = (value, label) => {
    const input = el('input', { type: 'text', inputMode: 'numeric', maxLength: 6, value });
    input.setAttribute('aria-label', label);
    return input;
  };
  const first = field('478', 'First number');
  const second = field('36', 'Second number');
  const op = el('select', {}, ...['+', '−', '×', '÷'].map((o) => el('option', { textContent: o })));
  op.value = '×';
  op.setAttribute('aria-label', 'Operation');
  const out = el('div', { className: 'worked' });
  out.setAttribute('aria-live', 'polite');

  const show = () => {
    const [a, b] = [first, second].map((i) => i.value.trim());
    if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) return out.replaceChildren(el('p', { textContent: 'Type two whole numbers.' }));
    const { answer, remainder, steps, check } = breakdown(Number(a), op.value, Number(b));
    out.replaceChildren(
      el('ol', {}, ...steps.map((s) => el('li', { textContent: s }))),
      ...(answer === null ? [] : [
        el('p', { className: 'fact', textContent: `Answer: ${fmt(answer)}${remainder ? ` remainder ${fmt(remainder)}` : ''}` }),
        el('p', { textContent: `Check it backwards: ${check}` }),
      ]));
  };
  for (const control of [first, second, op]) control.oninput = show;
  show();
  return el('details', {}, el('summary', { textContent: 'Break down a big sum' }),
    el('div', { className: 'sum-row' }, first, op, second), out);
}

export function mountTables(host, facts = {}) {
  host.replaceChildren(
    tableSection('Addition table', '+', 10, facts, 'Tap a number to see its fact family and a trick.'),
    tableSection('Multiplication table', '×', 12, facts, 'Tap a number to see its fact family and a trick.'),
    worker());
}
