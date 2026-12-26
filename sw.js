'use strict';
/* PASE DE VISITA · abrir sin internet
   Con internet siempre se pide primero la versión publicada; la copia guardada solo se usa
   si no hay conexión o tarda demasiado. No hay número de versión que cambiar al publicar.
   Solo se guardan los archivos del juego y la letra. Google (sesión y Drive), el servidor de
   tops y cualquier otra dirección pasan de largo: aquí no se tocan ni se guardan.
   La partida vive en localStorage, que este archivo no puede leer ni borrar. */
const JUEGO='pdv-juego-v1',LETRA='pdv-letra-v1';
const ESPERA=4000; // ms antes de abrir con la copia guardada si la red está muy lenta
const BASE=new URL('./',self.location).href;
const INICIO=BASE,APUNTES=BASE+'apuntes.json';
const EXTRAS=['manifest.webmanifest','iconos/icono-180.png','iconos/icono-192.png','iconos/icono-512.png'].map(f=>BASE+f);
const CSS_LETRA='https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@400;600;700&family=Press+Start+2P&display=swap';

self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil((async()=>{
    const c=await caches.open(JUEGO);
    await c.add(new Request(INICIO,{cache:'no-cache'})); // sin el juego no hay nada que abrir: si falla, se reintenta otro día
    await Promise.allSettled([APUNTES,...EXTRAS].map(u=>c.add(new Request(u,{cache:'no-cache'}))).concat(guardarLetra()));
  })());
});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  // solo las copias de este juego: otras páginas del mismo dominio pueden tener las suyas
  for(const k of await caches.keys())if(k.startsWith('pdv-')&&k!==JUEGO&&k!==LETRA)await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.origin==='https://fonts.gstatic.com'||r.url===CSS_LETRA){e.respondWith(letra(e));return;}
  if(u.origin!==self.location.origin)return;
  const limpia=u.origin+u.pathname; // sin ?amigo=…: la invitación la lee el juego, no cambia el archivo
  if(limpia===INICIO||limpia===BASE+'index.html')e.respondWith(redPrimero(e,INICIO));
  else if(limpia===APUNTES||EXTRAS.includes(limpia))e.respondWith(redPrimero(e,limpia));
});

async function redPrimero(e,clave){
  const c=await caches.open(JUEGO);
  // no-cache: pregunta siempre al servidor si hay algo nuevo (GitHub Pages deja copias de 10 minutos)
  const red=fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'}).then(async r=>{
    if(r.ok&&!r.redirected)await c.put(clave,r.clone()).catch(()=>{}); // sin espacio en el equipo: se sigue sin copia
    return r;
  });
  e.waitUntil(red.catch(()=>{})); // aunque se abra con la copia, la nueva termina de bajar para la próxima
  let reloj;const tarde=new Promise(ok=>{reloj=setTimeout(ok,ESPERA);});
  const r=await Promise.race([red.catch(()=>null),tarde]);clearTimeout(reloj);
  if(r&&r.ok)return r;
  return await c.match(clave)||r||red;
}

async function guardarLetra(){
  const c=await caches.open(LETRA),r=await fetch(CSS_LETRA);if(!r.ok)return;
  const css=await r.clone().text();await c.put(CSS_LETRA,r);
  await Promise.allSettled([...new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)'"]+/g)||[])].map(u=>c.add(u)));
}
async function letra(e){
  const c=await caches.open(LETRA),url=e.request.url,hay=await c.match(url);
  if(hay&&url!==CSS_LETRA)return hay; // los archivos de letra no cambian: su dirección lleva la versión
  const red=fetch(url).then(async r=>{if(r.ok)await c.put(url,r.clone()).catch(()=>{});return r;});
  if(hay){e.waitUntil(red.catch(()=>{}));return hay;}
  return red;
}
