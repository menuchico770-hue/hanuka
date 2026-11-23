// ===== משחקים =====
// כל משחק מחזיר "מנוע" שמקבל מסגרת (stage) ומדווח על תשובות.
(function () {
  const C = window.CONTENT;

  // ---------- יוצרי שאלות ----------
  function syllable(base, vowel) { return vowel.make(base); }

  function syllableOptions(n) {
    // צירופים עם צלילים שונים זה מזה
    const out = [], usedSounds = new Set();
    let guard = 0;
    while (out.length < n && guard++ < 500) {
      const b = H.pick(C.COMBO_LETTERS), v = H.pick(C.VOWELS);
      const key = b + v.sound;
      if (usedSounds.has(key)) continue;
      usedSounds.add(key);
      out.push({ text: syllable(b, v), key });
    }
    return out;
  }

  // צירוף ראשון במילה + מסיחים: אותה אות עם תנועות בצליל אחר
  function firstSyllableQ(words) {
    const SOUND = { 'ָ': 'a', 'ַ': 'a', 'ִ': 'i', 'ֵ': 'e', 'ֶ': 'e', 'ֻ': 'u' };
    const ok = words.filter((w) => {
      const c = H.clusters(w.w)[0];
      return c && [...c].some((ch) => SOUND[ch]);
    });
    const w = H.pick(ok);
    const first = H.clusters(w.w)[0];
    const base = [...first].filter((ch) => !SOUND[ch]).join('');
    const mySound = SOUND[[...first].find((ch) => SOUND[ch])];
    const bySound = {};
    for (const v of C.VOWELS) if (v.sound !== mySound && !bySound[v.sound]) bySound[v.sound] = v;
    const distract = H.sample(Object.values(bySound), 3).map((v) => v.make(base));
    return { w, first, options: H.shuffle([first, ...distract]) };
  }

  function wordsFor(level) { return level === 'kp' ? C.KP_WORDS : C.ALL_WORDS; }
  function sentencesFor(level) { return level === 'kp' ? C.KP_SENTENCES : C.ALL_SENTENCES; }

  // ---------- הגדרות המשחקים ----------
  const GAMES = {
    hearLetter: {
      name: 'שומעים ובוחרים', icon: '👂', kind: 'choice',
      intro: 'הַקְשִׁיבוּ לְשֵׁם הָאוֹת וּבַחֲרוּ אוֹתָהּ',
      make() {
        const opts = H.sample(C.LETTERS, 4), ans = H.pick(opts);
        return { say: ans.n, prompt: `<button class="big-ear" data-say="${H.esc(ans.n)}">🔊</button><div class="hint">אֵיזוֹ אוֹת שָׁמַעְתֶּם?</div>`, options: opts.map((o) => o.l), answer: ans.l, optClass: 'opt-letter' };
      },
    },
    firstLetter: {
      name: 'אות ראשונה', icon: '🍎', kind: 'choice',
      intro: 'בְּאֵיזוֹ אוֹת מַתְחִילָה הַמִּלָּה?',
      make() {
        const pool = C.KP_WORDS.concat(C.ALL_WORDS);
        const w = H.pick(pool);
        const first = H.strip(w.w)[0];
        const others = H.sample(C.LETTERS.filter((l) => l.l !== first), 3).map((l) => l.l);
        return { say: w.w, prompt: `<div class="pic" data-say="${H.esc(w.w)}">${w.e}</div><div class="hint">בְּאֵיזוֹ אוֹת מַתְחִילָה הַמִּלָּה? 🔊</div>`, options: H.shuffle([first, ...others]), answer: first, optClass: 'opt-letter' };
      },
    },
    balloonLetter: {
      name: 'בלונים', icon: '🎈', kind: 'balloon',
      intro: 'פּוֹצְצוּ אֶת הַבָּלוֹנִים עִם הָאוֹת',
      make() {
        const t = H.pick(C.LETTERS);
        const others = H.sample(C.LETTERS.filter((l) => l.l !== t.l), 5).map((l) => l.l);
        return { target: t.l, say: t.n, others };
      },
    },
    traceLetter: {
      name: 'כתיבה', icon: '✏️', kind: 'trace', count: 5,
      intro: 'עִבְרוּ עִם הָאֶצְבַּע עַל הָאוֹת',
      make() { const t = H.pick(C.LETTERS); return { letter: t.l, say: t.n }; },
    },
    hearSyllable: {
      name: 'שומעים צירוף', icon: '👂', kind: 'choice',
      intro: 'הַקְשִׁיבוּ לַצֵּרוּף וּבַחֲרוּ אוֹתוֹ',
      make() {
        const opts = syllableOptions(4), ans = H.pick(opts);
        return { say: ans.text, prompt: `<button class="big-ear" data-say="${H.esc(ans.text)}">🔊</button><div class="hint">אֵיזֶה צֵרוּף שְׁמַעְתֶּם?</div>`, options: opts.map((o) => o.text), answer: ans.text, optClass: 'opt-syl' };
      },
    },
    balloonSyllable: {
      name: 'בלוני צירופים', icon: '🎈', kind: 'balloon',
      intro: 'פּוֹצְצוּ אֶת הַבָּלוֹנִים עִם הַצֵּרוּף',
      make() {
        const opts = syllableOptions(6);
        return { target: opts[0].text, say: opts[0].text, others: opts.slice(1).map((o) => o.text) };
      },
    },
    firstSyllable: {
      name: 'הצירוף הראשון', icon: '🧩', kind: 'choice',
      intro: 'אֵיזֶה צֵרוּף פּוֹתֵחַ אֶת הַמִּלָּה?',
      make() {
        const q = firstSyllableQ(C.KP_WORDS.concat(C.ALL_WORDS));
        return { say: q.w.w, prompt: `<div class="pic" data-say="${H.esc(q.w.w)}">${q.w.e}</div><div class="hint">אֵיזֶה צֵרוּף פּוֹתֵחַ אֶת הַמִּלָּה? 🔊</div>`, options: q.options, answer: q.first, optClass: 'opt-syl' };
      },
    },
    wordPicture: {
      name: 'מילה ותמונה', icon: '🖼️', kind: 'choice',
      intro: 'קִרְאוּ אֶת הַמִּלָּה וּבַחֲרוּ תְּמוּנָה',
      make(level) {
        const opts = H.sample(wordsFor(level), 4), ans = H.pick(opts);
        return { say: null, readAloud: ans.w, prompt: `<div class="read-word">${ans.w}</div><div class="hint">מָה כָּתוּב? בַּחֲרוּ תְּמוּנָה</div>`, options: opts.map((o) => o.e), answer: ans.e, optClass: 'opt-pic' };
      },
    },
    hearWord: {
      name: 'שומעים מילה', icon: '👂', kind: 'choice',
      intro: 'הַקְשִׁיבוּ וּבַחֲרוּ אֶת הַמִּלָּה',
      make(level) {
        const opts = H.sample(wordsFor(level), 4), ans = H.pick(opts);
        return { say: ans.w, prompt: `<button class="big-ear" data-say="${H.esc(ans.w)}">🔊</button><div class="hint">אֵיזוֹ מִלָּה שְׁמַעְתֶּם?</div>`, options: opts.map((o) => o.w), answer: ans.w, optClass: 'opt-word' };
      },
    },
    sentencePicture: {
      name: 'משפט ותמונה', icon: '📜', kind: 'choice',
      intro: 'קִרְאוּ אֶת הַמִּשְׁפָּט וּבַחֲרוּ תְּמוּנָה',
      make(level) {
        const opts = H.sample(sentencesFor(level), 4), ans = H.pick(opts);
        return { say: null, readAloud: ans.s, prompt: `<div class="read-sentence">${ans.s}</div><div class="hint">אֵיזוֹ תְּמוּנָה מַתְאִימָה?</div>`, options: opts.map((o) => o.e), answer: ans.e, optClass: 'opt-pic' };
      },
    },
    sentenceOrder: {
      name: 'סידור משפטים', icon: '🧱', kind: 'order', count: 6,
      intro: 'סַדְּרוּ אֶת הַמִּלִּים לְמִשְׁפָּט',
      make(level) {
        const s = H.pick(sentencesFor(level));
        const words = s.s.split(' ');
        let tiles = H.shuffle(words);
        for (let i = 0; i < 5 && tiles.join(' ') === s.s && words.length > 1; i++) tiles = H.shuffle(words);
        return { pieces: words, tiles, pic: s.e, say: s.s, joiner: ' ' };
      },
    },
    dictation: {
      name: 'הכתבה', icon: '📝', kind: 'order', count: 6, writing: true,
      intro: 'הַקְשִׁיבוּ וּבְנוּ אֶת הַמִּלָּה',
      make(level) {
        const w = H.pick(wordsFor(level).filter((x) => H.clusters(x.w).length <= 6));
        const pieces = H.clusters(w.w);
        const extra = H.sample(H.clusters(H.pick(wordsFor(level)).w).filter((c) => !pieces.includes(c)), 2);
        return { pieces, tiles: H.shuffle(pieces.concat(extra)), pic: w.e, say: w.w, joiner: '', sayFirst: true };
      },
    },
  };

  // ---------- מנוע משחק ----------
  // opts: { stage, game, level, onDone(result) , onAnswer(correct, el) }
  function run(opts) {
    const g = GAMES[opts.game];
    const total = g.kind === 'balloon' ? 8 : (g.count || window.APP_CONFIG.questionsPerGame);
    const st = { i: 0, correct: 0, answered: 0, start: Date.now(), firstTry: true, alive: true };
    const stage = opts.stage;

    const progressBar = () => {
      const pct = Math.round((st.i / total) * 100);
      const bar = document.querySelector('.game-progress > i');
      if (bar) bar.style.width = pct + '%';
      const lbl = document.querySelector('.game-count');
      if (lbl) lbl.textContent = `${Math.min(st.i + 1, total)} / ${total}`;
    };

    const finish = () => {
      st.alive = false;
      opts.onDone({ correct: st.correct, total: st.answered, durationSec: Math.round((Date.now() - st.start) / 1000) });
    };

    const next = () => {
      if (!st.alive) return;
      if (st.i >= total) return finish();
      progressBar();
      st.firstTry = true;
      const q = g.make(opts.level);
      if (g.kind === 'choice') choice(q);
      else if (g.kind === 'order') order(q);
      else if (g.kind === 'trace') trace(q);
      else if (g.kind === 'balloon') balloon(q);
    };

    const scored = (ok, el) => {
      st.answered++;
      if (ok) st.correct++;
      opts.onAnswer && opts.onAnswer(ok, el);
    };

    // --- בחירה מרובה ---
    function choice(q) {
      stage.innerHTML = `<div class="q-prompt pop-in">${q.prompt}</div>
        <div class="options ${q.optClass}">${q.options.map((o, i) => `<button class="opt" style="--d:${i * 60}ms" data-v="${H.esc(o)}">${o}</button>`).join('')}</div>`;
      if (q.say) setTimeout(() => Speech.say(q.say), 250);
      stage.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', async () => {
        if (b.disabled) return;
        const ok = b.dataset.v === q.answer;
        if (ok) {
          Sound.play('good');
          b.classList.add('right');
          stage.querySelectorAll('.opt').forEach((x) => (x.disabled = true));
          if (st.firstTry) scored(true, b);
          if (q.readAloud) await Speech.say(q.readAloud);
          else Speech.say(H.pick(C.PRAISE));
          await H.sleep(q.readAloud ? 300 : 900);
          st.i++; next();
        } else {
          Sound.play('bad');
          b.classList.add('wrong'); b.disabled = true;
          if (st.firstTry) { scored(false); st.firstTry = false; }
          Speech.say('נַסּוּ שׁוּב');
        }
      }));
    }

    // --- סידור (משפטים / הכתבה) ---
    function order(q) {
      const placed = [];
      stage.innerHTML = `<div class="q-prompt pop-in">
          <div class="pic small" data-say="${H.esc(q.say)}">${q.pic}</div>
          <button class="ear-mini" data-say="${H.esc(q.say)}">🔊 הַקְשִׁיבוּ</button>
        </div>
        <div class="slots ${q.joiner ? 'words' : 'letters'}"></div>
        <div class="tiles ${q.joiner ? 'words' : 'letters'}">${q.tiles.map((t, i) => `<button class="tile" data-i="${i}" style="--d:${i * 50}ms">${t}</button>`).join('')}</div>`;
      if (q.sayFirst) setTimeout(() => Speech.say(q.say), 250);
      const slots = stage.querySelector('.slots');
      const render = () => {
        const n = q.pieces.length;
        let h = '';
        for (let k = 0; k < n; k++) h += placed[k] != null ? `<button class="slot full" data-k="${k}">${q.tiles[placed[k]]}</button>` : `<span class="slot"></span>`;
        slots.innerHTML = h;
        slots.querySelectorAll('.slot.full').forEach((s) => s.addEventListener('click', () => {
          const k = +s.dataset.k;
          const ti = placed[k];
          placed.splice(k, 1);
          stage.querySelector(`.tile[data-i="${ti}"]`).classList.remove('used');
          Sound.play('tap'); render();
        }));
      };
      render();
      stage.querySelectorAll('.tile').forEach((t) => t.addEventListener('click', async () => {
        if (t.classList.contains('used') || placed.length >= q.pieces.length) return;
        Sound.play('tap');
        t.classList.add('used');
        placed.push(+t.dataset.i);
        render();
        if (placed.length === q.pieces.length) {
          const built = placed.map((i) => q.tiles[i]);
          const ok = built.join('|') === q.pieces.join('|');
          if (ok) {
            Sound.play('good');
            slots.classList.add('right');
            if (st.firstTry) scored(true, slots);
            await Speech.say(q.say);
            await H.sleep(500);
            st.i++; next();
          } else {
            Sound.play('bad');
            slots.classList.add('wrong');
            if (st.firstTry) { scored(false); st.firstTry = false; }
            Speech.say('כִּמְעַט! נַסּוּ שׁוּב');
            await H.sleep(700);
            slots.classList.remove('wrong');
            placed.length = 0;
            stage.querySelectorAll('.tile').forEach((x) => x.classList.remove('used'));
            render();
          }
        }
      }));
    }

    // --- עקיבה (כתיבת אות) ---
    async function trace(q) {
      stage.innerHTML = `<div class="trace-wrap pop-in">
          <div class="trace-head"><button class="ear-mini" data-say="${H.esc(q.say)}">🔊 ${q.say}</button></div>
          <canvas class="trace" width="600" height="600"></canvas>
          <div class="trace-btns"><button class="btn ghost" data-act="clear">🧽 מחיקה</button><button class="btn go" data-act="check">✔️ סִיַּמְתִּי</button></div>
        </div>`;
      setTimeout(() => Speech.say(q.say), 250);
      const cv = stage.querySelector('canvas.trace');
      const ctx = cv.getContext('2d');
      const W = cv.width;
      const font = (s) => `700 ${s}px "Noto Sans Hebrew", "Rubik", sans-serif`;
      try { await document.fonts.load(font(100), q.letter); } catch (e) {}
      // מסכות
      // התאמת גודל ומיקום האות כך שתמלא את המסגרת
      const L = (() => {
        ctx.font = font(W); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        const m = ctx.measureText(q.letter);
        const bw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, bh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        const k = Math.min((W * 0.62) / bw, (W * 0.7) / bh);
        return {
          size: W * k,
          x: W / 2 - ((m.actualBoundingBoxRight - m.actualBoundingBoxLeft) * k) / 2,
          y: W / 2 + ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) * k) / 2,
        };
      })();
      const setup = (c) => { c.font = font(L.size); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; };
      const mk = (lw) => {
        const m = document.createElement('canvas'); m.width = m.height = W;
        const c = m.getContext('2d');
        setup(c);
        c.fillStyle = '#000'; c.strokeStyle = '#000'; c.lineJoin = 'round'; c.lineWidth = lw;
        c.fillText(q.letter, L.x, L.y);
        if (lw) c.strokeText(q.letter, L.x, L.y);
        return c.getImageData(0, 0, W, W).data;
      };
      const thin = mk(0), wide = mk(70);
      const ink = document.createElement('canvas'); ink.width = ink.height = W;
      const ictx = ink.getContext('2d');
      const drawBase = () => {
        ctx.clearRect(0, 0, W, W);
        setup(ctx);
        ctx.fillStyle = 'rgba(167,139,250,.22)'; ctx.fillText(q.letter, L.x, L.y);
        ctx.globalAlpha = 0.8; ctx.drawImage(ink, 0, 0); ctx.globalAlpha = 1;
        ctx.setLineDash([10, 12]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(76,29,149,.75)';
        ctx.strokeText(q.letter, L.x, L.y); ctx.setLineDash([]);
      };
      drawBase();
      let drawing = false, last = null;
      const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (W / r.height) }; };
      const line = (a, b) => {
        ictx.strokeStyle = '#7c3aed'; ictx.lineWidth = 34; ictx.lineCap = 'round'; ictx.lineJoin = 'round';
        ictx.beginPath(); ictx.moveTo(a.x, a.y); ictx.lineTo(b.x, b.y); ictx.stroke();
      };
      cv.addEventListener('pointerdown', (e) => { drawing = true; cv.setPointerCapture(e.pointerId); last = pos(e); line(last, { x: last.x + 0.1, y: last.y }); drawBase(); });
      cv.addEventListener('pointermove', (e) => { if (!drawing) return; const p = pos(e); line(last, p); last = p; drawBase(); });
      const up = () => { drawing = false; };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      stage.querySelector('[data-act=clear]').onclick = () => { ictx.clearRect(0, 0, W, W); drawBase(); Sound.play('tap'); };
      stage.querySelector('[data-act=check]').onclick = async () => {
        const d = ictx.getImageData(0, 0, W, W).data;
        let m = 0, mc = 0, inkN = 0, inkIn = 0;
        for (let p = 3; p < d.length; p += 16) {
          const isInk = d[p] > 0, isM = thin[p] > 0, isW = wide[p] > 0;
          if (isM) { m++; if (isInk) mc++; }
          if (isInk) { inkN++; if (isW) inkIn++; }
        }
        const cover = m ? mc / m : 0, prec = inkN ? inkIn / inkN : 0;
        if (cover > 0.55 && prec > 0.65) {
          Sound.play('good'); cv.classList.add('right');
          if (st.firstTry) scored(true, cv);
          Speech.say(H.pick(C.PRAISE));
          await H.sleep(1000);
          st.i++; next();
        } else {
          Sound.play('bad'); cv.classList.add('wrong');
          if (st.firstTry) { scored(false); st.firstTry = false; }
          Speech.say(cover <= 0.55 ? 'עוֹד קְצָת! עִבְרוּ עַל כָּל הָאוֹת' : 'נַסּוּ לִכְתֹּב בְּתוֹךְ הַקַּוִּים');
          setTimeout(() => cv.classList.remove('wrong'), 600);
        }
      };
    }

    // --- בלונים ---
    function balloon(q) {
      const need = total; // מספר פיצוצים נכונים
      let hits = 0, spawned = 0, sinceTarget = 0;
      stage.innerHTML = `<div class="balloon-head pop-in"><span>פּוֹצְצוּ:</span> <button class="target-chip" data-say="${H.esc(q.say)}">${q.target}</button></div>
        <div class="sky"></div>`;
      setTimeout(() => Speech.say(q.say), 250);
      const sky = stage.querySelector('.sky');
      const colors = ['#f472b6', '#60a5fa', '#facc15', '#34d399', '#fb923c', '#a78bfa', '#f87171'];
      const spawn = () => {
        if (!st.alive || !sky.isConnected) return clearInterval(timer);
        const isT = sinceTarget >= 2 || Math.random() < 0.38;
        sinceTarget = isT ? 0 : sinceTarget + 1;
        const txt = isT ? q.target : H.pick(q.others);
        const b = document.createElement('button');
        b.className = 'balloon';
        b.innerHTML = `<span>${txt}</span>`;
        b.style.setProperty('--c', H.pick(colors));
        b.style.left = (5 + Math.random() * 75) + '%';
        b.style.animationDuration = (6 + Math.random() * 2.5) + 's';
        b.addEventListener('pointerdown', () => {
          if (b.classList.contains('popped')) return;
          b.classList.add('popped');
          if (txt === q.target) {
            Sound.play('pop'); hits++; st.i = hits; progressBar();
            scored(true, b);
            if (hits >= need) { clearInterval(timer); Sound.play('win'); setTimeout(finish, 700); }
          } else {
            Sound.play('bad'); scored(false); b.classList.add('oops');
          }
          setTimeout(() => b.remove(), 400);
        });
        b.addEventListener('animationend', () => b.remove());
        sky.appendChild(b);
        spawned++;
      };
      const timer = setInterval(spawn, 900);
      spawn();
    }

    // לחיצה על כל מה שמסומן data-say → הקראה
    stage.addEventListener('click', (e) => {
      const s = e.target.closest('[data-say]');
      if (s) Speech.say(s.dataset.say, { force: true });
    });

    next();
    return { stop() { st.alive = false; Speech.stop(); } };
  }

  window.Games = { GAMES, run };
})();
