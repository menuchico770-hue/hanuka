// ===== לוח המורה =====
(function () {
  const C = window.CONTENT, CFG = window.APP_CONFIG, U = Store.U;
  const app = document.getElementById('app');
  const T = { tab: 'summary', students: [], prog: {}, acts: [], filter: '', sort: 'name' };

  const levelName = (id) => (C.LEVELS.find((l) => l.id === id) || {}).name || id;
  const levelShort = (id) => (C.LEVELS.find((l) => l.id === id) || {}).short || id;
  const gameName = (id) => (Games.GAMES[id] || {}).name || id;
  const fmtDate = (ts) => (ts ? new Date(ts).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—');
  const fmtTime = (ts) => (ts ? new Date(ts).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : '');
  const pctStr = (c, t) => (t ? Math.round((c / t) * 100) + '%' : '—');

  async function load() {
    const [students, prog, acts] = await Promise.all([Store.listStudents(), Store.allProgress(), Store.listActivity()]);
    T.students = students.sort((a, b) => (a.last + a.first).localeCompare(b.last + b.first, 'he'));
    T.prog = prog; T.acts = acts;
  }

  // ---------- חישוב נתונים לכל תלמיד ----------
  function statsFor(s) {
    const acts = T.acts.filter((a) => a.studentId === s.id);
    const now = Date.now(), wk = now - 7 * 86400000;
    const week = acts.filter((a) => a.ts >= wk);
    const correct = acts.reduce((n, a) => n + a.correct, 0), total = acts.reduce((n, a) => n + a.total, 0);
    const last = acts.length ? Math.max(...acts.map((a) => a.ts)) : null;
    const lastDay = last ? U.dayKey(new Date(last)) : null;
    const idle = last ? U.daysBetween(lastDay, U.dayKey()) : Infinity;
    const p = T.prog[s.id] || Store.emptyProgress();
    const streak = idle <= 1 ? p.streak || 0 : 0;
    const daysWeek = new Set(week.map((a) => a.day)).size;
    const minutes = Math.round(acts.reduce((n, a) => n + (a.durationSec || 0), 0) / 60);
    const byLevel = {};
    for (const a of acts) {
      const b = (byLevel[a.level] ||= { games: 0, correct: 0, total: 0 });
      b.games++; b.correct += a.correct; b.total += a.total;
    }
    const writing = acts.filter((a) => a.game === 'traceLetter' || a.game === 'dictation');
    return {
      s, acts, games: acts.length, week: week.length, daysWeek, correct, total,
      pct: total ? correct / total : null, last, idle, streak, minutes, p, byLevel,
      writingGames: writing.length,
      needsReminder: idle >= CFG.remindAfterDays,
      stars: acts.reduce((n, a) => n + a.stars, 0),
    };
  }

  function statusBadge(st) {
    if (!st.games) return `<span class="badge red">עוד לא התחיל</span>`;
    if (st.needsReminder) return `<span class="badge orange">צריך תזכורת · ${st.idle} ימים</span>`;
    if (st.week >= 10) return `<span class="badge green">מתרגל מצוין 🌟</span>`;
    return `<span class="badge blue">פעיל</span>`;
  }

  function waLink(s) {
    if (!s.phone) return null;
    const msg = `שלום ${s.first}! 🦉 הינשוף מתגעגע אליך 😊 בוא/י לשחק היום ב"${CFG.appName}" ולשמור על הרצף 🔥\n${location.origin + location.pathname}\nהקוד שלך: ${s.code}`;
    return `https://wa.me/${s.phone.replace('+', '')}?text=${encodeURIComponent(msg)}`;
  }

  // ---------- מסגרת ----------
  async function open() {
    Speech.stop();
    app.innerHTML = `<div class="loading"><div class="owl bounce">🦉</div><p>טוען נתונים...</p></div>`;
    await load();
    render();
  }

  function render() {
    const tabs = [['summary', '📊 סיכום'], ['students', '👧 תלמידים'], ['activity', '🕒 פעילות']];
    app.innerHTML = `<section class="teacher">
      <header class="t-head">
        <div><h1>🍎 לוח המורה</h1><p>${H.esc(CFG.appName)} · ${T.students.length} תלמידים ${Store.mode === 'local' ? '· <span class="badge orange">מצב הדגמה (מכשיר זה בלבד)</span>' : '· <span class="badge green">מסונכרן</span>'}</p></div>
        <div class="t-actions">
          <button class="btn go" data-t="export">📥 ייצוא לאקסל</button>
          <button class="btn" data-t="refresh">🔄 רענון</button>
          <button class="btn ghost" data-t="exit">🚪 יציאה</button>
        </div>
      </header>
      <nav class="t-tabs">${tabs.map(([k, v]) => `<button class="${T.tab === k ? 'on' : ''}" data-tab="${k}">${v}</button>`).join('')}</nav>
      <div class="t-body"></div>
    </section>`;
    const body = app.querySelector('.t-body');
    if (T.tab === 'summary') body.innerHTML = summaryHTML();
    else if (T.tab === 'students') body.innerHTML = studentsHTML();
    else body.innerHTML = activityHTML();
  }

  // ---------- סיכום ----------
  function summaryHTML() {
    const all = T.students.map(statsFor);
    if (!all.length) return `<div class="empty card">אין עדיין תלמידים. עברו ללשונית <b>תלמידים</b> כדי להוסיף 👧👦</div>`;
    const active = all.filter((x) => x.week > 0).length;
    const gamesWeek = all.reduce((n, x) => n + x.week, 0);
    const c = all.reduce((n, x) => n + x.correct, 0), t = all.reduce((n, x) => n + x.total, 0);
    const remind = all.filter((x) => x.needsReminder).sort((a, b) => b.idle - a.idle);
    const top = all.filter((x) => x.week > 0).sort((a, b) => b.week - a.week || b.daysWeek - a.daysWeek).slice(0, 8);
    const maxWeek = Math.max(1, ...top.map((x) => x.week));

    const lvlRows = C.LEVELS.map((l) => {
      const assigned = all.filter((x) => x.s.level === l.id);
      const played = T.acts.filter((a) => a.level === l.id);
      const lc = played.reduce((n, a) => n + a.correct, 0), lt = played.reduce((n, a) => n + a.total, 0);
      return `<tr><td><span class="lvl-dot" style="background:${l.color}"></span>${l.num}. ${l.name}</td>
        <td>${assigned.length}</td><td class="names">${assigned.map((x) => H.esc(x.s.first + ' ' + x.s.last)).join('، ') || '—'}</td>
        <td>${played.length}</td><td>${pctStr(lc, lt)}</td></tr>`;
    }).join('');

    return `
      <div class="kpis">
        <div class="kpi"><b>${T.students.length}</b><span>תלמידים</span></div>
        <div class="kpi"><b>${active}</b><span>תרגלו השבוע</span></div>
        <div class="kpi"><b>${gamesWeek}</b><span>משחקים השבוע</span></div>
        <div class="kpi"><b>${pctStr(c, t)}</b><span>הצלחה כללית</span></div>
        <div class="kpi warn"><b>${remind.length}</b><span>צריכים תזכורת</span></div>
      </div>
      <div class="t-grid">
        <div class="card t-card">
          <h3>🏆 מי מתרגל הכי הרבה (7 ימים)</h3>
          ${top.length ? `<ol class="bars">${top.map((x) => `<li><span class="bn">${x.p.avatar || '🙂'} ${H.esc(x.s.first)} ${H.esc(x.s.last)}</span>
            <span class="bar"><i style="width:${(x.week / maxWeek) * 100}%"></i></span><b>${x.week}</b></li>`).join('')}</ol>` : '<p class="muted">אף אחד לא תרגל השבוע עדיין</p>'}
        </div>
        <div class="card t-card">
          <h3>🔔 צריכים תזכורת <small class="muted">(${CFG.remindAfterDays}+ ימים בלי תרגול)</small></h3>
          ${remind.length ? `<ul class="remind-list">${remind.map((x) => `<li>
            <span>${H.esc(x.s.first)} ${H.esc(x.s.last)} <small class="muted">${x.games ? `לא תרגל ${x.idle} ימים` : 'עוד לא נכנס'}</small></span>
            ${waLink(x.s) ? `<a class="btn wa sm" target="_blank" rel="noopener" href="${waLink(x.s)}">💬 וואטסאפ</a>` : '<small class="muted">אין טלפון</small>'}
          </li>`).join('')}</ul>
          <button class="btn sm" data-t="copy-remind">📋 העתקת רשימה</button>` : '<p class="muted">כולם מתרגלים! 🎉</p>'}
        </div>
      </div>
      <div class="card t-card">
        <h3>🗺️ סיכום רמות</h3>
        <div class="table-wrap"><table class="t-table">
          <thead><tr><th>רמה</th><th>תלמידים ברמה</th><th>שמות</th><th>משחקים ברמה</th><th>הצלחה</th></tr></thead>
          <tbody>${lvlRows}</tbody></table></div>
      </div>`;
  }

  // ---------- תלמידים ----------
  function studentsHTML() {
    const q = T.filter.trim();
    let rows = T.students.map(statsFor).filter((x) => !q || `${x.s.first} ${x.s.last} ${x.s.code} ${x.s.phone}`.includes(q));
    const sorters = {
      name: (a, b) => (a.s.last + a.s.first).localeCompare(b.s.last + b.s.first, 'he'),
      practice: (a, b) => b.week - a.week || b.games - a.games,
      idle: (a, b) => b.idle - a.idle,
      level: (a, b) => C.LEVELS.findIndex((l) => l.id === a.s.level) - C.LEVELS.findIndex((l) => l.id === b.s.level),
    };
    rows.sort(sorters[T.sort]);
    return `
      <div class="card t-card">
        <h3>➕ הוספת תלמיד</h3>
        <form class="add-form" data-form="add">
          <input class="field" name="first" placeholder="שם פרטי" required>
          <input class="field" name="last" placeholder="שם משפחה" required>
          <input class="field" name="phone" type="tel" placeholder="טלפון (לכניסה ב-SMS)">
          <select class="field" name="level">${C.LEVELS.map((l) => `<option value="${l.id}">${l.num}. ${l.name}</option>`).join('')}</select>
          <button class="btn go">הוספה (קוד אוטומטי)</button>
        </form>
        <details class="bulk"><summary>📋 הוספה של הרבה תלמידים בבת אחת</summary>
          <p class="muted small">שורה לכל תלמיד: <b>שם פרטי, שם משפחה, טלפון</b> (הטלפון לא חובה). אפשר להדביק עמודות מאקסל.</p>
          <textarea class="field" data-bulk rows="5" placeholder="דנה, כהן, 050-1234567&#10;יוסי, לוי"></textarea>
          <select class="field" data-bulk-level>${C.LEVELS.map((l) => `<option value="${l.id}">${l.num}. ${l.name}</option>`).join('')}</select>
          <button class="btn go" data-t="bulk">הוספת כולם</button>
        </details>
      </div>
      <div class="card t-card">
        <div class="list-head">
          <input class="field" data-filter placeholder="🔎 חיפוש לפי שם / קוד / טלפון" value="${H.esc(T.filter)}">
          <select class="field" data-sort>
            ${[['name', 'מיון: שם'], ['practice', 'מיון: מתרגלים יותר'], ['idle', 'מיון: צריכים תזכורת'], ['level', 'מיון: רמה']].map(([k, v]) => `<option value="${k}" ${T.sort === k ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
          <button class="btn" data-t="print">🖨️ הדפסת כרטיסי קודים</button>
        </div>
        <div class="table-wrap"><table class="t-table students">
          <thead><tr><th>תלמיד</th><th>קוד</th><th>טלפון</th><th>רמה</th><th>משחקים (שבוע)</th><th>הצלחה</th><th>רצף</th><th>תרגול אחרון</th><th>מצב</th><th></th></tr></thead>
          <tbody>${rows.map((x) => `<tr>
            <td><button class="linkish" data-t="detail" data-id="${x.s.id}">${x.p.avatar || '🙂'} <b>${H.esc(x.s.first)} ${H.esc(x.s.last)}</b></button></td>
            <td><span class="code">${x.s.code}</span></td>
            <td dir="ltr">${U.prettyPhone(x.s.phone) || '—'}</td>
            <td><select class="field sm" data-level-of="${x.s.id}">${C.LEVELS.map((l) => `<option value="${l.id}" ${x.s.level === l.id ? 'selected' : ''}>${l.num}. ${l.short}</option>`).join('')}</select></td>
            <td>${x.games} <small class="muted">(${x.week})</small></td>
            <td>${x.pct == null ? '—' : Math.round(x.pct * 100) + '%'}</td>
            <td>${x.streak ? '🔥' + x.streak : '—'}</td>
            <td>${fmtDate(x.last)}</td>
            <td>${statusBadge(x)}</td>
            <td class="row-actions">
              ${waLink(x.s) ? `<a class="icon-btn" title="תזכורת בוואטסאפ" target="_blank" rel="noopener" href="${waLink(x.s)}">💬</a>` : ''}
              <button class="icon-btn" title="עריכה" data-t="edit" data-id="${x.s.id}">✏️</button>
              <button class="icon-btn" title="מחיקה" data-t="del" data-id="${x.s.id}">🗑️</button>
            </td></tr>`).join('') || `<tr><td colspan="10" class="muted center">אין תלמידים</td></tr>`}
          </tbody></table></div>
      </div>`;
  }

  // ---------- פעילות ----------
  function activityHTML() {
    const byId = Object.fromEntries(T.students.map((s) => [s.id, s]));
    const list = T.acts.slice().sort((a, b) => b.ts - a.ts).slice(0, 300);
    return `<div class="card t-card"><h3>🕒 פעילות אחרונה</h3>
      <div class="table-wrap"><table class="t-table">
        <thead><tr><th>תאריך</th><th>שעה</th><th>תלמיד</th><th>רמה</th><th>משחק</th><th>תוצאה</th><th>כוכבים</th><th>משך</th></tr></thead>
        <tbody>${list.map((a) => { const s = byId[a.studentId]; return `<tr>
          <td>${fmtDate(a.ts)}</td><td>${fmtTime(a.ts)}</td><td>${s ? H.esc(s.first + ' ' + s.last) : '<span class="muted">נמחק</span>'}</td>
          <td>${levelShort(a.level)}</td><td>${gameName(a.game)}</td><td>${a.correct}/${a.total} (${pctStr(a.correct, a.total)})</td>
          <td class="stars-cell">${'★'.repeat(a.stars)}</td><td>${Math.round((a.durationSec || 0) / 60 * 10) / 10} דק'</td></tr>`; }).join('') || `<tr><td colspan="8" class="muted center">עוד אין פעילות</td></tr>`}
        </tbody></table></div></div>`;
  }

  // ---------- פרטי תלמיד ----------
  function detail(id) {
    const s = T.students.find((x) => x.id === id); if (!s) return;
    const x = statsFor(s);
    const games = {};
    for (const a of x.acts) { const k = `${a.level}:${a.game}`; const g = (games[k] ||= { level: a.level, game: a.game, n: 0, c: 0, t: 0 }); g.n++; g.c += a.correct; g.t += a.total; }
    // 14 ימים אחרונים
    const days = [];
    for (let i = 13; i >= 0; i--) { const d = U.dayKey(new Date(Date.now() - i * 86400000)); days.push({ d, n: x.acts.filter((a) => a.day === d).length }); }
    const maxD = Math.max(1, ...days.map((d) => d.n));
    const m = App.modal(`<div class="teacher detail">
      <h3>${x.p.avatar || '🙂'} ${H.esc(s.first)} ${H.esc(s.last)} <span class="code">${s.code}</span></h3>
      <p class="muted">${levelName(s.level)} · ${statusBadge(x)}</p>
      <div class="kpis small">
        <div class="kpi"><b>${x.games}</b><span>משחקים</span></div>
        <div class="kpi"><b>${x.pct == null ? '—' : Math.round(x.pct * 100) + '%'}</b><span>הצלחה</span></div>
        <div class="kpi"><b>${x.daysWeek}/7</b><span>ימים השבוע</span></div>
        <div class="kpi"><b>${x.minutes}</b><span>דקות</span></div>
        <div class="kpi"><b>${x.p.coins || 0}</b><span>מטבעות</span></div>
      </div>
      <h4>14 ימים אחרונים</h4>
      <div class="spark">${days.map((d) => `<i title="${d.d}: ${d.n}" style="height:${Math.max(4, (d.n / maxD) * 100)}%" class="${d.n ? '' : 'zero'}"></i>`).join('')}</div>
      <h4>לפי משחק</h4>
      <div class="table-wrap"><table class="t-table"><thead><tr><th>רמה</th><th>משחק</th><th>פעמים</th><th>הצלחה</th></tr></thead>
      <tbody>${Object.values(games).map((g) => `<tr><td>${levelShort(g.level)}</td><td>${gameName(g.game)}</td><td>${g.n}</td><td>${pctStr(g.c, g.t)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted center">אין עדיין</td></tr>'}</tbody></table></div>
      <div class="end-btns"><button class="btn" data-t="close">סגירה</button></div>
    </div>`);
    m.querySelector('[data-t=close]').onclick = () => App.closeModal();
  }

  function editStudent(id) {
    const s = T.students.find((x) => x.id === id); if (!s) return;
    const m = App.modal(`<form class="teacher edit-form" data-form="edit">
      <h3>✏️ עריכת תלמיד</h3>
      <label>שם פרטי<input class="field" name="first" value="${H.esc(s.first)}" required></label>
      <label>שם משפחה<input class="field" name="last" value="${H.esc(s.last)}" required></label>
      <label>קוד (4 ספרות)<input class="field" name="code" value="${s.code}" pattern="\\d{4}" maxlength="4" inputmode="numeric" required></label>
      <label>טלפון<input class="field" name="phone" type="tel" value="${H.esc(U.prettyPhone(s.phone))}"></label>
      <label>רמה<select class="field" name="level">${C.LEVELS.map((l) => `<option value="${l.id}" ${s.level === l.id ? 'selected' : ''}>${l.num}. ${l.name}</option>`).join('')}</select></label>
      <div class="end-btns"><button class="btn go">שמירה</button><button type="button" class="btn ghost" data-t="close">ביטול</button></div>
    </form>`);
    m.querySelector('[data-t=close]').onclick = () => App.closeModal();
    m.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const code = String(f.get('code')).trim();
      if (!/^\d{4}$/.test(code)) return toast('הקוד חייב להיות 4 ספרות');
      if (code === CFG.teacherCode) return toast('זה קוד המורה – בחרו קוד אחר');
      if (T.students.some((x) => x.code === code && x.id !== s.id)) return toast('הקוד הזה כבר בשימוש');
      const phone = U.normPhone(f.get('phone'));
      if (phone && T.students.some((x) => x.phone === phone && x.id !== s.id)) return toast('הטלפון הזה כבר רשום לתלמיד אחר');
      Object.assign(s, { first: f.get('first').trim(), last: f.get('last').trim(), code, phone, level: f.get('level') });
      await Store.saveStudent(s);
      App.closeModal(); toast('✔️ נשמר'); render();
    };
  }

  async function addStudents(list) {
    const added = [];
    for (const r of list) {
      if (!r.first) continue;
      const phone = U.normPhone(r.phone);
      if (phone && T.students.some((x) => x.phone === phone)) { toast(`הטלפון של ${r.first} כבר רשום – דילגתי`); continue; }
      const code = await Store.newCode(T.students);
      const s = { id: U.uid(), first: r.first.trim(), last: (r.last || '').trim(), code, phone, level: r.level || 'letters', createdAt: Date.now() };
      await Store.saveStudent(s);
      T.students.push(s); added.push(s);
    }
    return added;
  }

  function printCards() {
    const w = window.open('', '_blank');
    if (!w) return toast('אפשרו חלונות קופצים כדי להדפיס');
    const url = location.origin + location.pathname;
    w.document.write(`<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8"><title>כרטיסי קודים</title>
      <link href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;700;800&display=swap" rel="stylesheet">
      <style>body{font-family:Rubik,sans-serif;margin:16px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
      .c{border:3px dashed #a78bfa;border-radius:18px;padding:14px;text-align:center;break-inside:avoid}
      .n{font-size:20px;font-weight:700}.k{font-size:44px;font-weight:800;letter-spacing:8px;color:#7c3aed;margin:6px 0}
      .u{font-size:11px;color:#555;direction:ltr;word-break:break-all}.o{font-size:34px}</style></head><body>
      <div class="grid">${T.students.map((s) => `<div class="c"><div class="o">🦉📚</div><div class="n">${H.esc(s.first)} ${H.esc(s.last)}</div>
      <div>הקוד הסודי שלי:</div><div class="k">${s.code}</div><div class="u">${H.esc(url)}</div></div>`).join('')}</div>
      <script>setTimeout(()=>print(),600)<\/script></body></html>`);
    w.document.close();
  }

  // ---------- ייצוא לאקסל ----------
  async function loadXLSX() {
    if (window.XLSX) return;
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'js/vendor/xlsx.full.min.js';
      s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
  }

  async function exportExcel() {
    toast('מכין קובץ אקסל...');
    await load();
    try { await loadXLSX(); } catch (e) { return toast('לא הצלחנו לטעון את רכיב האקסל. בדקו חיבור לאינטרנט'); }
    const all = T.students.map(statsFor);
    const pct = (v) => (v == null ? '' : Math.round(v * 100) / 100);
    const dt = (ts) => (ts ? new Date(ts) : '');

    // 1. סיכום תלמידים
    const sum = all.map((x) => {
      const row = {
        'שם פרטי': x.s.first, 'שם משפחה': x.s.last, 'קוד': x.s.code, 'טלפון': U.prettyPhone(x.s.phone),
        'רמה': levelName(x.s.level), 'מצב': !x.games ? 'עוד לא התחיל' : x.needsReminder ? 'צריך תזכורת' : 'פעיל',
        'סה"כ משחקים': x.games, 'משחקים ב-7 ימים': x.week, 'ימי תרגול ב-7 ימים': x.daysWeek,
        'תשובות נכונות': x.correct, 'סה"כ תשובות': x.total, 'אחוז הצלחה': pct(x.pct),
        'כוכבים': x.stars, 'מטבעות': x.p.coins || 0, 'רצף ימים': x.streak, 'שיא רצף': x.p.bestStreak || 0,
        'דקות תרגול': x.minutes, 'משחקי כתיבה': x.writingGames,
        'תרגול אחרון': dt(x.last), 'ימים מאז תרגול': x.last ? x.idle : '',
      };
      for (const l of C.LEVELS) {
        const b = x.byLevel[l.id];
        row[`הצלחה - ${l.short}`] = b && b.total ? Math.round((b.correct / b.total) * 100) / 100 : '';
      }
      return row;
    });

    // 2. סיכום רמות
    const levels = C.LEVELS.map((l) => {
      const assigned = all.filter((x) => x.s.level === l.id);
      const played = T.acts.filter((a) => a.level === l.id);
      const c = played.reduce((n, a) => n + a.correct, 0), t = played.reduce((n, a) => n + a.total, 0);
      return {
        'רמה': `${l.num}. ${l.name}`, 'מספר תלמידים ברמה': assigned.length,
        'שמות התלמידים': assigned.map((x) => `${x.s.first} ${x.s.last}`).join(', '),
        'משחקים ששוחקו ברמה': played.length, 'תלמידים ששיחקו ברמה': new Set(played.map((a) => a.studentId)).size,
        'אחוז הצלחה ממוצע': t ? Math.round((c / t) * 100) / 100 : '',
      };
    });

    // 3. דירוג תרגול
    const rank = all.slice().sort((a, b) => b.week - a.week || b.games - a.games).map((x, i) => ({
      'מקום': i + 1, 'שם': `${x.s.first} ${x.s.last}`, 'רמה': levelShort(x.s.level),
      'משחקים ב-7 ימים': x.week, 'ימי תרגול ב-7 ימים': x.daysWeek, 'סה"כ משחקים': x.games, 'אחוז הצלחה': pct(x.pct),
    }));

    // 4. צריכים תזכורת
    const remind = all.filter((x) => x.needsReminder).sort((a, b) => b.idle - a.idle).map((x) => ({
      'שם פרטי': x.s.first, 'שם משפחה': x.s.last, 'טלפון': U.prettyPhone(x.s.phone), 'קוד': x.s.code,
      'רמה': levelShort(x.s.level), 'תרגול אחרון': dt(x.last), 'ימים בלי תרגול': x.last ? x.idle : 'לא התחיל',
    }));

    // 5. יומן פעילות
    const byId = Object.fromEntries(T.students.map((s) => [s.id, s]));
    const log = T.acts.slice().sort((a, b) => b.ts - a.ts).map((a) => {
      const s = byId[a.studentId] || { first: '(נמחק)', last: '', code: '' };
      return {
        'תאריך ושעה': new Date(a.ts), 'שם פרטי': s.first, 'שם משפחה': s.last, 'קוד': s.code,
        'רמה': levelShort(a.level), 'משחק': gameName(a.game), 'נכונות': a.correct, 'שאלות': a.total,
        'אחוז': a.total ? Math.round((a.correct / a.total) * 100) / 100 : '', 'כוכבים': a.stars, 'משך (שניות)': a.durationSec || 0,
      };
    });

    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    const addSheet = (rows, name, pctCols = [], dateCols = []) => {
      const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ '': 'אין נתונים' }], { cellDates: true });
      const keys = rows.length ? Object.keys(rows[0]) : [''];
      ws['!cols'] = keys.map((k) => ({ wch: Math.min(40, Math.max(k.length + 2, ...rows.map((r) => String(r[k] instanceof Date ? '00/00/0000 00:00' : r[k] ?? '').length + 2))) }));
      if (rows.length) ws['!autofilter'] = { ref: ws['!ref'] };
      const range = XLSX.utils.decode_range(ws['!ref']);
      keys.forEach((k, ci) => {
        const fmt = pctCols.includes(k) || k.startsWith('הצלחה - ') ? '0%' : dateCols.includes(k) ? 'dd/mm/yyyy hh:mm' : null;
        if (!fmt) return;
        for (let r = 1; r <= range.e.r; r++) { const cell = ws[XLSX.utils.encode_cell({ r, c: ci })]; if (cell && cell.v !== '') cell.z = fmt; }
      });
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    addSheet(sum, 'סיכום תלמידים', ['אחוז הצלחה'], ['תרגול אחרון']);
    addSheet(levels, 'סיכום רמות', ['אחוז הצלחה ממוצע']);
    addSheet(rank, 'מי מתרגל יותר', ['אחוז הצלחה']);
    addSheet(remind, 'צריכים תזכורת', [], ['תרגול אחרון']);
    addSheet(log, 'יומן פעילות', ['אחוז'], ['תאריך ושעה']);
    XLSX.writeFile(wb, `תוצאות תלמידים ${U.dayKey()}.xlsx`, { cellDates: true });
    toast('✔️ קובץ האקסל ירד');
  }

  // ---------- אירועים ----------
  app.addEventListener('click', async (e) => {
    if (!app.querySelector('.teacher')) return;
    const tab = e.target.closest('[data-tab]');
    if (tab && tab.closest('.t-tabs')) { T.tab = tab.dataset.tab; return render(); }
    const b = e.target.closest('[data-t]');
    if (!b) return;
    const id = b.dataset.id;
    switch (b.dataset.t) {
      case 'exit': return App.renderLogin();
      case 'refresh': await load(); render(); return toast('עודכן');
      case 'export': return exportExcel();
      case 'print': return printCards();
      case 'detail': return detail(id);
      case 'edit': return editStudent(id);
      case 'copy-remind': {
        const txt = T.students.map(statsFor).filter((x) => x.needsReminder).map((x) => `${x.s.first} ${x.s.last} – ${x.games ? x.idle + ' ימים' : 'לא התחיל'} ${U.prettyPhone(x.s.phone)}`).join('\n');
        try { await navigator.clipboard.writeText(txt); toast('הרשימה הועתקה 📋'); } catch (er) { toast('לא הצלחנו להעתיק'); }
        return;
      }
      case 'del': {
        const s = T.students.find((x) => x.id === id);
        if (!s || !confirm(`למחוק את ${s.first} ${s.last} וכל התוצאות שלו/ה?`)) return;
        await Store.deleteStudent(id); await load(); render(); return toast('נמחק');
      }
      case 'bulk': {
        const txt = app.querySelector('[data-bulk]').value;
        const level = app.querySelector('[data-bulk-level]').value;
        const rows = txt.split('\n').map((l) => l.split(/[,\t;]/).map((x) => x.trim())).filter((r) => r[0]).map(([first, last, phone]) => ({ first, last, phone, level }));
        if (!rows.length) return toast('אין שורות להוספה');
        const added = await addStudents(rows);
        await load(); render(); return toast(`✔️ נוספו ${added.length} תלמידים`);
      }
    }
  });

  app.addEventListener('submit', async (e) => {
    if (e.target.dataset.form !== 'add') return;
    e.preventDefault();
    const f = new FormData(e.target);
    const [s] = await addStudents([{ first: f.get('first'), last: f.get('last'), phone: f.get('phone'), level: f.get('level') }]);
    if (s) { await load(); render(); toast(`✔️ ${s.first} נוסף/ה – הקוד: <b>${s.code}</b>`, 5000); }
  });

  app.addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-level-of]');
    if (sel) {
      const s = T.students.find((x) => x.id === sel.dataset.levelOf);
      s.level = sel.value; await Store.saveStudent(s); toast(`✔️ ${s.first} עבר/ה ל${levelName(s.level)}`);
      return;
    }
    if (e.target.matches('[data-sort]')) { T.sort = e.target.value; render(); }
  });

  let ft;
  app.addEventListener('input', (e) => {
    if (!e.target.matches('[data-filter]')) return;
    T.filter = e.target.value;
    clearTimeout(ft);
    ft = setTimeout(() => {
      const pos = e.target.selectionStart;
      render();
      const inp = app.querySelector('[data-filter]'); inp.focus(); inp.setSelectionRange(pos, pos);
    }, 250);
  });

  window.Teacher = { open, exportExcel };
})();
