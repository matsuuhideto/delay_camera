// 遅延カメラ Service Worker
// 更新時は VERSION を上げる → 古いキャッシュは自動削除され、アプリ内に「更新があります」と表示される
const VERSION = 'v1.3.0';
const CACHE = 'delaycam-' + VERSION;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './vendor/peerjs.min.js',
  './vendor/mp4-muxer.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
});

// 遅延カメラは2つ（delay_camera と delay_camera_remote_camera）あり、保存分の名前の付け方が同じ。
// 相手の分を消さないよう、古い版のうち、このアプリのURLの分だけを消す
const cleanup = async () => {
  for (const k of await caches.keys()) {
    if (!k.startsWith('delaycam-') || k === CACHE) continue;
    const c = await caches.open(k);
    const reqs = await c.keys();
    const own = reqs.filter(r => r.url.startsWith(self.registration.scope));
    if (own.length === reqs.length) await caches.delete(k);
    else await Promise.all(own.map(r => c.delete(r)));
  }
};

self.addEventListener('activate', e => {
  e.waitUntil(
    cleanup().then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

// 保存分が消えていたら（ほかのアプリの古い版が消すことがある）、つながったときに1組まるごと取り直す
const heal = async () => {
  const c = await caches.open(CACHE);
  const hits = await Promise.all(ASSETS.map(u => c.match(u)));
  if (!hits.every(Boolean)) await c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })));
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  // ページ本体：ネット優先（最新版を取得）、オフライン時はキャッシュ
  if (req.mode === 'navigate') {
    const net = fetch(req)
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); return res; });
    e.waitUntil(net.then(heal).catch(() => {}));
    e.respondWith(net.catch(() => caches.match('./index.html')));
    return;
  }

  // アイコン等：キャッシュ優先
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
