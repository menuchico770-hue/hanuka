// ===== שכבת נתונים =====
// שני מצבים: Firebase (סנכרון לכל המכשירים + SMS) או מקומי (הדגמה על מכשיר אחד).
(function () {
  const CFG = window.APP_CONFIG;

  // ---------- עזרי זמן / טלפון ----------
  const U = {
    uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); },
    dayKey(d = new Date()) {
      const z = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
    },
    daysBetween(a, b) { // מפתחות יום
      if (!a || !b) return Infinity;
      return Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 86400000);
    },
    normPhone(p) {
      let d = String(p || '').replace(/[^\d+]/g, '');
      if (!d) return '';
      if (d.startsWith('+')) return d;
      if (d.startsWith('00')) return '+' + d.slice(2);
      if (d.startsWith('972')) return '+' + d;
      if (d.startsWith('0')) return '+972' + d.slice(1);
      return '+972' + d;
    },
    prettyPhone(p) {
      if (!p) return '';
      if (p.startsWith('+972')) {
        const l = '0' + p.slice(4);
        return l.length === 10 ? `${l.slice(0, 3)}-${l.slice(3)}` : l;
      }
      return p;
    },
  };

  const emptyProgress = () => ({
    coins: 0, stars: 0, games: 0, totalCorrect: 0, totalAnswers: 0,
    streak: 0, bestStreak: 0, lastPlayDay: null, days: [],
    avatar: '🐻', owned: ['🐻', '🐱', '🐶'], stickers: [],
    chestDay: null, today: { day: null, games: 0 }, perGame: {},
  });

  // ---------- מצב מקומי ----------
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('kr_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('kr_' + k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem('kr_' + k); } catch (e) {} },
  };

  const local = {
    mode: 'local',
    async init() {},
    async listStudents() { return LS.get('students', []); },
    async saveStudent(s) {
      const all = LS.get('students', []);
      const i = all.findIndex((x) => x.id === s.id);
      if (i >= 0) all[i] = s; else all.push(s);
      LS.set('students', all);
      return s;
    },
    async deleteStudent(id) {
      LS.set('students', LS.get('students', []).filter((s) => s.id !== id));
      LS.del('p_' + id);
      LS.set('activity', LS.get('activity', []).filter((a) => a.studentId !== id));
    },
    async getProgress(id) { return Object.assign(emptyProgress(), LS.get('p_' + id, {})); },
    async saveProgress(id, p) { LS.set('p_' + id, p); },
    async allProgress() {
      const out = {};
      for (const s of LS.get('students', [])) out[s.id] = Object.assign(emptyProgress(), LS.get('p_' + s.id, {}));
      return out;
    },
    async addActivity(a) {
      const all = LS.get('activity', []);
      all.push(a);
      LS.set('activity', all.slice(-6000));
    },
    async listActivity() { return LS.get('activity', []); },

    // קוד חד-פעמי מדומה: מוצג על המסך במקום SMS
    async sendOtp(phone) {
      this._otp = String(Math.floor(100000 + Math.random() * 900000));
      this._otpPhone = phone;
      return { demoCode: this._otp };
    },
    async verifyOtp(code) {
      if (code && code === this._otp) { this._otp = null; return true; }
      throw new Error('bad-code');
    },
  };

  // ---------- Firebase ----------
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src));
      document.head.appendChild(s);
    });
  }

  const FBV = '10.12.2';
  const fb = {
    mode: 'firebase',
    async init(cfg) {
      await loadScript(`https://www.gstatic.com/firebasejs/${FBV}/firebase-app-compat.js`);
      await loadScript(`https://www.gstatic.com/firebasejs/${FBV}/firebase-auth-compat.js`);
      await loadScript(`https://www.gstatic.com/firebasejs/${FBV}/firebase-firestore-compat.js`);
      firebase.initializeApp(cfg);
      this.auth = firebase.auth();
      this.auth.languageCode = 'he';
      this.db = firebase.firestore();
      try { await this.db.enablePersistence({ synchronizeTabs: true }); } catch (e) {}
      // מחכים לשחזור החיבור, ואם אין - כניסה אנונימית (כדי שכללי האבטחה יאפשרו גישה)
      await new Promise((res) => {
        const off = this.auth.onAuthStateChanged(async (u) => {
          off();
          if (!u) { try { await this.auth.signInAnonymously(); } catch (e) { console.warn(e); } }
          res();
        });
      });
    },
    col(n) { return this.db.collection(n); },
    async listStudents() {
      const q = await this.col('students').get();
      return q.docs.map((d) => d.data());
    },
    async saveStudent(s) { await this.col('students').doc(s.id).set(s); return s; },
    async deleteStudent(id) {
      await this.col('students').doc(id).delete();
      await this.col('progress').doc(id).delete();
      const q = await this.col('activity').where('studentId', '==', id).get();
      const batch = this.db.batch();
      q.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    },
    async getProgress(id) {
      const d = await this.col('progress').doc(id).get();
      return Object.assign(emptyProgress(), d.exists ? d.data() : {});
    },
    async saveProgress(id, p) { await this.col('progress').doc(id).set(p); },
    async allProgress() {
      const q = await this.col('progress').get();
      const out = {};
      q.docs.forEach((d) => { out[d.id] = Object.assign(emptyProgress(), d.data()); });
      return out;
    },
    async addActivity(a) { await this.col('activity').doc(a.id).set(a); },
    async listActivity() {
      const since = Date.now() - 180 * 86400000;
      const q = await this.col('activity').where('ts', '>=', since).get();
      return q.docs.map((d) => d.data()).sort((a, b) => a.ts - b.ts);
    },
    async sendOtp(phone, buttonId) {
      if (!this.verifier) {
        this.verifier = new firebase.auth.RecaptchaVerifier(buttonId, { size: 'invisible' });
      }
      this.confirmation = await this.auth.signInWithPhoneNumber(phone, this.verifier);
      return {};
    },
    async verifyOtp(code) {
      if (!this.confirmation) throw new Error('no-confirmation');
      await this.confirmation.confirm(code);
      return true;
    },
  };

  // ---------- API משותף ----------
  const Store = {
    U, emptyProgress, backend: local,
    get mode() { return this.backend.mode; },
    async init() {
      if (CFG.firebase && CFG.firebase.apiKey) {
        try { await fb.init(CFG.firebase); this.backend = fb; }
        catch (e) { console.error('Firebase init failed, using local mode', e); this.backend = local; this.fbError = true; }
      }
    },
    listStudents() { return this.backend.listStudents(); },
    saveStudent(s) { return this.backend.saveStudent(s); },
    deleteStudent(id) { return this.backend.deleteStudent(id); },
    getProgress(id) { return this.backend.getProgress(id); },
    saveProgress(id, p) { return this.backend.saveProgress(id, p); },
    allProgress() { return this.backend.allProgress(); },
    addActivity(a) { return this.backend.addActivity(a); },
    listActivity() { return this.backend.listActivity(); },
    sendOtp(phone, btn) { return this.backend.sendOtp(phone, btn); },
    verifyOtp(code) { return this.backend.verifyOtp(code); },

    async findByCode(code) {
      return (await this.listStudents()).find((s) => s.code === String(code)) || null;
    },
    async findByPhone(phone) {
      const p = U.normPhone(phone);
      return (await this.listStudents()).find((s) => s.phone && s.phone === p) || null;
    },
    // קוד ייחודי בן 4 ספרות, לא קוד המורה ולא קוד "קל מדי"
    async newCode(existing) {
      const used = new Set((existing || (await this.listStudents())).map((s) => s.code));
      used.add(CFG.teacherCode);
      const bad = (c) => /^(\d)\1{3}$/.test(c) || ['1234', '4321', '0123', '9876', '6789', '1212', '2121'].includes(c);
      for (let i = 0; i < 5000; i++) {
        const c = String(1000 + Math.floor(Math.random() * 9000));
        if (!used.has(c) && !bad(c)) return c;
      }
      throw new Error('no codes left');
    },

    // ---------- זכירת תלמיד מחובר במכשיר ----------
    session: {
      get() { return LS.get('session', null); },
      set(v) { LS.set('session', v); },
      clear() { LS.del('session'); },
    },
    prefs: {
      get(k, d) { return LS.get('pref_' + k, d); },
      set(k, v) { LS.set('pref_' + k, v); },
    },
  };

  window.Store = Store;
})();
