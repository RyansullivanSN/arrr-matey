/* Arrr Matey! game */
(function () {
  'use strict';

  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const VOYAGE_LEN = 10;
  const MAX_TRIES = 3;
  const UNLOCK_STARS = 15; // stars needed on an island to open the next one
  const STORE_KEY = 'arrr-matey-v2';

  // Ranks go by total stars (best stars on every word, 771 in all).
  const RANKS = [
    { at: 0, name: 'Rookie', icon: '🪣' },
    { at: 15, name: 'Sailor', icon: '⛵' },
    { at: 45, name: 'Pirate', icon: '🏴‍☠️' },
    { at: 100, name: 'First Mate', icon: '🧭' },
    { at: 180, name: 'Treasure Hunter', icon: '🗝️' },
    { at: 300, name: 'Pirate Captain', icon: '⚓' },
    { at: 500, name: 'Pirate Legend', icon: '👑' },
  ];

  const GRAND = {
    id: 'grand', name: 'Grand Voyage', landmark: '🧭', label: 'All the R sounds',
    sample: 'a little of everything', tip: 'Growl like a pirate: rrrr!',
  };
  const ROUTE = WORDS.islands.concat([GRAND]); // the order islands unlock in

  const PROMPTS = [
    'Ahoy! Can you say this one?',
    'Read it and say it, matey!',
    'Your turn, pirate!',
    'Say it loud and proud!',
    'Arrr! What word is this?',
    'Ready? Give it a try!',
  ];

  const LINES = {
    great: {
      titles: ['Shiver me timbers!', 'Arrr-mazing!', 'Perfect R!', 'Treasure-worthy!', 'Ahoy, superstar!'],
      tips: ['That R was ROARING!', 'You sound like a real pirate!', 'Squawk! Perfect!', 'What a strong R!'],
      bubble: 'Squawk!! 🎉',
    },
    good: { titles: ['Nice one!', 'Good job, matey!', 'Great try!'], bubble: 'Nice!' },
    oops: { titles: ['So close!', 'Almost!'], bubble: 'Ooh, close!' },
    miss: { titles: ['Hmm…', 'One more time!', "Let's try again!"], bubble: 'Hmm…' },
    brave: {
      titles: ['Brave try!', 'Good effort!'],
      tips: ["That's a tricky one. We'll practice it again soon!", 'Tricky! Rory will bring this one back later.'],
      bubble: 'Good try!',
    },
  };

  const HELP = {
    quiet: ["I didn't hear you", "Rory's ears were open, but no talking came through. Get close and say it loud! If this keeps happening, check that the microphone is on."],
    'not-allowed': ['Rory needs the microphone', 'Allow the microphone for this page, then tap the red button again.'],
    'service-not-allowed': ["Rory can't listen yet", 'On an iPad or iPhone, turn on Dictation in Settings, then General, then Keyboard. Then allow the microphone and try again.'],
    'network': ['Rory needs the internet', 'Listening uses the internet. Check the Wi-Fi and try again.'],
    'audio-capture': ['No microphone found', 'Make sure a microphone is connected, then try again.'],
    'language-not-supported': ["Rory can't listen yet", 'This browser does not support English listening. Try Chrome or Safari.'],
    'start-failed': ['Oops!', 'Something got stuck. Tap the red button to try again.'],
    'unsupported': ["This browser can't listen", 'On an iPad or iPhone, use Safari. On a computer or Android tablet, use Chrome.'],
  };
  // iPhones and iPads can't listen inside a Home Screen web app, only in Safari itself.
  if (navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)) {
    HELP['service-not-allowed'] = HELP['not-allowed'] =
      ["Rory can't listen here", 'Open the game in Safari instead. Then add it to the Home Screen again with “Open as Web App” turned off.'];
  }

  // ---------- Saved progress ----------
  const store = (() => {
    const base = { best: {}, seen: {}, sound: true, voyages: 0, lastIsland: null };
    try { return Object.assign(base, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); }
    catch (e) { return base; }
  })();
  delete store.coins; // older versions kept coins as well as stars
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* private mode */ } };

  const wordsFor = (id) => (id === 'grand' ? WORDS.all : WORDS.islands.find((i) => i.id === id).words);
  const islandInfo = (id) => ROUTE.find((i) => i.id === id);
  const starsIn = (words) => words.reduce((n, w) => n + (store.best[w.word] || 0), 0);
  const totalStars = () => starsIn(WORDS.all);
  const islandStars = (id) => starsIn(wordsFor(id));
  const rankFor = (stars) => RANKS.reduce((r, k) => (stars >= k.at ? k : r), RANKS[0]);
  const nextRank = (stars) => RANKS.find((k) => k.at > stars) || null;

  // The first island is always open. Each one after opens when the one before has enough stars.
  function isUnlocked(id) {
    const i = ROUTE.findIndex((x) => x.id === id);
    return i <= 0 || islandStars(ROUTE[i - 1].id) >= UNLOCK_STARS;
  }

  let shownStars = totalStars();

  // ---------- Helpers ----------
  function hl(word) {
    return Array.from(word).map((ch) => (ch === 'r' ? '<span class="r">r</span>' : esc(ch))).join('');
  }

  function renderChips() {
    $$('.star-count').forEach((el) => { el.textContent = shownStars; });
    const r = rankFor(totalStars());
    $$('.rank-chip').forEach((el) => { el.innerHTML = `<span class="rank-icon">${r.icon}</span>${esc(r.name)}`; });
    $$('.sound-toggle').forEach((b) => {
      b.classList.toggle('muted', !store.sound);
      b.setAttribute('aria-label', store.sound ? 'Turn sound off' : 'Turn sound on');
    });
  }

  function show(name) {
    $$('.screen').forEach((s) => {
      const on = s.id === 'screen-' + name;
      s.hidden = !on;
      if (on) { s.classList.remove('enter'); void s.offsetWidth; s.classList.add('enter'); }
    });
    document.body.dataset.screen = name;
    renderChips();
  }

  function restart(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  // ---------- Title ----------
  $('#btn-sail').addEventListener('click', () => {
    Sound.unlock();
    Sound.sfx.tap();
    openMap();
  });
  if (!Listener.supported()) $('#compat-note').hidden = false;

  $$('.sound-toggle').forEach((b) => b.addEventListener('click', () => {
    store.sound = !store.sound;
    save();
    Sound.setEnabled(store.sound);
    Sound.unlock();
    Sound.sfx.tap();
    renderChips();
  }));

  // ---------- Map ----------
  function openMap() {
    shownStars = totalStars();
    renderMap();
    show('map');
    requestAnimationFrame(() => {
      drawMapPath();
      const here = $('.island.here') || $$('.island:not(.locked)').pop();
      if (here) here.scrollIntoView({ block: 'center' });
    });
  }

  function renderMap() {
    const list = $('#island-list');
    list.innerHTML = '<svg class="map-path" id="map-path" aria-hidden="true"><path/></svg>';
    ROUTE.forEach((isl, idx) => {
      const words = wordsFor(isl.id);
      const stars = islandStars(isl.id);
      const max = words.length * 3;
      const pct = stars / max;
      const open = isUnlocked(isl.id);
      const prev = ROUTE[idx - 1];
      const need = prev ? Math.max(0, UNLOCK_STARS - islandStars(prev.id)) : 0;
      const here = open && store.lastIsland === isl.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'island' + (idx % 2 ? ' flip' : '') + (isl.id === 'grand' ? ' grand' : '') + (here ? ' here' : '') + (open ? '' : ' locked');
      btn.style.setProperty('--d', idx * 70 + 'ms');
      btn.setAttribute('aria-label', open
        ? `${isl.name}: ${isl.label}. ${stars} of ${max} stars.`
        : `${isl.name} is locked. Earn ${need} more stars on ${prev.name} to open it.`);
      btn.innerHTML = `
        <span class="island-art">
          <svg class="island-ring" viewBox="0 0 120 120" aria-hidden="true">
            <circle class="ring-bg" cx="60" cy="60" r="54"/>
            <circle class="ring-fg" cx="60" cy="60" r="54" style="stroke-dashoffset:${(339.3 * (1 - pct)).toFixed(1)}"/>
          </svg>
          <span class="island-land"></span>
          <span class="island-landmark" aria-hidden="true">${open ? isl.landmark : '🔒'}</span>
          ${here ? '<span class="island-here" aria-hidden="true"><svg class="ship"><use href="#ship"/></svg></span>' : ''}
        </span>
        <span class="island-sign">
          <span class="island-name">${esc(isl.name)}</span>
          <span class="island-label">${esc(isl.label)}</span>
          <span class="island-sample">${hl(isl.sample)}</span>
          ${open
            ? `<span class="island-progress">
                 <span class="island-bar"><span style="width:${(pct * 100).toFixed(1)}%"></span></span>
                 <span class="island-count"><svg><use href="#star"/></svg>${stars} / ${max}</span>
               </span>`
            : `<span class="island-lock">🔒 Earn ${need} more <svg><use href="#star"/></svg> on ${esc(prev.name)}</span>`}
        </span>`;
      btn.addEventListener('click', () => {
        if (!open) {
          Sound.sfx.oops();
          restart(btn, 'nope');
          return;
        }
        Sound.sfx.tap();
        startVoyage(isl.id);
      });
      list.appendChild(btn);
    });
  }

  function drawMapPath() {
    const list = $('#island-list');
    const svg = $('#map-path');
    if (!svg || $('#screen-map').hidden) return;
    const pts = $$('.island', list).map((isl) => {
      const art = $('.island-art', isl);
      return [isl.offsetLeft + art.offsetLeft + art.offsetWidth / 2, isl.offsetTop + art.offsetTop + art.offsetHeight / 2];
    });
    svg.setAttribute('width', list.offsetWidth);
    svg.setAttribute('height', list.scrollHeight);
    let d = '';
    pts.forEach(([x, y], i) => {
      if (i === 0) { d = `M${x} ${y}`; return; }
      const [px, py] = pts[i - 1];
      const my = (py + y) / 2;
      d += ` C${px} ${my} ${x} ${my} ${x} ${y}`;
    });
    $('path', svg).setAttribute('d', d);
  }

  $('#map-home').addEventListener('click', () => { Sound.sfx.tap(); show('title'); });

  // ---------- Voyage ----------
  let voyage = null;
  const current = () => voyage.words[voyage.i];
  const isLast = () => voyage.i >= voyage.words.length - 1;

  function pickWords(pool, n) {
    // Words he hasn't tried, or hasn't nailed yet, come up first.
    return shuffle(
      pool
        .map((w) => ({ w, s: (store.best[w.word] == null ? -1 : store.best[w.word]) + (store.seen[w.word] || 0) * 0.2 + Math.random() * 1.6 }))
        .sort((a, b) => a.s - b.s)
        .slice(0, n)
        .map((x) => x.w)
    );
  }

  function startVoyage(id) {
    const pool = wordsFor(id);
    voyage = {
      id,
      words: pickWords(pool, Math.min(VOYAGE_LEN, pool.length)),
      i: 0,
      results: [],
      tries: 0,
      best: 0,
      starsAtStart: totalStars(),
      rankAtStart: rankFor(totalStars()),
      lockedAtStart: ROUTE.filter((x) => !isUnlocked(x.id)).map((x) => x.id),
    };
    store.lastIsland = id;
    save();
    shownStars = totalStars();
    show('play');
    loadWord();
  }

  function loadWord() {
    const e = current();
    voyage.tries = 0;
    voyage.best = 0;
    $('#card-emoji').textContent = e.emoji;
    const word = $('#card-word');
    word.innerHTML = hl(e.word);
    word.setAttribute('aria-label', e.word);
    $('#card').className = 'card';
    restart($('#card'), 'pop-in');
    fitWord();
    setBubble(voyage.i === 0 ? `Welcome to ${islandInfo(voyage.id).name}! Say this word!` : pick(PROMPTS));
    hideSheet();
    setMic('idle');
    renderProgress();
  }

  function fitWord() {
    const el = $('#card-word');
    el.style.fontSize = '';
    const max = $('#card').clientWidth - 48;
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > max && size > 22) {
      size -= 2;
      el.style.fontSize = size + 'px';
    }
  }

  function renderProgress() {
    const wrap = $('#voyage-progress');
    wrap.innerHTML = '';
    voyage.words.forEach((w, i) => {
      const pip = document.createElement('span');
      pip.className = 'pip';
      if (i < voyage.i) pip.classList.add('s' + (voyage.results[i] || 0));
      else if (i === voyage.i) pip.classList.add('now');
      wrap.appendChild(pip);
    });
  }

  function setBubble(text) {
    const b = $('#bubble');
    if (b.textContent === text) return;
    b.textContent = text;
    restart(b, 'bump');
  }

  function hopRory() { restart($('#rory'), 'hop'); }

  // ---------- Listening ----------
  // The mic button and label make it clear what Rory is doing:
  //   idle      red button, "Tap and say it!"
  //   listening ears open, nothing heard yet: rings pulse, "Say it now!"
  //   hearing   sound is coming in: green, bars jump, and the words appear as they're heard
  //   thinking  done talking: "Thinking…"
  let micBusy = false;

  const MIC_TEXT = {
    idle: 'Tap and say it!',
    starting: 'Get ready…',
    listening: 'Say it now!',
    hearing: 'I hear you!',
    thinking: 'Thinking…',
  };

  function setMic(state, words) {
    const btn = $('#btn-mic');
    btn.dataset.state = state;
    $('#mic-label').textContent = MIC_TEXT[state] || MIC_TEXT.idle;
    btn.setAttribute('aria-label', state === 'idle' ? 'Start talking' : 'Stop listening');
    const idle = state === 'idle';
    $('#btn-hear').disabled = !idle;
    $('#btn-skip').disabled = !idle;
    const heard = $('#mic-heard');
    if (idle || state === 'starting') heard.textContent = '';
    if (words && Scoring.norm(words)) heard.innerHTML = `“${esc(Scoring.norm(words))}”`;
    if (state === 'listening') setBubble("I'm listening… say it now!");
    if (state === 'hearing') setBubble('Ooh, I hear you!');
  }

  async function listen() {
    if (micBusy) { Listener.stop(); return; }
    if (!Listener.supported()) { showHelp('unsupported'); return; }
    micBusy = true;
    Voice.stop();
    $('#btn-hear').classList.remove('talking');
    Sound.unlock();
    Sound.sfx.listen();
    hideSheet();
    const heard = await Listener.listen(setMic);
    micBusy = false;
    setMic('idle');
    if (!voyage || $('#screen-play').hidden) return;
    if (heard.error && HELP[heard.error]) { showHelp(heard.error); return; }
    handleResult(Scoring.grade(current(), heard));
  }

  $('#btn-mic').addEventListener('click', listen);

  // "Hear it" is the one place Rory talks: he says the word when asked.
  function hearWord() {
    const e = current();
    Sound.unlock();
    setBubble(`Listen: “${e.word}”`);
    hopRory();
    const btn = $('#btn-hear');
    btn.classList.add('talking');
    Voice.say(e.word, { rate: 0.75 }).then(() => btn.classList.remove('talking'));
  }

  $('#btn-hear').addEventListener('click', hearWord);
  $('#sheet-hear').addEventListener('click', hearWord);
  if (!Voice.supported()) { $('#btn-hear').hidden = true; $('#sheet-hear').hidden = true; }

  $('#btn-skip').addEventListener('click', () => {
    if (micBusy) return;
    Sound.sfx.tap();
    const e = current();
    if (voyage.tries === 0) store.seen[e.word] = (store.seen[e.word] || 0) + 1;
    save();
    nextWord();
  });

  // ---------- Results ----------
  function handleResult(r) {
    const e = current();
    if (r.kind === 'silence') { showHelp('quiet'); return; } // not his fault, so it isn't a try

    voyage.tries++;
    if (voyage.tries === 1) store.seen[e.word] = (store.seen[e.word] || 0) + 1;

    let kind = r.kind;
    let stars = r.stars;
    if (stars === 0 && voyage.tries >= MAX_TRIES && voyage.best === 0) { kind = 'brave'; stars = 1; }

    // Stars only count once per word: beating your best on a word adds the difference.
    const before = store.best[e.word] || 0;
    const gain = Math.max(0, stars - before);
    voyage.best = Math.max(voyage.best, stars);
    store.best[e.word] = Math.max(before, stars);
    save();

    showSheet(kind, r, stars, gain);
  }

  function tipFor(kind, r, e) {
    const isl = islandInfo(e.island);
    if (kind === 'great' || kind === 'brave') return pick(LINES[kind].tips);
    if (kind === 'good') {
      if (r.reason === 'almost') return `So close! I also heard “${esc(r.slip)}.” Make the R extra growly for 3 stars!`;
      return 'Almost perfect! Say it nice and clear for 3 stars.';
    }
    if (kind === 'oops') {
      const type = Scoring.slipType(e.word, r.slip);
      let how = isl.tip;
      if (type === 'w' && ['start', 'blends', 'middle'].indexOf(e.island) !== -1) how = 'Keep your lips still (no kissy face!) and growl the R.';
      if (type === 'l') how = 'Pull your tongue back (not an L!) and growl: rrrr.';
      if (type === 'dropped') how = `Don't forget the R! ${isl.tip}`;
      return `Let's make it “<b>${esc(e.word)}</b>,” not “${esc(r.slip)}.” ${esc(how)}`;
    }
    const extra = voyage.tries >= 2 ? ' Tap “Hear it” to hear me say it first.' : '';
    return `I heard you, but it didn't sound like “${esc(e.word)}.” Let's try again!${extra}`;
  }

  function showSheet(kind, r, stars, gain) {
    const e = current();
    const sheet = $('#sheet');
    const L = LINES[kind];
    sheet.dataset.kind = kind;
    $('#sheet-title').textContent = pick(L.titles);
    $('#sheet-heard').innerHTML = r.heard ? `I heard: <b>“${esc(r.heard)}”</b>` : '';
    $('#sheet-tip').innerHTML = tipFor(kind, r, e);

    const pass = kind === 'great' || kind === 'good' || kind === 'brave';
    const canMoveOn = pass || voyage.best > 0; // already earned stars on an earlier try
    const hearBtn = $('#sheet-hear');
    const againBtn = $('#sheet-again');
    const nextBtn = $('#sheet-next');
    hearBtn.hidden = canMoveOn || !Voice.supported();
    againBtn.hidden = kind === 'brave';
    nextBtn.hidden = !canMoveOn;
    againBtn.textContent = kind === 'great' ? 'Again' : kind === 'good' ? 'Go for 3!' : 'Try again';
    againBtn.className = 'btn ' + (canMoveOn ? 'btn-secondary' : 'btn-primary');
    nextBtn.textContent = isLast() ? 'Finish!' : 'Next';
    delete againBtn.dataset.help;

    const starEls = $$('.star', $('#sheet-stars'));
    starEls.forEach((s) => s.classList.remove('on'));
    openSheet();

    setBubble(L.bubble);
    hopRory();

    const card = $('#card');
    if (kind === 'great') restart(card, 'great');
    else if (kind === 'oops' || kind === 'miss') { restart(card, 'shake'); Sound.sfx.oops(); }

    starEls.forEach((s, i) => {
      if (i < stars) setTimeout(() => { s.classList.add('on'); Sound.sfx.star(i); }, 280 + i * 230);
    });
    const after = 280 + stars * 230;
    if (gain > 0) setTimeout(() => flyStars(gain, starEls.slice(stars - gain, stars), $('#play-stars')), after);
    if (kind === 'great') setTimeout(() => confetti(window.innerWidth / 2, window.innerHeight * 0.4), after - 100);
    setTimeout(() => (canMoveOn ? nextBtn : againBtn).focus({ preventScroll: true }), 450);
  }

  function showHelp(code) {
    const [title, text] = HELP[code] || HELP['start-failed'];
    const sheet = $('#sheet');
    sheet.dataset.kind = 'help';
    $('#sheet-title').textContent = title;
    $('#sheet-heard').textContent = code === 'quiet' ? 'No talking came through' : '';
    $('#sheet-tip').textContent = text;
    $('#sheet-hear').hidden = true;
    $('#sheet-next').hidden = true;
    const again = $('#sheet-again');
    again.hidden = false;
    again.textContent = code === 'quiet' ? 'Try again' : 'OK';
    again.className = 'btn btn-primary';
    if (code !== 'quiet') again.dataset.help = '1'; else delete again.dataset.help;
    openSheet();
    setBubble(code === 'quiet' ? 'I didn’t hear anything!' : 'Squawk? 🤔');
    hopRory();
  }

  function openSheet() {
    const s = $('#sheet');
    s.classList.add('open');
    s.setAttribute('aria-hidden', 'false');
  }
  function hideSheet() {
    const s = $('#sheet');
    s.classList.remove('open');
    s.setAttribute('aria-hidden', 'true');
  }
  const sheetOpen = () => $('#sheet').classList.contains('open');

  $('#sheet-again').addEventListener('click', (ev) => {
    Sound.sfx.tap();
    if (ev.currentTarget.dataset.help) { hideSheet(); setBubble(pick(PROMPTS)); return; }
    listen();
  });
  $('#sheet-next').addEventListener('click', () => { Sound.sfx.tap(); nextWord(); });

  function nextWord() {
    voyage.results[voyage.i] = voyage.best;
    if (isLast()) { finishVoyage(); return; }
    voyage.i++;
    loadWord();
  }

  $('#play-back').addEventListener('click', () => {
    Listener.stop();
    Voice.stop();
    hideSheet();
    Sound.sfx.tap();
    openMap();
  });

  // ---------- Voyage done ----------
  function finishVoyage() {
    hideSheet();
    store.voyages++;
    save();

    const total = totalStars();
    const newStars = total - voyage.starsAtStart;
    const starsWon = voyage.results.reduce((a, b) => a + (b || 0), 0);
    const maxStars = voyage.words.length * 3;
    const ratio = starsWon / maxStars;

    $('#done-title').textContent = ratio >= 0.85 ? 'Legendary voyage!' : ratio >= 0.6 ? 'Great voyage!' : 'Voyage complete!';
    $('#done-new-count').textContent = '0';
    $('#done-new-label').textContent = newStars === 1 ? 'new star' : 'new stars';
    $('#done-stars').textContent = newStars > 0
      ? `You got ${starsWon} of ${maxStars} stars this voyage.`
      : `You got ${starsWon} of ${maxStars} stars. Beat your best on a word to earn new stars!`;

    const opened = voyage.lockedAtStart.filter((id) => isUnlocked(id)).map(islandInfo);
    const unlock = $('#done-unlock');
    unlock.hidden = !opened.length;
    unlock.innerHTML = opened.map((i) => `<span class="unlock-icon">${i.landmark}</span> New island open: <b>${esc(i.name)}</b>!`).join('<br>');

    const rank = rankFor(total);
    const next = nextRank(total);
    const rankedUp = rank.at > voyage.rankAtStart.at;
    const fill = next ? ((total - rank.at) / (next.at - rank.at)) * 100 : 100;
    $('#done-rank').innerHTML = `
      <div class="rank-row"><span class="rank-icon">${rank.icon}</span>${esc(rank.name)}
        <span class="rank-next">${next ? `${next.at - total} stars to ${esc(next.name)}` : 'Top rank!'}</span></div>
      <div class="rank-bar"><div class="rank-fill" id="rank-fill"></div></div>
      ${rankedUp ? `<div class="rank-up">New rank: ${esc(rank.name)}! ${rank.icon}</div>` : ''}`;

    const practice = voyage.words.filter((w, i) => (voyage.results[i] || 0) < 2);
    $('#done-practice').innerHTML = practice.length
      ? `<div class="done-sub">Practice these next time:</div>
         <div class="practice-words">${practice.map((w) => `<span class="pw"><span aria-hidden="true">${w.emoji}</span><span>${hl(w.word)}</span></span>`).join('')}</div>`
      : '';

    show('done');
    const chest = $('#chest');
    chest.classList.remove('open', 'wiggle');
    void chest.offsetWidth;
    chest.classList.add('wiggle');
    setTimeout(() => {
      chest.classList.add('open');
      if (rankedUp || opened.length) Sound.sfx.rankUp(); else Sound.sfx.fanfare();
      const r = chest.getBoundingClientRect();
      confetti(r.left + r.width / 2, r.top + r.height * 0.4, true);
      countUp($('#done-new-count'), newStars, 900);
      requestAnimationFrame(() => { $('#rank-fill').style.width = fill.toFixed(1) + '%'; });
    }, calm ? 0 : 900);
  }

  function countUp(el, to, ms) {
    if (calm || to <= 0) { el.textContent = to; return; }
    const t0 = performance.now();
    let last = -1;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      const v = Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (v !== last) { el.textContent = v; if (v > last && v % 3 === 0) Sound.sfx.coin(); last = v; }
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  $('#done-map').addEventListener('click', () => { Sound.sfx.tap(); openMap(); });
  $('#done-again').addEventListener('click', () => { Sound.sfx.tap(); startVoyage(voyage.id); });

  // ---------- Effects ----------
  // New stars fly from the result up to the star counter.
  function flyStars(n, fromEls, toEl) {
    const b = toEl.getBoundingClientRect();
    const tx = b.left + 24;
    const ty = b.top + b.height / 2;
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        const from = (fromEls[i] || fromEls[0]).getBoundingClientRect();
        const sx = from.left + from.width / 2;
        const sy = from.top + from.height / 2;
        const s = document.createElement('div');
        s.className = 'fly-star';
        s.innerHTML = '<svg><use href="#star"/></svg>';
        document.body.appendChild(s);
        const arrive = () => {
          s.remove();
          shownStars++;
          renderChips();
          restart(toEl, 'bump');
          Sound.sfx.coin();
        };
        if (calm || !s.animate) { arrive(); return; }
        const wob = (Math.random() - 0.5) * 100;
        s.animate([
          { transform: `translate(${sx}px, ${sy}px) translate(-50%, -50%) scale(1)`, opacity: 1 },
          { transform: `translate(${sx + (tx - sx) * 0.35 + wob}px, ${sy + (ty - sy) * 0.35 - 80}px) translate(-50%, -50%) scale(1.3) rotate(90deg)`, opacity: 1, offset: 0.4 },
          { transform: `translate(${tx}px, ${ty}px) translate(-50%, -50%) scale(.55) rotate(200deg)`, opacity: 1 },
        ], { duration: 800, easing: 'cubic-bezier(.4, 0, .3, 1)' }).onfinish = arrive;
      }, i * 170);
    }
  }

  function confetti(x, y, withStars) {
    if (calm || !document.body.animate) return;
    const colors = ['#ffc83a', '#ef3e4a', '#22a862', '#14a6b0', '#8e6cf0', '#ff8a3d', '#ffffff'];
    const n = withStars ? 46 : 34;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('div');
      const isStar = withStars && i % 3 === 0;
      p.className = isStar ? 'confetti confetti-star' : 'confetti';
      if (isStar) p.innerHTML = '<svg><use href="#star"/></svg>';
      else {
        const size = 8 + Math.random() * 7;
        p.style.width = size + 'px';
        p.style.height = size * 1.4 + 'px';
        p.style.background = colors[i % colors.length];
      }
      document.body.appendChild(p);
      const ang = Math.random() * Math.PI * 2;
      const pow = 140 + Math.random() * 220;
      const vx = Math.cos(ang) * pow;
      const vy = Math.sin(ang) * pow - 160;
      const rot = (Math.random() - 0.5) * 900;
      p.animate([
        { transform: `translate(${x}px, ${y}px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${x + vx * 0.7}px, ${y + vy * 0.7}px) rotate(${rot * 0.6}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${x + vx}px, ${y + vy + 420}px) rotate(${rot}deg)`, opacity: 0 },
      ], { duration: 1400 + Math.random() * 700, easing: 'cubic-bezier(.2, .7, .4, 1)' }).onfinish = () => p.remove();
    }
  }

  // ---------- Keyboard (for computers) ----------
  document.addEventListener('keydown', (ev) => {
    if (document.body.dataset.screen !== 'play' || ev.repeat) return;
    if (ev.code === 'Space' || ev.code === 'Enter') {
      // A focused button already handles Space and Enter on its own.
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
      ev.preventDefault();
      if (sheetOpen()) {
        const primary = $$('#sheet .btn-primary').find((b) => !b.hidden);
        if (primary) primary.click();
      } else {
        listen();
      }
    }
  });

  // ---------- Housekeeping ----------
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { Listener.stop(); Voice.stop(); }
  });
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (document.body.dataset.screen === 'play' && voyage) fitWord();
      if (document.body.dataset.screen === 'map') drawMapPath();
    }, 120);
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { if (voyage) fitWord(); drawMapPath(); });
  }

  Sound.setEnabled(store.sound);
  save();
  renderChips();

  // Game is ready: fade out the loading screen.
  const splash = document.getElementById('splash');
  if (splash) {
    splash.classList.add('gone');
    setTimeout(() => splash.remove(), 400);
  }

  // For checking the game in a browser without a microphone.
  window.__arrr = {
    grade: (text) => handleResult(Scoring.grade(current(), text ? { finals: [{ t: text, c: 0.9 }], interims: [] } : { finals: [], interims: [] })),
    hear: (state, words) => setMic(state, words),
    start: startVoyage,
    store,
  };
})();
