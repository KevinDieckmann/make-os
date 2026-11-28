import fs from 'node:fs';
const I = 'http://localhost:3391', S = 'http://localhost:3392', R = 'http://localhost:3393';
const NEXO = "(()=>{const k=document.querySelector('.nexo-knopf'),f=document.querySelector('.nexo-figur');return JSON.stringify({knopf:!!k,figur:f?f.className:null,ort:f?[Math.round(f.getBoundingClientRect().left),Math.round(f.getBoundingClientRect().top)]:null,begleiter:document.documentElement.dataset.begleiter||''})})()";
const AUF = "(()=>{const k=document.querySelector('.nexo-knopf');if(!k)return 'KEIN KNOPF';k.click();return 'geklickt'})()";
const TAFEL = "(()=>{const t=document.querySelector('.nexo-tafel');if(!t)return 'KEINE TAFEL';const r=t.getBoundingClientRect();return JSON.stringify({offen:t.className,fragen:[...t.querySelectorAll('.nexo-frage')].map(x=>x.textContent),wege:[...t.querySelectorAll('[class^=nexo-weg]')].map(x=>x.textContent),imBild:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,kasten:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]})})()";
const FRAGE = n => `(()=>{const f=document.querySelectorAll('.nexo-frage')[${n}];if(!f)return 'KEINE FRAGE';f.click();const t=document.querySelector('.nexo-tafel');const a=t.querySelector('.nexo-antwort'),m=t.querySelector('.nexo-mehr');return JSON.stringify({antwort:a?a.textContent:null,mehr:m?m.textContent+' → '+m.getAttribute('href'):null})})()`;
const nexo = (k, basis, pfad, w, h, n, warte = 5000) => ({ name: `${k}-nexo-${w}`, url: basis + pfad, w, h, lade: 2500, zeig: true, js: [warte, NEXO, AUF, 900, TAFEL, FRAGE(n), 700] });
const BU = "(()=>{const r=[...document.querySelectorAll('[data-reihe]')].find(x=>!x.hidden);if(!r)return 'KEINE REIHE';const g=r.querySelector('[data-geben]');return JSON.stringify({reihe:r.dataset.reihe,st:[...r.querySelectorAll('[data-station]')].map(s=>s.className.replace(/bu-station|bu-ergebnis|ag-\\w+/g,'').trim()||'-'),geben:g?(g.disabled?'gesperrt':'frei'):'-',wahl:[...document.querySelectorAll('[data-bsp]')].map(b=>b.getAttribute('aria-pressed')||b.className)})})()";
const jobs = [
  { name: '', titel: 'i-fahrt-tasten', url: I + '/?fahrt=1', w: 1440, h: 900, bereit: true, lade: 1500, zeig: true, js: [900, 'stand:Start', ...Array.from({ length: 6 }, (_, i) => ['taste:ArrowDown', 1700, 'stand:runter ' + (i + 1)]).flat(), NEXO, 'taste:ArrowUp', 1700, 'stand:hoch'] },
  ...['', 'e1', 'e2', 'e3', 'dach'].flatMap(s => [[1440, 900], [390, 844]].map(([w, h]) => ({ name: `i-haus-${s || 'start'}-${w}`, url: I + '/?fahrt=1' + (s ? '&szene=' + s : ''), w, h, bereit: true, lade: 1500, ms: 6000, zeig: true, js: [500, 'stand:' + (s || 'start')] }))),
  { name: 'i-haus-ruhig-1440', titel: 'weniger Bewegung', url: I + '/?fahrt=1', w: 1440, h: 900, reduziert: true, lade: 3000, zeig: true, js: ["JSON.stringify({klassen:document.documentElement.className,bereit:document.documentElement.dataset.bereit})"] },
  { name: 'i-kurz-1440', url: I + '/?fahrt=1', w: 1440, h: 900, bereit: true, lade: 1500, zeig: true, js: ['klicksel:#ueberspringen', 5500, 'stand:übersprungen', NEXO, AUF, 900, TAFEL, FRAGE(0), 700] },
  { name: 'i-kurz-390', url: I + '/?fahrt=1', w: 390, h: 844, bereit: true, lade: 1500, zeig: true, js: ["(()=>{const u=document.getElementById('ueberspringen');u.click();return 'übersprungen'})()", 5500, 'stand:übersprungen', NEXO, AUF, 900, TAFEL, 500] },
  { name: 'i-bereiche-1440', url: I + '/#bereiche', w: 1440, h: 900, lade: 3500, zeig: true, js: ["JSON.stringify({y:Math.round(scrollY),kacheln:[...document.querySelectorAll('#bereiche a')].map(a=>a.getAttribute('href'))})"] },
  { name: 'i-buehne-1440', url: I + '/innovation/ki-agenten/', w: 1440, h: 900, lade: 2500, zeig: true, js: [1500, BU, "document.querySelectorAll('[data-bsp]')[1].click();'Beispiel 2 gewählt'", 3500, BU, 4000, BU, 4000, BU, 4000, BU, "(()=>{const r=[...document.querySelectorAll('[data-reihe]')].find(x=>!x.hidden);const g=r.querySelector('[data-geben]');if(g.disabled)return 'FREIGEBEN GESPERRT';g.click();return 'freigegeben'})()", 2500, BU] },
  { name: 'i-buehne-390', url: I + '/innovation/ki-agenten/', w: 390, h: 844, lade: 2500, zeig: true, js: [9000, BU] },
  nexo('i-agenten', I, '/innovation/ki-agenten/vertrieb/', 1440, 900, 2),
  nexo('i-preise', I, '/preise/', 390, 844, 1),
  { name: 's-start-1440', url: S + '/', w: 1440, h: 900, lade: 5000, zeig: true, js: ["JSON.stringify({fehler:document.documentElement.dataset.fehler||'',auftakt:(document.querySelector('[data-auftakt],.auftakt')||{}).className||''})"] },
  { name: 's-start-1440-spaeter', url: S + '/', w: 1440, h: 900, lade: 5000, ms: 9000 },
  nexo('s', S, '/', 1440, 900, 1, 7000), nexo('s', S, '/', 390, 844, 0, 7000),
  { name: 's-fenster-1440', url: S + '/#erstgespraech-agentur', w: 1440, h: 900, lade: 4000, zeig: true, js: ["JSON.stringify({offen:document.getElementById('buchen').open,titel:(document.getElementById('buchen-titel')||{}).textContent})"] },
  { name: 's-fenster-390', url: S + '/', w: 390, h: 844, lade: 4000, zeig: true, js: ["document.querySelector('[data-buchen]').click();'geklickt'", 1200, "JSON.stringify({offen:document.getElementById('buchen').open,nexo:getComputedStyle(document.querySelector('.nexo-figur')||document.body).opacity})"] },
  { name: 'r-start-1440', url: R + '/', w: 1440, h: 900, lade: 4000 },
  nexo('r', R, '/', 1440, 900, 1, 6000), nexo('r', R, '/', 390, 844, 2, 6000),
  { name: 'r-fenster-1440', url: R + '/#erstgespraech', w: 1440, h: 900, lade: 4000, zeig: true, js: ["JSON.stringify({offen:document.getElementById('buchen').open,titel:(document.getElementById('buchen-titel')||{}).textContent})"] },
  { name: 'r-check-390', url: R + '/check/', w: 390, h: 844, lade: 3000 },
];
fs.writeFileSync('jobs-klick.json', JSON.stringify(jobs, null, 1)); console.log(jobs.length + ' Aufträge');
