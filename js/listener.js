/* Arrr Matey! listener
 * Wraps the browser's speech recognition (Chrome, Edge, Safari) for one word at a time.
 */
(function (root) {
  'use strict';

  const SR = root.SpeechRecognition || root.webkitSpeechRecognition;
  let active = null;

  const supported = () => !!SR;

  // Resolves with { finals: [{ t, c }], interims: [string], error }
  // onState gets: starting, listening, hearing (plus the words so far, once there are some), thinking
  function listen(onState) {
    onState = onState || function () {};
    return new Promise((resolve) => {
      if (!SR) { resolve({ finals: [], interims: [], error: 'unsupported' }); return; }

      const rec = new SR();
      rec.lang = 'en-US';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 5;

      const finals = [];
      const interims = [];
      let error = null;
      let settled = false;
      let hearing = false;
      let hardStop = null;
      let afterSpeech = null;

      const settle = () => {
        if (settled) return;
        settled = true;
        clearTimeout(hardStop);
        clearTimeout(afterSpeech);
        active = null;
        try { rec.abort(); } catch (e) { /* already stopped */ }
        resolve({ finals, interims, error });
      };
      const stopSoon = (wait) => {
        try { rec.stop(); } catch (e) { /* already stopped */ }
        setTimeout(settle, wait);
      };

      rec.onaudiostart = () => { if (!hearing) onState('listening'); };
      rec.onspeechstart = () => { hearing = true; onState('hearing'); };
      rec.onspeechend = () => {
        onState('thinking');
        afterSpeech = setTimeout(() => stopSoon(1200), 1500);
      };
      rec.onresult = (ev) => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          if (res.isFinal) {
            for (let j = 0; j < res.length; j++) finals.push({ t: res[j].transcript, c: res[j].confidence });
          } else if (res[0] && res[0].transcript) {
            interims.push(res[0].transcript);
            hearing = true;
            onState('hearing', res[0].transcript);
          }
        }
        if (finals.length) settle();
      };
      rec.onerror = (ev) => {
        if (ev.error !== 'aborted' && ev.error !== 'no-speech') error = ev.error;
        settle();
      };
      rec.onend = settle;

      hardStop = setTimeout(() => stopSoon(1200), 8000);
      active = { stop: () => stopSoon(1500) };

      onState('starting');
      try { rec.start(); } catch (e) { error = 'start-failed'; settle(); }
    });
  }

  const stop = () => { if (active) active.stop(); };
  const isActive = () => !!active;

  root.Listener = { supported, listen, stop, isActive };
})(window);
