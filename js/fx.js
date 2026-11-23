// ===== אפקטים: הקראה, צלילים, קונפטי, עזרים =====
(function () {
  const H = {
    shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    pick(a) { return a[Math.floor(Math.random() * a.length)]; },
    sample(a, n) { return H.shuffle(a).slice(0, n); },
    esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
    // פירוק מילה מנוקדת לאות+סימנים
    clusters(w) { return w.match(/[א-ת][֑-ׇ]*/g) || []; },
    strip(w) { return w.replace(/[֑-ׇ]/g, ''); },
    sleep(ms) { return new Promise((r) => setTimeout(r, ms)); },
  };

  // ---------- הקראה ----------
  const Speech = {
    voice: null,
    get on() { return Store.prefs.get('speech', true); },
    set on(v) { Store.prefs.set('speech', v); },
    init() {
      if (!('speechSynthesis' in window)) return;
      const pick = () => {
        const vs = speechSynthesis.getVoices();
        const he = vs.filter((v) => /^(he|iw)/i.test(v.lang));
        this.voice = he.find((v) => /google/i.test(v.name)) || he.find((v) => /carmit/i.test(v.name)) || he[0] || null;
      };
      pick();
      speechSynthesis.onvoiceschanged = pick;
    },
    get available() { return 'speechSynthesis' in window; },
    say(text, { rate = 0.8, force = false } = {}) {
      if (!this.available || (!this.on && !force)) return Promise.resolve();
      return new Promise((res) => {
        try {
          speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'he-IL';
          if (this.voice) u.voice = this.voice;
          u.rate = rate; u.pitch = 1.1;
          u.onend = res; u.onerror = res;
          speechSynthesis.speak(u);
          setTimeout(res, 6000);
        } catch (e) { res(); }
      });
    },
    stop() { try { speechSynthesis.cancel(); } catch (e) {} },
  };

  // ---------- צלילים (נוצרים בקוד, בלי קבצים) ----------
  const Sound = {
    ctx: null,
    get on() { return Store.prefs.get('sound', true); },
    set on(v) { Store.prefs.set('sound', v); },
    ac() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; },
    tone(freq, start, dur, type = 'sine', vol = 0.18) {
      const c = this.ac(); if (!c) return;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq;
      const t = c.currentTime + start;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + dur + 0.05);
    },
    play(name) {
      if (!this.on) return;
      const T = (...a) => this.tone(...a);
      switch (name) {
        case 'good': T(660, 0, 0.15, 'triangle'); T(880, 0.1, 0.2, 'triangle'); T(1320, 0.2, 0.25, 'sine', 0.12); break;
        case 'bad': T(220, 0, 0.18, 'square', 0.06); T(180, 0.12, 0.25, 'square', 0.06); break;
        case 'coin': T(988, 0, 0.08, 'square', 0.07); T(1319, 0.07, 0.25, 'square', 0.07); break;
        case 'pop': T(500, 0, 0.06, 'sine', 0.2); T(900, 0.02, 0.08, 'triangle', 0.1); break;
        case 'tap': T(700, 0, 0.05, 'sine', 0.08); break;
        case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => T(f, i * 0.11, 0.3, 'triangle', 0.14)); break;
        case 'chest': [392, 523, 659, 784, 1047, 1568].forEach((f, i) => T(f, i * 0.08, 0.35, 'sine', 0.14)); break;
      }
    },
  };

  // ---------- קונפטי ----------
  const Confetti = {
    parts: [], running: false,
    burst(n = 140) {
      const cv = document.getElementById('confetti');
      if (!cv) return;
      cv.width = innerWidth; cv.height = innerHeight;
      const colors = ['#f472b6', '#facc15', '#34d399', '#60a5fa', '#a78bfa', '#fb923c'];
      for (let i = 0; i < n; i++) {
        this.parts.push({
          x: innerWidth / 2 + (Math.random() - 0.5) * 120, y: innerHeight * 0.35,
          vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 16 - 4,
          r: 5 + Math.random() * 7, c: H.pick(colors), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, life: 0,
        });
      }
      if (!this.running) this.loop(cv);
    },
    loop(cv) {
      this.running = true;
      const ctx = cv.getContext('2d');
      const step = () => {
        ctx.clearRect(0, 0, cv.width, cv.height);
        this.parts = this.parts.filter((p) => p.y < cv.height + 40 && p.life < 260);
        for (const p of this.parts) {
          p.life++; p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 3, p.r, p.r * 0.66);
          ctx.restore();
        }
        if (this.parts.length) requestAnimationFrame(step);
        else { this.running = false; ctx.clearRect(0, 0, cv.width, cv.height); }
      };
      requestAnimationFrame(step);
    },
  };

  function toast(msg, ms = 2600) {
    const t = document.getElementById('toast');
    t.innerHTML = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), ms);
  }

  // מעוף מטבעות לעבר מונה המטבעות
  function flyCoins(fromEl, n = 3) {
    const target = document.querySelector('[data-coins]');
    if (!fromEl || !target) return;
    const a = fromEl.getBoundingClientRect(), b = target.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'fly-coin'; c.textContent = '🪙';
      c.style.left = a.left + a.width / 2 + 'px'; c.style.top = a.top + a.height / 2 + 'px';
      document.body.appendChild(c);
      setTimeout(() => {
        c.style.transform = `translate(${b.left - a.left - a.width / 2}px, ${b.top - a.top - a.height / 2}px) scale(.6)`;
        c.style.opacity = '0.2';
      }, 30 + i * 90);
      setTimeout(() => c.remove(), 1000 + i * 90);
    }
  }

  Object.assign(window, { H, Speech, Sound, Confetti, toast, flyCoins });
})();
