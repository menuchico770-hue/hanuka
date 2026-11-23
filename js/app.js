// ===== האפליקציה: מסכים, כניסה, בית, משחק, חנות, תזכורות =====
(function () {
  const C = window.CONTENT, CFG = window.APP_CONFIG, U = Store.U;
  const app = document.getElementById('app');

  const S = { student: null, progress: null, game: null, screen: null };
  window.AppState = S;

  // ---------- עזרים ----------
  const levelById = (id) => C.LEVELS.find((l) => l.id === id) || C.LEVELS[0];
  const levelIndex = (id) => C.LEVELS.findIndex((l) => l.id === id);
  const today = () => U.dayKey();

  function topBar() {
    const p = S.progress, s = S.student;
    return `<header class="topbar">
      <button class="me" data-go="shop" aria-label="החנות שלי"><span class="avatar">${p.avatar}</span><span class="hello">שָׁלוֹם, <b>${H.esc(s.first)}</b></span></button>
      <div class="chips">
        <span class="chip streak ${p.streak ? '' : 'off'}" title="ימים ברצף">🔥 <b>${p.streak}</b></span>
        <span class="chip coins" data-coins>🪙 <b>${p.coins}</b></span>
        <button class="chip icon" data-act="toggle-speech" aria-label="הקראה">${Speech.on ? '🔊' : '🔇'}</button>
      </div>
    </header>`;
  }

  function mascot(text, mood = '') {
    return `<div class="mascot ${mood}"><div class="owl">🦉</div><div class="bubble">${text}</div></div>`;
  }

  // ---------- כניסה ----------
  function renderLogin(tab = 'code') {
    S.screen = 'login';
    Speech.stop();
    app.innerHTML = `<section class="login">
      <div class="logo bounce"><span>📚</span><span>🦉</span><span>⭐</span></div>
      <h1 class="title">${H.esc(CFG.appName)}</h1>
      <p class="subtitle">משחקים, קוראים ומרוויחים מטבעות!</p>
      <div class="card login-card">
        <div class="tabs">
          <button class="tab ${tab === 'code' ? 'on' : ''}" data-tab="code">🔢 כניסה עם קוד</button>
          <button class="tab ${tab === 'phone' ? 'on' : ''}" data-tab="phone">📱 כניסה עם טלפון</button>
        </div>
        <div class="tab-body"></div>
      </div>
      ${Store.mode === 'local' ? `<p class="demo-note">מצב הדגמה – הנתונים נשמרים רק על המכשיר הזה</p>` : ''}
    </section>`;
    app.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { Sound.play('tap'); renderLogin(b.dataset.tab); }));
    const body = app.querySelector('.tab-body');
    if (tab === 'code') codeLogin(body); else phoneLogin(body);
  }

  function pinPad(container, { len = 4, label, onDone }) {
    let v = '';
    container.innerHTML = `<p class="pin-label">${label}</p>
      <div class="pin-dots">${'<i></i>'.repeat(len)}</div>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✔️'].map((k) => `<button class="key" data-k="${k}">${k}</button>`).join('')}</div>`;
    const dots = container.querySelectorAll('.pin-dots i');
    const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < v.length));
    const submit = async () => {
      if (v.length !== len) return;
      const ok = await onDone(v);
      if (!ok) {
        container.querySelector('.pin-dots').classList.add('shake');
        Sound.play('bad');
        setTimeout(() => { container.querySelector('.pin-dots')?.classList.remove('shake'); v = ''; paint(); }, 500);
      }
    };
    container.querySelectorAll('.key').forEach((k) => (k.onclick = () => {
      const x = k.dataset.k;
      Sound.play('tap');
      if (x === '⌫') v = v.slice(0, -1);
      else if (x === '✔️') return submit();
      else if (v.length < len) v += x;
      paint();
      if (v.length === len) submit();
    }));
    container._keyHandler = (e) => {
      if (!container.isConnected) return document.removeEventListener('keydown', container._keyHandler);
      if (/^\d$/.test(e.key) && v.length < len) { v += e.key; paint(); if (v.length === len) submit(); }
      else if (e.key === 'Backspace') { v = v.slice(0, -1); paint(); }
    };
    document.addEventListener('keydown', container._keyHandler);
  }

  function codeLogin(body) {
    pinPad(body, {
      label: 'הַקִּישׁוּ אֶת הַקּוֹד הַסּוֹדִי שֶׁלָּכֶם',
      onDone: async (code) => {
        if (code === CFG.teacherCode) { Sound.play('win'); Teacher.open(); return true; }
        const s = await Store.findByCode(code);
        if (!s) { toast('😕 הַקּוֹד לֹא נָכוֹן, נַסּוּ שׁוּב'); return false; }
        await loginAs(s);
        return true;
      },
    });
  }

  function phoneLogin(body) {
    body.innerHTML = `<p class="pin-label">מספר הטלפון שרשום אצל המורה</p>
      <input class="field big" id="phoneIn" type="tel" inputmode="tel" placeholder="050-0000000" autocomplete="tel">
      <button class="btn go wide" id="sendOtp">שִׁלְחוּ לִי קוֹד 📩</button>
      <p class="small muted">נשלח קוד חד-פעמי ב-SMS</p>`;
    const btn = body.querySelector('#sendOtp');
    btn.onclick = async () => {
      const phone = U.normPhone(body.querySelector('#phoneIn').value);
      if (phone.length < 12) return toast('הקלידו מספר טלפון מלא');
      const s = await Store.findByPhone(phone);
      if (!s) return toast('📵 המספר הזה לא רשום. בקשו מהמורה להוסיף אותו');
      btn.disabled = true; btn.textContent = 'שולח...';
      try {
        const r = await Store.sendOtp(phone, 'sendOtp');
        otpStep(body, s, phone, r.demoCode);
      } catch (e) {
        console.error(e);
        toast('לא הצלחנו לשלוח SMS. נסו שוב בעוד רגע או היכנסו עם קוד');
        btn.disabled = false; btn.textContent = 'שִׁלְחוּ לִי קוֹד 📩';
      }
    };
  }

  function otpStep(body, student, phone, demoCode) {
    pinPad(body, {
      len: 6,
      label: `הַקִּישׁוּ אֶת הַקּוֹד שֶׁנִּשְׁלַח לְ-${U.prettyPhone(phone)}`,
      onDone: async (code) => {
        try { await Store.verifyOtp(code); await loginAs(student); return true; }
        catch (e) { toast('הקוד לא נכון'); return false; }
      },
    });
    if (demoCode) toast(`📩 (הדגמה – במקום SMS) הקוד שלך: <b>${demoCode}</b>`, 12000);
  }

  async function loginAs(s) {
    S.student = s;
    S.progress = await Store.getProgress(s.id);
    Store.session.set({ id: s.id });
    Sound.play('win');
    renderHome(true);
  }

  // ---------- בית התלמיד ----------
  function dailyStatus() {
    const p = S.progress;
    const n = p.today && p.today.day === today() ? p.today.games : 0;
    return { n, goal: CFG.dailyGoal, done: n >= CFG.dailyGoal };
  }

  function greeting() {
    const p = S.progress, d = dailyStatus();
    const gap = U.daysBetween(p.lastPlayDay, today());
    if (!p.games) return `הַיּוֹם מַתְחִילִים! בּוֹאוּ נְשַׂחֵק 🎉`;
    if (d.done) return `סִיַּמְתֶּם אֶת הַמְּשִׂימָה הַיּוֹמִית! אַלּוּפִים 🏆`;
    if (gap === 0) return `עוֹד ${d.goal - d.n} מִשְׂחָקִים וְהַמְּשִׂימָה הַיּוֹמִית שֶׁלָּכֶם! 💪`;
    if (gap === 1 && p.streak) return `🔥 רֶצֶף שֶׁל ${p.streak} יָמִים! שַׂחֲקוּ הַיּוֹם כְּדֵי לֹא לְאַבֵּד אוֹתוֹ`;
    return `הִתְגַּעְגַּעְתִּי אֲלֵיכֶם! 🦉 בּוֹאוּ נַתְחִיל רֶצֶף חָדָשׁ`;
  }

  function renderHome(welcome = false) {
    S.screen = 'home';
    const p = S.progress, s = S.student, d = dailyStatus();
    const myIdx = levelIndex(s.level);
    const chestReady = p.chestDay !== today();
    const ring = Math.min(1, d.n / d.goal);
    app.innerHTML = `${topBar()}
      <section class="home">
        ${mascot(greeting())}
        <div class="daily card">
          <div class="ring" style="--p:${ring}"><span>${Math.min(d.n, d.goal)}/${d.goal}</span></div>
          <div class="daily-text"><b>הַמְּשִׂימָה הַיּוֹמִית</b><span>${d.done ? 'הושלמה! ⭐' : `לשחק ${d.goal} משחקים היום`}</span></div>
          <button class="chest ${chestReady ? 'ready' : ''}" data-act="chest" aria-label="תיבת אוצר">${chestReady ? '🎁' : '📦'}</button>
        </div>
        <h2 class="section-title">🗺️ הָאִיִּים שֶׁלִּי</h2>
        <div class="islands">
          ${C.LEVELS.map((l, i) => {
            const locked = i > myIdx;
            const mine = i === myIdx;
            return `<button class="island ${locked ? 'locked' : ''} ${mine ? 'mine' : ''}" style="--c:${l.color};--cd:${l.dark};--d:${i * 80}ms" data-level="${l.id}" ${locked ? 'data-locked="1"' : ''}>
              <span class="i-num">${l.num}</span>
              <span class="i-emoji">${locked ? '🔒' : l.emoji}</span>
              <span class="i-name">${l.name}</span>
              ${mine ? '<span class="i-badge">הָרָמָה שֶׁלִּי ⭐</span>' : ''}
            </button>`;
          }).join('')}
        </div>
        <div class="row-cards">
          <button class="mini-card write" data-act="writing"><span>✏️</span><b>תִּרְגּוּל כְּתִיבָה</b></button>
          <button class="mini-card shop" data-go="shop"><span>🛍️</span><b>הַחֲנוּת</b></button>
          <button class="mini-card album" data-go="album"><span>🏅</span><b>הָאַלְבּוֹם</b></button>
        </div>
        <div class="footer-actions">
          <button class="link" data-act="remind">🔔 תִּזְכּוֹרוֹת</button>
          <button class="link" data-act="install">📲 הוֹסָפָה לַמָּסָךְ</button>
          <button class="link" data-act="logout">🚪 יְצִיאָה</button>
        </div>
      </section>`;
    if (welcome) setTimeout(() => S.screen === 'home' && S.progress && Speech.say(`שָׁלוֹם ${s.first}! ` + greeting().replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, '')), 400);
    updateBadge();
  }

  function renderLevel(id) {
    const l = levelById(id);
    S.screen = 'level';
    const p = S.progress;
    app.innerHTML = `${topBar()}
      <section class="level-page" style="--c:${l.color};--cd:${l.dark}">
        <div class="level-hero"><button class="back" data-go="home">→</button><span class="lh-emoji">${l.emoji}</span><div><h2>${l.name}</h2><p>${l.desc}</p></div></div>
        <div class="games">
          ${l.games.map((g, i) => {
            const G = Games.GAMES[g];
            const pg = p.perGame[`${l.id}:${g}`] || { plays: 0, best: 0 };
            return `<button class="game-card" style="--d:${i * 70}ms" data-game="${g}" data-level="${l.id}">
              <span class="g-icon">${G.icon}</span><b>${G.name}</b>
              <span class="g-stars">${[1, 2, 3].map((k) => `<i class="${pg.best >= k ? 'on' : ''}">★</i>`).join('')}</span>
            </button>`;
          }).join('')}
        </div>
      </section>`;
    Speech.say(l.name);
  }

  // ---------- משחק ----------
  function startGame(levelId, gameId) {
    const G = Games.GAMES[gameId], l = levelById(levelId);
    S.screen = 'game';
    app.innerHTML = `<section class="game" style="--c:${l.color};--cd:${l.dark}">
      <div class="game-top">
        <button class="back" data-act="quit">✕</button>
        <div class="game-progress"><i></i></div>
        <span class="game-count"></span>
      </div>
      <h2 class="game-title">${G.icon} ${G.name}</h2>
      <div class="stage"></div>
      <div class="coin-pop" aria-hidden="true"></div>
    </section>`;
    Speech.say(G.intro);
    let earned = 0;
    S.game = Games.run({
      stage: app.querySelector('.stage'), game: gameId, level: levelId,
      onAnswer: (ok, el) => {
        if (!ok) return;
        earned += 2;
        flyCoins(el, 2);
        const cp = app.querySelector('.coin-pop');
        if (cp) { cp.textContent = `+2 🪙`; cp.classList.remove('show'); void cp.offsetWidth; cp.classList.add('show'); }
      },
      onDone: (r) => endGame(levelId, gameId, r, earned),
    });
  }

  async function endGame(levelId, gameId, r, earned) {
    S.game = null;
    const p = S.progress, t = today();
    const pct = r.total ? r.correct / r.total : 0;
    const stars = pct >= 0.9 ? 3 : pct >= 0.7 ? 2 : 1;
    const bonus = stars * 5;
    // רצף ימים
    if (p.lastPlayDay !== t) {
      p.streak = U.daysBetween(p.lastPlayDay, t) === 1 ? p.streak + 1 : 1;
      p.bestStreak = Math.max(p.bestStreak || 0, p.streak);
      p.days = (p.days || []).concat(t).slice(-120);
      p.lastPlayDay = t;
    }
    if (!p.today || p.today.day !== t) p.today = { day: t, games: 0 };
    const wasDone = p.today.games >= CFG.dailyGoal;
    p.today.games++;
    const goalJustDone = !wasDone && p.today.games >= CFG.dailyGoal;
    p.games++; p.stars += stars; p.coins += earned + bonus + (goalJustDone ? 25 : 0);
    p.totalCorrect += r.correct; p.totalAnswers += r.total;
    const key = `${levelId}:${gameId}`;
    const pg = p.perGame[key] || { plays: 0, best: 0, correct: 0, total: 0 };
    pg.plays++; pg.best = Math.max(pg.best, stars); pg.correct = (pg.correct || 0) + r.correct; pg.total = (pg.total || 0) + r.total;
    p.perGame[key] = pg;
    let newSticker = null;
    if (stars === 3 && Math.random() < 0.5) {
      const missing = C.STICKERS.filter((x) => !p.stickers.includes(x));
      if (missing.length) { newSticker = H.pick(missing); p.stickers.push(newSticker); }
    }
    const act = {
      id: U.uid(), studentId: S.student.id, ts: Date.now(), day: t,
      level: levelId, game: gameId, correct: r.correct, total: r.total, stars, durationSec: r.durationSec,
    };
    Store.saveProgress(S.student.id, p).catch((e) => console.error(e));
    Store.addActivity(act).catch((e) => console.error(e));
    notifySW();

    Sound.play('win');
    Confetti.burst(stars === 3 ? 220 : 120);
    const l = levelById(levelId);
    S.screen = 'end';
    app.innerHTML = `<section class="end" style="--c:${l.color};--cd:${l.dark}">
      <div class="end-card card pop-in">
        <div class="end-stars">${[1, 2, 3].map((k) => `<span class="${stars >= k ? 'on' : ''}" style="--d:${k * 250}ms">★</span>`).join('')}</div>
        <h2>${H.pick(C.PRAISE)}</h2>
        <p class="end-score">${r.correct} מִתּוֹךְ ${r.total} בְּנִסָּיוֹן רִאשׁוֹן</p>
        <div class="end-coins">🪙 +${earned + bonus}${goalJustDone ? ' <span class="goal-bonus">+25 מְשִׂימָה יוֹמִית! 🎯</span>' : ''}</div>
        ${newSticker ? `<div class="new-sticker">מַדְבֵּקָה חֲדָשָׁה! <span>${newSticker}</span></div>` : ''}
        <div class="end-btns">
          <button class="btn go" data-game="${gameId}" data-level="${levelId}">🔁 עוֹד פַּעַם</button>
          <button class="btn" data-level="${levelId}">🎮 מִשְׂחָק אַחֵר</button>
          <button class="btn ghost" data-go="home">🏠 בַּיִת</button>
        </div>
      </div>
    </section>`;
    Speech.say(`${H.pick(C.PRAISE)} קִבַּלְתֶּם ${stars} כּוֹכָבִים`);
    if (p.games === 1) setTimeout(() => { if (S.screen === 'end') askReminders(); }, 2500);
  }

  // ---------- חנות ואלבום ----------
  function renderShop() {
    S.screen = 'shop';
    const p = S.progress;
    app.innerHTML = `${topBar()}<section class="shop-page">
      <div class="level-hero plain"><button class="back" data-go="home">→</button><span class="lh-emoji">🛍️</span><div><h2>הַחֲנוּת</h2><p>בַּחֲרוּ דְּמוּת עִם הַמַּטְבְּעוֹת שֶׁלָּכֶם</p></div></div>
      <div class="shop-grid">${C.AVATARS.map((a) => {
        const own = p.owned.includes(a.a), cur = p.avatar === a.a;
        return `<button class="shop-item ${own ? 'own' : ''} ${cur ? 'cur' : ''} ${!own && p.coins < a.price ? 'poor' : ''}" data-avatar="${a.a}" data-price="${a.price}">
          <span class="sa">${a.a}</span><span class="sp">${cur ? '✔️ שֶׁלִּי' : own ? 'בְּחִירָה' : `🪙 ${a.price}`}</span></button>`;
      }).join('')}</div>
    </section>`;
  }

  function renderAlbum() {
    S.screen = 'album';
    const p = S.progress;
    const pct = p.totalAnswers ? Math.round((p.totalCorrect / p.totalAnswers) * 100) : 0;
    app.innerHTML = `${topBar()}<section class="shop-page">
      <div class="level-hero plain"><button class="back" data-go="home">→</button><span class="lh-emoji">🏅</span><div><h2>הָאַלְבּוֹם שֶׁלִּי</h2><p>אוֹסְפִים מַדְבֵּקוֹת בְּמִשְׂחָקִים שֶׁל 3 כּוֹכָבִים</p></div></div>
      <div class="stats-row">
        <div class="stat"><b>${p.games}</b><span>מִשְׂחָקִים</span></div>
        <div class="stat"><b>${p.stars}</b><span>כּוֹכָבִים ⭐</span></div>
        <div class="stat"><b>${p.bestStreak || 0}</b><span>שִׂיא רֶצֶף 🔥</span></div>
        <div class="stat"><b>${pct}%</b><span>הַצְלָחָה</span></div>
      </div>
      <div class="album-grid">${C.STICKERS.map((st) => `<div class="sticker ${p.stickers.includes(st) ? 'got' : ''}">${p.stickers.includes(st) ? st : '❔'}</div>`).join('')}</div>
    </section>`;
  }

  async function buyAvatar(a, price) {
    const p = S.progress;
    if (p.owned.includes(a)) { p.avatar = a; Sound.play('tap'); }
    else if (p.coins >= price) { p.coins -= price; p.owned.push(a); p.avatar = a; Sound.play('chest'); Confetti.burst(80); Speech.say('יֵשׁ! דְּמוּת חֲדָשָׁה'); }
    else { Sound.play('bad'); toast(`חָסְרִים עוֹד ${price - p.coins} מַטְבְּעוֹת 🪙 – שַׂחֲקוּ וְתַרְוִיחוּ!`); return; }
    await Store.saveProgress(S.student.id, p);
    renderShop();
  }

  async function openChest(btn) {
    const p = S.progress;
    if (p.chestDay === today()) { toast('הַתֵּבָה תִּפָּתַח שׁוּב מָחָר 🎁'); return; }
    const prize = H.pick([10, 15, 20, 25, 30]);
    p.chestDay = today(); p.coins += prize;
    await Store.saveProgress(S.student.id, p);
    Sound.play('chest'); Confetti.burst(100); flyCoins(btn, 5);
    Speech.say(`וָואוּ! זְכִיתֶם בְּ ${prize} מַטְבְּעוֹת`);
    toast(`🎁 זְכִיתֶם בְּ-${prize} מַטְבְּעוֹת!`);
    setTimeout(() => renderHome(), 900);
  }

  function writingPicker() {
    const myIdx = levelIndex(S.student.level);
    const opts = [{ level: 'letters', game: 'traceLetter', t: '✏️ כְּתִיבַת אוֹתִיּוֹת' }];
    if (myIdx >= 2) opts.push({ level: 'kp', game: 'dictation', t: '📝 הַכְתָּבָה – קָמָץ וּפַתָּח' });
    if (myIdx >= 3) opts.push({ level: 'fluent', game: 'dictation', t: '📝 הַכְתָּבָה – כָּל הַתְּנוּעוֹת' });
    if (opts.length === 1) return startGame('letters', 'traceLetter');
    modal(`<h3>✏️ תִּרְגּוּל כְּתִיבָה</h3><div class="stack">${opts.map((o) => `<button class="btn go wide" data-game="${o.game}" data-level="${o.level}">${o.t}</button>`).join('')}</div>`);
  }

  // ---------- תזכורות ----------
  function askReminders() {
    if (!('Notification' in window) || Notification.permission === 'granted' || Store.prefs.get('askedNotif', false)) return;
    Store.prefs.set('askedNotif', true);
    modal(`<div class="center"><div class="big-emoji">🦉🔔</div><h3>לְהַזְכִּיר לָכֶם לְשַׂחֵק כָּל יוֹם?</h3>
      <p class="muted">הַיַּנְשׁוּף יִשְׁלַח הוֹדָעָה קְטַנָּה כְּשֶׁלֹּא שִׂחַקְתֶּם</p>
      <div class="end-btns"><button class="btn go" data-act="enable-notif">כֵּן! 🎉</button><button class="btn ghost" data-act="close-modal">אוּלַי אַחַר כָּךְ</button></div></div>`);
  }

  async function enableNotifications() {
    closeModal();
    if (!('Notification' in window)) return toast('המכשיר הזה לא תומך בהתראות. הוסיפו את האפליקציה למסך הבית');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return toast('ההתראות כבויות – אפשר להפעיל בהגדרות הדפדפן');
    Store.prefs.set('notif', true);
    try {
      const reg = await navigator.serviceWorker.ready;
      if ('periodicSync' in reg) {
        await reg.periodicSync.register('daily-reminder', { minInterval: 6 * 60 * 60 * 1000 });
      }
      reg.showNotification('מְעֻלֶּה! 🦉', { body: 'מֵעַכְשָׁיו אַזְכִּיר לָכֶם לְשַׂחֵק', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', dir: 'rtl', lang: 'he' });
    } catch (e) { console.warn(e); }
    notifySW();
    toast('🔔 התזכורות הופעלו!');
  }

  function notifySW() {
    // מעדכן את ה-Service Worker מתי שיחקו לאחרונה, כדי שידע מתי להזכיר
    try {
      navigator.serviceWorker?.controller?.postMessage({
        type: 'state', lastPlayDay: S.progress?.lastPlayDay, name: S.student?.first, streak: S.progress?.streak,
        notif: Store.prefs.get('notif', false),
      });
    } catch (e) {}
    updateBadge();
  }

  function updateBadge() {
    try {
      if (!navigator.setAppBadge || !S.progress) return;
      if (S.progress.lastPlayDay === today()) navigator.clearAppBadge(); else navigator.setAppBadge(1);
    } catch (e) {}
  }

  // תזכורת כשחוזרים לאפליקציה שנשארה פתוחה ברקע
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S.screen === 'home') renderHome();
  });

  // ---------- התקנה למסך הבית ----------
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
  async function install() {
    if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    modal(`<div class="center"><div class="big-emoji">📲</div><h3>הוֹסָפָה לַמָּסָךְ הָרָאשִׁי</h3>
      <p>${ios ? 'בספארי: לחצו על כפתור השיתוף <b>⬆️</b> ואז <b>"הוספה למסך הבית"</b>' : 'בתפריט הדפדפן <b>⋮</b> בחרו <b>"הוספה למסך הבית"</b> או <b>"התקנת אפליקציה"</b>'}</p>
      <button class="btn go" data-act="close-modal">הָבַנְתִּי</button></div>`);
  }

  // ---------- חלון קופץ ----------
  function modal(html) {
    closeModal();
    const m = document.createElement('div');
    m.className = 'modal-back';
    m.innerHTML = `<div class="modal card pop-in">${html}</div>`;
    m.addEventListener('click', (e) => { if (e.target === m) closeModal(); });
    document.body.appendChild(m);
    return m;
  }
  function closeModal() { document.querySelectorAll('.modal-back').forEach((m) => m.remove()); }

  // ---------- ניווט כללי (האזנה אחת לכל הלחיצות) ----------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, [data-go], [data-act]');
    if (!t || t.closest('.teacher')) return;
    if (t.dataset.go) {
      Sound.play('tap'); closeModal();
      if (S.game) { S.game.stop(); S.game = null; }
      ({ home: renderHome, shop: renderShop, album: renderAlbum })[t.dataset.go]?.();
      return;
    }
    if (t.dataset.game && t.dataset.level) { Sound.play('tap'); closeModal(); return startGame(t.dataset.level, t.dataset.game); }
    if (t.dataset.level && !t.dataset.game && t.classList.contains('island') || (t.dataset.level && t.closest('.end-btns'))) {
      if (t.dataset.locked) { Sound.play('bad'); toast('🔒 הָאִי הַזֶּה עוֹד נָעוּל – הַמּוֹרָה תִּפְתַּח אוֹתוֹ'); Speech.say('הָאִי הַזֶּה עוֹד נָעוּל'); return; }
      Sound.play('tap'); return renderLevel(t.dataset.level);
    }
    if (t.dataset.avatar) return buyAvatar(t.dataset.avatar, +t.dataset.price);
    switch (t.dataset.act) {
      case 'chest': return openChest(t);
      case 'writing': Sound.play('tap'); return writingPicker();
      case 'remind': return window.Notification?.permission === 'granted' ? (Store.prefs.set('notif', true), notifySW(), toast('🔔 התזכורות פעילות')) : (Store.prefs.set('askedNotif', false), askReminders());
      case 'enable-notif': return enableNotifications();
      case 'close-modal': return closeModal();
      case 'install': return install();
      case 'toggle-speech': Speech.on = !Speech.on; t.textContent = Speech.on ? '🔊' : '🔇'; if (Speech.on) Speech.say('הַהַקְרָאָה פְּעִילָה'); else Speech.stop(); return;
      case 'quit':
        if (S.game) { S.game.stop(); S.game = null; }
        return renderHome();
      case 'logout':
        Store.session.clear(); S.student = null; S.progress = null; return renderLogin();
    }
  });

  // ---------- הפעלה ----------
  async function boot() {
    Speech.init();
    app.innerHTML = `<div class="loading"><div class="owl bounce">🦉</div><p>טוען...</p></div>`;
    await Store.init();
    if (Store.fbError) toast('לא הצלחנו להתחבר לשרת – עובדים במצב מקומי');
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
    }
    const sess = Store.session.get();
    if (sess && sess.id) {
      const s = (await Store.listStudents()).find((x) => x.id === sess.id);
      if (s) {
        S.student = s; S.progress = await Store.getProgress(s.id);
        renderHome(true);
        setTimeout(notifySW, 1500);
        return;
      }
    }
    renderLogin();
  }

  window.App = { renderLogin, renderHome, modal, closeModal, boot };
  boot();
})();
