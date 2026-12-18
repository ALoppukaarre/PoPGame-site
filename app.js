'use strict';

// Decrypts the menu and the games in the browser. A decrypted game is put in
// Cache Storage, from where sw.js serves it like an ordinary folder of files.

const STORE = 'popgame-password';
const CACHE = 'popgame-games';
const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json', svg: 'image/svg+xml', png: 'image/png',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4',
  woff2: 'font/woff2', wasm: 'application/wasm'
};

const $ = id => document.getElementById(id);
const setStatus = text => { $('status').textContent = text; };
const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

class WrongPassword extends Error {}
let key;

async function download(name) {
  const response = await fetch(name, { cache: 'no-store' });
  if (!response.ok) throw new Error(name + ': ' + response.status);
  return response;
}

async function decrypt(name) {
  const data = new Uint8Array(await (await download(name)).arrayBuffer());
  let plain;
  try {
    plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: data.subarray(0, 12) }, key, data.subarray(12));
  } catch {
    throw new WrongPassword();
  }
  return JSON.parse(new TextDecoder().decode(plain));
}

async function loadMenu(password) {
  const site = await (await download('site.json?' + Date.now())).json();
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password.normalize('NFC').trim()),
    'PBKDF2', false, ['deriveKey']);
  key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(site.salt), iterations: site.iterations },
    material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return decrypt(site.menu);
}

async function play(game) {
  const files = await decrypt(game.file);
  const cache = await caches.open(CACHE);
  const base = new URL('play/' + game.slug + '/', location.href).href;
  for (const request of await cache.keys()) {
    if (request.url.startsWith(base)) await cache.delete(request);
  }
  for (const [path, content] of Object.entries(files)) {
    const type = TYPES[path.split('.').pop().toLowerCase()] || 'application/octet-stream';
    await cache.put(base + path.split('/').map(encodeURIComponent).join('/'),
      new Response(fromBase64(content), { headers: { 'Content-Type': type } }));
  }
  await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  location.href = base + 'index.html';
}

function showMenu(menu) {
  const list = $('games');
  list.replaceChildren(...menu.map(game => {
    const button = document.createElement('button');
    const title = document.createElement('strong');
    const description = document.createElement('span');
    title.textContent = game.title;
    description.textContent = game.description;
    button.append(title, description);
    button.addEventListener('click', async () => {
      setStatus('Ladataan…');
      try {
        await play(game);
        setStatus('');
      } catch (error) {
        console.error(error);
        setStatus('Peli ei auennut. Päivitä sivu ja yritä uudelleen.');
      }
    });
    const item = document.createElement('li');
    item.append(button);
    return item;
  }));
  list.hidden = false;
  $('logout').hidden = false;
  $('login').hidden = true;
}

async function forget() {
  localStorage.removeItem(STORE);
  await caches.delete(CACHE);
}

async function login(password, remember) {
  $('open').disabled = true;
  setStatus('Avataan…');
  try {
    const menu = await loadMenu(password);
    if (remember) localStorage.setItem(STORE, password);
    showMenu(menu);
    setStatus('');
  } catch (error) {
    $('login').hidden = false;
    if (error instanceof WrongPassword) {
      await forget();
      setStatus('Väärä salasana.');
      $('password').select();
    } else {
      console.error(error);
      setStatus('Lataus ei onnistunut. Tarkista verkkoyhteys ja yritä uudelleen.');
    }
  } finally {
    $('open').disabled = false;
  }
}

$('login').addEventListener('submit', event => {
  event.preventDefault();
  login($('password').value, $('remember').checked);
});
$('logout').addEventListener('click', async () => {
  await forget();
  location.reload();
});

const saved = localStorage.getItem(STORE);
if (saved) login(saved, true);
else $('login').hidden = false;
