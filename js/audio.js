/* Arrr Matey! sounds
 * Sound effects are made on the fly with Web Audio, so there are no files to load.
 * Rory's voice uses the browser's built-in text-to-speech.
 */
(function (root) {
  'use strict';

  let ctx = null;
  let master = null;
  let on = true;

  function unlock() {
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function tone(freq, at, dur, opt) {
    opt = opt || {};
    if (!on || !ctx) return;
    const t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opt.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opt.to) osc.frequency.exponentialRampToValueAtTime(opt.to, t0 + dur);
    const peak = opt.gain == null ? 0.18 : opt.gain;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  const sfx = {
    tap() { tone(660, 0, 0.07, { type: 'triangle', gain: 0.1 }); },
    listen() { tone(523, 0, 0.09, { type: 'triangle' }); tone(784, 0.08, 0.12, { type: 'triangle' }); },
    star(i) {
      const f = [784, 988, 1319][i] || 1319;
      tone(f, 0, 0.25, { type: 'triangle', gain: 0.2 });
      tone(f * 2, 0.01, 0.16, { gain: 0.05 });
    },
    coin() { tone(1568, 0, 0.06, { type: 'square', gain: 0.045 }); tone(2093, 0.06, 0.18, { type: 'square', gain: 0.045 }); },
    oops() { tone(440, 0, 0.16, { to: 370, gain: 0.14 }); tone(370, 0.15, 0.26, { to: 294, gain: 0.14 }); },
    fanfare() {
      [523, 659, 784].forEach((f, i) => tone(f, i * 0.13, 0.22, { type: 'triangle', gain: 0.18 }));
      tone(1047, 0.42, 0.7, { type: 'triangle', gain: 0.2 });
      tone(784, 0.42, 0.7, { gain: 0.1 });
    },
    rankUp() {
      [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.2, { type: 'triangle', gain: 0.18 }));
      tone(1319, 0.55, 0.8, { type: 'triangle', gain: 0.2 });
      tone(1047, 0.55, 0.8, { gain: 0.12 });
    },
  };

  // ---------- Rory's voice ----------
  const synth = root.speechSynthesis || null;
  const PREFERRED = ['Samantha', 'Google US English', 'Microsoft Jenny', 'Microsoft Aria', 'Ava', 'Allison', 'Karen', 'Moira'];
  let voice = null;

  function chooseVoice() {
    if (!synth) return null;
    const voices = synth.getVoices();
    if (!voices.length) return null;
    for (const name of PREFERRED) {
      const v = voices.find((x) => x.name.indexOf(name) !== -1 && /^en/i.test(x.lang));
      if (v) return v;
    }
    return voices.find((x) => /en[-_]US/i.test(x.lang)) || voices.find((x) => /^en/i.test(x.lang)) || null;
  }
  if (synth) synth.onvoiceschanged = () => { voice = chooseVoice(); };

  function say(text, opt) {
    opt = opt || {};
    return new Promise((resolve) => {
      if (!synth || !on) { resolve(); return; }
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      voice = voice || chooseVoice();
      if (voice) u.voice = voice;
      u.lang = 'en-US';
      u.rate = opt.rate || 0.85;
      u.pitch = opt.pitch || 1.15;
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      u.onend = finish;
      u.onerror = finish;
      synth.speak(u);
      setTimeout(finish, 5000);
    });
  }

  root.Sound = {
    unlock,
    sfx,
    setEnabled(v) { on = !!v; if (!on && synth) synth.cancel(); },
  };
  root.Voice = {
    say,
    stop() { if (synth) synth.cancel(); },
    supported: () => !!synth,
  };
})(window);
