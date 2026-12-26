// Scope caches by full deployment path, including GitHub Pages project prefixes.
const root = self.registration.scope
const prefix = 'daybook:'+root+':'
const cacheKey = prefix+'0.13.0'
const shell = ['readiness.mjs','dependencies.mjs','suggestions.mjs','changes.mjs','trigger-engine.mjs','triggers.mjs','progress.mjs','knowledge.mjs','composer.mjs','search.mjs','reviews.mjs','daily.mjs','activities.mjs','places.mjs','answers.mjs','index.html','activity.mjs','style.css','threads.mjs','sky.mjs','spaces.mjs','model.mjs','storage.mjs','app.mjs',
  'blocks.mjs','functions.mjs','lists.mjs','tags.mjs','tag-field.mjs','primitives.mjs','record-types.mjs','protocols.mjs','protocol-engine.mjs','coordinator.mjs','actions.mjs','librarian.mjs','home.mjs','engine.mjs','tokenize.mjs','english.mjs','lexical.mjs','phrases.mjs','vocabulary.mjs','interpreter.mjs','when.mjs',
  'icons.mjs','mark.svg','touch.png','manifest.webmanifest'].map(file => new URL(file,root).href)
self.addEventListener('install',event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheKey)
    await cache.addAll(shell.map(url => new Request(url,{cache:'reload'})))
    // This shell is compatible with the existing book. Make it available on
    // the next reload without forcing an open Diary editor to lose its text.
    await self.skipWaiting()
  })())
})
self.addEventListener('activate',event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key!==cacheKey) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  url.search=''
  const key = url.href===root ? new URL('index.html',root).href : url.href
  if (!shell.includes(key)) return
  event.respondWith(caches.open(cacheKey).then(cache => cache.match(key)).then(hit => hit || fetch(event.request)))
})

