// ===== Service Worker: עבודה בלי אינטרנט + תזכורות =====
const CACHE = 'korim-v1';
const SHELL = [
  './', 'index.html', 'css/style.css', 'js/config.js', 'js/content.js', 'js/store.js',
  'js/fx.js', 'js/games.js', 'js/teacher.js', 'js/app.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== 'korim-state').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// קודם רשת (כדי לקבל עדכונים), ואם אין אינטרנט - מהמטמון
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});

// ---------- מצב התלמיד (מתי שיחק לאחרונה) ----------
async function saveState(s) {
  const c = await caches.open('korim-state');
  await c.put('state', new Response(JSON.stringify(s)));
}
async function readState() {
  const c = await caches.open('korim-state');
  const r = await c.match('state');
  return r ? r.json() : {};
}
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'state') e.waitUntil(saveState(e.data));
});

function dayKey(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

const MSGS = [
  (n) => `${n || 'היי'}, הינשוף מחכה לך! 🦉 בוא/י לשחק`,
  (n, s) => s ? `🔥 רצף של ${s} ימים! אל תשבור/י אותו היום` : `🎁 תיבת האוצר היומית מחכה לך!`,
  () => `⭐ 3 משחקים קטנים והמשימה היומית שלך!`,
  () => `🎈 הבלונים מתגעגעים... בוא/י לפוצץ כמה!`,
];

async function remind() {
  const s = await readState();
  if (!s.notif) return;
  const h = new Date().getHours();
  if (h < 8 || h > 20) return; // לא בלילה
  if (s.lastPlayDay === dayKey()) return; // כבר שיחק היום
  if (s.lastRemind === dayKey()) return;   // כבר הזכרנו היום
  s.lastRemind = dayKey();
  await saveState(s);
  const msg = MSGS[Math.floor(Math.random() * MSGS.length)](s.name, s.streak);
  await self.registration.showNotification('קוראים עם מנוחי', {
    body: msg, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', dir: 'rtl', lang: 'he', tag: 'daily', renotify: true,
  });
}

// בדיקה תקופתית (נתמך בכרום/אנדרואיד כשהאפליקציה מותקנת)
self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'daily-reminder') e.waitUntil(remind());
});

// Push מהשרת (אם תוגדר בעתיד הודעת Push מ-Firebase)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (er) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'קוראים עם מנוחי', {
    body: d.body || 'בוא/י לשחק היום! 🦉', icon: 'icons/icon-192.png', dir: 'rtl', lang: 'he',
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => {
    for (const c of cs) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});
