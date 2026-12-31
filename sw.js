/* 遅延カメラ - Service Worker
   VERSION の末尾とファイルの一覧は、build-pwa-delay.sh が自動で入れる（手で変えない） */
const VERSION = 'delaycam-app-4c2942bc';
const SHELL = ['./', './index.html', './manifest.webmanifest', './i18n.js?v=4c2942bc', './vendor/peerjs.min.js?v=4c2942bc', './vendor/mp4-muxer.js?v=4c2942bc', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png'];
const load = c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));

// 1組の全ファイルがそろったときだけ、新しい版として待機する。撮影中に切りかえないよう、画面から合図が来るまで待つ
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(load)); });
self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
  else if (e.data === 'version' && e.ports[0]) e.ports[0].postMessage(VERSION);
});

// 同じドメイン（github.io）のほかのアプリの保存分は消さない。
// 以前の版（delaycam-v…）は、公開を終えたもう1つの遅延カメラと名前が同じなので、このアプリのURLの分だけを消す
const cleanup = async () => {
  for (const k of await caches.keys()) {
    if (!k.startsWith('delaycam-') || k === VERSION) continue;
    const c = await caches.open(k), reqs = await c.keys();
    const own = reqs.filter(r => r.url.startsWith(self.registration.scope));
    if (own.length === reqs.length) await caches.delete(k);
    else await Promise.all(own.map(r => c.delete(r)));
  }
};
self.addEventListener('activate', e => { e.waitUntil(cleanup().then(() => self.clients.claim())); });

// 保存分が消えていたら（ほかのアプリの古い版が消すことがある）、つながったときに1組まるごと取り直す
const heal = async () => {
  const c = await caches.open(VERSION);
  const hits = await Promise.all(SHELL.map(u => c.match(u)));
  if (!hits.every(Boolean)) await load(c);
};
const saved = req => caches.open(VERSION).then(c => c.match(req));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // 画面本体：ネット優先（GitHub Pages の10分間の一時保存は使わず、最新版を確かめる）、つながらなければ保存済みの1組を使う
  if (req.mode === 'navigate') {
    const net = fetch(req, { cache: 'no-cache' });
    e.waitUntil(net.then(heal).catch(() => {}));
    e.respondWith(net.catch(() => saved('./index.html').then(r => r || Response.error())));
    return;
  }
  // 部品：保存済み優先。ファイル名に版（?v=）が付くので、新旧は混ざらない
  e.respondWith(saved(req).then(hit => hit || fetch(req)));
});
