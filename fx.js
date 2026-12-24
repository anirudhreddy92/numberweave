// Sounds (synthesised, no files), vibration and confetti.

let audio = null;

const TUNES = {
  place: [[440, 0.05]],
  good: [[523, 0.08], [784, 0.12]],
  bad: [[196, 0.16]],
  win: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.28]],
};
const BUZZ = { place: 8, good: 20, bad: [40, 40, 40], win: [30, 50, 30, 50, 80] };

export function feedback(kind, settings) {
  if (settings.buzz) navigator.vibrate?.(BUZZ[kind]);
  if (!settings.sound) return;
  try {
    audio ??= new AudioContext();
    audio.resume();
    let at = audio.currentTime;
    for (const [freq, length] of TUNES[kind]) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + length);
      osc.connect(gain).connect(audio.destination);
      osc.start(at);
      osc.stop(at + length);
      at += length * 0.8;
    }
  } catch { /* no audio available */ }
}

export function confetti(host) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colours = ['#ff8a5b', '#ffd166', '#06d6a0', '#4cc9f0', '#f72585'];
  for (let i = 0; i < 70; i++) {
    const bit = document.createElement('i');
    bit.className = 'confetti';
    bit.style.left = `${Math.random() * 100}vw`;
    bit.style.background = colours[i % colours.length];
    bit.style.animationDelay = `${Math.random() * 0.5}s`;
    bit.style.animationDuration = `${1.6 + Math.random() * 1.4}s`;
    bit.onanimationend = () => bit.remove();
    host.append(bit);
  }
}
