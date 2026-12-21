// Keeps pages the user opened readable offline. Never queues writes. See
// docs/superpowers/specs/2026-12-18-m4-phone-experience-design.md, "Offline viewing".

const PAGES = 'pages-v1';
const STATIC = 'static-v1';
const SHELL = 'shell-v1';
const OFFLINE_URL = '/offline';

const MAX_PAGES = 50;
const DAY = 24 * 60 * 60 * 1000;
const MAX_AGE = 30 * DAY;
const RESAVE_AFTER = 5 * 60 * 1000;
const EXPIRE_EVERY = 60 * 60 * 1000;

// Never answered or saved by the worker.
const PASS_THROUGH = [/^\/api\//, /^\/groups\/[^/]+\/payments\/[^/]+\/receipt(\/|$)/];
const SIGN_IN = /^\/sign-in(\/|$)/;
// Answered offline with the offline page, but never saved.
const NEVER_SAVE = [SIGN_IN, /^\/verify(\/|$)/, /^\/join(\/|$)/, /^\/onboarding(\/|$)/, /^\/offline$/];

// Bumped by "clear", so a save that started before sign-out can't write afterwards.
let generation = 0;
let lastExpiry = 0;

const sameOrigin = (url) => url.origin === self.location.origin;
const passThrough = (url) => PASS_THROUGH.some((re) => re.test(url.pathname));
const savable = (url) => sameOrigin(url) && !passThrough(url) && !NEVER_SAVE.some((re) => re.test(url.pathname));
const isStaticFile = (url) => url.pathname.startsWith('/_next/static/') || /\.(woff2?|ttf|otf)$/.test(url.pathname);
const isDataRequest = (request, url) =>
  request.headers.has('RSC') || request.headers.has('Next-Router-Prefetch') || url.searchParams.has('_rsc');

function pageKey(href) {
  const url = new URL(href, self.location.origin);
  url.hash = '';
  return url.href;
}

function savedAt(response) {
  return Date.parse(response.headers.get('x-saved-at') ?? '');
}

function isPage(response) {
  return (
    response.status === 200 &&
    response.type === 'basic' &&
    !response.redirected &&
    (response.headers.get('Content-Type') ?? '').includes('text/html')
  );
}

/** A copy that keeps only the content type, plus when it was saved. */
async function stamp(response) {
  const headers = new Headers({ 'x-saved-at': new Date().toISOString() });
  const type = response.headers.get('Content-Type');
  if (type) headers.set('Content-Type', type);
  return new Response(await response.blob(), { status: 200, headers });
}

/** Built files a page needs: its CSS, scripts and preloaded fonts. */
function staticUrlsIn(html) {
  const found = html.match(/\/_next\/static\/[^"'\s\\)<>]+/g) ?? [];
  return [...new Set(found.map((path) => new URL(path, self.location.origin).href))];
}

async function fetchOk(href) {
  const response = await fetch(href);
  if (!response.ok || response.type !== 'basic') throw new Error(`${href}: ${response.status}`);
  return response;
}

/** Saves a page's built files, or refreshes their save time if they're older than a day, so they last as long as the page. */
async function saveStaticFiles(hrefs, gen) {
  const cache = await caches.open(STATIC);
  await Promise.all(
    hrefs.map(async (href) => {
      try {
        const hit = await cache.match(href);
        if (hit && Date.now() - savedAt(hit) < DAY) return;
        const copy = await stamp(hit ?? (await fetchOk(href)));
        if (gen === generation) await cache.put(href, copy);
      } catch {
        // Best effort: the page still shows, maybe without that file.
      }
    }),
  );
}

async function trimPages(cache) {
  const entries = [];
  for (const request of await cache.keys()) {
    const response = await cache.match(request);
    entries.push({ request, time: response ? savedAt(response) : 0 });
  }
  entries.sort((a, b) => (a.time || 0) - (b.time || 0));
  await Promise.all(entries.slice(0, Math.max(0, entries.length - MAX_PAGES)).map((e) => cache.delete(e.request)));
}

async function expire() {
  lastExpiry = Date.now();
  const cutoff = Date.now() - MAX_AGE;
  for (const name of [PAGES, STATIC]) {
    if (!(await caches.has(name))) continue;
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const response = await cache.match(request);
      if (!response || !(savedAt(response) > cutoff)) await cache.delete(request);
    }
  }
}

async function savePage(href, response, gen) {
  if (!isPage(response) || gen !== generation) return;
  const copy = await stamp(response);
  const files = staticUrlsIn(await copy.clone().text());
  if (gen !== generation) return;
  const cache = await caches.open(PAGES);
  if (gen !== generation) return;
  await cache.put(pageKey(href), copy);
  await trimPages(cache);
  await saveStaticFiles(files, gen);
  if (Date.now() - lastExpiry > EXPIRE_EVERY) await expire();
}

/** Asked by the app after an in-app navigation, which loads data rather than the page. */
async function saveFresh(href) {
  const url = new URL(href, self.location.origin);
  if (!savable(url)) return;
  const key = pageKey(url.href);
  const existing = await caches.match(key, { cacheName: PAGES });
  if (existing && Date.now() - savedAt(existing) < RESAVE_AFTER) return;
  const gen = generation;
  try {
    const response = await fetch(key, { credentials: 'same-origin', redirect: 'manual', headers: { Accept: 'text/html' } });
    await savePage(key, response, gen);
  } catch {
    // Offline or the server failed: keep the copy we have.
  }
}

async function withSavedAt(saved) {
  const at = new Date(savedAt(saved)).toISOString();
  const html = (await saved.text()).replace(/<html(?=[\s>])/i, `<html data-saved-at="${at}"`);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function offlinePage() {
  const saved = await caches.match(OFFLINE_URL, { cacheName: SHELL });
  if (!saved) return Response.error();
  const html = (await saved.text()).replace(/<html(?=[\s>])/i, '<html data-offline-fallback="true"');
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function networkFirst(event, url) {
  const gen = generation;
  try {
    const response = await fetch(event.request);
    // Reaching sign-in online means the session ended (signed out, expired or revoked), with or
    // without the Sign out button. Redirects to it arrive here as a new navigation too.
    if (SIGN_IN.test(url.pathname)) event.waitUntil(clearSaved());
    else if (savable(url) && isPage(response)) event.waitUntil(savePage(url.href, response.clone(), gen));
    return response;
  } catch {
    const saved = savable(url) ? await caches.match(pageKey(url.href), { cacheName: PAGES }) : undefined;
    const fresh = saved && Date.now() - savedAt(saved) < MAX_AGE;
    return fresh ? withSavedAt(saved) : offlinePage();
  }
}

async function cacheFirst(event) {
  const { request } = event;
  const fetchGen = generation;
  const hit =
    (await caches.match(request.url, { cacheName: STATIC })) ?? (await caches.match(request.url, { cacheName: SHELL }));
  if (hit) {
    if (Date.now() - savedAt(hit) > DAY) {
      const gen = generation;
      event.waitUntil(
        (async () => {
          const copy = await stamp(hit.clone());
          if (gen === generation) await (await caches.open(STATIC)).put(request.url, copy);
        })(),
      );
    }
    return hit;
  }
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') {
    const gen = fetchGen;
    event.waitUntil(
      (async () => {
        const copy = await stamp(response.clone());
        if (gen === generation) await (await caches.open(STATIC)).put(request.url, copy);
      })(),
    );
  }
  return response;
}

/** The offline page and the files it needs, replaced as a set on each install. */
async function saveShell() {
  const page = await stamp(await fetchOk(new Request(OFFLINE_URL, { cache: 'reload' })));
  const files = [];
  for (const href of staticUrlsIn(await page.clone().text())) {
    try {
      files.push([href, await stamp(await fetchOk(href))]);
    } catch {
      // The offline page still shows, maybe without that file.
    }
  }
  const cache = await caches.open(SHELL);
  const keep = new Set([new URL(OFFLINE_URL, self.location.origin).href, ...files.map(([href]) => href)]);
  await cache.put(OFFLINE_URL, page);
  await Promise.all(files.map(([href, copy]) => cache.put(href, copy)));
  await Promise.all((await cache.keys()).filter((r) => !keep.has(r.url)).map((r) => cache.delete(r)));
}

async function clearSaved() {
  generation += 1;
  await Promise.all([caches.delete(PAGES), caches.delete(STATIC)]);
}

self.addEventListener('install', (event) => {
  event.waitUntil(saveShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      const keep = [PAGES, STATIC, SHELL];
      await Promise.all((await caches.keys()).filter((name) => !keep.includes(name)).map((name) => caches.delete(name)));
      await expire();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (!sameOrigin(url)) return;
  if (isStaticFile(url)) {
    event.respondWith(cacheFirst(event));
  } else if (request.mode === 'navigate' && !isDataRequest(request, url) && !passThrough(url)) {
    event.respondWith(networkFirst(event, url));
  }
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data?.type === 'save-page' && typeof data.url === 'string') {
    event.waitUntil(saveFresh(data.url));
  } else if (data?.type === 'clear') {
    event.waitUntil(clearSaved().then(() => event.ports[0]?.postMessage({ type: 'cleared' })));
  }
});
