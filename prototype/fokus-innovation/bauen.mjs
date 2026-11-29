#!/usr/bin/env node
// ─── MAKE Innovation · Website (Prototyp 25.10.2026, dritte Fassung) ─────────────────────────────────────────────────
// Alle Seiten aus EINER Quelle: inhalt/fokus.json (Marke, Leitidee, Bereiche, Abend, Über uns — aus dem Positionierungs-Doc)
// und den Angeboten der bisherigen Website (makeinnovation/inhalt/*.json: Preise, Produktblätter, Fragen). Nie eine Seite von
// Hand ändern — Text in den JSON-Dateien, Aussehen in css/, dann:
//   node prototype/fokus-innovation/bauen.mjs            → schreibt alle Seiten und prüft sie
//   node prototype/fokus-innovation/bauen.mjs --pruefen  → nur prüfen (Ausgang 1 bei Abweichung oder Regelverstoß)
// Regeln: keine Cookies, kein Tracking, keine Formulare (einzige Ausnahme 31.10.: „Vorlage per E-Mail anfordern“, `form[data-unterlage]` ohne
// action — js/unterlage.js schickt an die eigene App, die CSP `form-action 'none'` bleibt), keine fremden Quellen, keine Inline-Skripte oder -Stile (CSP 'self'),
// der Name der eigenen Software und Connect stehen nirgends, Statistiken nur mit Quelle.
// Suche (27.10.): jede Seite trägt Titel, Beschreibung, Canonical, Vorschaubild und strukturierte Daten (JSON-LD, als Datenblock
// erlaubt — kein ausführbares Skript). Dazu sitemap.xml, robots.txt, llms.txt für KI-Suchen und site.webmanifest. Ob Suchmaschinen
// die Seite aufnehmen dürfen, entscheidet EIN Schalter: inhalt/fokus.json › seo.oeffentlich (bis Kevins Freigabe false).
// Vorschaubilder und Icons erzeugt bilder.mjs (braucht Chrome) — nach neuen Seiten oder geänderten Titeln einmal laufen lassen.

import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, copyFileSync, readdirSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buehne, videoAbschnitt, BILD_JE_GRUPPE } from './problembilder.mjs';
import { bereichGrafik, teamGrafik, tuerZeichen, belegBahn, markenZeichen } from './grafiken.mjs';
import { hausBauen } from './haus/haus-bau.mjs';
import { fragenDatei } from './haus/fragen-kurz.mjs';

export const ORDNER = dirname(fileURLToPath(import.meta.url));
const REPO = join(ORDNER, '..', '..');
const lies = (p) => JSON.parse(readFileSync(p, 'utf8'));
/** Buchungsseite der eigenen Anwendung — dieselbe Form wie BUCHUNG_OFFEN in middleware.ts. */
const BUCHUNG = /^\/buchen\/[a-z0-9-]{1,40}-[a-f0-9]{24}$/;
/** Feste Adresse fürs Erstgespräch (31.10.): die App leitet auf die in MAKE OS gewählte Buchungsseite weiter (Caddy reicht sie durch). */
const ERSTGESPRAECH = '/erstgespraech';

// ── Hilfen ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const e = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Texte der bisherigen Website: Altnamen der Marke ersetzen (der Prüfer meldet jeden Rest). */
const BEGRIFFE = [
  [/aus dem MAKE-Netzwerk/g, 'aus unserem Netzwerk'], [/MAKE-Netzwerk/g, 'Netzwerk'],
  // Interne Begriffe der Produktblätter in Worte, die Kunden verstehen
  [/Bestandsreaktivierung nach BEAN/g, 'Reaktivierung deiner Bestandskunden'], [/Skriptset mit BANT/g, 'Gesprächsleitfäden mit Bedarfsfragen'],
  [/33 gute Gründe/g, '33 Kaufargumente'], [/Security-Call gegen No-Shows/g, 'Erinnerungsanruf gegen ausgefallene Termine'],
  [/Onboarding mit Stempelkarte \(10 Stationen\)/g, 'Einarbeitung in 10 Stationen'], [/Stempelkarte vor dem ersten Live-Call/g, 'Einarbeitung vor dem ersten Live-Call'],
  [/die Stempelkarte abgeschlossen/g, 'die Einarbeitung abgeschlossen'], [/Sektionen/g, 'Abschnitte'], [/ im Hero/g, ' im Startbild'], [/7 Worten/g, '7 Wörtern'],
  // Prüfbericht 27.10.: Fachwörter, die ein Mittelständler nicht kennt, und „gehören“ passt nicht zum einfachen Nutzungsrecht.
  [/Quick Win aus (deinem|Ihrem) Bestand/g, 'ein erster schneller Erfolg aus deinem Kundenbestand'], [/ als Quick Win/g, ' als erster schneller Erfolg'], [/\bStages\b/g, 'Stufen'],
  [/mit (\d+ bis \d+) Abschnitte\b/g, 'mit $1 Abschnitten'], [/Video Serie/g, 'Videoserie'],
  [/Gehören Skripte und Playbooks danach mir\?/g, 'Darf ich Skripte und Playbooks danach weiter nutzen?'],
  // Umbau 28.11.: Der Podcast kommt auf der Website nicht mehr vor, auch nicht als Medienkanal im Text der PR-Angebote (Quelle: makeinnovation/inhalt, nur lesen).
  [/in Medien, Podcasts und auf Bühnen/g, 'in Medien und auf Bühnen'], [/Medien, Podcasts und Veranstalter/g, 'Medien und Veranstalter'], [/Redaktionen, Podcasts und Veranstaltern/g, 'Redaktionen und Veranstaltern'],
  [/regionale Medien und Podcasts/g, 'regionale Medien'], [/Redaktionen und Podcasts/g, 'Redaktionen'], [/jeder Auftritt und jeder Podcast ist ein Anlass/g, 'jeder Auftritt ist ein Anlass'],
  [/Interviews, Podcasts, Auftritte/g, 'Interviews und Auftritte'], [/Medien, Podcasts und/g, 'Medien und'],
  [/Fachmedien und Podcasts/g, 'Fachmedien'], [/Vortrag, Interview und Podcast/g, 'Vortrag und Interview'], [/Interviews, Podcasts und Auftritte/g, 'Interviews und Auftritte'],
];
/** Preise in Ratgebern und Suchtexten nur als Platzhalter: {preis:id}, {ab:id} (erster Preis einer Staffel), {zusatz:id}. */
let ANGEBOTE = [];
// Seit 30.10. (Kevin: „Wir machen immer ab-Preise“) wird jeder Preis-Platzhalter zum Einstiegspreis mit „ab“ — „für {preis:x}“ wird „ab …“,
// am Satzanfang „Ab …“; steht schon „ab“ davor, kommt keins dazu.
const platz = (s) => String(s ?? '').replace(/(\bfür )?\{(preis|ab|zusatz):([a-z0-9-]+)\}/g, (_, fuer, art, id, pos, ganz) => {
  const a = ANGEBOTE.find((x) => x.id === id);
  if (!a) throw new Error(`Platzhalter ohne Angebot: {${art}:${id}}`);
  if (art === 'zusatz') return `${fuer ?? ''}${a.preis_zusatz ?? ''}`;
  const betrag = `${a.preis.replace(/^ab /, '').split(' / ')[0].replace(/ €$/, '')}\u00a0€`;
  const davor = ganz.slice(0, pos);
  if (!fuer && /\bab $/i.test(davor)) return betrag;
  return `${!fuer && (pos === 0 || /[.?!:]\s*$/.test(davor)) ? 'Ab' : 'ab'} ${betrag}`;
});
const alt = (s) => BEGRIFFE.reduce((x, [re, neu]) => x.replace(re, neu), platz(s));
/** Anker aus einer Überschrift: „Schritt 4: Wenige Kennzahlen“ → „schritt-4-wenige-kennzahlen“. */
export const slug = (s) => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Klartext für Suchtexte und strukturierte Daten (ohne HTML, Platzhalter ersetzt). */
const klar = (s) => alt(s).replace(/\[\[KEVIN: [^\]]*\]\]/g, '').replace(/\s+/g, ' ').trim();
/** Text mit Platzhaltern: [[KEVIN: …]] wird markiert und vom Prüfer gezählt. */
const t = (s) => e(alt(s)).replace(/\[\[KEVIN: ([^\]]*)\]\]/g, (_, x) => `<span class="ph">[[KEVIN: ${x}]]</span>`);
const istPlatzhalter = (s) => /\[\[KEVIN:/.test(String(s ?? ''));
/** Wie t(), aber ohne BEGRIFFE — für Namen, die wörtlich stehen müssen (Titel der Bausteine, Firmierung des Verkäufers). */
const wort = (s) => e(platz(s)).replace(/\[\[KEVIN: ([^\]]*)\]\]/g, (_, x) => `<span class="ph">[[KEVIN: ${x}]]</span>`);
const stempel = (datei) => createHash('sha256').update(readFileSync(join(ORDNER, datei))).digest('hex').slice(0, 10);
/** Versionsstempel aus dem Inhalt (für Dateien, die dieser Lauf erst schreibt: „Das Haus“). */
/** Bildvarianten (WebP), die `node bildvarianten.mjs` neben die JPG-Quellen legt: <name>-<breite>.webp. Gibt es welche, wird aus dem Bild-Tag ein <picture> mit srcset; das JPG bleibt als Rückfall. */
const webpVarianten = (datei) => {
  const ord = join(ORDNER, dirname(datei)), name = basename(datei, '.jpg'), rx = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)\\.webp$`);
  return existsSync(ord) ? readdirSync(ord).map((n) => [n.match(rx)?.[1], n]).filter(([b]) => b).map(([b, n]) => [Number(b), `/${dirname(datei)}/${n}`]).sort((x, y) => x[0] - y[0]) : [];
};
const webpBild = (img, sizes) => {
  const m = img.match(/ src="\/([^"]+\.jpg)"/); if (!m) return img;
  const v = webpVarianten(m[1]); if (!v.length) return img;
  return `<picture><source type="image/webp" srcset="${v.map(([b, pfad]) => `${pfad} ${b}w`).join(', ')}" sizes="${sizes}">${img}</picture>`;
};
const stempelText = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);
let BEGLEITER = ''; // js/begleiter.js (der Begleiter auf allen Seiten): entsteht mit dem Haus aus haus/nexo-figur.js + haus/begleiter-seite.js; leer = abgeschaltet (haus/szenen.json › begleiter: false)
const PFEIL = '<svg class="pfeil" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>';
// Marke MAKE Innovation, Zeichen „Durchbruch“ (Spur · Wand · Kern, 09.11.2026). Pfade aus dem Markenpaket (01-logo/svg) — nie von Hand ändern.
const MARKE_PFAD = {
  spur: 'M6,18.5H14.5M4,24H14.5M8,29.5H14.5',
  wand: 'M18.8,6H24.2A0.8,0.8 0 0 1 25,6.8V12.44A12.8,12.8 0 0 0 18,21.25V6.8A0.8,0.8 0 0 1 18.8,6ZM18,26.75A12.8,12.8 0 0 0 25,35.56V41.2A0.8,0.8 0 0 1 24.2,42H18.8A0.8,0.8 0 0 1 18,41.2Z',
  kopfWort: 'M58.57 30.30L56 30.30L56.68 18.00L60.97 18.00L63.46 28.52L63.15 28.52L65.66 18.00L69.95 18.00L70.63 30.30L68.06 30.30L67.51 19.88L67.54 19.88L64.93 30.30L61.70 30.30L59.09 19.88L59.12 19.88L58.57 30.30ZM77.39 30.30L74.55 30.30L79.27 18.00L82.63 18.00L87.33 30.30L84.49 30.30L80.94 19.91L77.39 30.30ZM84.22 26.93L77.64 26.93L77.64 24.82L84.22 24.82L84.22 26.93ZM94.22 30.30L91.58 30.30L91.58 18.00L94.22 18.00L94.22 23.03L99.28 18.00L102.54 18.00L97.98 22.52L102.86 30.30L99.82 30.30L96.16 24.32L94.22 26.25L94.22 30.30ZM116.07 30.30L107.27 30.30L107.27 18.00L115.95 18.00L115.95 20.23L109.91 20.23L109.91 22.76L115.03 22.76L115.03 24.90L109.91 24.90L109.91 28.07L116.07 28.07L116.07 30.30Z',
  kopfUnter: 'M131.55 30.30L125.99 30.30L125.99 28.50L127.66 28.50L127.66 19.80L125.99 19.80L125.99 18.00L131.55 18.00L131.55 19.80L129.88 19.80L129.88 28.50L131.55 28.50L131.55 30.30ZM138.65 30.30L136.53 30.30L136.53 18.00L139.67 18.00L145.60 28.99L145.00 29.04L145.00 18.00L147.11 18.00L147.11 30.30L144.09 30.30L138.01 19.24L138.65 19.18L138.65 30.30ZM154.79 30.30L152.67 30.30L152.67 18.00L155.81 18.00L161.74 28.99L161.14 29.04L161.14 18.00L163.26 18.00L163.26 30.30L160.23 30.30L154.16 19.24L154.79 19.18L154.79 30.30ZM174.25 30.51L174.25 30.51Q172.38 30.51 171.01 29.74Q169.65 28.97 168.91 27.54Q168.18 26.11 168.18 24.15L168.18 24.15Q168.18 22.18 168.91 20.76Q169.65 19.33 171.01 18.56Q172.38 17.78 174.25 17.78L174.25 17.78Q176.12 17.78 177.48 18.56Q178.84 19.33 179.58 20.76Q180.31 22.18 180.31 24.15L180.31 24.15Q180.31 26.11 179.58 27.54Q178.84 28.97 177.48 29.74Q176.12 30.51 174.25 30.51ZM174.25 28.66L174.25 28.66Q175.41 28.66 176.24 28.12Q177.08 27.57 177.52 26.56Q177.96 25.55 177.96 24.15L177.96 24.15Q177.96 22.74 177.52 21.73Q177.08 20.72 176.24 20.18Q175.41 19.64 174.25 19.64L174.25 19.64Q173.09 19.64 172.26 20.18Q171.43 20.72 170.98 21.73Q170.53 22.74 170.53 24.15L170.53 24.15Q170.53 25.55 170.98 26.56Q171.43 27.57 172.26 28.12Q173.09 28.66 174.25 28.66ZM191.45 30.30L188.71 30.30L184.26 18.00L186.64 18.00L190.23 28.87L189.95 28.87L193.51 18.00L195.88 18.00L191.45 30.30ZM201.66 30.30L199.29 30.30L204.19 18.00L206.84 18.00L211.73 30.30L209.35 30.30L205.51 19.79L201.66 30.30ZM208.79 26.68L202.21 26.68L202.21 24.89L208.79 24.89L208.79 26.68ZM221.79 30.30L219.57 30.30L219.57 19.85L215.21 19.85L215.21 18.00L226.17 18.00L226.17 19.85L221.79 19.85L221.79 30.30ZM235.80 30.30L230.24 30.30L230.24 28.50L231.91 28.50L231.91 19.80L230.24 19.80L230.24 18.00L235.80 18.00L235.80 19.80L234.13 19.80L234.13 28.50L235.80 28.50L235.80 30.30ZM246.21 30.51L246.21 30.51Q244.34 30.51 242.98 29.74Q241.61 28.97 240.88 27.54Q240.14 26.11 240.14 24.15L240.14 24.15Q240.14 22.18 240.88 20.76Q241.61 19.33 242.98 18.56Q244.34 17.78 246.21 17.78L246.21 17.78Q248.08 17.78 249.44 18.56Q250.81 19.33 251.54 20.76Q252.28 22.18 252.28 24.15L252.28 24.15Q252.28 26.11 251.54 27.54Q250.81 28.97 249.44 29.74Q248.08 30.51 246.21 30.51ZM246.21 28.66L246.21 28.66Q247.37 28.66 248.21 28.12Q249.04 27.57 249.48 26.56Q249.93 25.55 249.93 24.15L249.93 24.15Q249.93 22.74 249.48 21.73Q249.04 20.72 248.21 20.18Q247.37 19.64 246.21 19.64L246.21 19.64Q245.06 19.64 244.22 20.18Q243.39 20.72 242.94 21.73Q242.49 22.74 242.49 24.15L242.49 24.15Q242.49 25.55 242.94 26.56Q243.39 27.57 244.22 28.12Q245.06 28.66 246.21 28.66ZM259.32 30.30L257.20 30.30L257.20 18.00L260.35 18.00L266.28 28.99L265.67 29.04L265.67 18.00L267.79 18.00L267.79 30.30L264.76 30.30L258.69 19.24L259.32 19.18L259.32 30.30Z',
  stapelWort: 'M-58.58 113L-65.04 113L-63.32 82.06L-52.54 82.06L-46.29 108.53L-47.06 108.53L-40.76 82.06L-29.98 82.06L-28.26 113L-34.73 113L-36.10 86.79L-36.04 86.79L-42.59 113L-50.71 113L-57.26 86.79L-57.20 86.79L-58.58 113ZM-18.24 113L-25.38 113L-13.52 82.06L-5.07 82.06L6.74 113L-0.39 113L-9.33 86.88L-18.24 113ZM-1.08 104.54L-17.62 104.54L-17.62 99.23L-1.08 99.23L-1.08 104.54ZM17.10 113L10.47 113L10.47 82.06L17.10 82.06L17.10 94.72L29.82 82.06L38.01 82.06L26.56 93.43L38.83 113L31.18 113L21.98 97.96L17.10 102.82L17.10 113ZM65.04 113L42.91 113L42.91 82.06L64.74 82.06L64.74 87.67L49.55 87.67L49.55 94.05L62.44 94.05L62.44 99.42L49.55 99.42L49.55 107.39L65.04 107.39L65.04 113Z',
  stapelUnter: 'M-61.32 132L-65.04 132L-65.04 130.79L-63.92 130.79L-63.92 124.98L-65.04 124.98L-65.04 123.77L-61.32 123.77L-61.32 124.98L-62.44 124.98L-62.44 130.79L-61.32 130.79L-61.32 132ZM-52.66 132L-54.08 132L-54.08 123.77L-51.97 123.77L-48.01 131.13L-48.42 131.16L-48.42 123.77L-47.00 123.77L-47.00 132L-49.02 132L-53.08 124.61L-52.66 124.57L-52.66 132ZM-37.95 132L-39.36 132L-39.36 123.77L-37.26 123.77L-33.30 131.13L-33.70 131.16L-33.70 123.77L-32.29 123.77L-32.29 132L-34.31 132L-38.37 124.61L-37.95 124.57L-37.95 132ZM-21.02 132.14L-21.02 132.14Q-22.27 132.14-23.18 131.63Q-24.09 131.11-24.58 130.15Q-25.07 129.20-25.07 127.89L-25.07 127.89Q-25.07 126.57-24.58 125.62Q-24.09 124.66-23.18 124.15Q-22.27 123.63-21.02 123.63L-21.02 123.63Q-19.77 123.63-18.86 124.15Q-17.94 124.66-17.45 125.62Q-16.96 126.57-16.96 127.89L-16.96 127.89Q-16.96 129.20-17.45 130.15Q-17.94 131.11-18.86 131.63Q-19.77 132.14-21.02 132.14ZM-21.02 130.90L-21.02 130.90Q-20.24 130.90-19.68 130.54Q-19.13 130.18-18.83 129.50Q-18.53 128.82-18.53 127.89L-18.53 127.89Q-18.53 126.94-18.83 126.27Q-19.13 125.60-19.68 125.23Q-20.24 124.87-21.02 124.87L-21.02 124.87Q-21.79 124.87-22.35 125.23Q-22.90 125.60-23.20 126.27Q-23.50 126.94-23.50 127.89L-23.50 127.89Q-23.50 128.82-23.20 129.50Q-22.90 130.18-22.35 130.54Q-21.79 130.90-21.02 130.90ZM-5.60 132L-7.42 132L-10.40 123.77L-8.81 123.77L-6.41 131.05L-6.60 131.05L-4.22 123.77L-2.63 123.77L-5.60 132ZM5.15 132L3.56 132L6.84 123.77L8.61 123.77L11.88 132L10.29 132L7.72 124.97L5.15 132ZM9.92 129.58L5.52 129.58L5.52 128.38L9.92 128.38L9.92 129.58ZM22.53 132L21.05 132L21.05 125.01L18.13 125.01L18.13 123.77L25.46 123.77L25.46 125.01L22.53 125.01L22.53 132ZM35.82 132L32.10 132L32.10 130.79L33.22 130.79L33.22 124.98L32.10 124.98L32.10 123.77L35.82 123.77L35.82 124.98L34.70 124.98L34.70 130.79L35.82 130.79L35.82 132ZM46.70 132.14L46.70 132.14Q45.44 132.14 44.53 131.63Q43.62 131.11 43.13 130.15Q42.64 129.20 42.64 127.89L42.64 127.89Q42.64 126.57 43.13 125.62Q43.62 124.66 44.53 124.15Q45.44 123.63 46.70 123.63L46.70 123.63Q47.95 123.63 48.86 124.15Q49.77 124.66 50.26 125.62Q50.75 126.57 50.75 127.89L50.75 127.89Q50.75 129.20 50.26 130.15Q49.77 131.11 48.86 131.63Q47.95 132.14 46.70 132.14ZM46.70 130.90L46.70 130.90Q47.47 130.90 48.03 130.54Q48.59 130.18 48.88 129.50Q49.18 128.82 49.18 127.89L49.18 127.89Q49.18 126.94 48.88 126.27Q48.59 125.60 48.03 125.23Q47.47 124.87 46.70 124.87L46.70 124.87Q45.92 124.87 45.37 125.23Q44.81 125.60 44.51 126.27Q44.21 126.94 44.21 127.89L44.21 127.89Q44.21 128.82 44.51 129.50Q44.81 130.18 45.37 130.54Q45.92 130.90 46.70 130.90ZM59.38 132L57.96 132L57.96 123.77L60.07 123.77L64.03 131.13L63.63 131.16L63.63 123.77L65.04 123.77L65.04 132L63.02 132L58.96 124.61L59.38 124.57L59.38 132Z',
};
const ZEICHEN = (klasse = 'zeichen') => `<svg class="${klasse}" viewBox="2.7 5 38 38" aria-hidden="true"><path class="spur" d="${MARKE_PFAD.spur}"/><path class="wand" d="${MARKE_PFAD.wand}"/><circle class="kern" cx="30.5" cy="24" r="10.2"/></svg>`;
/** Monogramm im Stil des Logos (31.10.: Personen ohne Foto): Ring mit Lücke und Punkt, die Initialen in der Mitte. */
const MONOGRAMM = (kuerzel, klasse = '') => `<svg class="monogramm${klasse ? ` ${klasse}` : ''}" viewBox="0 0 48 48" aria-hidden="true"><path class="spur" d="M2.5,18.5H9M1,24H9M4,29.5H9"/><circle class="ring" cx="29" cy="24" r="16"/><text x="29" y="28.3" text-anchor="middle">${String(kuerzel).replace(/[<&>"]/g, '')}</text></svg>`;
const WORTBILD = `<svg class="wortbild" viewBox="55.6 17.4 212.6 13.4" aria-hidden="true"><path class="wort" d="${MARKE_PFAD.kopfWort}"/><path class="wb-zusatz" d="${MARKE_PFAD.kopfUnter}"/></svg>`;

/** Reihenfolge der Bereiche (Positionierung 25.10.: gesehen → verkauft → im Alltag angekommen). */
export const BEREICHE = ['sichtbarkeit', 'vertrieb', 'innovation'];

export function quellen() {
  const alteSeite = join(REPO, 'makeinnovation', 'inhalt');
  const inhalt = lies(join(alteSeite, 'inhalt.json'));
  const seite = lies(join(alteSeite, 'seite.json'));
  const blaetter = lies(join(alteSeite, 'produkte.json'));
  const fokus = lies(join(ORDNER, 'inhalt', 'fokus.json'));
  const wissen = lies(join(ORDNER, 'inhalt', 'wissen.json'));
  // Seit 30.10. (abends) misst der Innovations-Check nur die Innovation — die Stufen sind die der Innovation.
  const scoring = lies(join(REPO, 'lib/check/vorlagen/innovations-check/scoring.json'));
  const stufen = scoring.saeulen_stufen ?? scoring.stufen;
  const katalog = lies(join(REPO, 'lib/check/vorlagen/innovations-check/fragenkatalog.json'));
  // Bereich „Kostenlos“ (30.10.): belegte Zahlen und Vorlagen — fehlen die Dateien, entfallen die Teile.
  const zahlenDatei = join(ORDNER, 'inhalt', 'zahlen.json');
  const vorlagenDatei = join(ORDNER, 'inhalt', 'vorlagen.json');
  const zahlen = existsSync(zahlenDatei) ? lies(zahlenDatei) : null;
  const vorlagen = existsSync(vorlagenDatei) ? lies(vorlagenDatei) : null;
  const aus = seite.ausgeblendet ?? {};
  inhalt.angeboteAlle = inhalt.angebote; // samt der ausgeblendeten: nur das Haus fragt danach (haus/raeume.json nennt Leistungen, die es im Raum zeigen soll)
  inhalt.angebote = inhalt.angebote.filter((a) => !(aus.angebote ?? []).includes(a.id) && a.id !== 'fokus-innovation');
  inhalt.zusatzoptionen = inhalt.zusatzoptionen.filter((z) => !(aus.zusatzoptionen ?? []).includes(z.name));
  // Änderungsdatum je Seite (31.10., Prüfung Technik): Inhalts-Fingerabdruck → Datum der letzten echten Änderung (Sitemap, JSON-LD).
  const standDatei = join(ORDNER, 'inhalt', 'seitenstand.json');
  const seitenstand = existsSync(standDatei) ? lies(standDatei) : {};
  // Bausteine (31.10.): Katalog mit Bereich/Preis + Texte je Baustein aus inhalt/bausteine/<id>.meta.json.
  const bausteineDatei = join(ORDNER, 'inhalt', 'bausteine.json');
  const bausteine = existsSync(bausteineDatei) ? lies(bausteineDatei) : null;
  if (bausteine) for (const b of bausteine.bausteine) { const m = join(ORDNER, 'inhalt', 'bausteine', `${b.id}.meta.json`); if (existsSync(m)) Object.assign(b, { ...lies(m), ...b }); }
  return { inhalt, seite, blaetter, fokus, wissen, stufen, katalog, zahlen, vorlagen, seitenstand, bausteine };
}

/**
 * Die gebauten Dateien einer Vorlage (vorlagen.mjs): PDF mit Seitenzahl, Tabelle für Excel — gelesen aus assets/vorlagen, damit Seitenzahl und
 * Größe immer stimmen. Ohne Datei gibt es die Vorlage auf der Seite nicht.
 */
export function vorlageDateien(id) {
  const d = [];
  const pdf = join(VORLAGEN_QUELLE, `${id}.pdf`);
  if (existsSync(pdf)) d.push({ art: 'pdf', datei: `${id}.pdf`, seiten: (readFileSync(pdf).toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length, kb: Math.round(statSync(pdf).size / 1024) });
  const xlsx = join(VORLAGEN_QUELLE, `${id}.xlsx`);
  if (existsSync(xlsx)) d.push({ art: 'xlsx', datei: `${id}.xlsx`, kb: Math.max(1, Math.round(statSync(xlsx).size / 1024)) });
  return d;
}

/** Gebaute Vorlagen (vorlagen.mjs) — NICHT öffentlich; bauen.mjs verteilt sie (lauf): kurze nach assets/vorlagen, lange nach unterlagen/. */
export const VORLAGEN_QUELLE = join(ORDNER, 'dateien', 'vorlagen');
/** Lange Vorlagen für die App (Kevin 31.10.: „die größeren brauchen eine E-Mail“) — Repo-Ordner unterlagen/, liefert nur /api/unterlage aus. */
export const UNTERLAGEN = join(REPO, 'unterlagen');
/**
 * Die Vorlagen mit Dateien und der Entscheidung „per E-Mail“: ab `kostenlos.vorlagen.per_mail_ab_seiten` PDF-Seiten gibt es eine Vorlage
 * nur per E-Mail (Vorschau-Seite /kostenlos/vorlagen/<id>/), kürzere direkt als Download. Ohne gebaute Datei gibt es die Vorlage nicht.
 */
export function vorlagenListe(q) {
  const ab = q.fokus.kostenlos?.vorlagen?.per_mail_ab_seiten ?? Infinity;
  return (q.vorlagen?.vorlagen ?? []).map((v) => {
    const dateien = vorlageDateien(v.id);
    const seiten = dateien.find((d) => d.art === 'pdf')?.seiten ?? 0;
    const perMail = seiten >= ab;
    return { ...v, perMail, seiten, seite: `/kostenlos/vorlagen/${v.id}/`, dateien: dateien.map((d) => ({ ...d, href: perMail ? null : `/assets/vorlagen/${d.datei}` })) };
  }).filter((v) => v.dateien.length);
}

/** Gebaute Bausteine (vorlagen.mjs --bausteine) — NIE öffentlich; lauf verteilt sie nach unterlagen/bausteine/ (die App liefert nach Freigabe). */
export const BAUSTEINE_QUELLE = join(ORDNER, 'dateien', 'bausteine');
export const BAUSTEINE_ZIEL = join(REPO, 'unterlagen', 'bausteine');
const bausteinDateien = (id) => {
  const d = [];
  const pdf = join(BAUSTEINE_QUELLE, `${id}.pdf`);
  if (existsSync(pdf)) d.push({ art: 'pdf', datei: `${id}.pdf`, seiten: (readFileSync(pdf).toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length });
  const xlsx = join(BAUSTEINE_QUELLE, `${id}.xlsx`);
  if (existsSync(xlsx)) d.push({ art: 'xlsx', datei: `${id}.xlsx` });
  return d;
};
/**
 * Die Bausteine mit Dateien, Seiten und Preis (netto, Cent). Ein Paket hat keine eigenen Dateien: geliefert werden die seiner Teile, Seiten
 * und Einzelpreise werden summiert. Ohne gebautes PDF (bzw. ohne alle Teile) gibt es den Baustein auf der Seite nicht.
 */
export function bausteineListe(q) {
  const roh = q.bausteine?.bausteine ?? [];
  const einzeln = new Map(roh.filter((b) => !b.paket).map((b) => { const dateien = bausteinDateien(b.id); return [b.id, { ...b, dateien, seiten: dateien.find((d) => d.art === 'pdf')?.seiten ?? 0, seite: `/bausteine/${b.id}/` }]; }));
  const liste = roh.map((b) => {
    if (!b.paket) return einzeln.get(b.id);
    const teile = b.paket.map((id) => einzeln.get(id));
    if (teile.some((x) => !x?.dateien.length)) return null;
    return { ...b, teile, dateien: [], seiten: teile.reduce((s, x) => s + x.seiten, 0), einzelpreis: teile.reduce((s, x) => s + x.preis, 0), seite: `/bausteine/${b.id}/`, inhalt: teile.map((x) => x.titel) };
  });
  return liste.filter((b) => b && (b.paket || (b.dateien.length && b.titel)));
}

/** Adresse einer Seite im Netz: index.html → /, vertrieb/index.html → /vertrieb/. */
export const webPfad = (pfad) => (pfad === 'index.html' ? '/' : `/${pfad.replace(/index\.html$/, '')}`);
/** Dateiname des Vorschaubilds einer Seite (assets/bild/og/<name>.png). */
export const bildName = (pfad) => (pfad === 'index.html' ? 'start' : pfad.replace(/\/?index\.html$/, '').replace(/\.html$/, '').replace(/\//g, '-'));

// ── Seiten bauen ────────────────────────────────────────────────────────────────────────────────────────────────────
export function seitenBauen(q = quellen()) {
  const { inhalt, seite, blaetter, fokus: F, wissen: W, stufen, katalog, zahlen: Z, vorlagen: VL } = q;
  const K = F.kostenlos;
  // ── Markenfamilie (Kevin 11.11.2026, „Dach plus Innovation“): MAKE Innovation ist das Dach und behält Innovation; Sichtbarkeit lebt bei
  // MAKE Studios, Vertrieb bei MAKE Revenue. Adressen und Standardsätze stehen NUR in fokus.json › familie. Verweise sind sichtbare Links
  // mit dem Markennamen (eigene Seiten, kein nofollow). Preise bleiben beim Dach.
  const FAM = F.familie;
  const markeVon = (k) => FAM.marken.find((m) => m.bereich === k) ?? null;
  const markenBasis = (m) => m.url.replace(/\/$/, '');
  /**
   * Ziel „Marke + Pfad + Anker“ (Auftrag V, 29.11.): `marke:<kennung>[/pfad/][#anker]`, zum Beispiel `marke:studios#reels` oder
   * `marke:revenue/vertrieb-auf-zeit/#tagesworkshop`. Die Adresse der Marke steht nur in fokus.json › familie.marken; ohne Pfad gilt die Startseite
   * der Marke. Gibt null zurück, wenn der Wert kein Marken-Ziel ist oder die Marke fehlt. Dieselbe Auflösung nutzen das Haus (haus/ziele.json),
   * Menü, Fuß und alle Texte; die lokale Vorschau biegt die Adressen in js/seite.js auf die lokalen Ports um (Pfad und Anker bleiben).
   */
  const markeZiel = (wert) => {
    const m = /^marke:([a-z]+)(\/[^#]*)?(#[a-z0-9-]+)?$/.exec(String(wert));
    const mk = m ? FAM.marken.find((x) => x.id === m[1]) : null;
    return mk ? `${markenBasis(mk)}${m[2] ?? '/'}${m[3] ?? ''}` : null;
  };
  /** Adresse eines Ziels aus den Daten: Marken-Ziel aufgelöst, sonst unverändert (Pfad der Website). */
  const zielAdresse = (z) => markeZiel(z) ?? z;
  /** Beschriftung eines Verweises auf eine Marke: „Bei MAKE Studios ansehen“; für Seiten dieser Website „Mehr dazu“. */
  const ansehenText = (href) => { const m = FAM.marken.find((x) => String(href).startsWith(markenBasis(x))); return m ? `Bei ${m.name} ansehen` : 'Mehr dazu'; };
  const markenLink = (m, text = `Zu ${m.name}`, klasse = 'knopf') => `<a class="${klasse} zur-marke" href="${e(m.url)}">${klasse === 'knopf' ? e(text) : `<span>${e(text)}</span>`} ${PFEIL}</a>`;
  /** Karte einer Marke: Zeichen und Farbe der Marke, ein eigener Anriss, ihre Themen, der Link zur Marke und (auf der Startseite) zum Preisblatt. */
  const markenKarte = (m, { stufe = 'h3', id = '', preise = true, ort = 'karte' } = {}) => `<article class="marke-karte m-${m.id} erscheint"${id ? ` id="${id}"` : ''}><header class="marke-kopf">${markenZeichen(m.id, `${m.id}-${ort}`)}<p class="marke-name">${e(m.name)}</p><p class="etikett">${e(m.thema)}</p></header><${stufe} class="marke-paar">${e(F.bereiche[m.bereich].paar)}</${stufe}><p class="marke-anriss">${t(m.anriss)}</p><ul class="marke-themen" aria-label="Themen von ${e(m.name)}">${m.themen.map((x) => `<li>${e(x)}</li>`).join('')}</ul><div class="knoepfe">${markenLink(m, m.link_text ?? `Zu ${m.name}`)}${preise ? `<a class="textlink" href="/${m.bereich}/"><span>${e(m.preise_link)}</span> ${PFEIL}</a>` : ''}</div></article>`;
  /** Hinweis auf Angebots- und Gruppenseiten: ein Satz aus Kundensicht, wo es Beispiele bzw. das Vorgehen zu sehen gibt (fokus.json › familie › marken › hinweis_text). */
  const markenHinweis = (k) => { const m = markeVon(k); return m ? `<section class="abschnitt schmal" aria-label="${e(m.name)}"><div class="w"><p class="marken-hinweis m-${m.id} erscheint">${markenZeichen(m.id, `${m.id}-hinweis`)}<span>${e(m.hinweis_text)}</span>${markenLink(m, `Zu ${m.name}`, 'textlink')}</p></div></section>` : ''; };
  // ── Das Agenten-System (28.11.): Texte in fokus.json › ki_agenten (system, agenten, themen). Figur je Agent: gezeichnet von js/begleiter.js (canvas data-nexo). ──
  const KA = F.ki_agenten;
  const AG_KLASSE = { research: 'ag-res', sichtbarkeit: 'ag-sicht', vertrieb: 'ag-ver' };
  const agentGruppe = (id) => KA.system.gruppen.find((g) => g.agenten.includes(id));
  const nexoBild = (a, klasse = 'nexo-klein') => `<canvas class="nexo-bild ${klasse}" data-nexo data-ton="${a.ton}" data-zeichen="${a.zeichen}" data-schatten="aus" width="144" height="144" aria-hidden="true"></canvas>`;
  const agentKarte = (id, stufe = 'h4') => { const a = KA.agenten[id]; return `<li class="ag-karte ${AG_KLASSE[agentGruppe(id).id]}">${nexoBild(a)}<${stufe}>${e(a.name)}</${stufe}><p>${t(a.nimmt)}</p><p class="ag-frei"><b>${e(KA.system.frei_etikett)}:</b> ${t(a.frei)}</p></li>`; };
  const agentenSystem = () => { const S = KA.system; const w = S.wissen;
    return `<div class="agenten-system erscheint" role="group" aria-label="${e(S.marke)}"><div class="ag-gruppen">${S.gruppen.map((g, i) => `${i ? `<span class="ag-pfeil p${i}" aria-hidden="true"><i class="ag-punkt"></i></span>` : ''}<section class="ag-gruppe ${AG_KLASSE[g.id]} ag-${g.id}" aria-labelledby="ag-${g.id}"><header><h3 id="ag-${g.id}">${e(g.name)}</h3><p>${e(g.satz)}</p></header><ul class="ag-liste">${g.agenten.map((x) => agentKarte(x)).join('')}</ul></section>`).join('')}</div>
<div class="ag-wissen">${nexoBild(w, 'nexo-klein')}<div><h3>${e(w.name)}</h3><p>${t(w.satz)}</p></div></div></div>
<p class="ag-reihenfolge">${t(S.reihenfolge)}</p>`; };
  /** Liste der drei Themenseiten (ohne `ohne`): Name, Agenten, „Lesen“. */
  const agentenThemenListe = (ohne = '', vorne = '') => `<ul class="zeilen erscheint">${vorne}${Object.entries(KA.themen).filter(([id]) => id !== ohne).map(([, T]) => `<li><a href="${T.pfad}"><span class="z-name">${e(T.h1.replace(/\.$/, ''))}</span><span class="z-text">${e(T.agenten.map((x) => KA.agenten[x].name).join(', '))}</span><span class="z-preis">${e(KA.themen_verweis.weiter)}</span>${PFEIL}</a></li>`).join('')}</ul>`;
  /** Kleiner Verweis von /sichtbarkeit/ und /vertrieb/ auf die passende Themenseite der KI-Agenten. */
  const agentenVerweis = (k) => { const v = KA.verweise[k]; return v ? `<section class="abschnitt schmal" aria-label="KI-Agenten"><div class="w"><p class="agenten-hinweis erscheint"><span>${t(v.text)}</span>${textlink(v.ziel, v.link)}</p></div></section>` : ''; };
  /** Leistungen ohne festes Paket (fokus.json › bereiche › <bereich> › auf_anfrage): Zeilen für die Liste „Dazu buchbar“. */
  const aufAnfrage = (k) => (B[k].auf_anfrage ?? []).map((z) => `<div><dt>${e(z.name)}<span class="leise">${e(z.leistung)}</span></dt><dd>${e(z.preis)}</dd></div>`).join('');
  const familieZeile = () => `<p class="familie-zeile"><a class="unterstrichen" href="${e(markeVon('vertrieb').url)}">${e(FAM.events_hinweis)}</a></p>`;
  // Vorlagen mit Dateien (30.10.: PDF mit Anleitung und Beispiel, dazu teils eine Tabelle für Excel) — ohne gebaute Datei nicht auf der Seite.
  const VORL = vorlagenListe(q);
  // Bausteine (31.10.) — früh, weil Kostenlos und Preise auf sie verweisen; das „Regal“ zeigt Titelseiten aufgefächert.
  const BS_LISTE = bausteineListe(q);
  // Startwerte für den Bereich „Website“ in MAKE OS (31.10.): was die Seite heute statisch zeigt — node bauen.mjs --startwerte <datei>.
  const START = { faq: [] };
  const regal = (ids, unterschrift, ordner = 'bausteine') => `<figure class="regal erscheint" aria-label="${e(unterschrift)}">${ids.slice(0, 3).map((id, i) => `<span class="regal-blatt r${i + 1}">${webpBild(`<img src="/assets/bild/${ordner}/${id}-titel.jpg" width="640" height="905" alt="" loading="lazy">`, '200px')}</span>`).join('')}<figcaption>${e(unterschrift)}</figcaption></figure>`;
  const vorlageVon = (id) => { const v = VORL.find((x) => x.id === id); if (!v) throw new Error(`Vorlage ${id} fehlt (inhalt/vorlagen.json bzw. assets/vorlagen)`); return v; };
  ANGEBOTE = [...inhalt.angebote];
  // Abendpartner hat seit 19.11. eine eigene Unterseite (die gemeinsame Preisliste bleibt unberührt, nur die Adresse wird hier gesetzt).
  { const ap = inhalt.angebote.find((x) => x.id === 'abendpartner'); if (ap) ap.anker = '/events/abendpartner/'; }
  const angebot = (id) => inhalt.angebote.find((a) => a.id === id);
  const startBereiche = Object.fromEntries(inhalt.startseite.find((s) => s.id === 'bereiche').bereiche.map((b) => [b.name.toLowerCase(), b.angebote]));
  // Sichtbarkeit erzählt in der Reihenfolge der Arbeit: erst die Positionierung, dann Homepage, dann Videos.
  const REIHENFOLGE = { sichtbarkeit: ['positionierung', 'pr-kommunikation', 'homepage-landing', 'homepage-story', 'homepage-cinematic', 'erklaervideo', 'videostory', 'video-serie', 'social-media'] };
  const rang = (b, id) => { const i = (REIHENFOLGE[b] ?? []).indexOf(id); return i < 0 ? 99 : i; };
  const produkteIn = (b) => (startBereiche[b] ?? []).map(angebot).filter(Boolean).sort((x, y) => rang(b, x.id) - rang(b, y.id));
  /** Adresse eines Angebots. Angebote ohne eigene Seite (18.11.: Scoping-Workshop, Abendpartner) tragen `anker`: den Abschnitt, in dem sie stehen. */
  const ABGESCHALTET = new Set((F.abgeschaltet?.seiten ?? []).map((p) => `${p.replace(/^\//, '')}index.html`));
  /** Ziel eines Angebots aus fokus.json › verweise: Stufe 0 = der passende Abschnitt der Marke, Stufe 1 = Paketseite bzw. Angebotsabschnitt (nur, wo der Text von Preisen oder Paketen spricht). */
  const verweisZiel = (a, stufe) => { const z = F.verweise?.angebote?.[a.id]?.[stufe]; if (!z) return null; const adresse = markeZiel(z); if (!adresse) throw new Error(`fokus.json › verweise › ${a.id}: „${z}“ ist kein Marken-Ziel`); return adresse; };
  const produktPfad = (a) => {
    const pfad = a.anker ?? verweisZiel(a, 0) ?? `/${a.bereich.toLowerCase()}/${a.id}/`;
    if (ABGESCHALTET.has(`${pfad.replace(/^\//, '')}index.html`)) throw new Error(`Angebot ${a.id}: Seite ${pfad} ist abgeschaltet, in fokus.json › verweise ein Ziel eintragen`);
    return pfad;
  };
  const paketPfad = (a) => verweisZiel(a, 1) ?? produktPfad(a);
  /** Beschriftung der Karte auf der Preisseite: führt sie zu einer Marke, sagt der Text, wohin (fokus.json › verweise › paket_text). */
  const paketText = (a) => { const m = FAM.marken.find((x) => paketPfad(a).startsWith(markenBasis(x))); return (m && F.verweise?.paket_text?.[m.id]) || 'Mehr erfahren'; };
  const faqVon = (ids) => ids.map((id) => inhalt.faq.find((f) => f.id === id)).filter(Boolean);
  /** Gemeinsame Antworten auf den Bereich zuschneiden (Rabatt, Kündigung). */
  /** Fragen einer Bereichsseite (fokus.json › fragen_bereiche): die Fragen der Zielgruppe zuerst, dann die gewählten gemeinsamen Fragen. */
  const bereichFragen = (k) => { const fb = F.fragen_bereiche?.[k]; return fb ? [...fb.neu, ...zuschneiden(faqVon(fb.alt ?? []), k)] : zuschneiden(faqVon(seite.bereiche[k].faq), k); };
  const bereichFragenTitel = (k) => F.fragen_bereiche?.[k]?.titel ?? 'Häufige Fragen';
  const zuschneiden = (liste, k) => liste.map((f) => (F.fragen_zuschnitt[k]?.[f.id] ? { ...f, a: F.fragen_zuschnitt[k][f.id] } : f));
  const start = Object.fromEntries(inhalt.startseite.map((s) => [s.id, s]));
  const check = (quelle) => `${seite.check}?q=${quelle}`;
  /** Der Sichtbarkeits- und Vertriebs-Check (13.11., vorher zwei kleine Checks): dieselbe Seite der Anwendung, gewählt über `thema`
   *  (lib/check/katalog.ts `VORLAGE_JE_THEMA`). `kleinerCheck(bereich)` = der Check, der zu diesem Bereich gehört (Feld `bereiche`). */
  const kleinerCheck = (bereich) => K.checks.find((c) => c.bereiche?.includes(bereich));
  const checkThema = (bereich, quelle) => `${seite.check}?thema=${kleinerCheck(bereich)?.thema ?? bereich}&q=${quelle}`;
  /** Der Check zu einem Bereich (Ratgeber, 30.10.): Vertrieb/Sichtbarkeit = der kleine Check, Innovation = der Innovations-Check. */
  const checkZuBereich = (bereich, quelle) => {
    const c = kleinerCheck(bereich) ?? K.checks.find((x) => x.haupt);
    return c ? { ...c, href: c.thema ? checkThema(c.thema, quelle) : c.pfad } : null;
  };
  const mail = (betreff) => `mailto:${seite.kontakt.mail}?subject=${encodeURIComponent(betreff)}`;
  const terminLink = (betreff) => (seite.termin.link ? seite.termin.link : mail(`Gespräch: ${betreff}`));
  /** Erstgespräch: die Buchungsseite aus MAKE OS, solange es keine gibt eine vorbereitete Mail mit drei Fragen. */
  // Die Buchungsseite läuft in der eigenen Anwendung (Caddy reicht /buchen/* durch) — nur diese Form, sonst bricht der Bau ab.
  if (seite.termin.link && seite.termin.link !== ERSTGESPRAECH && !BUCHUNG.test(seite.termin.link)) throw new Error(`termin.link muss ${ERSTGESPRAECH} oder /buchen/<name>-<24 Hex> sein, ist ${seite.termin.link}`);
  const erstLink = () => seite.termin.link || `mailto:${seite.kontakt.mail}?subject=${encodeURIComponent(F.erstgespraech.betreff)}&body=${encodeURIComponent(F.erstgespraech.mail_text)}`;
  const bald = (a) => a.status === 'Coming Soon';
  const monatlich = (a) => /^pro Monat/.test(a.preis_zusatz ?? '');
  const erster = (a) => `${a.preis.replace(/^ab /, '').split(' / ')[0].replace(/ €$/, '')}\u00a0€`;
  /** Preise (Kevin 30.10.: „Wir machen immer ab-Preise, nicht mit allen Preisen rausgehen“): überall nur der Einstiegspreis mit „ab“ —
   *  Listen, Angebotsseiten, Preisseite, llms.txt; was erst startet, hat noch keinen. Der volle Preis steht nur in den Daten. */
  const preisKurz = (a) => (bald(a) ? 'Anfrage starten' : `ab ${erster(a)}${monatlich(a) ? ' / Monat' : ''}`);
  const preisVoll = (a) => (bald(a) ? 'Preis auf Anfrage' : `ab ${erster(a)}`);
  /** Angebote in Stufen (S, M, L): Name ohne „S, M, L“; Preis je Stufe immer „ab“, bei Monatspreisen mit „im Monat“. */
  const stufenName = (a) => a.name.replace(/ S, M, L$/, '');
  const stufenPreis = (a, s) => `ab ${s.preis.replace(/^ab /, '').replace(/ €$/, '')}\u00a0€${monatlich(a) ? ' im Monat' : ''}`;
  /** Die Stufen als Zeilen mit Inhalt und Preis (Preisblatt): nur für Stufen mit Punkten (Social Media), nicht für die Positionierung. */
  const stufenDaten = (a) => (a.stufen?.every((s) => s.punkte) ? `<dl class="daten stufen-daten erscheint">${a.stufen.map((s) => `<div><dt>${e(stufenName(a))} ${e(s.name)}</dt><dd class="stufe-inhalt">${s.punkte.map(e).join(' · ')}</dd><dd class="stufe-betrag">${e(stufenPreis(a, s))}</dd></div>`).join('')}</dl>` : '');
  /** Preis mit Markierung für js/inhalt.js (31.10., Bereich „Website“ in MAKE OS): ohne Antwort der App bleibt dieser Text stehen. */
  const mkPreis = (a, text) => (a && !bald(a) ? `<span data-mk="preis:${e(a.id)}">${e(text)}</span>` : e(text));
  const anbieter = seite.anbieter[seite.anbieter_aktiv];
  // Verkäufer und Rechnungssteller der Bausteine (Kevin 31.10.: „MAKE Innovation GmbH“) — Schlüssel in fokus.json bausteine.verkaeufer,
  // Daten aus seite.anbieter. Die App nennt beim Laden des Formulars die Firmierung der gewählten Gesellschaft (js/bestellung.js).
  // Kevin 31.10.: Bestellen erst nach Eintragung der GmbH ins Handelsregister. Bis Anschrift, Vertretung und Register ohne Platzhalter
  // dastehen, nennt die Seite keinen Verkäufer (die App bleibt bis dahin aus; ist sie an, setzt js/bestellung.js ihre Zeile ein).
  const verkaeuferDaten = F.bausteine?.verkaeufer ? seite.anbieter[F.bausteine.verkaeufer] : null;
  if (F.bausteine?.verkaeufer && !verkaeuferDaten) throw new Error(`bausteine.verkaeufer „${F.bausteine.verkaeufer}“ fehlt in seite.anbieter`);
  const verkaeufer = verkaeuferDaten && ![verkaeuferDaten.name, ...verkaeuferDaten.adresse, verkaeuferDaten.vertreten, verkaeuferDaten.register].some(istPlatzhalter) ? verkaeuferDaten : null;
  const verkaeuferEigen = verkaeufer && F.bausteine.verkaeufer !== seite.anbieter_aktiv;
  // Verantwortlich für die eigene Anwendung (Kevin 01.11.: MAKE Innovation GmbH) — Checks, Formular, Buchung, Vorlagen, Newsletter und Bausteine
  // nennen in ihrem Hinweis den Verantwortlichen aus MAKE OS; die Datenschutzerklärung sagt dasselbe. Betreiber der Website bleibt anbieter_aktiv.
  const anwendungDaten = seite.anwendung ? seite.anbieter[seite.anwendung.anbieter] : null;
  if (seite.anwendung && !anwendungDaten) throw new Error(`anwendung.anbieter „${seite.anwendung.anbieter}“ fehlt in seite.anbieter`);
  if (anwendungDaten && [anwendungDaten.name, ...anwendungDaten.adresse, seite.anwendung.mail].some((x) => !x || istPlatzhalter(x))) throw new Error('anwendung: Name, Anschrift oder E-Mail fehlt');
  const anwendung = anwendungDaten && seite.anwendung.anbieter !== seite.anbieter_aktiv ? { ...anwendungDaten, mail: seite.anwendung.mail } : null;

  /** Produktblatt eines Angebots: eigene Angaben über denen der Familie; null, wenn es keins gibt. */
  const produktBlatt = (a) => {
    const p = blaetter.produkte[a.id] ?? F.produkt_blaetter?.[a.id];
    if (!p) return null;
    const f = p.familie ? blaetter.familien[p.familie] : {};
    const passt = (x) => (!x.nur || x.nur.includes(a.id)) && !(x.ohne ?? []).includes(a.id);
    return {
      ...f, ...p, ...(F.produkt_anpassung[a.id] ?? {}),
      konditionen: [...(p.konditionen_vorn ?? []), ...(p.konditionen ?? f.konditionen ?? [])],
      fragen: (p.fragen ?? f.fragen ?? []).filter(passt),
      katalog: p.katalog_auswahl ? p.katalog_auswahl.map((n) => f.katalog[n]) : null,
      // Positionierung: die drei Stufen als Bausteine (Preis immer „ab“).
      bausteine: p.bausteine ?? f.bausteine ?? (a.stufen ? a.stufen.map((x) => ({ name: `Positionierung ${x.name} · ab ${x.preis.replace(/^ab /, '')}`, hinweis: `Workshop: ${x.workshop}`, text: x.ergebnis })) : undefined),
    };
  };
  /** Angebote eines Bereichs in Gruppen (Homepage-Pakete, Videos, …); Einzelne bilden eine Gruppe ohne Titel. */
  const gruppenIn = (b) => {
    const gruppen = [];
    for (const a of produkteIn(b)) {
      const name = a.gruppe ?? '';
      let g = gruppen.find((x) => x.name === name);
      if (!g) gruppen.push((g = { name, liste: [] }));
      g.liste.push(a);
    }
    return gruppen;
  };
  const anker = (name) => `angebot-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

  // ── Bausteine ──
  const knopf = (href, text, art = '') => `<a class="knopf${art ? ` ${art}` : ''}" href="${href}">${e(text)} ${PFEIL}</a>`;
  const checkKnopf = (quelle, text = 'Innovations-Check starten', art = '') => knopf(check(quelle), text, art);
  /** „Erstgespräch buchen“ ist der einzige Knopf in der Farbe --cta (css/fokus.css); die Farbe steht für nichts anderes. */
  const erstKnopf = (art = '', text = F.erstgespraech.knopf) => knopf(erstLink(), text, `cta${art ? ` ${art}` : ''}`);
  /** Der passende Check je Bereich (31.10., Prüfung „Texte“): Sichtbarkeit/Vertrieb = der kleine Check, Innovation = der Innovations-Check,
   *  ohne Bereich die Übersicht unter „Kostenlos“. So führt der zweite Knopf nie zu einem Check, der das Falsche misst. */
  const passenderCheck = (bereich, quelle) => {
    if (bereich === 'innovation') return { href: check(quelle), knopf: 'Innovations-Check, 10 Minuten', satz: 'Oder starte mit dem Innovations-Check: kurz in rund 10 Minuten, Ergebnis sofort.' };
    const c = bereich && kleinerCheck(bereich);
    if (c) return { href: checkThema(bereich, quelle), knopf: `${c.name}, ${c.minuten} Minuten`, satz: `Oder starte mit dem ${c.name}: ${c.minuten} Minuten, Ergebnis sofort.` };
    return { href: '/kostenlos/#checks', knopf: 'Kostenlose Checks', satz: 'Oder starte mit einem unserer kostenlosen Checks, Ergebnis sofort.' };
  };
  const passenderKnopf = (bereich, quelle, art = 'zweit') => { const c = passenderCheck(bereich, quelle); return knopf(c.href, c.knopf, art); };
  const textlink = (href, text) => `<a class="textlink" href="${href}"><span>${e(text)}</span> ${PFEIL}</a>`;
  /** Anfrage (01.11., Kevin: „ich kann nicht auf Anfrage reingehen“): jeder Knopf, der früher das Mail-Programm öffnete, führt auf das
   *  Anfrage-Formular der App (/anfrage, Caddy reicht es durch) und nennt den Anlass. Ist das Formular aus oder die App nicht erreichbar, setzt
   *  js/app-wege.js die Mail aus `data-anfrage-mail` ein — nie ein Weg ins Leere. Anlass nur [a-z0-9-]; die App kennt ihn oder übergeht ihn. */
  const anfrageAttr = (anlass, betreff) => {
    if (!/^[a-z0-9-]{1,60}$/.test(anlass)) throw new Error(`Anlass ungültig: ${anlass}`);
    return `href="/anfrage?anlass=${anlass}" data-anfrage-mail="${e(mail(betreff))}"`;
  };
  const anfrageKnopf = (anlass, betreff, text, art = '') => `<a class="knopf${art ? ` ${art}` : ''}" ${anfrageAttr(anlass, betreff)}>${e(text)} ${PFEIL}</a>`;
  const anfrageTextlink = (anlass, betreff, text) => `<a class="textlink" ${anfrageAttr(anlass, betreff)}><span>${e(text)}</span> ${PFEIL}</a>`;
  const anfrageInline = (anlass, betreff, text) => `<a class="unterstrichen" ${anfrageAttr(anlass, betreff)}>${e(text)}</a>`;
  const vorzeile = (text, nr) => `<p class="vorzeile${nr ? ' mit-nr' : ''}">${nr ? `<span class="nr">${e(nr)}</span>` : ''}${e(text)}</p>`;
  const zeilen = (s) => (String(s).includes('|') ? String(s).split('|').map((z) => `<span class="zeile">${e(z)}</span>`).join('') : e(s));
  // Leerzeichen vor der Unterzeile: sie steht als Block darunter, aber im Text (Crawler, Vorlesen) kleben die Sätze sonst aneinander.
  const titel = (haupt, ruhig) => `${zeilen(haupt)}${ruhig ? ` <span class="ruhig">${zeilen(ruhig)}</span>` : ''}`;
  const abKopf = ({ marke, nr, h2, ruhig, lead, id }) => `<header class="ab-kopf erscheint"><p class="ab-marke">${nr ? `<span class="nr">${e(nr)}</span>` : ''}${e(marke)}</p><div><h2 class="glanz"${id ? ` id="${id}"` : ''}>${titel(h2, ruhig)}</h2>${lead ? `<p class="lead">${t(lead)}</p>` : ''}</div></header>`;
  const punkte = (liste, klasse = 'punkte') => `<ul class="${klasse}">${liste.map((x) => `<li>${t(x)}</li>`).join('')}</ul>`;
  const weg = (stationen, { klasse = '', etiketten = ['Heute', 'Mit uns', 'Danach'], label = 'Der Weg' } = {}) => `<ol class="weg erscheint${klasse ? ` ${klasse}` : ''}" aria-label="${e(label)}">${stationen.map((s, i) => `<li class="station"><span class="etikett">${e(etiketten[i] ?? '')}</span><b>${t(typeof s === 'string' ? s : s.titel)}</b>${typeof s === 'string' || !s.text ? '' : `<span class="station-text">${t(s.text)}</span>`}</li>`).join('')}</ol>`;
  const zahl = (b) => `<figure class="zahl erscheint"><b class="glanz">${e(b.wert)}</b><figcaption>${e(b.text)}<cite><a href="${e(b.link)}" rel="noopener" target="_blank">${e(b.quelle)}</a></cite></figcaption></figure>`;
  // Belegzahlen als großer Moment (11.11.): dunkles Band, die Zahl groß, darunter die Bahn aus dem Zeichen (Linie, Kugel, bei 100 % die
  // Wand), dann Satz und Quelle. js/seite.js zählt einmal hoch und lässt die Kugel mitlaufen; ohne Skript steht der Endstand da.
  const belegFigur = (b) => {
    const m = String(b.wert).match(/^(\d+(?:,\d+)?)(\s*%)$/);
    return `<figure class="beleg erscheint"${m ? ' data-beleg' : ''}>${b.etikett ? `<p class="etikett">${b.nr ? `<span class="nr">${e(b.nr)}</span>` : ''}${e(b.etikett)}</p>` : ''}<b class="beleg-wert">${m ? `<span data-zahl>${m[1]}</span><span class="beleg-einheit">${e(m[2])}</span>` : e(b.wert)}</b>${m ? belegBahn(parseFloat(m[1].replace(',', '.'))) : ''}<figcaption>${e(b.text)}<cite><a href="${e(b.link)}" rel="noopener" target="_blank">${e(b.quelle)}</a></cite></figcaption></figure>`;
  };
  const belegBand = (liste, { marke = 'Zahlen mit Quelle', h2, id = 'belege-titel' } = {}) => `<section class="belege dunkel" aria-labelledby="${id}"><div class="w"><header class="belege-kopf erscheint">${vorzeile(marke)}<h2 id="${id}">${e(h2)}</h2></header><div class="belege-reihe n${liste.length}">${liste.map(belegFigur).join('')}</div></div></section>`;
  const raster = (liste, n = liste.length) => `<div class="raster n${n} erscheint">${liste.map((x, i) => `<div class="spalte">${x.nr !== false ? `<span class="nr">${String(i + 1).padStart(2, '0')}</span>` : ''}${x.etikett ? `<span class="etikett">${e(x.etikett)}</span>` : ''}<h3>${e(x.titel)}</h3><p>${t(x.text)}</p>${x.unter ? `<p class="spalte-beleg">${t(x.unter)}</p>` : ''}</div>`).join('')}</div>`;
  // Was eine Seite an Fragen und Brotkrumen zeigt, landet auch in ihren strukturierten Daten (neu() liest und leert es).
  let seitenFragen = [];
  let seitenKrumen = null;
  // Dieselbe Frage nur auf EINER Seite als FAQPage auszeichnen (Google-Regel für wiederholte FAQs): die erste Seite, die sie zeigt.
  const ausgezeichnet = new Set();
  /** Hinweis in Du: „Schreib uns“ ist der Anfrage-Link zur Frage. */
  const anfrageInlineTeil = (text) => e(text).replace('Schreib uns', anfrageInline('frage', 'Frage', 'Schreib uns'));
  const fragen = (liste, titelText = 'Häufige Fragen', { id = 'fragen', marke = 'Fragen', hinweis = true, mehr = false } = {}) => {
    if (!liste.length) return '';
    for (const f of liste) if (!ausgezeichnet.has(klar(f.f))) { ausgezeichnet.add(klar(f.f)); seitenFragen.push(f); }
    return `<section class="abschnitt" id="${id}" aria-labelledby="${id}-titel"><div class="w"><div class="zweispaltig">
<div class="erscheint"><p class="ab-marke">${e(marke)}</p><h2 id="${id}-titel">${e(titelText)}</h2>${typeof hinweis === 'string' ? `<p class="leise">${anfrageInlineTeil(hinweis)}</p>` : hinweis ? `<p class="leise">Noch etwas offen? ${anfrageInline('frage', 'Frage', 'Schreib uns')}, wir antworten persönlich.</p>` : ''}</div>
<div class="fragen erscheint">${liste.map((f) => `<details><summary>${t(f.f)}<span class="plus" aria-hidden="true"></span></summary><p>${t(f.a)}</p></details>`).join('')}${mehr ? `<p class="fragen-mehr">${textlink('/fragen/', 'Alle Fragen und Antworten')}</p>` : ''}</div>
</div></div></section>`;
  };
  const netto = '<p class="netto">Alle Preise netto zuzüglich Umsatzsteuer. Unsere Angebote richten sich an Unternehmen.</p>';
  const brotkrumen = (liste) => {
    seitenKrumen = liste;
    return `<nav class="brotkrumen" aria-label="Brotkrumen"><a href="/">Start</a>${liste.map(([h, n]) => `<span aria-hidden="true">/</span>${h ? `<a href="${h}">${e(n)}</a>` : `<span aria-current="page">${e(n)}</span>`}`).join('')}</nav>`;
  };
  /** Fakten kompakt, für Menschen und Maschinen: „Auf einen Blick“. */
  const blick = (zeilen, titelText = 'Auf einen Blick') => `<section class="blick-band" aria-label="${e(titelText)}"><div class="w"><dl class="blick erscheint">${zeilen.filter(([, v]) => v).map(([k, v]) => `<div><dt>${e(k)}</dt><dd>${t(v)}</dd></div>`).join('')}</dl></div></section>`;
  const kurzGesagt = (text) => `<div class="kurz-gesagt erscheint"><p class="etikett">Das Wichtigste vorweg</p><p>${t(text)}</p></div>`;
  const zeitplan = (ab) => `<ol class="zeitplan">${ab.zeilen.map((z) => `<li><span class="wann">${e(z[0])}</span><div><b>${e(z[1])}</b>${z[2] ? `<span>${t(z[2])}</span>` : ''}</div></li>`).join('')}</ol>${ab.hinweis ? `<p class="leise klein-text">${t(ab.hinweis)}</p>` : ''}`;
  /** Events (Kevin 30.10.: „verschiedene Formate“ statt eines langen Tisches): die Formate als ruhige Liste. */
  const formatListe = () => `<ul class="format-liste erscheint">${F.events.formate.map((x) => `<li><b>${e(x.titel)}</b><span>${t(x.text)}</span></li>`).join('')}</ul>`;
  /** Die lange Tafel des Abends (bis 30.10.): Plätze als Punkte, ein paar Verbindungen über den Tisch (zeichnen sich einmal). */
  const tafel = () => {
    const plaetze = [];
    for (let i = 0; i < 6; i++) { const x = 70 + i * 52; plaetze.push([x, 38], [x, 142]); }
    // Die Gastgeberin (unten, dritter Platz) verbindet Gäste über den Tisch hinweg, dazu ein Gespräch zwischen zwei Gästen.
    const faeden = [[0, 5], [6, 5], [10, 5], [8, 7]].map(([a, b]) => {
      const [x1, y1] = plaetze[a], [x2, y2] = plaetze[b];
      return `<path class="faden" pathLength="1" d="M${x1} ${y1 + 10} C ${x1} 90, ${x2} 90, ${x2} ${y2 - 10}"/>`;
    }).join('');
    return `<svg class="tafel erscheint" viewBox="0 0 400 180" role="img" aria-label="Ein langer Tisch mit zwölf Plätzen, Linien verbinden Menschen über den Tisch hinweg"><rect class="tisch" x="40" y="62" width="320" height="56" rx="6"/>${faeden}${plaetze.map(([x, y], i) => `<circle class="platz${i === 5 ? ' gastgeberin' : ''}" cx="${x}" cy="${y}" r="9"/>`).join('')}</svg>`;
  };

  // ── Rahmen: Kopf, Fuß, Check-Knopf ──
  /**
   * Gruppen mit mehreren Paketen bekommen eine eigene Seite (Kevin 30.10.: „nur Positionierung, Homepages, Videos … wenn sie draufklicken,
   * stellen wir die Pakete vor“) — Pfad und Name aus fokus.json `gruppen_seiten`. Einzelne Angebote führen direkt auf ihre Seite.
   */
  const gruppenSeite = (b, g) => (g.liste.length > 1 && F.gruppen_seiten?.[g.name] ? { ...F.gruppen_seiten[g.name], href: `/${b}/${F.gruppen_seiten[g.name].pfad}/` } : null);
  const navUnter = (b) => [
    ...(b === 'innovation' ? [['/innovations-check/', 'Innovations-Check', 'kostenlos']] : []),
    ...(kleinerCheck(b) ? [[checkThema(b, `${b}_menue`), kleinerCheck(b).name, 'kostenlos']] : []),
    ...gruppenIn(b).flatMap((g) => { const gs = gruppenSeite(b, g); return gs ? [[gs.href, gs.name, '']] : g.liste.map((a) => [produktPfad(a), F.kurznamen[a.id] ?? a.name, bald(a) ? 'bald' : '']); }),
  ];
  // Kevin 31.10.: Sichtbarkeit, Vertrieb und Innovation stehen zusammen unter „Leistungen“, je Bereich mit seinen Bausteinen
  // (ohne Preis — Kevin 29.10.: kein Preis im Menü). Der Punkt selbst führt auf die Preisseite, die alle Leistungen zeigt.
  const bausteineVon = (b) => (BS_LISTE.some((x) => x.bereich === b) ? `/bausteine/#bausteine-${b}` : null);
  /** Linkziel aus fokus.json › kurz: ein Pfad der Website oder angebot:<kennung> (Seite des Angebots). */
  const kurzZiel = (z) => (z.startsWith('angebot:') ? produktPfad(angebot(z.slice(8))) : zielAdresse(z));
  /** Bereiche der Kurz-Startseite (Umbau 28.11.): drei Bereiche und die Community in dieser Reihenfolge, alles aus fokus.json › kurz › bereiche (Name, Nutzenzeile, Satz, Etage, Preise). Das Haus liefert nur die Etage, in die der Link führt. */
  const KURZ = { ...F.kurz };
  /** Adresse, die im Haus in den Raum einer Etage führt (Schalter `?etage=`, siehe LIESMICH). */
  const raumLink = (x) => `/?fahrt=1&amp;etage=${x.etage}#top`;
  // Menü (Konzept 18.11.): Leistungen · Über uns · Community · Kostenloser Check · Kontakt · Erstgespräch buchen. Alles Weitere steht im Fuß.
  const NEWSLETTER_ZIEL = '/?fahrt=1#newsletter';
  /** Die drei Themen von MAKE Studios (fokus.json › bereiche › sichtbarkeit › themen) als kleine Links unter dem Bereich im Menü. */
  const studiosThemen = (klasse) => `<span class="${klasse}">${B.sichtbarkeit.themen.map((th) => `<a href="${e(zielAdresse(th.ziel))}">${e(th.name)}</a>`).join('')}</span>`;
  const NAV = [
    { key: 'leistungen', name: 'Leistungen', href: '/#bereiche', gruppe: [...BEREICHE, 'leistungen', 'preise'], leistungen: true },
    { key: 'ueber-uns', name: 'Über uns', href: '/ueber-uns/' },
    { key: 'community', name: 'Community', href: '/events/', gruppe: ['events'], unter: [['/events/', 'Fokus Abend'], [NEWSLETTER_ZIEL, 'Newsletter']] },
    { key: 'kostenlos', name: 'Kostenloser Check', href: '/kostenlos/#checks' },
  ];
  /** `haus` (Startseite): „Zum Inhalt“ führt hinter die Fahrt, und der Kopf steht von Anfang an hell auf dunkel über der Szene (js/haus.js schaltet weiter). */
  const kopf = (aktiv, haus = false) => `<a class="sprung" href="${haus ? '#kurz' : '#inhalt'}">Zum Inhalt</a>
<header class="kopf${haus ? ' ueber-film' : ''}"><div class="w kopf-innen">
<a class="marke" href="/" aria-label="MAKE Innovation, zur Startseite">${ZEICHEN()}${WORTBILD}</a>
<nav class="haupt-nav" aria-label="Hauptmenü">${NAV.map((n) => {
    const cur = n.key === aktiv ? ' aria-current="page"' : '';
    const dabei = cur || (n.gruppe?.includes(aktiv) ? ' aria-current="true"' : '');
    if (n.leistungen) {
      return `<div class="nav-punkt"><a href="${n.href}"${dabei}>${e(n.name)}</a><div class="unter unter-leistungen"><div class="unter-spalte"><p class="unter-titel">Bereiche</p>${KURZ.bereiche.filter((x) => !x.nur_kurz).map((x) => `<a href="${kurzZiel(x.ziel)}"><b>${e(x.name)}</b><span>${e(x.nutzen)}</span></a>${x.raum === 'studios' ? studiosThemen('unter-themen') : ''}${x.raum === 'innovation' ? '<span class="unter-themen"><a href="/innovation/ki-agenten/">KI-Agenten</a></span>' : ''}`).join('')}<a class="unter-baustein" href="/?fahrt=1#top"><b>${e(KURZ.paket_selbst.menue)}</b></a></div></div></div>`;
    }
    if (!n.unter) return `<a href="${n.href}"${dabei}>${e(n.name)}</a>`;
    return `<div class="nav-punkt"><a href="${n.href}"${dabei}>${e(n.name)}</a><div class="unter">${n.unter.map(([h, name]) => `<a href="${h}">${e(name)}</a>`).join('')}</div></div>`;
  }).join('')}</nav>
<a class="kopf-kontakt" href="/kontakt/"${aktiv === 'kontakt' ? ' aria-current="page"' : ''}>Kontakt</a>
<a class="knopf klein cta kopf-check" href="${erstLink()}">${e(F.erstgespraech.name)}</a>
<details class="menue"><summary><span class="striche" aria-hidden="true"></span>Menü</summary><nav class="menue-blatt" aria-label="Menü">
<p class="menue-gruppe">Leistungen</p>${KURZ.bereiche.filter((x) => !x.nur_kurz).map((x) => `<a href="${kurzZiel(x.ziel)}">${e(x.menue)}</a>${x.raum === 'studios' ? B.sichtbarkeit.themen.map((th) => `<a class="menue-unter" href="${e(zielAdresse(th.ziel))}">${e(th.name)}</a>`).join('') : ''}${x.raum === 'innovation' ? '<a class="menue-unter" href="/innovation/ki-agenten/">KI-Agenten</a>' : ''}`).join('')}<a href="/?fahrt=1#top">${e(KURZ.paket_selbst.menue)}</a>
<p class="menue-gruppe">Community</p><a href="/events/">Fokus Abend</a><a href="${NEWSLETTER_ZIEL}">Newsletter</a>
<p class="menue-gruppe">MAKE Innovation</p><a href="/ueber-uns/">Über uns</a><a href="/kostenlos/#checks">Kostenloser Check</a><a href="/kontakt/">Kontakt</a>
${erstKnopf()}
</nav></details>
</div></header>`;

  const fussSpalte = (titelText, links) => `<div><p class="fuss-titel">${e(titelText)}</p><ul>${links.map(([h, n]) => `<li><a href="${h}">${e(n)}</a></li>`).join('')}</ul></div>`;
  // Fuß (Konzept 18.11.): Ratgeber, Vorlagen, Begriffe, Bausteine, Zahlen, Preise, Häufige Fragen, Impressum, Datenschutz. „Auch von uns“ bleibt, ohne Verkaufsweg.
  const fuss = () => `<footer class="fuss"><div class="w">
<div class="fuss-raster">
<div class="fuss-marke"><a class="marke" href="/" aria-label="MAKE Innovation, zur Startseite">${ZEICHEN()}${WORTBILD}</a><p class="claim glanz erscheint">${e(F.marke.claim)}</p>
<p><a ${anfrageAttr('kontakt', 'Anfrage')}>Nachricht schreiben</a><br><a href="mailto:${e(seite.kontakt.mail)}">${e(seite.kontakt.mail)}</a><br>${seite.kontakt.adresse.map(t).join('<br>')}</p><p class="fuss-familie">Auch von uns: ${FAM.marken.map((m) => `<a href="${e(m.url)}">${e(m.name)}</a>`).join(' · ')}</p></div>
${fussSpalte('Leistungen', [...KURZ.bereiche.map((x) => [kurzZiel(x.ziel), x.menue]), ['/innovation/ki-agenten/', 'KI-Agenten'], ['/preise/', 'Preise']])}
${fussSpalte('Wissen', [['/kostenlos/#ratgeber', 'Ratgeber'], ...(VL ? [['/kostenlos/#vorlagen', 'Vorlagen']] : []), ['/begriffe/', 'Begriffe'], ...(Z ? [['/kostenlos/zahlen/', 'Zahlen']] : [])])}
${fussSpalte('Mehr', [...(BS_LISTE.length ? [['/bausteine/', 'Bausteine']] : []), ['/fragen/', 'Häufige Fragen']])}
${fussSpalte('Rechtliches', [['/impressum/', 'Impressum'], ['/datenschutz/', 'Datenschutz']])}
</div>
<div class="fuss-unten"><span>© 2026 ${e(anbieter.name)}${anbieter.name.startsWith(F.marke.name) ? '' : ` · ${e(F.marke.name)} ist eine Marke der ${e(anbieter.name)}`}</span><span>Keine Cookies, kein Tracking. Alle Preise netto zuzüglich Umsatzsteuer, für Unternehmen.</span></div>
</div></footer>`;

  // ── Suche: Adressen, Organisation und strukturierte Daten (schema.org, eine @graph je Seite) ──
  const SEO = F.seo;
  const BASIS = `https://${F.domain}`;
  const absolut = (p) => (/^https?:\/\//.test(p) ? p : `${BASIS}${p}`);
  const ORG = `${BASIS}/#organisation`;
  const SITE = `${BASIS}/#website`;
  const personAnker = (p) => slug(p.name);
  const personId = (p) => `${BASIS}/ueber-uns/#${personAnker(p)}`;
  const [strasse, ort] = seite.kontakt.adresse;
  const organisation = {
    '@type': ['Organization', 'ProfessionalService'], '@id': ORG, name: F.marke.name, legalName: anbieter.name, url: `${BASIS}/`,
    description: klar(FAM.dach_satz), slogan: F.marke.claim,
    logo: { '@type': 'ImageObject', '@id': `${BASIS}/#logo`, url: absolut('/assets/bild/logo.png'), width: 512, height: 512, caption: F.marke.name },
    image: absolut('/assets/bild/og/start.png'),
    email: seite.kontakt.mail,
    // Angaben aus makeinnovation/inhalt/seite.json: nur, was dort steht (leere Angaben entfallen, nichts wird erfunden).
    ...(seite.kontakt.telefon ? { telephone: seite.kontakt.telefon } : {}),
    ...(anbieter.ustid ? { vatID: klar(anbieter.ustid) } : {}),
    ...(anbieter.register ? { identifier: [{ '@type': 'PropertyValue', propertyID: 'Handelsregister', value: klar(anbieter.register) }] } : {}),
    address: { '@type': 'PostalAddress', streetAddress: klar(strasse), postalCode: klar(ort).split(' ')[0], addressLocality: klar(ort).split(' ').slice(1).join(' '), addressCountry: 'DE' },
    areaServed: [{ '@type': 'Country', name: 'Deutschland' }, { '@type': 'Place', name: 'Europa' }],
    knowsAbout: SEO.wissen_gebiete,
    founder: F.team.map((p) => ({ '@id': personId(p) })),
    contactPoint: { '@type': 'ContactPoint', contactType: 'Anfragen', email: seite.kontakt.mail, ...(seite.kontakt.telefon ? { telephone: seite.kontakt.telefon } : {}), availableLanguage: ['de'] },
    // Die Marken der Familie (schema.org brand und subOrganization; Google nennt beides in seiner Doku nicht: einheitliche Beschreibung, kein Rangversprechen).
    brand: FAM.marken.map((m) => ({ '@type': 'Brand', '@id': `${markenBasis(m)}/#marke`, name: m.name, url: m.url, description: klar(m.satz) })),
    subOrganization: FAM.marken.map((m) => ({ '@type': 'Organization', '@id': `${markenBasis(m)}/#organisation`, name: m.name, url: m.url })),
    ...(SEO.same_as.length ? { sameAs: SEO.same_as } : {}),
  };
  const personen = F.team.map((p) => ({ '@type': 'Person', '@id': personId(p), name: p.name, jobTitle: p.rolle, description: klar(p.text), worksFor: { '@id': ORG }, url: personId(p) }));
  const webseite = { '@type': 'WebSite', '@id': SITE, url: `${BASIS}/`, name: F.marke.name, alternateName: [F.domain], description: klar(F.marke.beschreibung), inLanguage: 'de-DE', publisher: { '@id': ORG } };
  /** Preis eines Angebots als Angebot nach schema.org (netto, Euro, monatlich wo „pro Monat“). */
  const angebotDaten = (a) => {
    const url = absolut(produktPfad(a));
    const monat = /^pro Monat/.test(a.preis_zusatz ?? '');
    const basis = { '@type': 'Offer', url, priceCurrency: 'EUR', availability: bald(a) ? 'https://schema.org/PreOrder' : 'https://schema.org/InStock', eligibleCustomerType: 'https://schema.org/Business', seller: { '@id': ORG } };
    const spez = (preis, extra = {}) => ({ '@type': monat ? 'UnitPriceSpecification' : 'PriceSpecification', priceCurrency: 'EUR', valueAddedTaxIncluded: false, ...(monat ? { unitCode: 'MON', unitText: 'Monat' } : {}), ...preis, ...extra });
    const zahl = (s) => String(Number(String(s).replace(/[^\d]/g, '')));
    if (a.stufen) return a.stufen.map((s) => ({ ...basis, name: `${a.name.replace(/ S, M, L$/, '')} ${s.name}`, price: zahl(s.preis), priceSpecification: spez({ price: zahl(s.preis) }) }));
    if (/^ab /.test(a.preis)) return { ...basis, name: a.name, priceSpecification: spez({ minPrice: zahl(a.preis) }) };
    return { ...basis, name: a.name, price: zahl(a.preis), priceSpecification: spez({ price: zahl(a.preis) }) };
  };

  const rahmen = ({ pfad, titel: titelText, beschreibung, aktiv = '', main, film = false, haus = null, klasse = '', schema = [], seitenTyp = 'WebPage', artikel = null, fragenListe = [], krumen = null, geaendertAm = SEO.stand, noindex = false }) => {
    const ohneSuche = pfad === '404.html';
    const url = absolut(webPfad(pfad));
    const bild = absolut(`/assets/bild/og/${bildName(pfad)}.png`);
    const geaendert = artikel?.aktualisiert ?? geaendertAm;
    const graph = [organisation, ...personen, webseite];
    if (!ohneSuche) {
      graph.push({ '@type': seitenTyp, '@id': `${url}#webseite`, url, name: titelText, description: beschreibung, isPartOf: { '@id': SITE }, about: { '@id': ORG }, inLanguage: 'de-DE', dateModified: geaendert, primaryImageOfPage: { '@type': 'ImageObject', url: bild, width: 1200, height: 630 }, ...(krumen ? { breadcrumb: { '@id': `${url}#brotkrumen` } } : {}) });
      if (krumen) graph.push({ '@type': 'BreadcrumbList', '@id': `${url}#brotkrumen`, itemListElement: [['/', 'Start'], ...krumen].map(([h, n], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: h ? absolut(h) : url })) });
      const gesehen = new Set();
      const fragenEinmal = fragenListe.filter((f) => { const k = klar(f.f); if (gesehen.has(k)) return false; gesehen.add(k); return true; });
      if (fragenEinmal.length) graph.push({ '@type': 'FAQPage', '@id': `${url}#fragen-liste`, isPartOf: { '@id': `${url}#webseite` }, inLanguage: 'de-DE', mainEntity: fragenEinmal.map((f) => ({ '@type': 'Question', name: klar(f.f), acceptedAnswer: { '@type': 'Answer', text: klar(f.a) } })) });
      graph.push(...schema);
    }
    const ldJson = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
    const robots = ohneSuche || noindex || !SEO.oeffentlich ? 'noindex' : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';
    const suche = ohneSuche ? '' : `<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="de" href="${url}">
<meta property="og:type" content="${artikel ? 'article' : 'website'}">
<meta property="og:site_name" content="${e(F.marke.name)}">
<meta property="og:locale" content="de_DE">
<meta property="og:title" content="${e(titelText)}">
<meta property="og:description" content="${e(beschreibung)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${bild}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${e(titelText)}">
<meta name="twitter:card" content="summary_large_image">
${artikel ? `<meta property="article:published_time" content="${artikel.veroeffentlicht}">\n<meta property="article:modified_time" content="${artikel.aktualisiert}">\n<meta name="author" content="${e(artikel.autor)}">\n` : ''}`;
    const heldSatz = haus ? webpVarianten(F.fotos.beide_quer.datei).map(([b, pfad]) => `${pfad} ${b}w`).join(', ') : '';
    const heldMeta = heldSatz ? `<meta name="haus-held" content="${heldSatz}">\n<meta name="haus-held-sizes" content="(max-width: 860px) 100vw, 640px">\n` : '';
    return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(titelText)}</title>
<meta name="description" content="${e(beschreibung)}">
<meta name="robots" content="${robots}">
${suche}<meta name="theme-color" content="${film || haus ? '#0B0C0F' : '#F6F4F0'}">
<link rel="icon" href="/assets/zeichen.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/assets/bild/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/assets/schriften/schibsted-grotesk-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/fokus.css?v=${stempel('css/fokus.css')}">
${film ? `<link rel="stylesheet" href="/css/film.css?v=${stempel('css/film.css')}">\n` : ''}${haus ? `<meta name="haus-css" content="/css/haus.css?v=${stempelText(haus.css)}">\n<meta name="haus-lenis" content="/js/lenis.min.js?v=${stempel('js/lenis.min.js')}">\n<meta name="haus-js" content="/js/haus.js?v=${stempelText(haus.js)}">\n${heldMeta}<script src="/js/haus-lader.js?v=${stempel('js/haus-lader.js')}"></script>\n<noscript><link rel="stylesheet" href="/css/haus.css?v=${stempelText(haus.css)}"></noscript>\n` : ''}<script src="/js/frueh.js?v=${stempel('js/frueh.js')}"></script>
<script src="/js/seite.js?v=${stempel('js/seite.js')}" defer></script>
${BEGLEITER ? `<script src="/js/begleiter.js?v=${stempelText(BEGLEITER)}" defer data-meidet="[data-cta-unten]"></script>\n` : ''}${film ? `<link rel="modulepreload" href="/js/szene.js?v=${stempel('js/szene.js')}">\n<script type="module" src="/js/film.js?v=${stempel('js/film.js')}"></script>\n` : ''}${main.includes('data-buehne') ? `<script src="/js/agenten.js?v=${stempel('js/agenten.js')}" defer></script>\n` : ''}${main.includes('data-rechner') ? `<script src="/js/rechner.js?v=${stempel('js/rechner.js')}" defer></script>\n` : ''}${main.includes('data-unterlage') ? `<script src="/js/unterlage.js?v=${stempel('js/unterlage.js')}" defer></script>\n` : ''}${main.includes('data-baustein') ? `<script src="/js/bestellung.js?v=${stempel('js/bestellung.js')}" defer></script>\n` : ''}${main.includes('data-mk=') ? `<script src="/js/inhalt.js?v=${stempel('js/inhalt.js')}" defer></script>\n` : ''}<script src="/js/app-wege.js?v=${stempel('js/app-wege.js')}" defer></script>\n<script type="application/ld+json">${ldJson}</script>
</head>
<body${klasse ? ` class="${klasse}"` : ''}>
${kopf(aktiv, !!haus)}
<main id="inhalt">
${main}
</main>
${fuss()}
</body>
</html>
`;
  };

  /** Der dunkle Schlussakt: eine Frage, ein Satz, der Einstieg in drei Schritten, zwei Knöpfe. */
  const ansprechpartner = () => { const p = F.team[0]; return `<p class="ansprechpartner">${MONOGRAMM(p.kuerzel)}<span>Dein Ansprechpartner im Erstgespräch<b>${e(p.name)}</b></span></p>`; };
  const schlussakt = ({ quelle, bereich, h2 = 'Sprechen wir darüber.', lead, knoepfe, stufen = F.einstieg, ablauf = true }) => `<section class="schlussakt dunkel" aria-labelledby="schluss-titel"><div class="w">
${ZEICHEN('zeichen schluss-bild erscheint')}<div class="schluss-kopf erscheint">${ZEICHEN('zeichen schluss-zeichen')}<p class="vorzeile">Der Einstieg</p><h2 id="schluss-titel" class="glanz">${e(h2)}</h2><p class="lead">${t(lead ?? `Im kostenlosen Erstgespräch, 30 Minuten per Video, klären wir, ob und womit wir helfen können. ${passenderCheck(bereich, quelle).satz}`)}</p>
<div class="knoepfe">${knoepfe ?? `${erstKnopf()}${passenderKnopf(bereich, quelle)}`}</div>${ansprechpartner()}</div>
${ablauf ? weg(stufen, { klasse: 'einstieg', etiketten: ['01', '02', '03'], label: 'Der Einstieg in drei Schritten' }) : ''}
</div></section>`;

  /** Platzhalter und Fotorahmen (Umbau 19.11.): gut sichtbar in eckigen Klammern, nie ein Stockbild oder ein erfundenes Gesicht. */
  const ph = (x) => `<span class="ph">${e(x)}</span>`;
  const foto = (text, klasse = '') => `<figure class="foto-platz${klasse ? ` ${klasse}` : ''}" role="img" aria-label="Platzhalter für ein Foto"><span class="ph">${e(text)}</span></figure>`;
  /** Echte Fotos (fokus.json › fotos): Maße aus der Datei (feste Maße im Markup, kein Springen), Zuschnitt und Gesichtslage per CSS-Klasse `foto-<schlüssel>`, lädt erst in der Nähe. */
  const jpgMasse = (pfad) => { const bytes = readFileSync(join(ORDNER, pfad)); let i = 2; while (i + 9 < bytes.length) { if (bytes[i] !== 0xff) { i += 1; continue; } const m = bytes[i + 1]; if (m >= 0xc0 && m <= 0xc3) return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)]; i += m === 0xff ? 1 : 2 + bytes.readUInt16BE(i + 2); } throw new Error(`Foto ${pfad}: Maße nicht lesbar`); };
  const fotoEcht = (schluessel, klasse = '', sizes = '') => { const f = F.fotos?.[schluessel]; if (!f) throw new Error(`fokus.json › fotos › ${schluessel} fehlt`); if (!existsSync(join(ORDNER, f.datei))) throw new Error(`Foto ${f.datei} fehlt`); const [w, h] = jpgMasse(f.datei); return `<figure class="foto-echt foto-${schluessel}${klasse ? ` ${klasse}` : ''}">${webpBild(`<img src="/${e(f.datei)}" width="${w}" height="${h}" alt="${e(f.alt)}" loading="lazy" decoding="async">`, sizes || (klasse === 'quer' ? '(max-width: 860px) 100vw, 640px' : '(max-width: 860px) 288px, 352px'))}</figure>`; };
  /** Dunkler Schluss mit dem einen Hauptknopf „Erstgespräch buchen“ und dem Mikrotext (wie das Finale der Kurz-Startseite). */
  const erstSchluss = (h2 = 'Sprechen wir darüber.', lead = '', extra = '') => `<section class="schlussakt dunkel erst" aria-labelledby="schluss-titel"><div class="w">
${ZEICHEN('zeichen schluss-bild erscheint')}<div class="schluss-kopf erscheint">${ZEICHEN('zeichen schluss-zeichen')}<h2 id="schluss-titel" class="glanz">${e(h2)}</h2>${lead ? `<p class="lead">${t(lead)}</p>` : ''}
<div class="kurz-aktion"><div class="kurz-haupt">${erstKnopf('gross')}<p class="mikro">${e(F.kurz.mikro)}</p></div>${extra}</div></div>
</div></section>`;

  /** „Stell dir dein Paket selbst zusammen“ (Startseite): ein Satz und der Rahmen-Knopf ins Haus. Die Pakete Fundament, Wachstum und Skalieren gibt es nicht mehr, Preise stehen je Leistung im Raum. */
  const selbstBand = (K) => { const P = K.paket_selbst; return `<section class="abschnitt band sand" id="pakete" aria-labelledby="pakete-titel"><div class="w">
${abKopf({ marke: P.marke, h2: P.h2, lead: P.text, id: 'pakete-titel' })}
<div class="knoepfe erscheint">${knopf('/?fahrt=1#top', P.knopf, 'zweit')}</div>
</div></section>`; };

  /** Ende einer Bereichsseite: ein Hauptknopf „Erstgespräch buchen“, dazu der passende Check als Textlink. */
  const bereichSchluss = (quelle, k) => { const c = passenderCheck(k, quelle); return erstSchluss('Sprechen wir darüber.', 'Im kostenlosen Erstgespräch, 30 Minuten per Video, klären wir, ob und womit wir dir helfen können.', textlink(c.href, c.knopf)); };

  const seiten = [];
  const STAND = { ...(q.seitenstand ?? {}) };
  const HEUTE = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
  /** Eine Seite anlegen. Titel und Beschreibung kommen aus fokus.json › seo.seiten[seo] (oder direkt, bei Ratgebern). */
  const neu = (pfad, s) => {
    // Abgeschaltete Seiten (fokus.json › abgeschaltet): der Bau erzeugt sie nicht; Zustand für die nächste Seite zurücksetzen.
    if (ABGESCHALTET.has(pfad)) { seitenFragen = []; seitenKrumen = null; return; }
    if (s.main?.includes(netto)) { const tt = s.main.split(netto); s = { ...s, main: tt[0] + netto + tt.slice(1).join('') }; } // der Hinweis „Alle Preise netto“ steht nur einmal je Seite (im Fuß steht er noch einmal kurz)
    const vorgabe = s.seo ? SEO.seiten[s.seo] : null;
    if (s.seo && !vorgabe) throw new Error(`seo.seiten.${s.seo} fehlt in fokus.json`);
    // woertlich: Namen ohne BEGRIFFE (Bausteine tragen ihren Produktnamen auch in Titel und Beschreibung).
    const kl = s.woertlich ? (x) => String(x ?? '').replace(/\[\[KEVIN: [^\]]*\]\]/g, '').replace(/\s+/g, ' ').trim() : klar;
    const titelText = kl(vorgabe?.titel ?? s.titel);
    const beschreibung = kl(vorgabe?.beschreibung ?? s.beschreibung);
    const fingerabdruck = createHash('sha1').update(`${titelText}|${beschreibung}|${s.main ?? ''}`).digest('hex').slice(0, 16);
    if (STAND[pfad]?.hash !== fingerabdruck) STAND[pfad] = { hash: fingerabdruck, datum: HEUTE };
    const geaendertAm = s.artikel?.aktualisiert ?? STAND[pfad].datum;
    const html = rahmen({ ...s, pfad, titel: titelText, beschreibung, fragenListe: seitenFragen, krumen: seitenKrumen, geaendertAm });
    seitenFragen = [];
    seitenKrumen = null;
    seiten.push({
      pfad, html, titel: titelText, beschreibung,
      noindex: !!s.noindex,
      geaendert: geaendertAm,
      bild: pfad === '404.html' ? null : { datei: `assets/bild/og/${bildName(pfad)}.png`, titel: s.bildTitel ?? titelText.replace(/ · MAKE Innovation$/, ''), vorzeile: s.bildVorzeile ?? F.marke.name },
    });
  };
  const B = F.bereiche;
  /** Name des Bereichs auf Seiten, Vorzeilen und Brotkrumen (Konzept 18.11.): MAKE Innovation, MAKE Studios, MAKE Revenue; die Kennung bleibt `innovation`, `sichtbarkeit`, `vertrieb`. */
  const bn = (k) => B[k].anzeige ?? B[k].name;
  /** Nutzenzeile unter dem Bereichsnamen: aus fokus.json (bereiche › nutzen, kurz › bereiche). PR gehört zu MAKE Studios, die Community zum Fokus Abend. */
  const nutzenVon = (k) => { const n = k === 'pr-kommunikation' ? B.sichtbarkeit.nutzen : k === 'events' ? F.kurz.bereiche.find((x) => x.raum === 'community')?.nutzen : B[k]?.nutzen; if (!n) throw new Error(`Nutzenzeile für ${k} fehlt in fokus.json`); return n; };
  const nutzenZeile = (k) => `<p class="absender">${e(nutzenVon(k))}</p>`;
  const PR_BEREICH = F.pr_bereich;
  // Videos (30.10.): Datei nach assets/videos/, in fokus.json › videos eintragen — ersetzt das Problem-Bild bzw. bekommt einen Abschnitt.
  const VIDEOS = Object.fromEntries(Object.entries(F.videos ?? {}).filter(([, v]) => v && typeof v === 'object'));

  // ── Wissen: Ratgeber und Begriffe ──
  const artikelPfad = (a) => `/wissen/${a.id}/`;
  const artikelText = (a) => [a.kurz, ...a.abschnitte.flatMap((x) => [x.h, ...(x.absaetze ?? []), ...(x.punkte ?? []), ...(x.absaetze_danach ?? []), ...(x.schritte ?? []).flatMap((s) => [s.titel, s.text]), ...(x.tabelle?.zeilen.flat() ?? [])])].join(' ');
  const lesezeit = (a) => Math.max(2, Math.ceil(klar(artikelText(a)).split(/\s+/).length / 200));
  const wissenListe = (liste) => `<ul class="wissen-liste erscheint">${liste.map((a) => `<li><a href="${artikelPfad(a)}"><span class="etikett">${a.leitfaden ? 'Leitfaden · ' : ''}${e(B[a.bereich].name)} · ${lesezeit(a)} Minuten</span><h3>${e(a.titel)}</h3><p>${t(a.beschreibung)}</p><span class="textlink"><span>Lesen</span> ${PFEIL}</span></a></li>`).join('')}</ul>`;
  const artikelZu = (bedingung) => W.artikel.filter(bedingung);
  // Ohne Lücken im Raster (31.10.): drei oder sechs Ratgeber, der Rest über „Alle Ratgeber“; ein oder zwei stehen breiter.
  const wissenAbschnitt = (liste, h2 = 'Wissen zum Thema') => {
    if (!liste.length) return '';
    const n = liste.length >= 6 ? 6 : liste.length >= 3 ? 3 : liste.length;
    return `<section class="abschnitt" aria-labelledby="wissen-titel"><div class="w">${abKopf({ marke: 'Wissen', h2, id: 'wissen-titel' })}${wissenListe(liste.slice(0, n)).replace('class="wissen-liste', `class="wissen-liste n${n}`)}${liste.length > n ? `<div class="knoepfe erscheint">${textlink('/kostenlos/#ratgeber', 'Alle Ratgeber')}</div>` : ''}</div></section>`;
  };
  /** Vergleichstabelle der Produktblätter (Homepages, Videos): Kopf mit Links und Preisen, auf dem Handy als Karten. */
  const vergleichTabelle = (v) => {
    const liste = v.angebote.map(angebot).filter(Boolean);
    const kurzName = (a) => a.name.replace(/^Homepage /, '');
    return `<h3 class="gruppe-titel">${e(v.titel)}</h3><div class="tabelle-huelle erscheint"><table class="vergleich text"><thead><tr><th scope="col"><span class="sr">Merkmal</span></th>${liste.map((a) => `<th scope="col"><a href="${produktPfad(a)}">${e(kurzName(a))}</a><span class="zahl-klein">${e(preisKurz(a))}</span></th>`).join('')}</tr></thead>
<tbody>${v.zeilen.map(([m, ...w]) => `<tr><th scope="row">${e(alt(m))}</th>${w.map((x, n) => `<td data-name="${e(liste[n] ? kurzName(liste[n]) : '')}">${t(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  };
  const angebotZeilen = (liste) => `<ul class="zeilen erscheint">${liste.map((x) => `<li><a href="${produktPfad(x)}"><span class="z-name">${e(x.name)}${bald(x) ? ' <span class="marke-bald">Bald</span>' : ''}</span><span class="z-text">${t(F.kurztexte[x.id] ?? produktBlatt(x)?.versprechen ?? x.fuer_wen ?? (x.enthalten ?? [])[0] ?? '')}</span><span class="z-preis">${mkPreis(x, preisKurz(x))}</span>${PFEIL}</a></li>`).join('')}</ul>`;
  // ── Bausteine für Vertrauen (29.10.): Arbeitsprobe, Muster, Risiko, Rechner ──
  /** Arbeitsprobe (31.10., Prüfung „Gestaltung“: zeigen statt beschreiben): diese Website auf Rechner und Handy, daneben was sie ausmacht. */
  const arbeitsprobe = () => `<section class="abschnitt" aria-labelledby="probe-titel"><div class="w"><div class="probe">
<div class="probe-text erscheint">${vorzeile('Arbeitsprobe')}<h2 id="probe-titel">${e(F.arbeitsprobe.titel)}</h2><p class="lead">${t(F.arbeitsprobe.text)}</p>${punkte(F.arbeitsprobe.punkte)}<div class="knoepfe">${textlink('/', 'Zur Startseite mit der Geschichte')}</div></div>
<figure class="probe-buehne erscheint"><div class="geraet laptop">${webpBild('<img src="/assets/bild/arbeitsprobe/rechner.jpg" width="1440" height="900" loading="lazy" decoding="async" alt="Die Startseite von MAKE Innovation am Rechner: die Fahrt durchs Haus, Etage 1 MAKE Studios mit dem Angebot Website">', '(max-width: 900px) 100vw, 720px')}</div><div class="geraet handy">${webpBild('<img src="/assets/bild/arbeitsprobe/handy.jpg" width="780" height="1688" loading="lazy" decoding="async" alt="Dieselbe Stelle der Startseite auf dem Handy: oben der Raum der Etage 1, darunter das Angebot Website">', '200px')}</div><figcaption class="leise klein-text">Diese Website, gebaut wie deine: am Rechner und auf dem Handy.</figcaption></figure>
</div></div></section>`;
  const musterPositionierung = () => {
    const M = F.muster_positionierung;
    return `<section class="abschnitt" aria-labelledby="muster-titel"><div class="w">${abKopf({ marke: 'Muster', h2: M.titel, lead: M.lead, id: 'muster-titel' })}
<figure class="muster-blatt erscheint"><figcaption><span class="etikett">Positionierung S · MAKE Innovation</span><span class="leise">eigenes Beispiel</span></figcaption>
<dl class="daten">${M.saetze.map(([x, v]) => `<div><dt>${e(x)}</dt><dd>${t(v)}</dd></div>`).join('')}</dl>
<div class="muster-kurz"><div><span class="etikett">In einem Satz</span><p>${e(M.ein_satz)}</p></div><div><span class="etikett">In sieben Wörtern</span><p>${e(M.sieben_woerter)}</p></div><div><span class="etikett">Claim</span><p>${e(M.claim)}</p></div></div></figure></div></section>`;
  };
  const risiko = (pkt = F.risiko.punkte, titel = F.risiko.titel) => `<section class="abschnitt eng" aria-labelledby="risiko-titel"><div class="w"><div class="risiko erscheint"><h2 class="gruppe-titel" id="risiko-titel">${e(titel)}</h2>${punkte(pkt)}</div></div></section>`;
  /** Absicherung für Einmalprodukte (Kevin 31.10.: Freigabe vor dem Bau + Ausstieg) — je Gruppe oder Angebot aus fokus.json. */
  const absicherungVon = (a) => F.absicherung?.[a.id] ?? F.absicherung?.[a.gruppe] ?? null;
  /** Rückwärtsrechnung vom Umsatzziel. Dieselbe Rechnung steht in js/rechner.js; ohne JavaScript zeigt die Seite das Beispiel. */
  // Vertriebsrechner (31.10., Kevin: „2,2 Mio als Umsatzziel … noch besser, mehr Mehrwert“): vom Ziel zurück bis zu den Erstkontakten,
  // dazu offene Angebote, Vertriebszeit und der größte Hebel. DIESELBE Rechnung steht in js/rechner.js (Browser); beide hier gepflegt.
  const VERKAUFSZEIT = 0.4;      // Anteil der Arbeitszeit, den Vertriebler wirklich verkaufen (Salesforce, State of Sales 2026: 40 %)
  const VOLLZEIT_STUNDEN = 40;
  const rueckwaerts = (w) => {
    const abschluesse = Math.ceil(w.ziel / w.auftrag);
    const angebote = Math.ceil(abschluesse / (w.angebotsquote / 100));
    const termine = Math.ceil(angebote / (w.terminquote / 100));
    const kontakte = Math.ceil(termine / (w.kontaktquote / 100));
    const jeWoche = (n) => n / w.wochen;
    const termineMit = (aq, auftrag) => Math.ceil(Math.ceil(Math.ceil(w.ziel / auftrag) / (aq / 100)) / (w.terminquote / 100)) / w.wochen;
    const offen = Math.round(jeWoche(angebote) * w.offen);
    const stunden = jeWoche(termine) * w.stunden;
    return {
      abschluesse, angebote, termine, kontakte,
      kontakteWoche: jeWoche(kontakte), termineWoche: jeWoche(termine), angeboteWoche: jeWoche(angebote), umsatzMonat: w.ziel / 12,
      offen, pipeline: offen * w.auftrag, stunden, vertriebler: stunden / (VOLLZEIT_STUNDEN * VERKAUFSZEIT),
      hebelQuote: Math.max(0, jeWoche(termine) - termineMit(Math.min(100, w.angebotsquote + 7), w.auftrag)), quoteNeu: Math.min(100, w.angebotsquote + 7),
      hebelAuftrag: Math.max(0, jeWoche(termine) - termineMit(w.angebotsquote, w.auftrag * 1.25)),
      kiStunden: jeWoche(termine) * 0.5, // eine halbe Stunde weniger Vor- und Nachbereitung je Termin
    };
  };
  // Ab so vielen Stunden je Termin (mit Vor- und Nachbereitung) zeigt der Rechner den Weg zum Innovations-Check (Kevin 31.10.).
  const KI_AB_STUNDEN = 1.5;
  const RECHNER_START = { ziel: 2200000, auftrag: 8000, kontaktquote: 20, terminquote: 50, angebotsquote: 33, wochen: 45, offen: 4, stunden: 2 };
  const zahlDe = (n, stellen = 0) => Number(n).toLocaleString('de-DE', { maximumFractionDigits: stellen, minimumFractionDigits: 0 });
  const rechner = () => {
    const r = rueckwaerts(RECHNER_START);
    const feld = (id, text, einheit, hilfe = '') => `<label class="rechner-feld"><span>${e(text)}${hilfe ? `<small>${e(hilfe)}</small>` : ''}</span><span class="rechner-eingabe"><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" value="${zahlDe(RECHNER_START[id])}" data-feld="${id}"><span class="einheit">${e(einheit)}</span></span></label>`;
    const stufe = (id, name, n) => `<g class="trichter-stufe" data-stufe="${id}"><rect class="grund" x="0" y="0" width="100" height="10" rx="2"/><rect class="wert" x="0" y="0" width="${(100 * n / r.kontakte).toFixed(2)}" height="10" rx="2" data-balken="${id}"/></g>`;
    const trichter = [['kontakte', 'Erstkontakte', r.kontakte], ['termine', 'Termine', r.termine], ['angebote', 'Angebote', r.angebote], ['abschluesse', 'Abschlüsse', r.abschluesse]];
    return `<section class="abschnitt" id="rechner" aria-labelledby="rechner-titel"><div class="w">${abKopf({ marke: 'Vertriebsrechner', h2: F.rechner.titel, lead: F.rechner.lead, id: 'rechner-titel' })}
<div class="rechner erscheint" data-rechner>
<div class="rechner-eingaben">
<p class="etikett">Dein Ziel</p>${feld('ziel', 'Umsatzziel im Jahr', '€')}${feld('auftrag', 'Durchschnittlicher Auftrag', '€')}
<p class="etikett">Deine Quoten</p>${feld('kontaktquote', 'Erstkontakte, aus denen ein Termin wird', '%')}${feld('terminquote', 'Termine, aus denen ein Angebot wird', '%')}${feld('angebotsquote', 'Angebote, die zum Auftrag werden', '%')}
<p class="etikett">Dein Alltag</p>${feld('wochen', 'Arbeitswochen im Jahr', 'Wochen')}${feld('offen', 'Bis ein Angebot entschieden ist', 'Wochen')}${feld('stunden', 'Zeit je Termin mit Vor- und Nachbereitung', 'Stunden')}
<div class="rechner-ki" data-ki-hinweis${RECHNER_START.stunden > KI_AB_STUNDEN ? '' : ' hidden'}><p>Viel Zeit für Vor- und Nachbereitung? Protokolle, Angebote und Nachfassen kann KI vorbereiten. Eine halbe Stunde weniger je Termin sind <b data-aus="kiStunden">${zahlDe(r.kiStunden, 1)}</b>&nbsp;Stunden mehr pro Woche fürs Verkaufen.</p>${textlink(check('rechner_ki'), 'Innovations-Check: wo KI bei dir Zeit spart')}</div>
</div>
<div class="rechner-rechts">
<dl class="rechner-ergebnis" aria-live="polite">
<div class="haupt"><dt>Termine je Woche</dt><dd data-aus="termineWoche">${zahlDe(r.termineWoche, 1)}</dd></div>
<div><dt>Erstkontakte je Woche</dt><dd data-aus="kontakteWoche">${zahlDe(r.kontakteWoche, 1)}</dd></div>
<div><dt>Angebote je Woche</dt><dd data-aus="angeboteWoche">${zahlDe(r.angeboteWoche, 1)}</dd></div>
<div><dt>Abschlüsse im Jahr</dt><dd data-aus="abschluesse">${zahlDe(r.abschluesse)}</dd></div>
<div><dt>Umsatz je Monat</dt><dd data-aus="umsatzMonat">${zahlDe(r.umsatzMonat)} €</dd></div>
</dl>
<figure class="trichter" aria-label="Der Weg vom Erstkontakt zum Abschluss, im Jahr"><figcaption class="etikett">Dein Trichter im Jahr</figcaption>
<ul>${trichter.map(([id, name, n]) => `<li><span class="trichter-name">${e(name)}</span><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">${stufe(id, name, n).replace(/<g[^>]*>|<\/g>/g, '')}</svg><b data-aus="${id}">${zahlDe(n)}</b></li>`).join('')}</ul></figure>
</div>
<div class="rechner-mehr">
<div class="rechner-karte"><p class="etikett">Offene Angebote</p><p class="karte-zahl"><b data-aus="offen">${zahlDe(r.offen)}</b> <span>Angebote im Wert von <b data-aus="pipeline">${zahlDe(r.pipeline)} €</b> sollten im Schnitt gleichzeitig offen sein.</span></p></div>
<div class="rechner-karte"><p class="etikett">Vertriebszeit</p><p class="karte-zahl"><b data-aus="stunden">${zahlDe(r.stunden, 1)}</b> <span>Stunden je Woche nur für Termine. Bei 40 % Verkaufszeit sind das rund <b data-aus="vertriebler">${zahlDe(r.vertriebler, 1)}</b> Vertriebler in Vollzeit.</span></p><p class="karte-quelle"><a href="${e(Z?.zahlen.find((x) => x.id === 'salesforce-verkaufszeit-2026')?.url ?? '/kostenlos/zahlen/')}" rel="noopener" target="_blank">40 % Verkaufszeit: Salesforce, 2026</a></p></div>
<div class="rechner-karte hebel"><p class="etikett">Dein größter Hebel</p><p>Schließt du <b data-aus="quoteNeu">${zahlDe(r.quoteNeu)} %</b> statt <b data-aus="quoteAlt">${zahlDe(RECHNER_START.angebotsquote)} %</b> der Angebote ab, brauchst du <b data-aus="hebelQuote">${zahlDe(r.hebelQuote, 1)}</b> Termine weniger pro Woche.</p><p>Ist dein Auftrag im Schnitt ein Viertel größer, sind es <b data-aus="hebelAuftrag">${zahlDe(r.hebelAuftrag, 1)}</b> Termine weniger.</p></div>
</div>
</div>
<p class="satz-unter erscheint">Die Startwerte sind ein Beispiel. Deine eigenen Quoten kennst du nach einigen Wochen mit sauberen Zahlen im CRM. Diesen Takt bauen wir als Head of Sales auf Zeit mit dir auf.</p>
<div class="knoepfe erscheint">${textlink(produktPfad(angebot('head-of-sales')), 'Head of Sales auf Zeit bei MAKE Revenue')}${textlink('/wissen/vertrieb-aufbauen/', 'Ratgeber Vertrieb aufbauen')}</div>
</div></section>`;
  };
  const itemListe = (name, eintraege) => ({ '@type': 'ItemList', name, numberOfItems: eintraege.length, itemListElement: eintraege.map(([url, n], i) => ({ '@type': 'ListItem', position: i + 1, url: absolut(url), name: n })) });

  // ── Startseite: „Das Haus“ (18.11.): die Scroll-Geschichte als Auftakt, danach der Einstieg mit zwei Türen und ruhige Abschnitte auf Papier.
  //    Quellen in haus/, gebaut von haus/haus-bau.mjs. Der frühere Film (css/film.css, js/film.js, js/szene.js) wird nicht mehr geladen. ──
  {
    /** Linkziele des Hauses (haus/ziele.json) über die Helfer der Website: eine Stelle für Erstgespräch, Checks und Anfragen. */
    const hausZiel = (wert) => {
      if (wert === 'erstgespraech') return { href: erstLink() };
      if (wert === 'check:sichtbarkeit') return { href: checkThema('sichtbarkeit', 'haus') };
      if (wert === 'check:innovation') return { href: check('haus') };
      if (wert === 'anfrage:einladung') return { href: '/anfrage?anlass=events', mail: mail(F.events.betreff) };
      if (wert === 'anfrage:abendpartner') return { href: '/anfrage?anlass=angebot-abendpartner', mail: mail(F.events.abend.partner_betreff) };
      // Der Podcast steht nicht mehr auf der Website (28.11.). Verweist das Haus noch darauf, führt der Weg zum Kontakt, damit kein Link ins Leere geht.
      if (wert === 'anfrage:podcast') return { href: '/kontakt/' };
      if (wert.startsWith('angebot:')) { const a = angebot(wert.slice(8)); return a ? { href: produktPfad(a) } : null; }
      if (wert.startsWith('marke:')) { const href = markeZiel(wert); return href ? { href } : null; }
      return wert.startsWith('/') ? { href: wert } : null;
    };
    /** Satz und Stichpunkte einer Leistung im Haus: dieselben Quellen wie in den Listen der Website (Kurztext, Produktblatt, Angebot). */
    const hausSatz = (a) => klar(F.kurztexte[a.id] ?? produktBlatt(a)?.versprechen ?? a.fuer_wen ?? '');
    const hausPunkte = (a) => (a.enthalten ?? produktBlatt(a)?.immer ?? produktBlatt(a)?.bausteine?.map((x) => x.name) ?? []).map(klar);
    const HAUS = hausBauen({ angebot, produktPfad, mehrText: ansehenText, monatlich, kurzname: (id) => F.kurznamen[id], ziel: hausZiel, satz: hausSatz, punkte: hausPunkte, dateiDa: (pfad) => existsSync(join(ORDNER, pfad)), angebotAusgeblendet: (id) => (inhalt.angeboteAlle ?? []).find((a) => a.id === id && id !== 'fokus-innovation') });
    seiten.haus = HAUS; BEGLEITER = HAUS.begleiter;
    /** Ein Bereich der Startseite (31.10.): links Name und Satz, rechts das Problem und „Womit anfangen“ — die Lagen des Wegweisers
     *  dieses Bereichs mit Einstieg und Preis. Ersetzt den eigenen Wegweiser-Abschnitt und die Angebots-Kurzliste (keine Dopplung). */
    const lagenVon = (k) => [...F.wegweiser.markt, ...F.wegweiser.unternehmen].filter((z) => (z.bereich ?? (z.angebot ? angebot(z.angebot).bereich.toLowerCase() : z.gruppe ? 'sichtbarkeit' : 'innovation')) === k);
    const leistung = (k, i) => {
      const b = B[k];
      return `<article class="leistung${i % 2 ? ' gespiegelt' : ''}" id="bereich-${k}">
<div class="leistung-kopf erscheint">${vorzeile(b.name, b.nr)}<h3 class="paar">${e(b.paar)}</h3><p class="satz">${t(b.satz)}</p><p class="etikett">Woran es oft hakt</p><p class="problem">${t(b.problem)}</p>${textlink(`/${k}/`, `Mehr zu ${b.name}`)}</div>
<div class="leistung-weg">${bereichGrafik(k)}<p class="etikett erscheint">Womit anfangen</p><ul class="wl erscheint">${lagenVon(k).map(wegZeile).join('')}</ul></div>
</article>`;
    };
    /** Eine Zeile des Wegweisers: Lage links, passender Einstieg rechts (mit Preis „ab“, wo es einen gibt). */
    const wegZeile = (z) => {
      const a = z.angebot ? angebot(z.angebot) : null;
      const gruppe = z.gruppe ? produkteIn('sichtbarkeit').filter((x) => x.gruppe === z.gruppe) : null;
      const [h, n, p, pa] = a ? [produktPfad(a), F.kurznamen[a.id] ?? a.name.replace(/ S, M, L$/, ''), preisKurz(a), a] : gruppe ? [zielAdresse(z.ziel), z.name, preisKurz(gruppe[0]), gruppe[0]] : [zielAdresse(z.ziel), z.name, z.preis, null];
      return `<li><a href="${h}"><span class="wl-lage">${t(z.lage)}</span><span class="wl-ziel"><b>${e(n)}</b><span>${mkPreis(pa, p)}</span></span>${PFEIL}</a></li>`;
    };
    neu('index.html', {
      seo: 'start',
      bildTitel: F.kurz.bild_titel ?? F.kurz.pitch_h2,
      bildVorzeile: F.kurz.bild_vorzeile ?? 'Vertrieb · Sichtbarkeit · Innovation',
      haus: HAUS,
      klasse: 'start',
      main: `${HAUS.markup}

${(() => {
    const K = KURZ;
    const markeVon2 = (id) => FAM.marken.find((m) => m.id === id);
    /** Preiszeilen einer Kachel (fokus.json › kurz › bereiche › preise): je Eintrag [Name, Angebot] aus der Preisliste („Video ab 1.490 €“, „Social Media ab 990 € / Monat“) oder [Name, null, Text] für Festes wie „kostenlos“ oder „Preis im Erstgespräch“. */
    const raumPreise = (x) => x.preise.map(([name, id, fest]) => {
      if (fest) return `${name}: ${fest}`.replace(/: kostenlos$/, ' kostenlos');
      const a = angebot(id);
      if (!a) throw new Error(`fokus.json › kurz › bereiche › ${x.raum}: Angebot „${id}“ fehlt in der Preisliste`);
      return `${name} ${preisKurz(a)}`.replace(/ /g, '\u00a0');
    });
    // Hier, zwischen Team und Community, folgt später die Sektion „Referenzen“ (fokus.json › kurz.referenzen_platz); bis dahin nichts Sichtbares.
    const mikro = `<p class="mikro">${e(K.mikro)}</p>`;
    return `<section class="kurz" id="kurz" aria-labelledby="kurz-titel"><div class="w kurz-raster">
<div class="kurz-text erscheint"><h2 id="kurz-titel" class="glanz held-titel">${e(K.pitch_h2)}</h2><p class="held-zusatz">${e(K.zusatz)}</p><p class="lead">${t(K.pitch)}</p>
<div class="kurz-aktion"><div class="kurz-haupt">${erstKnopf('gross')}${mikro}</div>${textlink('/?fahrt=1#top', K.fahrt)}</div></div>
<div class="kurz-bild erscheint">${fotoEcht('beide_quer', 'quer')}</div>
</div></section>

<section class="abschnitt auswahl" id="bereiche" aria-labelledby="bereiche-titel"><div class="w">
${abKopf({ marke: K.auswahl.marke, h2: K.auswahl.h2, id: "bereiche-titel" })}
<ul class="wahl-raster erscheint">${K.auswahl.kacheln.map((x) => { const ziel = x.marke ? markeVon2(x.marke).url : x.ziel; return `<li><a class="wahl-kachel w-${x.raum}" href="${e(ziel)}"><span class="wahl-bild"><img src="/assets/bild/kacheln/${x.bild}.jpg" width="960" height="720" alt="${e(x.alt)}" loading="lazy" decoding="async"></span><span class="wahl-text"><span class="wahl-bereich">${e(x.bereich)}</span><h3>${e(x.wunsch)}</h3><span class="wahl-satz">${e(x.satz)}</span><span class="wahl-verweis">${e(x.verweis)} ${PFEIL}</span></span></a></li>`; }).join("")}</ul>
<div class="wahl-check erscheint"><p>${e(K.auswahl.check)}</p>${checkKnopf("start_auswahl", K.auswahl.check_knopf, "zweit")}</div>
</div></section>

<section class="abschnitt" id="warum" aria-labelledby="warum-titel"><div class="w">
${abKopf({ marke: K.warum.marke, h2: K.warum.h2, id: "warum-titel" })}
<div class="warum erscheint"><p class="warum-zitat">${t(K.problem.links)}</p><p class="warum-text">${t(K.warum.text)}</p></div>
</div></section>

<section class="abschnitt" id="fuer-wen" aria-labelledby="fuer-wen-titel"><div class="w">
${abKopf({ marke: K.fuer_wen.marke, h2: K.fuer_wen.h2, id: "fuer-wen-titel" })}
<ul class="fuer-wen erscheint">${K.fuer_wen.punkte.map((p) => `<li>${e(p)}</li>`).join("")}</ul>
<p class="fuer-wen-satz erscheint">${t(K.fuer_wen.satz)}</p>
</div></section>

<section class="abschnitt" id="team" aria-labelledby="team-titel"><div class="w">
${abKopf({ marke: K.praxis.marke, h2: K.praxis.h2, id: "team-titel" })}
<div class="praxis erscheint">
<div class="praxis-fotos"><div class="praxis-person">${fotoEcht("kevin", "hoch")}<p>${e(F.team[0].name)}</p></div><div class="praxis-person">${fotoEcht("malin", "hoch")}<p>${e(F.team[1].name)}</p></div></div>
<ul class="praxis-punkte">${K.praxis.punkte.map(([l, x]) => `<li>${l ? `<b>${e(l)}:</b> ` : ""}${t(x)}</li>`).join("")}</ul>
</div>
<div class="knoepfe erscheint">${textlink("/ueber-uns/", K.praxis.link)}</div>
</div></section>

${fragen(K.fragen, K.fragen_titel, { id: 'einwaende', marke: 'Fragen', hinweis: K.fragen_hinweis, mehr: true })}

<section class="schlussakt dunkel" id="finale" aria-labelledby="schluss-titel"><div class="w">
${ZEICHEN('zeichen schluss-bild erscheint')}<div class="schluss-kopf erscheint">${ZEICHEN('zeichen schluss-zeichen')}<h2 id="schluss-titel" class="glanz">${e(K.finale.h2)}</h2>
<div class="kurz-aktion"><div class="kurz-haupt">${erstKnopf('gross')}${mikro}</div></div></div>
</div></section>
<a class="knopf cta cta-unten" href="${erstLink()}" data-cta-unten>${e(F.erstgespraech.name)} ${PFEIL}</a>`;
  })()}`,
    });
  }

  /**
   * Innovation in drei Schritten (Kevin 18.11.): Check, Workshop, Projekt. Namen und Preise kommen aus der Preisliste, die Sätze aus
   * fokus.json › bereiche.innovation.schritt_texte. Als Zeilen mit Link (Bereichsseite, dort liegt der Anker des Workshops) oder als Weg ohne Links.
   */
  const schritteDaten = () => {
    const ws = angebot('scoping-workshop'), up = angebot('umsetzungsprojekte');
    const st = B.innovation.schritt_texte;
    return [
      { id: null, name: 'Innovations-Check', text: st.check, preis: 'kostenlos', a: null, link: `href="/innovations-check/"` },
      { id: 'scoping-workshop', name: ws.name, text: st.workshop, preis: preisKurz(ws), a: ws, link: anfrageAttr('angebot-scoping-workshop', `Anfrage: ${ws.name}`) },
      { id: null, name: 'Umsetzungsprojekt', text: st.projekt, preis: preisKurz(up), a: up, link: `href="${produktPfad(up)}"` },
    ];
  };
  const dreiSchritte = () => `<ol class="zeilen schritt-zeilen erscheint" aria-label="Drei Schritte: Check, Workshop, Projekt">${schritteDaten().map((x, i) => `<li${x.id ? ` id="${x.id}"` : ''}><a ${x.link}><span class="z-name"><span class="nr">${String(i + 1).padStart(2, '0')}</span>${e(x.name)}</span><span class="z-text">${t(x.text)}</span><span class="z-preis">${mkPreis(x.a, x.preis)}</span>${PFEIL}</a></li>`).join('')}</ol>`;
  const dreiSchritteWeg = () => weg(schritteDaten().map((x) => ({ titel: x.name, text: `${x.preis.replace(/^./, (c) => c.toUpperCase())}. ${x.text}` })), { etiketten: ['01', '02', '03'], label: 'Drei Schritte: Check, Workshop, Projekt' });

  /** Innovation (28.11.): KI-Agenten zuerst, dann eigenes CRM und Umsetzungsprojekte; Check und Scoping-Workshop bleiben als Einstieg darunter. KI-Agenten und CRM haben keinen Preis in der Preisliste. */
  const innovationListe = () => {
    const up = angebot('umsetzungsprojekte'), I = B.innovation;
    const zeile = (name, text, preis, link, id = '') => `<li${id ? ` id="${id}"` : ''}><a ${link}><span class="z-name">${e(name)}</span><span class="z-text">${t(text)}</span><span class="z-preis">${preis}</span>${PFEIL}</a></li>`;
    const [check, workshop] = schritteDaten();
    return `<div class="angebot-gruppe"><ul class="zeilen erscheint">${zeile(I.agenten.name, I.agenten.text, e(I.agenten.preis), 'href="/innovation/ki-agenten/"')}${zeile(I.crm.name, I.crm.text, e(I.crm.preis), 'href="/innovation/ki-agenten/#crm"')}${zeile('Umsetzungsprojekte', I.projekt_satz, mkPreis(up, preisKurz(up)), `href="${produktPfad(up)}"`)}</ul></div>
<div class="angebot-gruppe"><h3 class="gruppe-titel">Zum Einstieg</h3><ul class="zeilen erscheint">${zeile(check.name, check.text, mkPreis(null, check.preis), check.link)}${zeile(workshop.name, workshop.text, mkPreis(workshop.a, workshop.preis), workshop.link, workshop.id)}</ul></div>`;
  };

  // ── Bereichsseiten ──
  for (const k of BEREICHE) {
    const b = B[k];
    const gruppen = gruppenIn(k);
    const klein = kleinerCheck(k);
    const checkZeile = k === 'innovation' ? `<li><a href="/innovations-check/"><span class="z-name">Innovations-Check</span><span class="z-text">In rund 10 Minuten siehst du, wo dein Unternehmen steht.</span><span class="z-preis">kostenlos</span>${PFEIL}</a></li>`
      : klein ? `<li><a href="${checkThema(k, `${k}_angebote`)}"><span class="z-name">${e(klein.name)}</span><span class="z-text">${e(klein.text)}</span><span class="z-preis">kostenlos · ${klein.minuten} Min.</span>${PFEIL}</a></li>` : '';
    const angebotsZeile = (a) => `<li><a href="${produktPfad(a)}"><span class="z-name">${e(a.name)}${bald(a) ? ' <span class="marke-bald">Bald</span>' : ''}</span><span class="z-text">${t(F.kurztexte[a.id] ?? produktBlatt(a)?.versprechen ?? a.fuer_wen ?? (a.enthalten ?? [])[0] ?? '')}</span><span class="z-preis">${mkPreis(a, preisKurz(a))}</span>${PFEIL}</a></li>`;
    // MAKE Studios (28.11.): die Leistungen stehen in den drei Themen Social Media & Video, Websites, PR & Auftritte (fokus.json › bereiche › sichtbarkeit › themen).
    const themenHtml = k === 'sichtbarkeit' ? B.sichtbarkeit.themen.map((th, ti) => {
      const liste = th.ids.map(angebot).filter(Boolean);
      const gr = gruppen.filter((g) => g.liste.some((a) => th.ids.includes(a.id)));
      return `<div class="angebot-gruppe" id="${th.id}"><h3 class="gruppe-titel">${e(th.name)}</h3><p class="leise erscheint">${t(th.satz)}</p>
<ul class="zeilen erscheint">${ti === 0 ? checkZeile : ''}${liste.map(angebotsZeile).join('')}</ul>${liste.map(stufenDaten).join('')}${gr.map((g) => gruppenSeite(k, g)).filter(Boolean).map((gs) => `<p class="erscheint">${textlink(gs.href, `${gs.name} im Überblick`)}</p>`).join('')}</div>`;
    }).join('\n') : null;
    const angeboteHtml = themenHtml ?? gruppen.map((g, gi) => `<div class="angebot-gruppe" id="${anker(g.name || g.liste[0].name)}">${g.name ? `<h3 class="gruppe-titel">${e(g.name)}</h3>` : ''}
<ul class="zeilen erscheint">${gi === 0 ? checkZeile : ''}${g.liste.map(angebotsZeile).join('')}</ul>${g.liste.map(stufenDaten).join('')}${gruppenSeite(k, g) ? `<p class="erscheint">${textlink(gruppenSeite(k, g).href, `${gruppenSeite(k, g).name} im Überblick`)}</p>` : ''}</div>`).join('\n');
    // Innovation (18.11.): keine Liste, sondern der Weg in drei Schritten — Check, Workshop, Projekt.
    const angeboteTeil = k === 'innovation' ? innovationListe() : angeboteHtml;

    const vergleich = k === 'vertrieb' ? (() => {
      const hos = angebot('head-of-sales'), cso = angebot('cso');
      const zeilen = [...hos.enthalten.map((x) => [x, true, true]), ...cso.enthalten.filter((x) => !/^Alles aus/.test(x)).map((x) => [x, false, true])];
      const zelle = (ja, name) => (ja ? `<td class="ja" data-name="${name}"><span class="knoten" aria-hidden="true"></span><span class="sr">enthalten</span></td>` : `<td class="nein" data-name="${name}"><span class="strich" aria-hidden="true"></span><span class="sr">nicht enthalten</span></td>`);
      return `<section class="abschnitt" aria-labelledby="vergleich-titel"><div class="w">${abKopf({ marke: 'Vergleich', h2: 'Head of Sales oder CSO?', lead: inhalt.faq.find((f) => f.id === 'was-ist-der-unterschied-zwischen-head')?.a, id: 'vergleich-titel' })}
<div class="tabelle-huelle erscheint"><table class="vergleich haken-tabelle"><thead><tr><th scope="col">Leistung</th><th scope="col">Head of Sales<span class="zahl-klein">${e(preisKurz(hos))}</span></th><th scope="col">CSO<span class="zahl-klein">${e(preisKurz(cso))}</span></th></tr></thead>
<tbody>${zeilen.map(([x, a, c]) => `<tr><th scope="row">${t(x)}</th>${zelle(a, 'Head of Sales')}${zelle(c, 'CSO')}</tr>`).join('')}</tbody></table></div>
<div class="knoepfe">${textlink(produktPfad(hos), 'Head of Sales im Detail')}${textlink(produktPfad(cso), 'CSO im Detail')}</div></div></section>`;
    })() : (blaetter.vergleiche[k] ?? []).length ? `<section class="abschnitt" aria-labelledby="vergleich-titel"><div class="w">${abKopf({ marke: 'Vergleich', h2: 'Was in welchem Angebot steckt', id: 'vergleich-titel' })}
${blaetter.vergleiche[k].map(vergleichTabelle).join('\n')}${netto}</div></section>` : '';

    const eigenes = {
      sichtbarkeit: () => `${arbeitsprobe()}
<section class="abschnitt" aria-labelledby="zusatz-titel"><div class="w">${abKopf({ marke: 'Dazu', h2: 'Zusatzoptionen und Netzwerk', id: 'zusatz-titel' })}
<div class="zwei-teile"><div class="erscheint"><h3 class="gruppe-titel">Dazu buchbar</h3><dl class="daten">${inhalt.zusatzoptionen.map((z) => `<div><dt>${e(z.name)}<span class="leise">${e(z.name === 'Express' ? 'halbe Lieferzeit' : z.leistung)}</span></dt><dd>${e(z.preis)}</dd></div>`).join('')}${aufAnfrage('sichtbarkeit')}</dl></div>
<div class="erscheint"><h3 class="gruppe-titel">${e(b.auch.titel)}</h3><p>${t(b.auch.text)}</p><div class="knoepfe">${textlink('/events/', 'Zu den Events')}</div></div></div></div></section>`,
      vertrieb: () => `<section class="abschnitt" aria-labelledby="leiter-titel"><div class="w"><div class="kasten leiter-kasten erscheint"><div>${vorzeile('Für den Mittelstand')}<h2 id="leiter-titel">${e(b.leiter.titel)}</h2></div><div><p class="lead">${t(b.leiter.text)}</p><div class="knoepfe">${textlink(produktPfad(angebot('head-of-sales')), 'Head of Sales auf Zeit')}</div></div></div></div></section>

${rechner()}

<section class="abschnitt" aria-labelledby="ablauf-titel"><div class="w">${abKopf({ marke: 'Ablauf', h2: 'So kommen wir zusammen', lead: 'Vom ersten Gespräch bis zum Mandat, jeder Schritt mit klarem Ergebnis.', id: 'ablauf-titel' })}
${weg(b.ablauf, { klasse: 'vier', etiketten: ['01', '02', '03', '04'], label: 'Ablauf bis zum Mandat' })}</div></section>`,
      innovation: () => `<section class="abschnitt" aria-labelledby="felder-titel"><div class="w">${abKopf({ marke: 'Was dazugehört', h2: b.felder_titel ?? 'Innovation ist mehr als KI.', lead: b.felder_lead ?? b.mehr_als_ki, id: 'felder-titel' })}
${raster(b.felder, 4)}
<div class="zwei-teile ueber-zitat"><figure class="zitat erscheint"><blockquote><p>„${e(F.leitidee.zitat.text)}“</p></blockquote><figcaption><b>${e(F.leitidee.zitat.wer)}</b><cite><a href="${e(F.leitidee.zitat.link)}" rel="noopener" target="_blank">${e(F.leitidee.zitat.quelle)}</a></cite></figcaption></figure>
<div class="erscheint">${zahl(F.belege.systeme)}</div></div></div></section>

<section class="abschnitt" aria-labelledby="check-titel"><div class="w">${abKopf({ marke: 'Innovations-Check', h2: start['innovations-check'].titel, lead: F.check.text, id: 'check-titel' })}
<ol class="stufen breit erscheint" aria-label="Die fünf Stufen">${stufen.map((s) => `<li><span class="stufe-balken" aria-hidden="true"></span><b>${e(s.name.replace(/ \(.*\)$/, ''))}</b><span>${e(s.kurz)}</span></li>`).join('')}</ol>
<div class="zwei-teile check-unten"><div class="erscheint">${punkte(seite.check_punkte.punkte)}</div><div class="erscheint"><div class="knoepfe">${checkKnopf('innovation_check')}${textlink('/innovations-check/', 'So funktioniert der Check')}</div></div></div></div></section>

<section class="abschnitt" id="wissensbasis" aria-label="Eigene Wissensbasis mit KI"><div class="w">
<div class="kasten brain-kasten erscheint"><div>${vorzeile(b.brain.stand)}<h3>${e(b.brain.titel)}</h3></div><div><p>${t(b.brain.text)}</p><div class="knoepfe">${anfrageKnopf('angebot-wissensbasis', b.brain.betreff, 'Interesse anmelden', 'zweit')}</div></div></div>
</div></section>`,
    }[k]();

    const knoepfe = k === 'innovation'
      ? `${knopf('/innovation/ki-agenten/', 'Das Agenten-System ansehen')}${checkKnopf(`${k}_held`, 'Kostenlosen Check starten', 'zweit')}`
      : knopf('#angebote', 'Angebote ansehen', 'zweit');

    const liste = produkteIn(k);
    const fuerWen = F.fuer_wen.filter((w) => new RegExp(b.name).test(w.einstieg)).map((w) => w.titel).join(', ');
    const m = markeVon(k);
    const blickZeilen = [['Für wen', fuerWen], ['Einstieg', { vertrieb: `Erstgespräch, kostenlos, oder der Tagesworkshop ab ${erster(angebot('tagesworkshop'))}`, sichtbarkeit: 'Erstgespräch, kostenlos, oder direkt die Positionierung S', innovation: 'Erstgespräch, kostenlos, oder der Innovations-Check, kostenlos, rund 10 Minuten' }[k]], ['Preise', k === 'innovation' ? `KI-Agenten und CRM im Erstgespräch, Check kostenlos, Scoping-Workshop ab ${erster(angebot('scoping-workshop'))}, Umsetzungsprojekt ab ${erster(angebot('umsetzungsprojekte'))}, netto` : 'netto, ab-Preis bei jedem Angebot']].filter(([, v]) => v).map(([x, v]) => `<div><dt>${e(x)}</dt><dd>${t(v)}</dd></div>`).join('');
    neu(`${k}/index.html`, {
      seo: k,
      bildVorzeile: `${b.nr} · ${bn(k)}`,
      bildTitel: m ? m.blatt.titel : b.held.titel,
      aktiv: k,
      seitenTyp: 'CollectionPage',
      schema: [{ ...itemListe(`Angebote im Bereich ${bn(k)}`, [...(k === 'innovation' ? [['/innovation/ki-agenten/', 'KI-Agenten'], ['/innovations-check/', 'Innovations-Check']] : []), ...liste.map((a) => [produktPfad(a), a.name])]), '@id': `${absolut(`/${k}/`)}#angebote` },
        // Der Bereich als Leistung mit Angebotskatalog: jedes Angebot mit seinem Ab-Preis aus der Preisliste (angebotDaten).
        { '@type': 'Service', '@id': `${absolut(`/${k}/`)}#leistung`, name: k === 'innovation' ? 'KI-Agenten und Umsetzung' : bn(k), serviceType: b.name, description: klar(b.kurz), provider: { '@id': ORG }, areaServed: organisation.areaServed, url: absolut(`/${k}/`),
          hasOfferCatalog: { '@type': 'OfferCatalog', name: `Angebote im Bereich ${bn(k)}`, itemListElement: liste.filter((a) => !bald(a)).flatMap((a) => [].concat(angebotDaten(a)).map((o) => ({ ...o, itemOffered: { '@type': 'Service', name: a.name, url: absolut(produktPfad(a)) } }))) } }],
      // Bereiche mit eigener Marke (Sichtbarkeit, Vertrieb) sind beim Dach ein knappes Preis- und Leistungsblatt mit Verweis zur Marke;
      // Problem, Beispiele und Ablauf stehen dort. Innovation behält die volle Seite.
      main: m ? `<section class="held blatt-held" aria-labelledby="held-titel"><div class="w held-raster einspaltig">
<div class="erscheint">${brotkrumen([[null, bn(k)]])}${vorzeile(bn(k), b.nr)}${nutzenZeile(k)}<h1 id="held-titel" class="glanz">${e(m.blatt.titel)}</h1><p class="lead">${t(m.blatt.text)}</p><div class="knoepfe">${knopf('#angebote', 'Preise ansehen', 'zweit')}${textlink(m.url, m.id === 'studios' ? `Beispiele auf ${new URL(m.url).host} ansehen` : `So gehen wir vor, auf ${new URL(m.url).host}`)}</div></div>
</div></section>

<section class="blick-band" aria-label="Kurz gesagt"><div class="w">${kurzGesagt(b.kurz)}
<dl class="blick erscheint">${blickZeilen}</dl></div></section>

<section class="abschnitt" id="angebote" aria-labelledby="angebote-titel"><div class="w">${abKopf({ marke: 'Preise', h2: m.blatt.angebote_titel, lead: F.angebote_lead[k], id: 'angebote-titel' })}
${angeboteHtml}
${netto}</div></section>

${vergleich}
${k === 'sichtbarkeit' ? eigenes.replace(arbeitsprobe(), '') : eigenes.startsWith('<section class="abschnitt" aria-labelledby="leiter-titel">') ? eigenes.slice(eigenes.indexOf('\n\n') + 2) : eigenes}
${agentenVerweis(k)}
${wissenAbschnitt(artikelZu((a) => a.bereich === k), `Wissen zu ${bn(k)}`)}
${fragen(bereichFragen(k), bereichFragenTitel(k))}
${bereichSchluss(`${k}_ende`, k)}` : `<section class="held" aria-labelledby="held-titel"><div class="w held-raster">
<div class="erscheint">${brotkrumen([[null, bn(k)]])}${vorzeile(bn(k), b.nr)}${nutzenZeile(k)}<h1 id="held-titel" class="glanz">${e(b.held.titel)}</h1><p class="lead">${t(b.held.text)}</p><div class="knoepfe">${knoepfe}</div>${k === 'innovation' ? `<p class="mikro">${t('KI-Agenten und CRM: Preis im Erstgespräch. Check kostenlos, Scoping-Workshop {preis:scoping-workshop}, Umsetzungsprojekt {preis:umsetzungsprojekte}, netto.')}</p>` : ''}</div>
<aside class="weg-karte erscheint" aria-label="Der Weg"><p class="etikett">Der Weg mit uns</p>${weg(b.weg, { klasse: 'senkrecht' })}</aside>
</div></section>
${videoAbschnitt(VIDEOS[k])}

<section class="blick-band" aria-label="Kurz gesagt"><div class="w"><div class="kurz-buehne"><div class="kurz-text">${kurzGesagt(b.kurz)}
<dl class="blick erscheint">${blickZeilen}</dl></div>
${bereichGrafik(k)}</div></div></section>
${b.beleg ? belegBand([F.belege[b.beleg]], { h2: F.bekannt.belege_titel ?? 'Was Studien zeigen', id: 'beleg-titel' }) : ''}

<section class="abschnitt" id="angebote" aria-labelledby="angebote-titel"><div class="w">${abKopf({ marke: 'Angebote', h2: k === 'innovation' ? b.schritte_titel : `${b.name}: was wir für dich tun`, lead: F.angebote_lead[k], id: 'angebote-titel' })}
${angeboteTeil}
${netto}</div></section>

${vergleich}
${eigenes}
${wissenAbschnitt(artikelZu((a) => a.bereich === k), `Wissen zu ${bn(k)}`)}
${fragen(bereichFragen(k), bereichFragenTitel(k))}
${bereichSchluss(`${k}_ende`, k)}`,
    });
  }

  // ── Paket-Gruppen (30.10.): Homepages und Videos je eine Seite, die die Pakete vorstellt — das Menü zeigt nur die Gruppe. ──
  for (const k of BEREICHE) {
    for (const g of gruppenIn(k)) {
      const gs = gruppenSeite(k, g);
      if (!gs) continue;
      const familie = blaetter.produkte[g.liste[0].id]?.familie;
      const fam = familie ? blaetter.familien[familie] : null;
      const vergleiche = (blaetter.vergleiche[k] ?? []).filter((v) => v.angebote.every((id) => g.liste.some((a) => a.id === id)));
      const klein = kleinerCheck(k);
      const gruppenBild = BILD_JE_GRUPPE[`${k}/${gs.pfad}`];
      neu(`${k}/${gs.pfad}/index.html`, {
        titel: gs.seo_titel,
        beschreibung: gs.seo_beschreibung,
        bildVorzeile: bn(k),
        bildTitel: `${gs.titel} ${gs.ruhig}`,
        aktiv: k,
        main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster${gruppenBild || VIDEOS[`${k}/${gs.pfad}`] ? '' : ' einspaltig'}">
<div class="erscheint">${brotkrumen([[`/${k}/`, bn(k)], [null, gs.name]])}${vorzeile(bn(k))}<h1 id="held-titel" class="glanz">${titel(gs.titel, gs.ruhig)}</h1><p class="lead">${t(gs.lead)}</p>
<div class="knoepfe">${klein ? textlink(checkThema(k, `${gs.pfad}_held`), `${klein.name}, ${klein.minuten} Minuten`) : ''}</div></div>
${gruppenBild || VIDEOS[`${k}/${gs.pfad}`] ? buehne(gruppenBild, VIDEOS[`${k}/${gs.pfad}`]) : ''}
</div></section>

<section class="abschnitt" aria-labelledby="pakete-titel"><div class="w">${abKopf({ marke: 'Pakete', h2: `${['', 'Ein Paket', 'Zwei Pakete', 'Drei Pakete', 'Vier Pakete'][g.liste.length] ?? `${g.liste.length} Pakete`} für mehr Anfragen.`, lead: 'Wie sich die Pakete unterscheiden, zeigt der Vergleich weiter unten.', id: 'pakete-titel' })}
${angebotZeilen(g.liste)}${netto}</div></section>
${vergleiche.length ? `<section class="abschnitt" aria-labelledby="vergleich-titel"><div class="w">${abKopf({ marke: 'Vergleich', h2: 'Was in welchem Paket steckt', id: 'vergleich-titel' })}
${vergleiche.map(vergleichTabelle).join('\n')}${netto}</div></section>` : ''}
${fam?.immer?.length ? `<section class="abschnitt" aria-labelledby="immer-titel"><div class="w">${abKopf({ marke: 'Immer dabei', h2: 'In jedem Paket enthalten', id: 'immer-titel' })}<div class="erscheint">${punkte(fam.immer)}</div></div></section>` : ''}
${fam?.fragen?.length ? fragen(fam.fragen.filter((x) => !x.nur).map((x) => ({ f: x.frage, a: x.antwort })), `Fragen zu ${gs.name}`) : ''}
${bereichSchluss(`${gs.pfad}_ende`, k)}`,
      });
    }
  }

  // ── Produktseiten ──
  for (const a of inhalt.angebote) {
    if (a.anker) continue; // steht als Abschnitt auf einer anderen Seite (Scoping-Workshop, Abendpartner)
    const k = a.bereich.toLowerCase();
    const b = B[k];
    const bnA = bn(k); // Name des Bereichs auf dieser Seite (PR gehört seit 28.11. zu MAKE Studios, Thema „PR & Auftritte“)
    const pb = produktBlatt(a);
    const istBald = bald(a);
    const terminKnopf = istBald ? anfrageKnopf(`angebot-${a.id}`, `Anfrage: ${a.name}`, 'Anfrage starten') : erstKnopf();
    const mandat = monatlich(a) && k === 'vertrieb';
    const zweitKnopf = k === 'innovation' ? checkKnopf(`produkt_${a.id}`, 'Innovations-Check starten', 'zweit') : knopf('#fragen', 'Häufige Fragen', 'zweit');
    const homepage = a.gruppe === 'Homepage-Pakete';
    const groesstes = homepage && produkteIn(k).filter((x) => x.gruppe === a.gruppe).at(-1)?.id === a.id;
    const zusatz = homepage ? inhalt.zusatzoptionen.filter((z) => /Homepage/.test(z.fuer) && !(groesstes && z.name === 'Upgrade')) : [];
    const zusatzPreis = (z) => { for (const m of String(z.preis).matchAll(/([+\d.,]+ €) bei ([^,]+)/g)) if (m[2].split(/ und /).some((n) => a.name.endsWith(n.trim()))) return m[1]; return z.preis; };
    const geschwister = a.gruppe ? produkteIn(k).filter((x) => x.gruppe === a.gruppe && x.id !== a.id) : [];
    const weitere = geschwister.length ? geschwister : produkteIn(k).filter((x) => x.id !== a.id && !x.anker);
    const nichtEnthalten = pb?.nicht_enthalten ?? a.nicht_enthalten;
    const fragenListe = [...(F.fragen_bereiche?.[a.id]?.neu ?? []), ...zuschneiden(pb ? [...pb.fragen.filter((f) => !/Kundenstimmen-Videos/.test(f.frage)).map((f) => ({ f: f.frage, a: f.antwort })), ...faqVon(['sind-die-preise-netto'])] : faqVon(seite.produkt_faq[a.id] ?? []), k)];
    const kurzAngebot = F.kurz_angebote?.[a.id] ? `<section class="blick-band" aria-label="Kurz gesagt"><div class="w">${kurzGesagt(F.kurz_angebote[a.id])}</div></section>` : '';
    const regeln = [...(a.regeln ?? []), inhalt.konditionen[0]];
    const abs = absicherungVon(a);
    const datenTabelle = (zeilen) => `<dl class="daten">${zeilen.map(([x, v]) => `<div><dt>${e(x)}</dt><dd>${t(v)}</dd></div>`).join('')}</dl>`;

    const blattHtml = pb ? `<section class="abschnitt" aria-labelledby="lage-titel"><div class="w">${abKopf({ marke: 'Ausgangslage', h2: 'Woran es heute hakt', lead: pb.problem, id: 'lage-titel' })}
<div class="zwei-teile"><div class="erscheint"><h3 class="gruppe-titel">Für wen</h3>${punkte(pb.fuer)}</div><div class="erscheint"><h3 class="gruppe-titel">Nicht für</h3><p>${t(pb.nicht_fuer)}</p></div></div></div></section>

<section class="abschnitt" aria-labelledby="ablauf-titel"><div class="w">${abKopf({ marke: 'Ablauf', h2: 'So läuft es', id: 'ablauf-titel' })}
<div class="zwei-teile"><div class="erscheint">${zeitplan(pb.ablauf)}</div>
${pb.ergebnis ? `<div class="kasten ergebnis-kasten erscheint"><p class="vorzeile">Ergebnis</p><h3>Woran du den Erfolg siehst</h3>${punkte(pb.ergebnis)}${pb.ergebnis_hinweis ? `<p class="leise klein-text">${t(pb.ergebnis_hinweis)}</p>` : ''}</div>` : ''}</div></div></section>

<section class="abschnitt" aria-labelledby="leistung-titel"><div class="w">
${pb.bausteine ? `${abKopf({ marke: 'Leistung', h2: 'Was du bekommst', lead: pb.loesung, id: 'leistung-titel' })}<div class="bausteine erscheint">${pb.bausteine.map((x) => `<div class="baustein"><h3>${e(x.name)}</h3>${x.hinweis ? `<span class="etikett">${e(x.hinweis)}</span>` : ''}<p>${t(x.text)}</p></div>`).join('')}</div>${pb.bausteine_satz ? `<p class="satz-unter">${t(pb.bausteine_satz)}</p>` : ''}${a.id === 'cso' ? `<p class="satz-unter">${textlink(produktPfad(angebot('head-of-sales')), 'Was im Head of Sales steckt')}</p>` : ''}`
    : `${abKopf({ marke: 'Leistung', h2: 'Was du bekommst', id: 'leistung-titel' })}<div class="zwei-teile"><div class="erscheint"><h3 class="gruppe-titel">Das Paket</h3>${datenTabelle(pb.eckdaten)}</div><div class="erscheint"><h3 class="gruppe-titel">Immer enthalten</h3>${punkte(pb.immer)}</div></div>`}
</div></section>
${pb.katalog ? `<section class="abschnitt" aria-labelledby="katalog-titel"><div class="w">${abKopf({ marke: 'Videokatalog', h2: 'Du wählst aus festen Formaten', lead: String(pb.katalog_hinweis ?? '').replace(/„Später“[^.]*\.\s*/g, '').trim() || null, id: 'katalog-titel' })}<div class="katalog n${pb.katalog.length} erscheint">${pb.katalog.map((g) => { const formate = g.formate.filter((f) => !/\(später\)$/.test(f)); return `<div><h3 class="gruppe-titel">${e(g.titel.replace(/^\d+/, String(formate.length)))}</h3><ul class="formate">${formate.map((f) => `<li>${e(f)}</li>`).join('')}</ul></div>`; }).join('')}</div></div></section>` : ''}

<section class="abschnitt" aria-labelledby="konditionen-titel"><div class="w">${abKopf({ marke: 'Konditionen', h2: 'Preis und Konditionen', id: 'konditionen-titel' })}
<div class="zwei-teile"><div class="erscheint">${datenTabelle([...pb.konditionen, ...(abs?.kondition && !pb.konditionen.some(([x]) => x === 'Dein Risiko') ? [['Ausstieg', abs.kondition]] : [])])}${netto}</div>
<div class="erscheint"><h3 class="gruppe-titel">Was wir von dir brauchen</h3>${punkte(pb.mitwirkung)}${nichtEnthalten ? `<h3 class="gruppe-titel">Nicht enthalten</h3>${punkte(nichtEnthalten, 'punkte nicht')}` : ''}${pb.abgrenzung ? `<h3 class="gruppe-titel">Abgrenzung</h3><p class="leise">${t(pb.abgrenzung)}</p>` : ''}</div></div></div></section>`
      : `<section class="abschnitt" aria-labelledby="inhalt-titel"><div class="w">${abKopf({ marke: 'Leistung', h2: 'Was drin ist', lead: a.stufen ? null : a.fuer_wen, id: 'inhalt-titel' })}
${a.stufen ? `<div class="raster n3 erscheint">${a.stufen.map((s) => `<div class="spalte">${s.workshop ? `<span class="etikett">Workshop: ${e(s.workshop)}</span>` : ''}<h3>${e(stufenName(a))} ${e(s.name)}</h3><p class="stufe-preis">${e(stufenPreis(a, s))}</p>${s.ergebnis ? `<p>${t(s.ergebnis)}</p>` : ''}${s.punkte ? punkte(s.punkte) : ''}</div>`).join('')}</div>${netto}` : ''}
<div class="zwei-teile">${a.enthalten ? `<div class="erscheint"><h3 class="gruppe-titel">Enthalten</h3>${punkte(a.enthalten)}</div>` : nichtEnthalten ? `<div class="erscheint"><h3 class="gruppe-titel">Nicht enthalten</h3>${punkte(nichtEnthalten, 'punkte nicht')}</div>` : ''}
<div class="erscheint">${a.enthalten && nichtEnthalten ? `<h3 class="gruppe-titel">Nicht enthalten</h3>${punkte(nichtEnthalten, 'punkte nicht')}` : ''}<h3 class="gruppe-titel">Gut zu wissen</h3>${punkte(regeln)}</div></div>
</div></section>`;

    const zuArtikeln = artikelZu((x) => x.angebote.includes(a.id));
    // Ergebnis in einem Satz: bei Paketen (Websites, Videos) das Versprechen des Pakets, sonst das erste Ergebnis des Produktblatts.
    const ergebnisSatz = pb?.familie ? pb.versprechen : pb?.ergebnis?.[0] ?? (a.stufen?.[0]?.ergebnis ? 'Deine Positionierung in Sätzen, die dein Team und deine Website sofort verwenden können.' : (a.enthalten ?? [])[0]);
    const leadText = F.kurztexte[a.id] ?? pb?.versprechen ?? a.fuer_wen ?? b.satz;
    // Gesamtcheck 31.10.: die Zeile „Ergebnis“ nur, wenn sie etwas Neues sagt — nicht den Lead wörtlich, nicht einen Punkt, der unten ohnehin steht.
    const ergebnisZeile = ergebnisSatz && klar(ergebnisSatz) !== klar(leadText) && !(pb?.ergebnis ?? []).includes(ergebnisSatz) && !(!pb && (a.enthalten ?? []).includes(ergebnisSatz)) ? ergebnisSatz : null;
    neu(`${k}/${a.id}/index.html`, {
      seo: a.id,
      bildVorzeile: `${bnA}${a.gruppe && a.gruppe !== a.name ? ` · ${a.gruppe}` : ''}`,
      bildTitel: a.name,
      aktiv: k,
      seitenTyp: 'ItemPage',
      schema: [{
        '@type': 'Service', '@id': `${absolut(produktPfad(a))}#leistung`, name: a.name, serviceType: b.name, category: b.name,
        description: klar(F.kurztexte[a.id] ?? pb?.versprechen ?? a.fuer_wen ?? ''), provider: { '@id': ORG }, areaServed: organisation.areaServed,
        audience: { '@type': 'BusinessAudience', audienceType: klar((pb?.fuer ?? [a.fuer_wen]).filter(Boolean).join('; ')) || klar(F.fakten.find(([x]) => x === 'Für wen')?.[1]) },
        url: absolut(produktPfad(a)), ...(istBald ? {} : { offers: angebotDaten(a) }),
        ...(zuArtikeln.length ? { subjectOf: zuArtikeln.map((x) => ({ '@type': 'Article', name: x.titel, url: absolut(artikelPfad(x)) })) } : {}),
      }],
      main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster">
<div class="erscheint">${brotkrumen([[`/${k}/`, bnA], [null, a.name]])}${vorzeile(`${bnA}${a.gruppe ? ` · ${a.gruppe}` : ''}${istBald ? ' · Bald' : ''}`)}${a.id === 'pr-kommunikation' ? nutzenZeile('pr-kommunikation') : ''}<h1 id="held-titel" class="glanz">${e(F.titel_h1?.[a.id] ?? a.name)}</h1><p class="lead">${t(leadText)}</p></div>
<aside class="preis-kasten erscheint" aria-label="Preis"><p class="etikett">Preis</p><p class="betrag glanz">${mkPreis(a, preisVoll(a))}</p><p class="zusatz">${istBald ? 'Hast du ein Vorhaben? Melde dich, wir sprechen darüber' : `${e(a.preis_zusatz ?? '')}${a.preis_zusatz ? ' · ' : ''}netto zuzüglich Umsatzsteuer`}</p>${F.umfang[a.id] ? `<p class="umfang">${e(F.umfang[a.id])}</p>` : ''}<div class="knoepfe senkrecht">${istBald ? terminKnopf : erstKnopf()}${istBald || k !== 'innovation' ? '' : zweitKnopf}</div>${istBald ? '' : `<p class="mikro">${e(F.kurz.mikro)}</p>`}${istBald || k === 'innovation' ? '' : `<p class="preis-sprechen">${textlink('#fragen', 'Häufige Fragen')}</p>`}</aside>
</div></section>
${kurzAngebot}
${blick([['Für wen', pb?.fuer ? null : a.fuer_wen], ['Ergebnis', ergebnisZeile], ['Umfang', F.umfang[a.id]], ...(F.blick?.[a.id] ?? []), ...(istBald ? [['Start', 'in Kürze, Anfrage schon jetzt möglich']] : [])])}
${mandat ? risiko() : abs ? risiko(abs.punkte, F.risiko.titel_absicherung) : ''}
${blattHtml}
${a.id === 'umsetzungsprojekte' ? `<section class="abschnitt" aria-labelledby="schritte-titel"><div class="w">${abKopf({ marke: 'Ablauf', h2: B.innovation.schritte_titel, lead: B.innovation.schritte_lead, id: 'schritte-titel' })}
${dreiSchritteWeg()}<div class="knoepfe erscheint">${anfrageKnopf('angebot-scoping-workshop', `Anfrage: ${angebot('scoping-workshop').name}`, 'Scoping-Workshop anfragen', 'zweit')}${textlink('/innovations-check/', 'So funktioniert der Check')}${textlink('/innovation/ki-agenten/', 'KI-Agenten für Unternehmen')}</div>${netto}</div></section>` : ''}
${a.id === 'positionierung' ? musterPositionierung() : ''}
${a.gruppe === 'Homepage-Pakete' ? arbeitsprobe() : ''}
${zusatz.length ? `<section class="abschnitt" aria-labelledby="zusatz-titel"><div class="w">${abKopf({ marke: 'Zusatzoptionen', h2: 'Dazu buchbar', id: 'zusatz-titel' })}<dl class="daten erscheint">${zusatz.map((z) => `<div><dt>${e(z.name)}<span class="leise">${e(z.name === 'Express' && a.id !== 'homepage-landing' ? 'halbe Lieferzeit' : z.leistung)}</span></dt><dd>${e(zusatzPreis(z))}</dd></div>`).join('')}</dl></div></section>` : ''}
${k === 'vertrieb' ? markenHinweis(k) : ''}
${fragen(fragenListe, F.fragen_bereiche?.[a.id]?.titel)}
${weitere.length ? `<section class="abschnitt" aria-labelledby="weitere-titel"><div class="w">${abKopf({ marke: geschwister.length ? a.gruppe : b.name, h2: geschwister.length ? `Die anderen ${a.gruppe}` : `Weitere Angebote im Bereich ${b.name}`, id: 'weitere-titel' })}
${angebotZeilen(weitere)}</div></section>` : ''}
${wissenAbschnitt(zuArtikeln)}
${schlussakt({ quelle: `produkt_${a.id}_ende`, bereich: k, ablauf: false, lead: istBald ? `Hast du ein Vorhaben? Melde dich trotzdem, wir sprechen darüber. ${passenderCheck(k).satz}` : `Sprich mit uns über deinen Start: Im kostenlosen Erstgespräch, 30 Minuten per Video, klären wir, ob dieses Angebot passt. ${passenderCheck(k).satz}`, knoepfe: `${terminKnopf}${passenderKnopf(k, `produkt_${a.id}_ende`)}` })}`,
    });
  }

  // ── KI-Agenten (Umbau 28.11.): Hauptseite des Themas und drei Themenseiten. Wortlaut und Ablauf in fokus.json › ki_agenten. Kein Preis (steht nicht in der Preisliste): „im Erstgespräch“. ──
  {
    const KI = KA;
    const pfad = '/innovation/ki-agenten/';
    const nummern = KI.schritte.map((_, i) => String(i + 1).padStart(2, '0'));
    const weitere = angebot('umsetzungsprojekte');
    const wege = KI.wege.karten.map((x) => `<div class="spalte"><h3>${e(x.titel)}</h3><p>${t(x.satz)}</p>${punkte(x.punkte)}<p class="spalte-beleg">${t(x.passt)}</p></div>`).join('');
    // Beispiele: dieselben Agenten wie im System, hier mit dem, was sie von dir wissen müssen
    const beispielId = (name) => (/inhalte/i.test(name) ? 'inhalte' : /research/i.test(name) ? 'research' : 'followup');
    const beispiele = KI.beispiele.karten.map((x) => `<div class="spalte beispiel"><canvas class="nexo-bild nexo-klein" data-nexo data-ton="${KI.agenten[beispielId(x.name)].ton}" data-zeichen="${KI.agenten[beispielId(x.name)].zeichen}" data-schatten="aus" width="144" height="144" aria-hidden="true"></canvas><span class="etikett"><span class="marke-beispiel">${e(KI.beispiele.kennzeichen)}</span></span><h3>${e(x.name)}</h3><dl class="beispiel-daten"><div><dt>${e(KI.beispiele.etiketten[1])}</dt><dd>${t(x.weiss)}</dd></div></dl></div>`).join('');
    const c = passenderCheck('innovation', 'ki_agenten_ende');
    /** Einstieg über den Innovations-Check, auf allen vier Seiten gleich. */
    const einstieg = (quelle) => `<section class="abschnitt" id="einstieg" aria-labelledby="einstieg-titel"><div class="w"><div class="kasten erscheint"><div>${vorzeile(KI.einstieg.marke)}<h2 id="einstieg-titel">${e(KI.einstieg.h2)}</h2></div><div><p class="lead">${t(KI.einstieg.text)}</p><div class="knoepfe">${checkKnopf(quelle, KI.einstieg.knopf)}${textlink(erstLink(), 'Oder gleich ein Erstgespräch')}</div></div></div></div></section>`;
    /** Arbeitsbühne im ersten Bildschirm (Umbau 28.11.): drei Beispiele als lesbare Listen (das erste sichtbar, die anderen `hidden`);
     *  js/agenten.js lässt eine Aufgabe von Station zu Station wandern. Ohne Skript und bei „weniger Bewegung“ steht das gewählte Beispiel als fertige Reihe da. */
    const buehne = () => {
      const BU = KI.buehne;
      const person = '<svg viewBox="0 0 48 48" width="40" height="40" focusable="false" aria-hidden="true"><circle cx="24" cy="17" r="7.5"/><path d="M9 40c1.6-8.2 7.4-12.5 15-12.5S37.4 31.8 39 40"/></svg>';
      const haken = '<svg viewBox="0 0 24 24" width="20" height="20" focusable="false" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
      const reihe = (b, i) => {
        const n = b.stationen.length + 1;
        const agenten = b.stationen.map((s) => { const a = KI.agenten[s.agent]; return `<li class="bu-station ${AG_KLASSE[agentGruppe(s.agent).id]}" data-station><span class="bu-platz" aria-hidden="true"></span><canvas class="nexo-bild nexo-held bu-fig" data-nexo data-ton="${a.ton}" data-zeichen="${a.zeichen}" data-schatten="aus" width="144" height="144" aria-hidden="true"></canvas><b class="bu-name">${e(a.name)}</b><span class="bu-status">${e(s.satz)}</span></li>`; }).join('');
        const du = `<li class="bu-station bu-du" data-station data-du><span class="bu-platz" aria-hidden="true"></span><span class="bu-person">${person}</span><b class="bu-name">${e(BU.du)}</b><span class="bu-status">${e(b.du)}</span><button type="button" class="bu-geben" data-geben disabled>${e(BU.geben)}</button></li>`;
        const ende = `<li class="bu-ergebnis" data-station data-ende><span class="bu-platz" aria-hidden="true"></span><span class="bu-haken">${haken}</span><span class="bu-status">${e(b.ergebnis)}</span></li>`;
        return `<ol class="bu-reihe bu-n${n}" data-reihe="${i}" aria-label="${e(b.titel)}"${i ? ' hidden' : ''}>${agenten}${du}${ende}</ol>`;
      };
      return `<aside class="buehne erscheint" data-buehne aria-label="${e(BU.label)}">
<div class="bu-wahl" role="group" aria-label="${e(BU.wahl_label)}">${BU.beispiele.map((b, i) => `<button type="button" class="bu-knopf" data-bsp="${i}" aria-pressed="${i ? 'false' : 'true'}">${e(b.titel)}</button>`).join('')}</div>
<div class="bu-flaeche" data-flaeche>${BU.beispiele.map(reihe).join('')}<span class="bu-karte" data-karte aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" focusable="false"><path d="M7 3.5h7l4 4V20a.5.5 0 01-.5.5h-10.5A.5.5 0 016.5 20V4a.5.5 0 01.5-.5zM14 3.5V8h4M9.5 12.5h5M9.5 16h5"/></svg>${e(BU.aufgabe)}</span></div>
<p class="bu-fuss">${e(BU.fussnote)}</p></aside>`;
    };
    const zielgruppe = KI.zielgruppe;
    const themenSchema = itemListe('KI-Agenten nach Thema', Object.values(KI.themen).map((T) => [T.pfad, T.h1.replace(/\.$/, '')]));
    neu('innovation/ki-agenten/index.html', {
      seo: 'ki-agenten',
      bildVorzeile: `${bn('innovation')} · KI-Agenten`,
      bildTitel: 'KI-Agenten für Unternehmen und Teams.',
      aktiv: 'innovation',
      seitenTyp: 'ItemPage',
      schema: [{
        '@type': 'Service', '@id': `${absolut(pfad)}#leistung`, name: 'KI-Agenten für Unternehmen', serviceType: 'KI-Agenten', category: B.innovation.name,
        description: klar(KI.lead), provider: { '@id': ORG }, areaServed: organisation.areaServed, url: absolut(pfad),
        audience: { '@type': 'BusinessAudience', audienceType: zielgruppe },
      }, { ...themenSchema, '@id': `${absolut(pfad)}#themen` }],
      main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster mitte agenten">
<div>${brotkrumen([['/innovation/', bn('innovation')], [null, 'KI-Agenten']])}${vorzeile(KI.vorzeile)}<h1 id="held-titel" class="glanz">${titel(KI.h1, KI.h1_ruhig)}</h1><p class="lead">${t(KI.lead)}</p>
<div class="knoepfe">${erstKnopf()}${checkKnopf('ki_agenten_held', 'Kostenlosen Check starten', 'zweit')}</div><p class="mikro">${e(F.kurz.mikro)}</p></div>
${buehne()}
</div></section>

<section class="blick-band kompakt" aria-label="Kurz gesagt"><div class="w">${kurzGesagt(KI.kurz)}</div></section>

<section class="abschnitt" id="nutzen" aria-labelledby="nutzen-titel"><div class="w">${abKopf({ marke: KI.nutzen.marke, h2: KI.nutzen.h2, id: 'nutzen-titel' })}
<ul class="nutzen-liste">${KI.nutzen.punkte.map((x) => `<li class="nutzen-punkt ${AG_KLASSE[agentGruppe(x.agent).id]} erscheint">${nexoBild(KI.agenten[x.agent])}<p>${t(x.satz)}</p></li>`).join('')}</ul>
<p class="nutzen-schluss erscheint">${t(KI.nutzen.schluss)}</p></div></section>

<section class="abschnitt" id="system" aria-labelledby="system-titel"><div class="w">${abKopf({ marke: KI.system.marke, h2: KI.system.h2, lead: KI.system.lead, id: 'system-titel' })}
${agentenSystem()}
<div class="ag-herkunft erscheint"><p class="etikett">${e(KI.herkunft.marke)}</p><p class="ag-herkunft-satz">${t(KI.herkunft.satz)}</p></div></div></section>

<section class="abschnitt" id="ablauf" aria-labelledby="ablauf-titel"><div class="w">${abKopf({ marke: KI.ablauf.marke, h2: KI.ablauf.h2, lead: KI.ablauf.lead, id: 'ablauf-titel' })}
<ol class="sg-liste" aria-label="Der Ablauf in acht Schritten">${KI.schritte.map((x, i) => `<li class="sg-schritt erscheint"><span class="sg-nr" aria-hidden="true">${nummern[i]}</span><div><h3>${t(x.titel)}</h3><p>${t(x.text)}</p></div></li>`).join('')}</ol></div></section>

<section class="abschnitt" id="kontrolle" aria-labelledby="kontrolle-titel"><div class="w">
<div class="kontrolle erscheint"><div>${vorzeile(KI.kontrolle.marke)}<h2 id="kontrolle-titel">${e(KI.kontrolle.h2)}</h2></div><ul class="kontrolle-punkte">${KI.kontrolle.punkte.map((x) => `<li><span class="kontrolle-haken" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" focusable="false"><path d="M5 12.5l4.2 4.2L19 7"/></svg></span><span>${t(x)}</span></li>`).join('')}</ul></div></div></section>

<section class="abschnitt" id="wege" aria-labelledby="wege-titel"><div class="w">${abKopf({ marke: KI.wege.marke, h2: KI.wege.h2, lead: KI.wege.lead, id: 'wege-titel' })}
<div class="raster n2 erscheint">${wege}</div></div></section>

<section class="abschnitt" id="fuer-wen" aria-labelledby="fuer-wen-titel"><div class="w">${abKopf({ marke: KI.fuer_wen.marke, h2: KI.fuer_wen.h2, lead: KI.fuer_wen.lead, id: 'fuer-wen-titel' })}
<div class="raster erscheint">${KI.fuer_wen.karten.map((x, i) => `<div class="spalte"><span class="nr">${String(i + 1).padStart(2, '0')}</span><h3>${e(x.titel)}</h3><p>${t(x.satz)}</p></div>`).join('')}</div>
${KI.fuer_wen.stufen ? `<div class="raster n2 erscheint">${KI.fuer_wen.stufen.map((x) => `<div class="spalte"><span class="nr">${e(x.marke)}</span><h3>${e(x.h3)}</h3>${punkte(x.punkte)}<p>${t(x.satz)}</p><p>${textlink(zielAdresse(x.ziel), x.link)}</p></div>`).join('')}</div>` : ''}</div></section>

<section class="abschnitt" id="themen" aria-labelledby="themen-titel"><div class="w">${abKopf({ marke: KI.themen_verweis.marke, h2: KI.themen_verweis.h2, lead: KI.themen_verweis.lead, id: 'themen-titel' })}
${agentenThemenListe()}</div></section>

<section class="abschnitt" id="beispiele" aria-labelledby="beispiele-titel"><div class="w">${abKopf({ marke: KI.beispiele.marke, h2: KI.beispiele.h2, lead: KI.beispiele.lead, id: 'beispiele-titel' })}
<div class="raster n3 erscheint">${beispiele}</div></div></section>

<section class="abschnitt" id="crm" aria-labelledby="crm-titel"><div class="w">
<div class="kasten erscheint"><div>${vorzeile(KI.crm.marke)}<h2 id="crm-titel">${e(KI.crm.h2)}</h2></div><div><p class="lead">${t(KI.crm.text)}</p>${punkte(KI.crm.punkte)}<p class="leise">${t(KI.crm.schluss)}</p><div class="knoepfe">${textlink(erstLink(), 'Im Erstgespräch besprechen')}</div></div></div>
</div></section>

<section class="abschnitt" id="projekte" aria-labelledby="projekte-titel"><div class="w">${abKopf({ marke: KI.projekte.marke, h2: KI.projekte.h2, lead: KI.projekte.text, id: 'projekte-titel' })}
<div class="knoepfe erscheint">${textlink(produktPfad(weitere), KI.projekte.link)}${textlink('/innovation/', 'Alles zu MAKE Innovation')}</div></div></section>
${einstieg('ki_agenten_einstieg')}
${wissenAbschnitt(artikelZu((x) => x.bereich === 'innovation'), 'Wissen zu KI im Unternehmen')}
${fragen(KI.fragen, KI.fragen_titel)}
${erstSchluss('Sprechen wir darüber.', KI.ende.lead, textlink(c.href, c.knopf))}`,
    });

    // Drei Themenseiten: Marketing, Vertrieb, Research und Wettbewerb. Alle gleich aufgebaut, alle mit Definition gleich oben und Fragen als Überschriften.
    for (const [id, T] of Object.entries(KI.themen)) {
      const m = T.marke ? markeVon(T.marke) : null;
      const cT = passenderCheck('innovation', `ki_agenten_${id}_ende`);
      const nummernT = T.agenten.map((_, i) => String(i + 1).padStart(2, '0'));
      const krumeName = T.h1.replace(/\.$/, '');
      neu(`innovation/ki-agenten/${id}/index.html`, {
        seo: T.seo_key,
        bildVorzeile: `${bn('innovation')} · KI-Agenten`,
        bildTitel: T.bild,
        aktiv: 'innovation',
        seitenTyp: 'ItemPage',
        schema: [{
          '@type': 'Service', '@id': `${absolut(T.pfad)}#leistung`, name: krumeName, serviceType: 'KI-Agenten', category: B.innovation.name,
          description: klar(T.lead), provider: { '@id': ORG }, areaServed: organisation.areaServed, url: absolut(T.pfad),
          audience: { '@type': 'BusinessAudience', audienceType: zielgruppe },
        }],
        main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster">
<div>${brotkrumen([['/innovation/', bn('innovation')], ['/innovation/ki-agenten/', 'KI-Agenten'], [null, T.name]])}${vorzeile(T.vorzeile)}<h1 id="held-titel" class="glanz lang">${titel(T.h1, T.h1_ruhig)}</h1><p class="lead">${t(T.lead)}</p>
<div class="knoepfe">${erstKnopf()}${checkKnopf(`ki_agenten_${id}_held`, 'Kostenlosen Check starten', 'zweit')}</div><p class="mikro">${e(F.kurz.mikro)}</p></div>
<aside class="weg-karte mit-nexo erscheint" aria-label="Diese Agenten gehören dazu"><canvas class="nexo-bild nexo-held" data-nexo data-ton="${KI.agenten[T.agenten[0]].ton}" width="264" height="264" aria-hidden="true"></canvas><p class="etikett">Diese Agenten gehören dazu</p>${weg(T.agenten.map((x) => KI.agenten[x].name), { klasse: 'senkrecht', etiketten: nummernT, label: 'Die Agenten' })}</aside>
</div></section>

<section class="blick-band" aria-label="Kurz gesagt"><div class="w">${kurzGesagt(T.kurz)}
<dl class="blick erscheint">${T.blick.map(([x, v]) => `<div><dt>${e(x)}</dt><dd>${t(v)}</dd></div>`).join('')}</dl></div></section>

<section class="abschnitt" id="agenten" aria-labelledby="agenten-titel"><div class="w">${abKopf({ marke: 'Die Agenten', h2: T.agenten_h2, lead: T.agenten_lead, id: 'agenten-titel' })}
<ul class="ag-liste ag-seite n${T.agenten.length} erscheint">${T.agenten.map((x) => agentKarte(x, 'h3')).join('')}</ul>
<div class="ag-wissen erscheint">${nexoBild(KI.system.wissen)}<div><h3>${e(KI.system.wissen.name)}</h3><p>${t(KI.system.wissen.satz)}</p></div></div></div></section>

<section class="abschnitt" id="zusammen" aria-labelledby="zusammen-titel"><div class="w">${abKopf({ marke: 'Ablauf', h2: KI.zusammen.h2, lead: KI.zusammen.lead, id: 'zusammen-titel' })}
${weg(KI.zusammen.schritte, { etiketten: ['01', '02', '03'], label: 'So arbeiten sie mit dir zusammen' })}
<div class="knoepfe erscheint">${textlink('/innovation/ki-agenten/#ablauf', KI.zusammen.link)}${textlink('/innovation/ki-agenten/#system', 'Das ganze Agenten-System')}</div></div></section>
${m ? `<section class="abschnitt schmal" aria-label="${e(m.name)}"><div class="w"><p class="marken-hinweis m-${m.id} erscheint">${markenZeichen(m.id, `${m.id}-agenten`)}<span>${e(T.marke_satz)}</span>${markenLink(m, `Zu ${m.name}`, 'textlink')}</p></div></section>` : ''}
${einstieg(`ki_agenten_${id}_einstieg`)}

<section class="abschnitt" id="mehr" aria-labelledby="mehr-titel"><div class="w">${abKopf({ marke: 'Weiter', h2: 'Mehr zu KI-Agenten.', id: 'mehr-titel' })}
${agentenThemenListe(id, `<li><a href="${pfad}"><span class="z-name">KI-Agenten für Unternehmen</span><span class="z-text">Das ganze Agenten-System, der Ablauf in acht Schritten und die zwei Wege.</span><span class="z-preis">${e(KI.themen_verweis.weiter)}</span>${PFEIL}</a></li>`)}</div></section>
${fragen(T.fragen, T.fragen_titel)}
${erstSchluss('Sprechen wir darüber.', T.ende, textlink(cT.href, cT.knopf))}`,
      });
    }
  }

  // ── Innovations-Check (die Seite davor; der Check selbst läuft in der eigenen Anwendung unter /check) ──
  {
    const c = start['innovations-check'];
    const a1 = katalog.abschnitte.flatMap((x) => x.fragen).find((f) => f.id === 'A1');
    neu('innovations-check/index.html', {
      seo: 'innovations-check',
      bildVorzeile: 'Kostenlos · 10 oder 25 Minuten',
      bildTitel: 'Innovations-Check: Wo steht dein Unternehmen?',
      aktiv: 'innovation',
      schema: [{ '@type': 'Service', '@id': `${absolut('/innovations-check/')}#leistung`, name: 'Innovations-Check', serviceType: 'Innovation', description: klar(F.check.text), provider: { '@id': ORG }, areaServed: organisation.areaServed, url: absolut('/innovations-check/'), offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR', availability: 'https://schema.org/InStock', url: absolut('/innovations-check/') } }],
      main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster">
<div class="erscheint">${brotkrumen([['/innovation/', 'Innovation'], [null, 'Innovations-Check']])}${vorzeile('Kostenlos · 10 oder 25 Minuten · Ergebnis sofort')}<h1 id="held-titel" class="glanz">${e(c.titel)}</h1><p class="lead">${t(F.check.text)}</p><div class="knoepfe">${checkKnopf('check_seite_held')}</div></div>
<figure class="frage-karte erscheint" aria-label="Beispiel: die erste Frage des Checks"><figcaption><span class="etikett">So sieht eine Frage aus</span><span class="leise">Frage 1 von ${katalog.anzahl_kurzcheck}</span></figcaption><p class="frage">${e(a1.text)}</p><ul class="optionen" aria-hidden="true">${a1.optionen.slice(0, 4).map((o) => `<li>${e(o.text)}</li>`).join('')}</ul><p class="leise klein-text">Zoe, unsere KI-Assistentin, führt durch die Fragen. Sie stellt sie mit festen Texten.</p></figure>
</div></section>
${videoAbschnitt(VIDEOS['innovations-check'])}

<section class="abschnitt" aria-labelledby="ablauf-titel"><div class="w">${abKopf({ marke: 'So läuft es', h2: 'In drei Schritten zu deinen Top 3', id: 'ablauf-titel' })}
${weg(F.check_einstieg, { etiketten: ['01', '02', '03'], label: 'Der Check in drei Schritten' })}</div></section>

<section class="abschnitt" aria-labelledby="stufen-titel"><div class="w">${abKopf({ marke: 'Fünf Stufen', h2: 'Wo steht dein Unternehmen?', lead: 'Der Check misst Strategie, KI im Alltag, Abläufe, Daten und Team, vergleicht dich mit deiner Branche und nennt für die zwei größten Lücken den nächsten Schritt.', id: 'stufen-titel' })}
<ol class="stufen breit erscheint" aria-label="Die fünf Stufen">${stufen.map((s) => `<li><span class="stufe-balken" aria-hidden="true"></span><b>${e(s.name.replace(/ \(.*\)$/, ''))}</b><span>${e(s.kurz)}</span></li>`).join('')}</ol></div></section>

<section class="abschnitt" aria-labelledby="gespraech-titel"><div class="w">${abKopf({ marke: 'Nach dem Check', h2: start.gespraech.titel, lead: start.gespraech.text, id: 'gespraech-titel' })}
<div class="zwei-teile"><div class="erscheint"><h3 class="gruppe-titel">Was du bekommst</h3>${punkte(seite.check_punkte.punkte)}</div>
<div class="erscheint"><h3 class="gruppe-titel">Deine Daten</h3>${punkte(['Deine Antworten liegen auf unserem eigenen Server in Deutschland.', 'Zoe stellt die Fragen mit festen Texten. Deine Antworten gehen an kein KI-Modell.', 'Kontaktdaten gibst du nur an, wenn du deinen Bericht oder ein Gespräch willst.', 'Ohne Kontaktdaten löschen wir die Antworten nach 30 Tagen.'])}<p class="leise klein-text">${t(start.gespraech.regel)}</p></div></div></div></section>

${fragen(faqVon(seite.check_faq))}
${schlussakt({ quelle: 'check_seite_ende', h2: 'Bereit?', lead: 'Kurz in rund 10 Minuten oder ausführlich in rund 25: Danach weißt du, wo dein Unternehmen steht.', knoepfe: `${checkKnopf('check_seite_ende')}${erstKnopf('zweit')}`, stufen: F.check_einstieg })}`,
    });
  }

  // ── Events (bis 30.10. „Abend“; Caddy leitet /abend/ hierher um). Umbau 19.11.: erster Bildschirm mit Datum, Regeln und einem Knopf;
  //    das Abendpartner-Angebot steht auf /events/abendpartner/, hier nur ein Textlink; „Weitere Formate“ gibt es nicht mehr. ──
  {
    const AB = F.events.abend;
    const EV = F.events;
    const partner = angebot('abendpartner');
    const einladung = (art = '', text = EV.einladung_knopf) => anfrageKnopf('events', EV.betreff, text, art);
    const partnerKnopf = (art = '') => anfrageKnopf('angebot-abendpartner', AB.partner_betreff, AB.partner_knopf, art);
    const malin = F.team.find((p) => p.kuerzel === 'MA');
    const eventFragen = [...(F.fragen_bereiche?.events?.neu ?? []), ...AB.fragen];
    neu('events/index.html', {
      seo: 'events',
      // Das Event nur mit Angaben, die feststehen: Monat des ersten Abends, Berlin, wechselnde Partner, für Gäste kostenlos (kein erfundenes Datum, kein Ort).
      schema: EV.start_monat ? [{ '@type': 'Event', '@id': `${absolut('/events/')}#fokus-abend`, name: AB.name, description: klar(EV.kurz), url: absolut('/events/'), inLanguage: 'de-DE', startDate: EV.start_monat,
        eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', isAccessibleForFree: true,
        location: { '@type': 'Place', name: 'Wechselnde Partner in Berlin', address: { '@type': 'PostalAddress', addressLocality: 'Berlin', addressCountry: 'DE' } },
        organizer: { '@id': ORG }, image: absolut('/assets/bild/og/events.png') }] : [],
      bildVorzeile: EV.titel,
      bildTitel: `${AB.name}. ${EV.start_ruhig}`,
      aktiv: 'events',
      main: `<section class="held sand" aria-labelledby="held-titel"><div class="w held-raster mitte">
<div class="erscheint">${brotkrumen([[null, 'Events']])}${vorzeile(EV.titel)}<h1 id="held-titel" class="glanz">${titel(AB.titel, EV.start_ruhig)}</h1><p class="lead">${t(AB.lead)}</p>
<p class="naechster"><span data-mk="termin-naechster">${e(EV.naechster)}</span></p>
<ul class="felder-liste regeln-kurz" aria-label="Am Abend gilt">${EV.regeln_kurz.map((x) => `<li>${e(x)}</li>`).join('')}</ul>
<div class="knoepfe">${einladung()}</div><p class="leise klein-text">${e(EV.kosten)}</p></div>
<div class="events-tafel">${tafel()}</div>
</div></section>

<section class="blick-band" aria-label="Kurz gesagt"><div class="w">${kurzGesagt(EV.kurz)}${familieZeile()}</div></section>

<section class="abschnitt" id="gastgeberin" aria-labelledby="gast-titel"><div class="w">${abKopf({ marke: EV.gastgeberin.marke, h2: EV.gastgeberin.h2, id: 'gast-titel' })}
<div class="gastgeberin erscheint">${fotoEcht('malin2', 'hoch')}<div><p class="etikett">${e(malin.rolle)}</p><h3>${e(malin.name)}</h3><p>${t(malin.text)}</p><h3 class="gruppe-titel">Warum wir Events machen</h3><p>${t(EV.warum)}</p></div></div></div></section>

<section class="abschnitt" id="ablauf" aria-labelledby="ablauf-titel"><div class="w">${abKopf({ marke: 'Ablauf', h2: AB.ablauf_titel, lead: AB.ablauf_lead, id: 'ablauf-titel' })}
<div class="zwei-teile"><div class="erscheint">${zeitplan(AB.ablauf)}</div>
<div class="erscheint"><h3 class="gruppe-titel">${e(AB.gast_titel)}</h3>${punkte(AB.gast_liste)}<h3 class="gruppe-titel">Termine</h3><ul class="termine-liste" data-mk="events" hidden></ul><p data-mk="text:events.termine">${t(EV.termine)}</p><div class="knoepfe">${textlink('/events/abendpartner/', EV.partner_link)}</div></div></div></div></section>

<section class="abschnitt" aria-labelledby="art-titel"><div class="w">${abKopf({ marke: 'Haltung', h2: 'Auf Einladung und persönlich.', id: 'art-titel' })}
<p class="lead events-einleitung erscheint" data-mk="text:events.einleitung">${t(EV.held_text ?? EV.text)}</p>
${raster(EV.merkmale, 3)}</div></section>

${fragen(eventFragen, AB.fragen_titel)}

<section class="abschnitt" id="einladung" aria-labelledby="einladung-titel"><div class="w"><div class="kasten erscheint"><div>${vorzeile(EV.titel)}<h2 id="einladung-titel">Sei beim nächsten Abend dabei.</h2></div><div><p class="lead">${t(EV.termine)}</p><div class="knoepfe">${einladung('zweit', 'Einladung erhalten')}</div></div></div></div></section>`,
    });

    // ── Unterseite: Abendpartner (Leistungen, Preis, Fragen). Der Preis steht nur in der gemeinsamen Preisliste (Angebot abendpartner). ──
    const P = AB.partner;
    neu('events/abendpartner/index.html', {
      seo: 'events/abendpartner',
      bildVorzeile: P.vorzeile,
      bildTitel: `${P.titel} ${P.ruhig}`,
      aktiv: 'events',
      schema: [{ '@type': 'Service', '@id': `${absolut('/events/abendpartner/')}#abendpartner-leistung`, name: partner.name, serviceType: 'Events', description: klar(F.kurztexte.abendpartner), provider: { '@id': ORG }, areaServed: organisation.areaServed, url: absolut('/events/abendpartner/'), offers: angebotDaten(partner) }],
      main: `<section class="held sand" aria-labelledby="held-titel"><div class="w held-raster mitte">
<div class="erscheint">${brotkrumen([['/events/', 'Events'], [null, 'Abendpartner']])}${vorzeile(P.vorzeile)}<h1 id="held-titel" class="glanz">${titel(P.titel, P.ruhig)}</h1><p class="lead">${t(P.lead)}</p>
<div class="knoepfe">${textlink('/events/', P.zurueck)}</div></div>
<aside class="preis-kasten erscheint" aria-label="Preis"><p class="etikett">${e(P.preis_marke)}</p><p class="betrag glanz">${mkPreis(partner, preisVoll(partner))} <span class="je">${e(partner.preis_zusatz)}</span></p><p class="zusatz">${t(P.preis_text)}</p><div class="knoepfe senkrecht">${partnerKnopf()}</div></aside>
</div></section>

<section class="abschnitt" aria-labelledby="leistungen-titel"><div class="w">${abKopf({ marke: P.leistungen_marke, h2: P.leistungen_h2, id: 'leistungen-titel' })}
${raster(P.leistungen, 4)}</div></section>

<section class="abschnitt" aria-labelledby="haltung-titel"><div class="w">${abKopf({ marke: AB.haltung.marke, h2: AB.haltung.titel, lead: P.haltung_text, id: 'haltung-titel' })}
<ul class="felder-liste erscheint" aria-label="Am Abend gilt">${EV.regeln_kurz.map((x) => `<li>${e(x)}</li>`).join('')}</ul></div></section>

${fragen(P.fragen, P.fragen_titel)}

<section class="abschnitt" id="anfrage" aria-labelledby="anfrage-titel"><div class="w"><div class="kasten erscheint"><div>${vorzeile(P.vorzeile)}<h2 id="anfrage-titel">${e(P.titel)}</h2></div><div><p class="lead">${t(P.lead)}</p><div class="knoepfe">${partnerKnopf('zweit')}${textlink('/events/', P.zurueck)}</div></div></div></div></section>`,
    });
  }

  // ── Über uns (Umbau 19.11., Konzept Malin): Gründungsgeschichte, Kevin und Malin, Team in einem Satz, drei Regeln, Erstgespräch ──
  {
    const U = F.ueber_uns;
    const person = (p, saetze, fotoKey) => `<article class="person-karte" id="${personAnker(p)}">${fotoEcht(fotoKey, 'hoch')}<div><p class="etikett">${e(p.rolle)}</p><h3>${e(p.name)}</h3><p>${saetze.map(t).join(' ')}</p></div></article>`;
    neu('ueber-uns/index.html', {
      seo: 'ueber-uns',
      bildVorzeile: 'Über uns',
      bildTitel: F.leitidee.titel,
      aktiv: 'ueber-uns',
      seitenTyp: 'AboutPage',
      main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster einspaltig">
<div class="erscheint">${brotkrumen([[null, 'Über uns']])}${vorzeile('Über uns')}<h1 id="held-titel" class="glanz">${e(F.leitidee.titel)}</h1><p class="lead">${t(F.leitidee.lead)}</p></div>
</div></section>

${U.gruendung.text?.length ? `<section class="abschnitt" id="geschichte" aria-labelledby="geschichte-titel"><div class="w">${abKopf({ marke: U.gruendung.marke, h2: U.gruendung.h2, id: 'geschichte-titel' })}
<div class="geschichte-text erscheint">${U.gruendung.text.map((x) => `<p>${t(x)}</p>`).join('')}</div></div></section>` : ''}

<section class="abschnitt" id="team" aria-labelledby="team-titel"><div class="w">${abKopf({ marke: U.personen_marke, h2: U.personen_h2, id: 'team-titel' })}
<div class="personen erscheint">${person(F.team[0], U.kevin, 'kevin')}${person(F.team[1], U.malin, 'malin')}</div>
<p class="team-satz erscheint">${t(U.team_satz)}</p></div></section>

<section class="abschnitt" id="arbeiten" aria-labelledby="arbeiten-titel"><div class="w">${abKopf({ marke: U.regeln_marke, h2: U.regeln_h2, id: 'arbeiten-titel' })}
${raster(U.regeln, 3)}</div></section>

${blick([...F.fakten, ['Betreiber', anbieter.name], ['Kontakt', seite.kontakt.mail]], 'MAKE Innovation auf einen Blick')}

${erstSchluss(U.finale)}`,
    });
  }

  // ── Kontakt ──
  {
    const k = seite.kontakt;
    neu('kontakt/index.html', {
      seo: 'kontakt',
      bildVorzeile: 'Kontakt',
      bildTitel: 'Sprich mit uns.',
      aktiv: 'kontakt',
      seitenTyp: 'ContactPage',
      main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster mitte kontakt-held">
<div class="erscheint">${brotkrumen([[null, 'Kontakt']])}${vorzeile('Kontakt')}<h1 id="held-titel" class="glanz">Sprich mit uns.</h1><p class="lead">In einem kostenlosen Erstgespräch von 30 Minuten per Video klären wir, ob und womit wir helfen können. Oder starte mit einem unserer Checks und sieh das Ergebnis sofort.</p>
<div class="knoepfe">${erstKnopf()}${passenderKnopf(undefined, 'kontakt')}</div></div>
${teamGrafik()}
</div></section>
<section class="abschnitt" aria-labelledby="weiter-titel"><div class="w">${abKopf({ marke: 'So geht es weiter', h2: 'Drei Schritte bis zum Start.', id: 'weiter-titel' })}
${weg(F.einstieg, { etiketten: ['01', '02', '03'], label: 'Drei Schritte bis zum Start' })}</div></section>
<section class="abschnitt" aria-label="Kontaktdaten"><div class="w"><div class="kontakt-liste erscheint">
<div><p class="etikett">Nachricht</p><a class="gross-link" ${anfrageAttr('kontakt', 'Anfrage')}>Nachricht schreiben</a><p class="leise klein-text">Oder per E-Mail an <a class="unterstrichen" href="mailto:${e(k.mail)}">${e(k.mail)}</a></p></div>
<div><p class="etikett">Adresse</p><address>${e(F.marke.name)}<br>${e(anbieter.name)}<br>${k.adresse.map(t).join('<br>')}</address>${anbieter.name.startsWith(F.marke.name) ? '' : `<p class="leise klein-text">${e(F.marke.name)} ist eine Marke der ${e(anbieter.name)}.</p>`}</div>
<div><p class="etikett">Events</p><p>Für die nächste Einladung genügt eine kurze Nachricht.</p>${anfrageTextlink('events', F.events.betreff, 'Einladung erhalten')}</div>
</div></div></section>`,
    });
  }

  // ── Rechtliches (Sie-Form; Hinweis, keine Rechtsberatung — vor dem Start anwaltlich prüfen) ──
  const vp = seite.vertragspartner;
  const anschrift = `<address>${e(anbieter.name)}<br>${anbieter.adresse.map(t).join('<br>')}</address>`;
  const recht = (titelText, inhaltHtml) => `<section class="held klein" aria-labelledby="held-titel"><div class="w">${brotkrumen([[null, titelText]])}${vorzeile('Rechtliches')}<h1 id="held-titel" class="glanz">${e(titelText)}</h1></div></section>
<section class="abschnitt"><div class="w"><div class="recht">${inhaltHtml}<p class="leise">Stand: Oktober 2026</p></div></div></section>`;
  neu('impressum/index.html', {
    seo: 'impressum',
    main: recht('Impressum', `<h2>Angaben gemäß § 5 DDG</h2>${anschrift}
<h2>Vertreten durch</h2><p>${t(anbieter.vertreten)}</p>
<h2>Kontakt</h2><p>E-Mail: <a class="unterstrichen" href="mailto:${e(seite.kontakt.mail)}">${e(seite.kontakt.mail)}</a></p>
<h2>Registereintrag</h2><p>${t(anbieter.register)}</p>
${anbieter.ustid ? `<h2>Umsatzsteuer-Identifikationsnummer gemäß § 27a UStG</h2><p>${t(anbieter.ustid)}</p>` : ''}
${vp?.name ? `<h2>Vertragspartner für unsere Leistungen</h2><p>Verträge über die angebotenen Leistungen schließt derzeit:</p><address>${e(vp.name)}<br>${vp.adresse.map(t).join('<br>')}</address>${vp.ustid ? `<p>Umsatzsteuer-Identifikationsnummer gemäß § 27a UStG: ${t(vp.ustid)}</p>` : ''}` : ''}
${BS_LISTE.length && verkaeuferEigen ? `<h2 id="bausteine">Verkäufer der Bausteine</h2><p>Die <a class="unterstrichen" href="/bausteine/">Bausteine</a> verkauft und berechnet:</p><address>${wort(verkaeufer.name)}<br>${verkaeufer.adresse.map(wort).join('<br>')}</address><p>Vertreten durch ${wort(verkaeufer.vertreten)}</p><p>Registereintrag: ${wort(verkaeufer.register)}</p>${verkaeufer.ustid ? `<p>Umsatzsteuer-Identifikationsnummer gemäß § 27a UStG: ${wort(verkaeufer.ustid)}</p>` : ''}` : ''}
<h2>Verantwortlich nach § 18 Abs. 2 MStV</h2><p>${t(anbieter.vertreten)}, Anschrift wie oben</p>
<h2>Verbraucherstreitbeilegung</h2><p>Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen. Unsere Angebote richten sich an Unternehmen.</p>`),
  });
  neu('datenschutz/index.html', {
    seo: 'datenschutz',
    main: recht('Datenschutz', `<h2>Kurz gesagt</h2><p>Diese Website setzt keine Cookies und nutzt kein Tracking, keine Analyse und keine Werbung. Sie lädt nur Dateien von unserem eigenen Server: Schriften, Bilder, Stile und kleine Skripte liegen hier, nichts kommt von fremden Diensten. Persönliche Daten verarbeiten wir nur, wenn es technisch nötig ist, um die Seite auszuliefern, und wenn Sie selbst etwas tun: einen unserer Checks machen, eine Vorlage anfordern, ein Gespräch buchen, den Newsletter bestellen oder uns schreiben.</p>
<h2>Verantwortlich</h2>${anwendung ? '<p>Für diese Website:</p>' : ''}${anschrift}<p>vertreten durch ${t(anbieter.vertreten)}. Für alle Fragen zum Datenschutz: <a class="unterstrichen" href="mailto:${e(seite.kontakt.mail)}">${e(seite.kontakt.mail)}</a>.</p>${anwendung ? `<p>Für alles, was in unserer eigenen Anwendung läuft, also die Checks, Vorlagen per E-Mail, die Terminbuchung, das Kontaktformular, den Newsletter und die Bausteine:</p><address>${wort(anwendung.name)}<br>${anwendung.adresse.map(wort).join('<br>')}</address><p>E-Mail: <a class="unterstrichen" href="mailto:${e(anwendung.mail)}">${e(anwendung.mail)}</a></p>` : ''}
<h2>Hosting</h2><p>Die Website liegt auf einem Server der Hetzner Online GmbH (Industriestr. 25, 91710 Gunzenhausen) in einem Rechenzentrum in Deutschland. Auf demselben Server läuft unsere eigene Anwendung für die Checks, die Vorlagen per E-Mail, die Terminbuchung, das Kontaktformular und die Newsletter-Anmeldung. Hetzner verarbeitet die Daten nur in unserem Auftrag (Art. 28 DSGVO).</p>
<h2>Aufruf der Seite</h2><p>Wenn Sie die Seite öffnen, schickt Ihr Browser technisch bedingt Ihre IP-Adresse, den Zeitpunkt, die aufgerufene Adresse und eine Browser-Kennung an unseren Server. Wir brauchen diese Angaben, um die Seite verschlüsselt (HTTPS) auszuliefern und den Server sicher zu betreiben. Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren, funktionierenden Angebot (Art. 6 Abs. 1 lit. f DSGVO). Unser Webserver führt kein Zugriffsprotokoll. Technische Fehlermeldungen können eine IP-Adresse enthalten; sie bleiben auf dem Server, werden nicht ausgewertet und rollierend überschrieben.</p>
<h2>Cookies und Speicher im Browser</h2><p>Die Website selbst setzt keine Cookies und legt nichts im Speicher Ihres Browsers ab. Kleine Skripte zeigen Abschnitte beim Scrollen an, spielen auf der Startseite eine Animation ab, rechnen den Vertriebsrechner und schließen auf dem Handy das Menü; sie lesen nichts aus und speichern nichts. Gesendet wird nur in zwei Fällen: Fordern Sie eine Vorlage an, schickt das Formular Ihre Angaben an unsere Anwendung (siehe Vorlagen). Und einige Seiten fragen unsere Anwendung, ob das Kontaktformular oder die Newsletter-Anmeldung gerade eingeschaltet ist, um den Link nur dann zu zeigen; dabei gehen keine persönlichen Angaben mit, nur die technischen Angaben jedes Seitenaufrufs. Was die Checks im Speicher Ihres Browsers ablegen, steht im Abschnitt zu den Checks.</p>
<h2>Links zu Quellen</h2><p>Bei Zahlen nennen wir die Quelle und verlinken sie. Erst wenn Sie einen solchen Link anklicken, öffnet Ihr Browser die Seite des jeweiligen Anbieters; dafür gilt dessen Datenschutzhinweis.</p>
<h2 id="vorlagen">Vorlagen</h2><p>Kurze Vorlagen laden Sie ohne Anmeldung direkt von unserem Server. Dabei fallen nur die technischen Angaben an, die beim Aufruf jeder Seite entstehen (siehe oben).</p><p>Ausführliche Arbeitshefte schicken wir Ihnen per E-Mail. Dafür geben Sie Ihren Vornamen, Ihre E-Mail-Adresse und, wenn Sie möchten, Ihre Firma an. Wir verwenden die Angaben, um Ihnen den Link zum Herunterladen zu schicken (er gilt 7 Tage), und legen Ihre Anfrage in unserem Kundensystem an, damit wir Ihnen bei Fragen weiterhelfen können (Art. 6 Abs. 1 lit. b DSGVO, Anfrage vor einem möglichen Vertrag). Der Link enthält keine persönlichen Angaben. Werbung schicken wir Ihnen nur, wenn Sie den Newsletter ankreuzen und bestätigen (siehe Newsletter). Anfragen ohne weiteren Kontakt löschen wir spätestens 24 Monate nach dem letzten Kontakt. Die Mail verschicken wir über unser Postfach bei Google Workspace (siehe unten).</p>
${BS_LISTE.length ? `<h2 id="bausteine">Bausteine bestellen</h2><p>Bestellen Sie einen Baustein, läuft die Bestellung über unsere eigene Anwendung.${verkaeufer ? ` Verkäufer und für Ihre Bestellung verantwortlich ist die ${wort(verkaeufer.name)}${verkaeuferEigen ? ' (Anschrift im <a class="unterstrichen" href="/impressum/#bausteine">Impressum</a>)' : ''}.` : ''} Wir verarbeiten Vor- und Nachname, Firma, Rechnungsanschrift und E-Mail-Adresse, wenn Sie möchten auch USt-IdNr. und Telefonnummer, um die Bestellung zu bearbeiten, die Rechnung zu stellen und Ihnen den Download-Link zu schicken (Art. 6 Abs. 1 lit. b DSGVO, Vertrag). Dafür legen wir die Bestellung in unserem Kundensystem an. Die Eingangsbestätigung, die Rechnung und den Link schicken wir über unser Postfach bei Google Workspace (siehe unten). Der Link enthält keine persönlichen Angaben und gilt 30 Tage. Rechnungen und die Angaben darauf bewahren wir so lange auf, wie das Steuer- und Handelsrecht es verlangt (bis zu zehn Jahre); alles Übrige löschen wir, wenn es nicht mehr gebraucht wird.</p>` : ''}
<h2>Checks: Innovations-Check, Sichtbarkeits- und Vertriebs-Check</h2><p>Die Checks laufen unter ${e(F.domain)}/check in unserer eigenen Anwendung auf demselben Server. Zoe ist eine KI-Assistentin; in den Checks stellt sie die Fragen mit festen Texten, Ihre Antworten gehen an kein KI-Modell. Wir speichern Ihre Antworten, um Ihr Ergebnis zu berechnen. Beim ausführlichen Innovations-Check sehen Sie ohne Kontaktdaten Ihre Stufe; den vollständigen Bericht schicken wir Ihnen per E-Mail. Geben Sie Kontaktdaten an, schicken wir Ihnen Ihren Bericht per E-Mail, legen Sie als Anfrage in unserem Kundensystem an und bieten Ihnen das Erstgespräch an (Art. 6 Abs. 1 lit. b DSGVO, Anfrage vor einem möglichen Vertrag). Ohne Kontaktdaten löschen wir Ihre Antworten nach 30 Tagen, mit Kontaktdaten spätestens 24 Monate nach dem letzten Kontakt.</p><p>Damit Sie später weitermachen können, legt jeder Check im Speicher Ihres Browsers eine zufällige Kennung ab; sie enthält keine Antworten. Wählen Sie im Ergebnis einen freien Termin, merkt sich Ihr Browser bis zum Schließen des Fensters die gewählte Zeit und, falls Sie sie angegeben haben, Vorname, E-Mail und Firma, damit die Buchungsseite sie vorausfüllt. Die Buchungsseite löscht diese Angaben, sobald sie sie gelesen hat. Vor dem Start jedes Checks sehen Sie einen eigenen Datenschutzhinweis.</p>
<h2>Erstgespräch buchen</h2><p>Das Erstgespräch buchen Sie unter ${e(F.domain)}/buchen in unserer eigenen Anwendung. Ihre Angaben (Name, E-Mail, Firma, Anliegen) verwenden wir, um Ihre Terminanfrage zu bearbeiten und das Gespräch vorzubereiten (Art. 6 Abs. 1 lit. b DSGVO). Bis wir den Termin bestätigen, liegt Ihre Anfrage nur in unserer Terminverwaltung. Nicht bestätigte, abgelehnte, abgesagte oder abgelaufene Anfragen löschen wir 30 Tage nach der letzten Änderung, bestätigte Buchungen 30 Tage nach dem Termin. Mit der Bestätigung legen wir Sie als Geschäftskontakt an und tragen den Termin mit Ihrem Namen und Ihrer E-Mail-Adresse in unseren Kalender bei Google Workspace ein (siehe unten). Nach dem Absenden zeigt Ihnen die Seite Ihren persönlichen Status; die Adresse mit Ihrem Schlüssel kennen nur Sie. Vor dem Absenden sehen Sie dort einen eigenen Datenschutzhinweis.</p>
<h2>Kontaktformular</h2><p>Das Kontaktformular unter ${e(F.domain)}/anfrage läuft in unserer eigenen Anwendung. Sie schicken uns Ihren Vornamen, Ihre E-Mail-Adresse und Ihre Nachricht, wenn Sie möchten auch Nachnamen, Firma und Telefonnummer. Wir verwenden die Angaben, um Ihre Anfrage zu beantworten, und legen sie dafür als Anfrage in unserem Kundensystem auf unserem Server an (Art. 6 Abs. 1 lit. b DSGVO, Anfrage vor einem möglichen Vertrag, bzw. lit. f, unser berechtigtes Interesse, Ihre Nachricht zu beantworten). Kennen wir Ihre E-Mail-Adresse schon, hängen wir die Nachricht dort nur als unbestätigt an und prüfen sie von Hand. Das Formular verschickt keine E-Mail, und Werbung schicken wir Ihnen darüber nicht. Anfragen ohne weiteren Kontakt prüfen wir spätestens 24 Monate nach dem letzten Kontakt und löschen sie; verlangen Sie die Löschung, löschen wir sofort.</p>
<h2>Newsletter</h2><p>Den Newsletter bestellen Sie unter ${e(F.domain)}/newsletter. Sie bekommen ihn nur, wenn Sie die Anmeldung über den Link in unserer Bestätigungsmail bestätigen (Double-Opt-in). Rechtsgrundlage ist Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Wir speichern Ihre E-Mail-Adresse, Ihren Vornamen, falls Sie ihn angeben, den Wortlaut Ihrer Einwilligung und die Zeitpunkte von Anmeldung, Bestätigungsmail und Bestätigung, um die Einwilligung nachweisen zu können. Nach der Bestätigung führen wir Sie mit diesem Nachweis in unserem Kundensystem. Unbestätigte Anmeldungen löschen wir nach 30 Tagen. Sie können die Einwilligung jederzeit widerrufen, über den Abmeldelink in jeder Ausgabe oder per E-Mail; danach bekommen Sie nichts mehr, und wir behalten nur den Nachweis, dass und wann Sie eingewilligt und widerrufen haben. Die Mails verschicken wir über unser Postfach bei Google Workspace (siehe unten).</p>
<h2>Kontakt per E-Mail, Kalender</h2><p>Schreiben Sie uns an ${e(seite.kontakt.mail)}, verarbeiten wir Ihre Adresse und den Inhalt Ihrer Nachricht, um zu antworten: bei Anfragen zu einem möglichen Vertrag nach Art. 6 Abs. 1 lit. b DSGVO, sonst nach Art. 6 Abs. 1 lit. f DSGVO. Wir löschen die Nachricht, wenn sie erledigt ist, es sei denn, gesetzliche Aufbewahrungspflichten verlangen mehr. Die Postfächer und den Kalender betreibt Google Workspace (Gmail, Google Kalender), ein Dienst der Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland, auf Grundlage eines Auftragsverarbeitungsvertrags. Werden dabei Daten in Länder außerhalb der EU übermittelt, etwa in die USA, ist das über das EU-US Data Privacy Framework beziehungsweise über Standardvertragsklauseln abgesichert.</p>
<h2>Sicherungen</h2><p>Verschlüsselte Sicherungen unseres Servers bewahren wir bis zu 12 Monate auf (14 Tages-, 8 Wochen- und 12 Monatsstände), danach werden sie überschrieben. Gelöschte Daten können bis dahin noch in einer Sicherung stehen, werden dort aber nicht mehr verwendet. Wird eine Sicherung zurückgespielt, löschen wir sie sofort erneut.</p>
<h2>Weitergabe</h2><p>Wir verkaufen keine Daten und geben sie nicht an Dritte weiter, außer an die oben genannten Dienstleister, die in unserem Auftrag arbeiten. Es gibt keine automatisierten Entscheidungen.</p>
<h2>Ihre Rechte</h2><p>Sie haben das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18) und Datenübertragbarkeit (Art. 20). Verarbeiten wir Daten auf Grundlage berechtigter Interessen, können Sie jederzeit widersprechen (Art. 21). Eine Mail an ${e(seite.kontakt.mail)} genügt. Sie können sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO).</p>`),
  });
  neu('404.html', {
    titel: 'Seite nicht gefunden · MAKE Innovation',
    beschreibung: 'Diese Seite gibt es nicht.',
    main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster einspaltig"><div>${vorzeile('404')}<h1 id="held-titel" class="glanz">Diese Seite gibt es nicht.</h1><p class="lead">Vielleicht hilft der Weg zurück zur Startseite. Oder schau, was wir kostenlos anbieten.</p><div class="knoepfe">${knopf('/', 'Zur Startseite')}${textlink('/kostenlos/', 'Zu Kostenlos')}</div></div></div></section>`,
  });

  // ── Wissen: Übersicht und Ratgeber ──
  const autor = F.team[0];
  const datum = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' });
  /** Fragen eines Ratgebers: eigene ({f, a}), aus den gemeinsamen Fragen ({faq}) oder aus einem Produktblatt ({aus, frage}). */
  const frageAus = (x, bereich) => {
    if (x.f) return x;
    if (x.faq) {
      const f = inhalt.faq.find((y) => y.id === x.faq);
      if (!f) throw new Error(`Frage ${x.faq} fehlt in inhalt.json`);
      return zuschneiden([f], bereich)[0];
    }
    const f = produktBlatt(angebot(x.aus))?.fragen.find((y) => y.frage === x.frage);
    if (!f) throw new Error(`Frage „${x.frage}“ fehlt im Produktblatt ${x.aus}`);
    return { f: f.frage, a: f.antwort };
  };
  const tabelleHtml = (tb) => `<figure class="tabelle-figur"><p class="tabelle-titel">${e(tb.titel)}</p><div class="tabelle-huelle"><table class="vergleich text"><caption class="sr">${e(tb.titel)}</caption><thead><tr>${tb.kopf.map((k) => `<th scope="col">${k ? e(k) : '<span class="sr">Merkmal</span>'}</th>`).join('')}</tr></thead><tbody>${tb.zeilen.map(([m, ...w]) => `<tr><th scope="row">${e(m)}</th>${w.map((v, n) => `<td data-name="${e(tb.kopf[n + 1])}">${t(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${tb.hinweis ? `<figcaption class="leise klein-text">${t(tb.hinweis)}</figcaption>` : ''}</figure>`;
  /** Eine geprüfte Zahl aus inhalt/zahlen.json (Ratgeber-Feld `zahl`) — fehlt sie, bricht der Bau ab. */
  const zahlVon = (id) => { const z = Z?.zahlen.find((y) => y.id === id); if (!z) throw new Error(`Zahl ${id} fehlt in inhalt/zahlen.json`); return z; };
  /** Quelle zu einem genutzten Beleg (`startup`) bzw. einer Zahl (`zahl:<id>`) — für die Quellenliste und die strukturierten Daten. */
  const quelleVon = (k) => { if (!k.startsWith('zahl:')) return F.belege[k]; const z = zahlVon(k.slice(5)); return { quelle: `${z.quelle}: ${z.titel}`, link: z.url }; };
  const abschnittHtml = (x, genutzt, bereich) => {
    const id = slug(x.h);
    const teile = [`<h2 id="${id}">${e(x.h)}</h2>`];
    const beleg = (k) => { if (!F.belege[k]) throw new Error(`Beleg ${k} fehlt`); genutzt.add(k); teile.push(zahl(F.belege[k])); };
    if (x.faq) teile.push(`<p>${t(frageAus({ faq: x.faq }, bereich).a)}</p>`);
    for (const p of x.absaetze ?? []) teile.push(`<p>${t(p)}</p>`);
    if (x.punkte) teile.push(punkte(x.punkte));
    if (x.schritte) teile.push(`<ol class="schritte">${x.schritte.map((s, i) => `<li><span class="nr">${String(i + 1).padStart(2, '0')}</span><div><h3>${e(s.titel)}</h3><p>${t(s.text)}</p></div></li>`).join('')}</ol>`);
    if (x.tabelle) teile.push(tabelleHtml(x.tabelle));
    if (x.zeitplan_von) teile.push(zeitplan(produktBlatt(angebot(x.zeitplan_von)).ablauf));
    if (x.vergleich_von) { const [bk, n] = x.vergleich_von.split(':'); teile.push(`<div class="artikel-vergleich">${vergleichTabelle(blaetter.vergleiche[bk][Number(n)])}${netto}</div>`); }
    if (x.beleg) beleg(x.beleg);
    if (x.zahl) { const z = zahlVon(x.zahl); genutzt.add(`zahl:${z.id}`); teile.push(zahlKarte(z)); }
    for (const p of x.absaetze_danach ?? []) teile.push(`<p>${t(p)}</p>`);
    if (x.beleg_danach) beleg(x.beleg_danach);
    return `<section class="artikel-teil" aria-labelledby="${id}">${teile.join('')}</section>`;
  };

  // ── Kostenlos (30.10., Kevin: „einen Bereich, wo wir kostenlose Sachen anbieten“): Checks, Ratgeber, Zahlen, Vorlagen, Newsletter.
  // Ersetzt die frühere Übersicht /wissen/ (Caddy leitet sie hierher um); die Ratgeber behalten ihre Adressen /wissen/<id>/.
  const checkZeilen = K.checks.map((c) => {
    const href = c.thema ? checkThema(c.thema, 'kostenlos') : c.pfad;
    return `<li><a href="${href}"><span class="z-name">${e(c.name)}${c.haupt ? ' <span class="marke-bald">Empfohlen</span>' : ''}</span><span class="z-text">${e(c.text)}</span><span class="z-preis">${c.minuten} Minuten</span>${PFEIL}</a></li>`;
  }).join('');
  /** Download-Links einer Vorlage: PDF (mit Seitenzahl) und, falls gebaut, die Tabelle für Excel. */
  const umfangText = (v) => v.dateien.map((d) => (d.art === 'pdf' ? `PDF · ${d.seiten} ${d.seiten === 1 ? 'Seite' : 'Seiten'}` : 'Tabelle für Excel')).join(' · ');
  // Lange Vorlagen (Kevin 31.10.) führen auf ihre Vorschau-Seite mit dem Formular — die Datei selbst kommt nur per E-Mail.
  const dateiLinks = (v) => (v.perMail
    ? `<a class="textlink" href="${v.seite}"><span>Vorschau · per E-Mail</span> ${PFEIL}</a><span class="v-umfang">${e(umfangText(v))}</span>`
    : v.dateien.map((d) => `<a class="textlink" href="${d.href}" download><span>${d.art === 'pdf' ? `PDF · ${d.seiten} ${d.seiten === 1 ? 'Seite' : 'Seiten'}` : 'Tabelle für Excel'}</span> ${PFEIL}</a>`).join(''));
  const vorlageZeile = (v, mitAnker = true) => `<li${mitAnker ? ` id="vorlage-${v.id}"` : ''}><div class="v-text"><h3 class="z-name">${v.perMail ? `<a href="${v.seite}">${e(v.titel)}</a>` : e(v.titel)}</h3><p class="z-text">${e(v.text)}</p>${v.inhalt?.length ? `<p class="v-inhalt">${v.inhalt.map(e).join(' · ')}</p>` : ''}</div><div class="v-dateien">${dateiLinks(v)}</div></li>`;
  /**
   * „Nach Phase“ (30.10.): was in Start, Aufbau und Wachstum zuerst hilft. Ausgewählt in fokus.json (`empfohlen`: „r:<ratgeber>“, „v:<vorlage>“),
   * ohne Auswahl alles mit dieser Phase (Feld `phase`). Eine unbekannte Kennung bricht den Bau ab.
   */
  const phaseLinks = (p) => {
    if (!p.empfohlen?.length) return [
      ...W.artikel.filter((x) => x.phase?.includes(p.id)).sort((x, y) => (y.leitfaden ? 1 : 0) - (x.leitfaden ? 1 : 0)).map((x) => [artikelPfad(x), x.leitfaden ? 'Leitfaden' : 'Ratgeber', x.titel]),
      ...VORL.filter((x) => x.phase?.includes(p.id)).map((x) => [`#vorlage-${x.id}`, 'Vorlage', x.titel]),
    ];
    return p.empfohlen.map((k) => {
      const [art, id] = k.split(':');
      if (art === 'v') { const v = vorlageVon(id); return [`#vorlage-${v.id}`, 'Vorlage', v.titel]; }
      const a = W.artikel.find((x) => x.id === id);
      if (art !== 'r' || !a) throw new Error(`Nach Phase ${p.id}: ${k} gibt es nicht`);
      return [artikelPfad(a), a.leitfaden ? 'Leitfaden' : 'Ratgeber', a.titel];
    });
  };
  /** Eine belegte Zahl im Stil der Belege der Website (`zahl`), mit Herausgeber und Jahr. */
  // Zitiert wird wie üblich mit Herausgeber und Erscheinungsjahr; das Jahr der Daten steht, wo es abweicht, im Satz selbst.
  const zahlKarte = (z) => zahl({ wert: z.wert, text: z.satz, link: z.url, quelle: `${z.quelle}, ${String(z.datum).slice(0, 4)}` });
  /** Kachel der Zahlen-Seite (31.10.): Zahl, kurze Aussage, Anteilsbalken (SVG, keine Inline-Stile), Wortlaut auf Klick, Quelle. */
  const anteil = (w) => { const m = String(w).match(/(\d+(?:,\d+)?)\s*%/); return m ? Math.min(100, parseFloat(m[1].replace(',', '.'))) : null; };
  const zahlKachel = (z) => { const a = anteil(z.wert); return `<figure class="zahl-kachel erscheint"><b class="glanz">${e(z.wert)}</b><figcaption><p class="zk-kurz">${e(z.kurz ?? z.satz)}</p>${a != null ? `<svg class="zk-balken" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect class="grund" width="100" height="4" rx="2"/><rect class="wert" width="${a}" height="4" rx="2"/></svg>` : ''}<details><summary>Wortlaut und Grundlage</summary><p>${e(z.satz)}</p></details><cite><a href="${e(z.url)}" rel="noopener" target="_blank">${e(z.quelle)}, ${String(z.datum).slice(0, 4)}</a></cite></figcaption></figure>`; };
  neu('kostenlos/index.html', {
    seo: 'kostenlos',
    bildVorzeile: 'Kostenlos',
    bildTitel: 'Checks, Ratgeber, Zahlen und Vorlagen.',
    aktiv: 'kostenlos',
    seitenTyp: 'CollectionPage',
    schema: [{ ...itemListe('Kostenlos bei MAKE Innovation', [...K.checks.map((c) => [c.thema ? `/check?thema=${c.thema}` : c.pfad, c.name]), ...W.artikel.map((a) => [artikelPfad(a), a.titel])]), '@id': `${absolut('/kostenlos/')}#kostenlos` }],
    main: `<section class="held klein" aria-labelledby="held-titel"><div class="w held-raster einspaltig">
<div class="erscheint">${brotkrumen([[null, 'Kostenlos']])}${vorzeile('Kostenlos')}<h1 id="held-titel" class="glanz">${titel(K.titel, K.ruhig)}</h1><p class="lead">${t(K.lead)}</p>
<p class="regal-zahlen"><span><b>${K.checks.length}</b> Checks</span>${VORL.length ? `<span><b>${VORL.length}</b> Vorlagen</span>` : ''}<span><b>${W.artikel.length}</b> Ratgeber</span>${Z ? `<span><b>${Z.zahlen.length}</b> Zahlen</span>` : ''}</p>
<nav class="az breit" aria-label="Auf dieser Seite"><a href="#checks">Checks</a>${K.phasen?.length ? '<a href="#phasen">Nach Phase</a>' : ''}<a href="#ratgeber">Ratgeber</a>${Z ? '<a href="#zahlen">Zahlen</a>' : ''}${VORL.length ? '<a href="#vorlagen">Vorlagen</a>' : ''}<a href="#newsletter" data-wenn-seite="/newsletter" hidden>Newsletter</a>${BS_LISTE.length ? '<a href="/bausteine/">Bausteine</a>' : ''}</nav></div>
</div></section>

<section class="abschnitt" id="checks" aria-labelledby="checks-titel"><div class="w">${abKopf({ marke: 'Checks', h2: 'Wo stehst du?', ruhig: 'In Minuten.', lead: 'Du beantwortest fast alles per Klick und siehst sofort, wo du stehst und was als Nächstes kommt. Zoe, unsere KI-Assistentin, führt durch die Fragen.', id: 'checks-titel' })}
<ul class="zeilen erscheint">${checkZeilen}</ul></div></section>
${K.phasen?.length ? `<section class="abschnitt" id="phasen" aria-labelledby="phasen-titel"><div class="w">${abKopf({ marke: 'Nach Phase', h2: K.phasen_titel, ruhig: K.phasen_ruhig, lead: K.phasen_lead, id: 'phasen-titel' })}
<div class="phasen-raster erscheint">${K.phasen.map((p) => `<div class="phase-spalte"><p class="etikett">${e(p.name)}</p><h3>${e(p.titel)}</h3><p>${t(p.satz)}</p><ul>${phaseLinks(p).map(([h, art, ti]) => `<li><a href="${h}"><span class="phase-art">${art}</span><span class="phase-titel">${e(ti)}</span></a></li>`).join('')}</ul></div>`).join('')}</div></div></section>` : ''}

<section class="abschnitt" id="ratgeber" aria-labelledby="ratgeber-titel"><div class="w">${abKopf({ marke: 'Ratgeber', h2: 'Aus unserer Arbeit.', ruhig: 'Zum Nachlesen.', lead: 'Hier schreiben wir auf, wie wir Vertrieb aufbauen, Angebote sichtbar machen und Neues einführen. Wo Zahlen stehen, nennen wir die Quelle.', id: 'ratgeber-titel' })}${artikelZu((a) => a.leitfaden).length ? wissenListe(artikelZu((a) => a.leitfaden)) : ''}</div></section>
${BEREICHE.map((k) => { const liste = artikelZu((a) => a.bereich === k && !a.leitfaden); return liste.length ? `<section class="abschnitt" aria-labelledby="ratgeber-${k}"><div class="w">${abKopf({ marke: B[k].name, nr: B[k].nr, h2: B[k].paar, id: `ratgeber-${k}` })}${wissenListe(liste)}</div></section>` : ''; }).join('\n')}
${Z ? `<section class="abschnitt" id="zahlen" aria-labelledby="zahlen-titel"><div class="w">${abKopf({ marke: 'Zahlen', h2: K.zahlen.titel, lead: K.zahlen.lead, id: 'zahlen-titel' })}<div class="zahlen-raster">${(Z.zahlen.some((z) => z.vorn) ? Z.zahlen.filter((z) => z.vorn) : Z.zahlen.slice(0, 3)).map(zahlKarte).join('')}</div><div class="knoepfe erscheint">${textlink('/kostenlos/zahlen/', `Alle ${Z.zahlen.length} Zahlen`)}</div></div></section>` : ''}
${VORL.length ? `<section class="abschnitt" id="vorlagen" aria-labelledby="vorlagen-titel"><div class="w">${abKopf({ marke: 'Vorlagen', h2: K.vorlagen.titel, lead: K.vorlagen.lead, id: 'vorlagen-titel' })}${(() => { const ids = VORL.filter((v) => v.perMail).map((v) => v.id); return ids.length >= 3 ? regal([ids[0], ids.find((id) => VORL.find((v) => v.id === id).bereich === 'sichtbarkeit') ?? ids[1], ids.find((id) => VORL.find((v) => v.id === id).bereich === 'innovation') ?? ids[2]], 'Drei der Vorlagen: Titelseiten', 'vorlagen') : ''; })()}${BEREICHE.map((k) => { const l = VORL.filter((v) => v.bereich === k); return l.length ? `<h3 class="vorlagen-bereich">${e(B[k].name)}</h3><ul class="vorlagen-liste erscheint">${l.map((v) => vorlageZeile(v)).join('')}</ul>` : ''; }).join('')}</div></section>` : ''}
${BS_LISTE.length ? `<section class="abschnitt" id="mehr" aria-labelledby="mehr-titel"><div class="w">${abKopf({ marke: 'Mehr als kostenlos', h2: 'Bausteine zum Selbermachen.', lead: `Die ausführliche Fassung: fertige Arbeitspakete aus unserer Arbeit, ab ${(Math.min(...BS_LISTE.map((b) => b.preis)) / 100).toLocaleString('de-DE')}\u00a0€ netto, auf Rechnung.`, id: 'mehr-titel' })}<div class="knoepfe erscheint">${knopf('/bausteine/', 'Alle Bausteine ansehen', 'zweit')}</div></div></section>` : ''}
<section class="abschnitt" id="newsletter" aria-labelledby="newsletter-titel" data-wenn-seite="/newsletter" hidden><div class="w">${abKopf({ marke: 'Newsletter', h2: K.newsletter.titel, lead: K.newsletter.text, id: 'newsletter-titel' })}<div class="knoepfe erscheint">${knopf(K.newsletter.pfad, K.newsletter.knopf)}</div></div></section>
<section class="abschnitt" aria-labelledby="nachschlagen-titel"><div class="w">${abKopf({ marke: 'Nachschlagen', h2: 'Begriffe, Fragen, Preise.', id: 'nachschlagen-titel' })}
<ul class="zeilen erscheint">${[['/begriffe/', 'Begriffe von A bis Z', 'Pipeline, Sales Playbook, Wiedervorlage: kurz und klar erklärt.', `${W.begriffe.length} Begriffe`], ['/fragen/', 'Häufige Fragen', 'Antworten zu Check, Vertrieb, Homepages, Videos und Verträgen.', 'alle Bereiche'], ['/preise/', 'Alle Preise', 'Jedes Angebot mit Preis und Konditionen auf einer Seite.', 'netto']].map(([h, n, s, p]) => `<li><a href="${h}"><span class="z-name">${e(n)}</span><span class="z-text">${e(s)}</span><span class="z-preis">${e(p)}</span>${PFEIL}</a></li>`).join('')}</ul></div></section>
${schlussakt({ quelle: 'kostenlos_ende' })}`,
  });

  // ── Vorschau-Seiten der langen Vorlagen (Kevin 31.10.: „die größeren brauchen eine E-Mail, damit wir denen das Ganze zuschicken können“) ──
  // Titelseite + eine Beispielseite als Bild (vorlagen.mjs), der Inhalt als Liste, dann das Formular. Das Formular spricht mit der App
  // (js/unterlage.js → /api/unterlage, über die Website-Adresse); ohne Skript oder wenn die App die Anforderung gerade nicht annimmt, steht der
  // Weg per E-Mail da. Die Datei selbst liegt nicht im öffentlichen Ordner (lauf → unterlagen/).
  /** Beschreibung für die Suche (110–165 Zeichen): erster Satz + Umfang, sonst Titel + Umfang. */
  const vorlageBeschreibung = (v) => {
    const satz1 = klar(v.text).match(/^.*?[.!?](?=\s|$)/)?.[0] ?? klar(v.text);
    const wahl = [`${satz1} ${umfangText(v)}, kostenlos per E-Mail.`, `${v.titel}: ${umfangText(v)} mit Anleitung, ausgefülltem Beispiel und Bögen zum Ausfüllen. Kostenlos per E-Mail.`, `Kostenlose Vorlage: ${v.titel}. ${umfangText(v)} mit Anleitung und Beispiel, per E-Mail.`].find((x) => x.length >= 110 && x.length <= 165);
    if (!wahl) throw new Error(`Vorlage ${v.id}: keine Beschreibung mit 110–165 Zeichen — Text kürzen`);
    return wahl;
  };
  for (const v of VORL.filter((x) => x.perMail)) {
    const pfad = `kostenlos/vorlagen/${v.id}/index.html`;
    const ratgeber = v.ratgeber ? W.artikel.find((a) => a.id === v.ratgeber) : null;
    if (v.ratgeber && !ratgeber) throw new Error(`Vorlage ${v.id}: Ratgeber ${v.ratgeber} fehlt`);
    const pdf = v.dateien.find((d) => d.art === 'pdf');
    const nr = v.vorschau_seite ?? 2;
    const weitere = VORL.filter((x) => x.id !== v.id && x.bereich === v.bereich).slice(0, 3);
    const ersatz = `Schreib uns kurz ${anfrageInline(`vorlage-${v.id}`, `Vorlage: ${v.titel}`, 'über das Formular')}, wir schicken dir die Vorlage zu.`;
    neu(pfad, {
      titel: [`${v.titel}: Vorlage kostenlos · MAKE Innovation`, `${v.titel}: Vorlage kostenlos`, `${v.titel} · MAKE Innovation`, v.titel].find((x) => x.length <= 60),
      beschreibung: vorlageBeschreibung(v),
      bildVorzeile: `Vorlage · ${B[v.bereich].name}`,
      bildTitel: v.titel,
      aktiv: 'kostenlos',
      schema: [{ '@type': 'DigitalDocument', '@id': `${absolut(v.seite)}#vorlage`, name: v.titel, description: klar(v.text), inLanguage: 'de-DE', encodingFormat: 'application/pdf', numberOfPages: pdf?.seiten, isAccessibleForFree: true, publisher: { '@id': ORG }, ...(ratgeber ? { isBasedOn: absolut(artikelPfad(ratgeber)) } : {}) }],
      main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster">
<div class="erscheint">${brotkrumen([['/kostenlos/', 'Kostenlos'], ['/kostenlos/#vorlagen', 'Vorlagen'], [null, v.titel]])}${vorzeile(`Vorlage · ${B[v.bereich].name}`)}<h1 id="held-titel" class="glanz">${e(v.titel)}</h1><p class="lead">${t(v.text)}</p>
<p class="vorlage-umfang">${e(umfangText(v))} · kostenlos per E-Mail</p>
<div class="knoepfe">${knopf('#anfordern', 'Per E-Mail anfordern')}${ratgeber ? textlink(artikelPfad(ratgeber), ratgeber.leitfaden ? 'Den Leitfaden dazu lesen' : 'Den Ratgeber dazu lesen') : ''}</div></div>
<figure class="vorlage-blatt">${webpBild(`<img class="blatt-titel" src="/assets/bild/vorlagen/${v.id}-titel.jpg" width="640" height="905" alt="Titelseite der Vorlage „${e(v.titel)}“">`, '(max-width: 900px) 40vw, 260px')}${webpBild(`<img class="blatt-seite" fetchpriority="high" src="/assets/bild/vorlagen/${v.id}-seite.jpg" width="900" height="1273" alt="Seite ${nr} der Vorlage als Beispiel">`, '(max-width: 900px) 100vw, 480px')}<figcaption>Seite ${nr} von ${pdf?.seiten ?? ''} · Vorschau</figcaption></figure>
</div></section>
${v.inhalt?.length ? `<section class="abschnitt" aria-labelledby="inhalt-titel"><div class="w">${abKopf({ marke: 'Inhalt', h2: 'Was drin ist.', lead: `${pdf?.seiten ?? ''} Seiten mit Anleitung, ausgefülltem Beispiel und Bögen zum Ausfüllen${v.dateien.some((d) => d.art === 'xlsx') ? ', dazu eine Tabelle, die selbst rechnet' : ''}.`, id: 'inhalt-titel' })}<ol class="vorlage-inhalt erscheint">${v.inhalt.map((x) => `<li>${t(x)}</li>`).join('')}</ol></div></section>` : ''}
${(() => { const bs = v.baustein && BS_LISTE.find((x) => x.id === v.baustein); return bs ? `<section class="abschnitt eng" aria-label="Die ausführliche Fassung"><div class="w"><div class="risiko erscheint"><p class="etikett">Die ausführliche Fassung</p><p class="gruppe-titel">${e(bs.titel)} · <span data-mk="baustein:${bs.id}">${(bs.preis / 100).toLocaleString('de-DE')}\u00a0€</span> netto</p><p>${e(bs.kurz)}</p>${textlink(bs.seite, 'Baustein ansehen')}</div></div></section>` : ''; })()}
<section class="abschnitt" id="anfordern" aria-labelledby="anfordern-titel"><div class="w">${abKopf({ marke: 'Kostenlos', h2: 'Per E-Mail anfordern.', lead: 'Den Link zum Herunterladen bekommst du per E-Mail.', id: 'anfordern-titel' })}
<div class="anfordern erscheint">
<form class="anfordern-form" data-unterlage="${v.id}" novalidate hidden>
<p class="anfordern-vorab">Du bekommst den Link sofort, er gilt 7 Tage.</p>
<div class="anfordern-felder"><label><span>Vorname</span><input name="vorname" autocomplete="given-name" maxlength="60" required></label><label><span>E-Mail</span><input name="email" type="email" autocomplete="email" maxlength="160" required></label><label><span>Firma <small>freiwillig</small></span><input name="firma" autocomplete="organization" maxlength="120"></label></div>
<div class="anfordern-falle" aria-hidden="true"><label>Webseite <input name="webseite" tabindex="-1" autocomplete="off"></label></div>
<label class="anfordern-haken" data-newsletter hidden><input type="checkbox" name="newsletter"><span></span></label>
<p class="anfordern-hinweis">Wir nutzen deine Angaben, um dir den Link zu schicken, und legen deine Anfrage in unserem Kundensystem an. Werbung bekommst du nur, wenn du den Newsletter ankreuzt und bestätigst. Mehr im <a class="unterstrichen" href="/datenschutz/#vorlagen">Datenschutzhinweis</a>.</p>
<button class="knopf" type="submit">Vorlage per E-Mail anfordern ${PFEIL}</button>
<p class="anfordern-meldung" data-meldung role="status" aria-live="polite"></p>
</form>
<div class="anfordern-fertig" data-fertig hidden tabindex="-1"><p class="etikett">Ist unterwegs</p><p class="anfordern-fertig-text" data-fertig-text></p></div>
<p class="anfordern-ersatz" data-ersatz hidden>${ersatz}</p>
<noscript><p class="anfordern-ersatz">${ersatz}</p></noscript>
</div></div></section>
${weitere.length ? `<section class="abschnitt" aria-labelledby="weitere-titel"><div class="w">${abKopf({ marke: 'Vorlagen', h2: `Weitere Vorlagen: ${B[v.bereich].name}`, id: 'weitere-titel' })}<ul class="vorlagen-liste erscheint">${weitere.map((x) => vorlageZeile(x, false)).join('')}</ul><div class="knoepfe erscheint">${textlink('/kostenlos/#vorlagen', 'Alle Vorlagen')}</div></div></section>` : ''}
${schlussakt({ quelle: `vorlage_${v.id}`, bereich: v.bereich })}`,
    });
  }

  // ── Bausteine (Kevin 31.10.: „Bausteine, die sich die Leute für 100–300 € kaufen können … der Einstieg“) ──
  // Übersicht /bausteine/ und je Baustein eine Seite mit Vorschau, Inhalt und Bestellformular (js/bestellung.js → App /api/bestellung).
  // Lieferung erst nach Freigabe in MAKE OS. Preise netto aus inhalt/bausteine.json; ohne gebautes PDF gibt es den Baustein nicht.
  const BS = BS_LISTE;
  const BZ = F.bausteine ?? {};
  const euro = (cent) => `${(cent / 100).toLocaleString('de-DE', { minimumFractionDigits: cent % 100 ? 2 : 0, maximumFractionDigits: 2 })} €`;
  const bausteinUmfang = (b) => (b.paket ? `${b.teile.length} Bausteine · ${b.seiten} Seiten` : [`PDF · ${b.seiten} Seiten`, b.dateien.some((d) => d.art === 'xlsx') ? 'Tabelle für Excel' : null].filter(Boolean).join(' · '));
  const bausteinKarte = (b) => `<li class="preis-karte${b.paket ? ' einstieg' : ''}"><a href="${b.seite}">${b.paket ? '<span class="marke-einstieg">Spar-Paket</span>' : ''}<h3>${e(b.titel)}</h3><p class="karte-preis glanz"><span data-mk="baustein:${b.id}">${euro(b.preis)}</span></p><p class="karte-zusatz">netto${b.paket ? `, statt ${euro(b.einzelpreis)}` : ''} · ${e(bausteinUmfang(b))}</p><p class="karte-satz">${e(b.kurz)}</p><span class="textlink"><span>Ansehen und bestellen</span> ${PFEIL}</span></a></li>`;
  if (BS.length) {
    const bereiche = (q.bausteine.bereiche ?? []).filter((bb) => BS.some((b) => b.bereich === bb.id));
    const abAb = euro(Math.min(...BS.map((b) => b.preis)));
    neu('bausteine/index.html', {
      titel: 'Bausteine zum Selbermachen · MAKE Innovation',
      beschreibung: `Fertige Arbeitspakete aus unserer Arbeit, ab ${abAb.replace(' ', ' ')} netto: Vertrieb, Positionierung und KI im Team. Mit Anleitung, ausgefülltem Beispiel und Bögen, auf Rechnung.`,
      bildVorzeile: 'Bausteine',
      bildTitel: 'Bausteine zum Selbermachen.',
      woertlich: true,
      aktiv: 'leistungen',
      seitenTyp: 'CollectionPage',
      schema: [{ ...itemListe('Bausteine von MAKE Innovation', BS.map((b) => [b.seite, b.titel])), '@id': `${absolut('/bausteine/')}#bausteine` }],
      main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster">
<div class="erscheint">${brotkrumen([[null, 'Bausteine']])}${vorzeile('Bausteine')}<h1 id="held-titel" class="glanz">${titel('Bausteine.', 'Zum Selbermachen.')}</h1><p class="lead">${wort(BZ.lead ?? '')}</p>
<nav class="az breit" aria-label="Auf dieser Seite">${bereiche.map((bb) => `<a href="#bausteine-${bb.id}">${e(bb.name)}</a>`).join('')}<a href="#ablauf">So läuft es</a><a href="#bedingungen">Bedingungen</a></nav></div>
${regal(BS.filter((b) => !b.paket).map((b) => b.id).filter((id, i, l) => i === 0 || BS.find((b) => b.id === id).bereich !== BS.find((b) => b.id === l[i - 1]).bereich), 'Drei der Bausteine: Titelseiten')}
</div></section>
${bereiche.map((bb) => `<section class="abschnitt" id="bausteine-${bb.id}" aria-labelledby="bausteine-${bb.id}-titel"><div class="w">${abKopf({ marke: bb.name, h2: bb.satz, id: `bausteine-${bb.id}-titel` })}<ul class="preis-karten erscheint">${BS.filter((b) => b.bereich === bb.id).sort((x, y) => (y.paket ? 1 : 0) - (x.paket ? 1 : 0)).map(bausteinKarte).join('')}</ul></div></section>`).join('\n')}
<section class="abschnitt" id="ablauf" aria-labelledby="ablauf-titel"><div class="w">${abKopf({ marke: 'Bestellen', h2: 'So läuft es.', id: 'ablauf-titel' })}
${weg(BZ.ablauf ?? [], { etiketten: ['01', '02', '03'], label: 'So läuft die Bestellung' })}</div></section>
<section class="abschnitt" id="bedingungen" aria-labelledby="bedingungen-titel"><div class="w">${abKopf({ marke: 'Gut zu wissen', h2: 'Bedingungen auf einen Blick.', id: 'bedingungen-titel' })}
<div class="zwei-teile"><div class="erscheint"><dl class="daten">${[...(verkaeufer ? [['Verkäufer', `${verkaeufer.name}, stellt auch die Rechnung`]] : []), ...(BZ.bedingungen ?? [])].map(([k, v]) => `<div><dt>${e(k)}</dt><dd>${wort(v)}</dd></div>`).join('')}</dl></div><div class="erscheint"><p>${wort(BZ.bedingungen_hinweis ?? '')}</p><p class="leise klein-text">Die vollständigen Bestellbedingungen siehst du vor dem Absenden.</p></div></div></div></section>
${schlussakt({ quelle: 'bausteine_ende' })}`,
    });

    for (const b of BS) {
      const pfad = `bausteine/${b.id}/index.html`;
      const bild = b.paket ? b.teile[0].id : b.id;
      const brutto = Math.round(b.preis * 1.19);
      const ersatz = `Schreib uns kurz ${anfrageInline(`baustein-${b.id}`, `Bestellung: ${b.titel}`, 'über das Formular')} mit Firma und Rechnungsanschrift, wir schicken dir Rechnung und Download-Link.`;
      const weitere = BS.filter((x) => x.id !== b.id && x.bereich === b.bereich).slice(0, 3);
      const vorschau = b.paket
        ? regal(b.teile.map((x) => x.id), `Die ${b.teile.length} Bausteine im Paket`)
        : `<figure class="vorlage-blatt">${webpBild(`<img class="blatt-titel" src="/assets/bild/bausteine/${bild}-titel.jpg" width="640" height="905" alt="Titelseite: ${e(b.titel)}">`, '(max-width: 900px) 40vw, 260px')}${webpBild(`<img class="blatt-seite" fetchpriority="high" src="/assets/bild/bausteine/${bild}-seite.jpg" width="900" height="1273" alt="Seite ${b.vorschau_seite ?? 2} als Beispiel">`, '(max-width: 900px) 100vw, 480px')}<figcaption>Seite ${b.vorschau_seite ?? 2} von ${b.seiten} · Vorschau</figcaption></figure>`;
      const feld = (name, text, typ = 'text', pflicht = true, auto = '', breit = false) => `<label${breit ? ' class="breit"' : ''}><span>${e(text)}${pflicht ? '' : ' <small>freiwillig</small>'}</span><input name="${name}" type="${typ}"${auto ? ` autocomplete="${auto}"` : ''} maxlength="${name === 'email' ? 160 : 120}"${pflicht ? ' required' : ''}${name === 'land' ? ' value="Deutschland"' : ''}></label>`;
      neu(pfad, {
        titel: [`${b.titel}: Baustein · MAKE Innovation`, `${b.titel} · MAKE Innovation`, b.titel].find((x) => x.length <= 60),
        beschreibung: (() => {
          const preis = `${euro(b.preis).replace('\u00a0', ' ')} netto`;
          const wahl = [`${b.kurz} ${bausteinUmfang(b)}, ${preis}.`, `${b.kurz} ${bausteinUmfang(b)}, ${preis}, mit Anleitung, Beispiel und Bögen.`, `${b.titel}: ${bausteinUmfang(b)}, ${preis}, mit Anleitung, ausgefülltem Beispiel und Bögen zum Ausfüllen.`, `${b.titel}: ${preis}, mit Anleitung, ausgefülltem Beispiel und Bögen. Auf Rechnung, für Unternehmen.`].find((x) => x.length >= 110 && x.length <= 165);
          if (!wahl) throw new Error(`Baustein ${b.id}: keine Beschreibung mit 110–165 Zeichen — „kurz“ anpassen`);
          return wahl;
        })(),
        bildVorzeile: `Baustein · ${(q.bausteine.bereiche ?? []).find((x) => x.id === b.bereich)?.name ?? ''}`,
        bildTitel: b.titel,
        woertlich: true,
        aktiv: 'leistungen',
        schema: [{ '@type': 'Product', '@id': `${absolut(b.seite)}#baustein`, name: b.titel, description: String(b.text ?? b.kurz).replace(/\s+/g, ' ').trim(), brand: { '@id': ORG }, offers: { '@type': 'Offer', ...(verkaeufer ? { seller: { '@type': 'Organization', name: verkaeufer.name } } : {}), price: (b.preis / 100).toFixed(2), priceCurrency: 'EUR', availability: 'https://schema.org/InStock', url: absolut(b.seite), priceSpecification: { '@type': 'UnitPriceSpecification', price: (b.preis / 100).toFixed(2), priceCurrency: 'EUR', valueAddedTaxIncluded: false } } }],
        main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster">
<div class="erscheint">${brotkrumen([['/bausteine/', 'Bausteine'], [null, b.titel]])}${vorzeile(`Baustein · ${(q.bausteine.bereiche ?? []).find((x) => x.id === b.bereich)?.name ?? ''}`)}<h1 id="held-titel" class="glanz">${e(b.titel)}</h1><p class="lead">${wort(b.text ?? b.kurz)}</p>
<div class="baustein-preis"><b class="glanz" data-mk="baustein:${b.id}">${euro(b.preis)}</b><span>netto zzgl. 19 % USt${b.paket ? `, statt ${euro(b.einzelpreis)} einzeln` : ''} · ${e(bausteinUmfang(b))}</span></div>
<div class="knoepfe">${knopf('#bestellen', 'Auf Rechnung bestellen')}${textlink('/bausteine/', 'Alle Bausteine')}</div></div>
${vorschau}
</div></section>
${blick([['Für wen', b.fuer ?? null], ['Deine Zeit', b.dauer ?? null], ['Lieferung', 'Download-Link per E-Mail nach kurzer Prüfung, meist am selben Werktag']])}
${b.paket ? `<section class="abschnitt" aria-labelledby="teile-titel"><div class="w">${abKopf({ marke: 'Im Paket', h2: 'Vier Bausteine, die aufeinander aufbauen.', lead: `Einzeln kosten sie zusammen ${euro(b.einzelpreis)} netto.`, id: 'teile-titel' })}<ul class="preis-karten erscheint">${b.teile.map(bausteinKarte).join('').replace(/Ansehen und bestellen/g, 'Was drin ist')}</ul></div></section>` : ''}
${!b.paket && b.inhalt?.length ? `<section class="abschnitt" aria-labelledby="inhalt-titel"><div class="w">${abKopf({ marke: 'Inhalt', h2: 'Was drin ist.', lead: `${b.seiten} Seiten mit Anleitung, ausgefülltem Beispiel und Bögen zum Ausfüllen${b.dateien.some((d) => d.art === 'xlsx') ? ', dazu eine Tabelle, die selbst rechnet' : ''}.`, id: 'inhalt-titel' })}<ol class="vorlage-inhalt erscheint">${b.inhalt.map((x) => `<li>${wort(x)}</li>`).join('')}</ol></div></section>` : ''}
${b.ergebnis?.length ? `<section class="abschnitt" aria-labelledby="ergebnis-titel"><div class="w">${abKopf({ marke: 'Ergebnis', h2: 'Was du danach hast.', id: 'ergebnis-titel' })}<ul class="punkte erscheint">${b.ergebnis.map((x) => `<li>${wort(x)}</li>`).join('')}</ul></div></section>` : ''}
<section class="abschnitt" id="bestellen" aria-labelledby="bestellen-titel"><div class="w">${abKopf({ marke: 'Bestellen', h2: 'Auf Rechnung bestellen.', lead: 'Nur für Unternehmen. Rechnung und Download-Link schicken wir dir per E-Mail.', id: 'bestellen-titel' })}
<div class="anfordern bestellen erscheint">
<p class="bestell-verkaeufer" data-verkaeufer${verkaeufer ? '' : ' hidden'}>${verkaeufer ? `Vertragspartner und Rechnungssteller: ${wort(verkaeufer.name)}.${verkaeuferEigen ? ' <a class="unterstrichen" href="/impressum/#bausteine">Anschrift</a>' : ''}` : ''}</p>
<form class="anfordern-form bestell-form" data-baustein="${b.id}" novalidate hidden>
<p class="anfordern-vorab">Nach kurzer Prüfung bekommst du Rechnung und Download-Link, meist am selben Werktag. Der Link gilt 30 Tage.</p>
<div class="anfordern-felder bestell-felder">${feld('vorname', 'Vorname', 'text', true, 'given-name')}${feld('nachname', 'Nachname', 'text', true, 'family-name')}${feld('firma', 'Firma', 'text', true, 'organization', true)}${feld('email', 'E-Mail für Rechnung und Download', 'email', true, 'email', true)}${feld('strasse', 'Straße und Hausnummer', 'text', true, 'address-line1', true)}${feld('plz', 'PLZ', 'text', true, 'postal-code')}${feld('ort', 'Ort', 'text', true, 'address-level2')}${feld('land', 'Land', 'text', true, 'country-name')}${feld('ustid', 'USt-IdNr.', 'text', false)}${feld('telefon', 'Telefon', 'tel', false, 'tel')}</div>
<div class="anfordern-falle" aria-hidden="true"><label>Webseite <input name="webseite" tabindex="-1" autocomplete="off"></label></div>
<div class="bestell-summe"><span>${e(b.titel)}</span><b data-summe>${euro(b.preis)} netto + 19 % USt = ${euro(brutto)}</b></div>
<label class="anfordern-haken"><input type="checkbox" name="unternehmer"><span>Ich bestelle für mein Unternehmen, nicht als Verbraucher.</span></label>
<div class="bestell-bedingungen" data-bedingungen hidden></div>
<label class="anfordern-haken"><input type="checkbox" name="bedingungen"><span>Ich habe die Bestellbedingungen gelesen und stimme ihnen zu.</span></label>
<p class="anfordern-hinweis">Deine Angaben nutzen wir für Bestellung, Rechnung und Lieferung. Mehr im <a class="unterstrichen" href="/datenschutz/#bausteine">Datenschutzhinweis</a>.</p>
<button class="knopf" type="submit">Kostenpflichtig bestellen ${PFEIL}</button>
<p class="anfordern-meldung" data-meldung role="status" aria-live="polite"></p>
</form>
<div class="anfordern-fertig" data-fertig hidden tabindex="-1"><p class="etikett">Bestellung eingegangen</p><p class="anfordern-fertig-text" data-fertig-text></p></div>
<p class="anfordern-ersatz" data-ersatz hidden>${ersatz}</p>
<noscript><p class="anfordern-ersatz">${ersatz}</p></noscript>
</div></div></section>
${weitere.length ? `<section class="abschnitt" aria-labelledby="weitere-titel"><div class="w">${abKopf({ marke: 'Bausteine', h2: 'Passt dazu.', id: 'weitere-titel' })}<ul class="preis-karten erscheint">${weitere.map(bausteinKarte).join('')}</ul></div></section>` : ''}
${schlussakt({ quelle: `baustein_${b.id}`, bereich: b.bereich })}`,
      });
    }
  }

  if (Z) {
    neu('kostenlos/zahlen/index.html', {
      seo: 'zahlen',
      bildVorzeile: 'Kostenlos · Zahlen',
      bildTitel: 'Zahlen zu Vertrieb, Sichtbarkeit und KI.',
      aktiv: 'kostenlos',
      seitenTyp: 'CollectionPage',
      main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster einspaltig">
<div class="erscheint">${brotkrumen([['/kostenlos/', 'Kostenlos'], [null, 'Zahlen']])}${vorzeile(`Stand ${datum(Z.stand)}`)}<h1 id="held-titel" class="glanz">${titel(K.zahlen.titel)}</h1><p class="lead">${t(K.zahlen.lead)}</p></div>
</div></section>
${BEREICHE.map((k) => { const liste = Z.zahlen.filter((z) => z.bereich === k); return liste.length ? `<section class="abschnitt" aria-labelledby="zahlen-${k}"><div class="w">${abKopf({ marke: B[k].name, nr: B[k].nr, h2: B[k].paar, id: `zahlen-${k}` })}<div class="zahlen-raster kacheln">${liste.map(zahlKachel).join('')}</div></div></section>` : ''; }).join('\n')}
<section class="abschnitt" aria-labelledby="zahlen-hinweis"><div class="w"><p class="leise klein-text erscheint" id="zahlen-hinweis">Wir geben die Zahlen so wieder, wie die Herausgeber sie veröffentlicht haben. Der Link führt jeweils zur Quelle. Die Zahlen beziehen sich auf Deutschland, wo nicht anders genannt. Zahlen verschiedener Quellen können voneinander abweichen, weil sie unterschiedliche Unternehmensgrößen und Begriffe zählen.</p></div></section>
${schlussakt({ quelle: 'zahlen_ende' })}`,
    });
  }

  // ── Einstiegsseiten (Kevin 30.10.: „hinter den beiden Einstiegen eine eigene Seite, nicht direkt zu den Preisen“) ──
  if (F.einstiege) {
    const einZeile = (z) => {
      const a = z.angebot ? angebot(z.angebot) : null;
      const gruppe = z.gruppe ? produkteIn('sichtbarkeit').filter((x) => x.gruppe === z.gruppe) : null;
      const [h, n, p, pa] = a ? [produktPfad(a), F.kurznamen[a.id] ?? a.name.replace(/ S, M, L$/, ''), preisKurz(a), a] : gruppe ? [zielAdresse(z.ziel), z.name, preisKurz(gruppe[0]), gruppe[0]] : [zielAdresse(z.ziel), z.name, z.preis, null];
      return `<li><a href="${h}"><span class="wl-lage">${t(z.lage)}</span><span class="wl-ziel"><b>${e(n)}</b><span>${mkPreis(pa, p)}</span></span>${PFEIL}</a></li>`;
    };
    const SEITEN = [
      { id: 'markt', pfad: 'in-den-markt', bild: 'produkt-umsatz', bereiche: ['sichtbarkeit', 'vertrieb'], schritte: F.einstiege.markt.schritte },
      { id: 'unternehmen', pfad: 'ins-unternehmen', bild: 'inseln', bereiche: ['innovation'], schritte: B.innovation.felder },
    ];
    for (const s of SEITEN) {
      const x = F.einstiege[s.id];
      const tuer = F.tueren.find((d) => d.id === s.id);
      const momente = (F.bekannt.gruppen ?? []).filter((g) => s.bereiche.includes(g.bereich)).flatMap((g) => g.momente);
      const checkKnoepfe = x.checks.map(([thema, text], i) => knopf(thema === 'innovation' ? check(`${s.pfad}_check`) : checkThema(thema, `${s.pfad}_check`), text, i ? 'zweit' : '')).join('');
      neu(`${s.pfad}/index.html`, {
        seo: s.pfad,
        bildVorzeile: tuer.etikett,
        bildTitel: `${x.titel} ${x.ruhig}`,
        main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster">
<div class="erscheint">${brotkrumen([[null, tuer.etikett]])}${vorzeile(tuer.etikett)}<h1 id="held-titel" class="glanz">${titel(x.titel, x.ruhig)}</h1><p class="lead">${t(x.lead)}</p>
<div class="knoepfe">${erstKnopf()}${textlink('#einstieg', 'Womit anfangen')}</div></div>
${buehne(s.bild, VIDEOS[s.pfad])}
</div></section>

<section class="abschnitt" aria-labelledby="merken-titel"><div class="w">${abKopf({ marke: 'Dein Alltag', h2: x.merken, lead: 'Diese Situationen schildern uns Gründer und Geschäftsführer immer wieder.', id: 'merken-titel' })}
<ul class="momente erscheint">${momente.map((m) => `<li>${t(m)}</li>`).join('')}</ul></div></section>

<section class="abschnitt" aria-labelledby="schritte-titel"><div class="w">${abKopf({ marke: 'So gehen wir vor', h2: x.schritte_titel, id: 'schritte-titel' })}
${raster(s.schritte.map((y) => ({ titel: y.titel, text: y.text })), Math.min(4, s.schritte.length))}
<div class="zwei-teile belege-paar">${x.zahlen.map((id) => zahlKarte(zahlVon(id))).join('')}</div></div></section>

<section class="abschnitt" id="einstieg" aria-labelledby="einstieg-titel"><div class="w">${abKopf({ marke: 'Womit anfangen?', h2: F.wegweiser.titel, lead: F.wegweiser.lead, id: 'einstieg-titel' })}
<ul class="wl erscheint">${F.wegweiser[s.id].map(einZeile).join('')}</ul>
<p class="satz-unter erscheint">Nichts dabei? ${textlink(erstLink(), 'Erzähl uns im Erstgespräch, worum es geht')}</p></div></section>

<section class="abschnitt" aria-labelledby="check-titel"><div class="w">${abKopf({ marke: 'Kostenlos', h2: 'Wo stehst du?', lead: x.check_satz, id: 'check-titel' })}
<div class="knoepfe erscheint">${checkKnoepfe}</div></div></section>

${wissenAbschnitt(artikelZu((a) => s.bereiche.includes(a.bereich)).slice(0, 4), 'Zum Weiterlesen')}

${schlussakt({ quelle: `${s.pfad}_ende`, bereich: s.id === 'unternehmen' ? 'innovation' : undefined })}`,
      });
    }
  }

  for (const a of W.artikel) {
    const b = B[a.bereich];
    const pfad = `wissen/${a.id}/index.html`;
    const url = absolut(artikelPfad(a));
    const genutzt = new Set();
    const teile = a.abschnitte.map((x) => abschnittHtml(x, genutzt, a.bereich)).join('\n');
    const quellenListe = [...genutzt].map(quelleVon);
    const angebote = a.angebote.map(angebot).filter(Boolean);
    const weiter = a.weiter.map((id) => W.artikel.find((x) => x.id === id)).filter(Boolean);
    neu(pfad, {
      titel: a.seo_titel.length + ' · MAKE Innovation'.length <= 60 ? `${a.seo_titel} · MAKE Innovation` : a.seo_titel,
      beschreibung: a.beschreibung,
      bildVorzeile: `${a.leitfaden ? 'Leitfaden' : 'Wissen'} · ${b.name}`,
      bildTitel: a.titel,
      aktiv: 'kostenlos',
      artikel: { veroeffentlicht: a.veroeffentlicht, aktualisiert: a.aktualisiert, autor: autor.name },
      schema: [{
        '@type': 'Article', '@id': `${url}#artikel`, headline: a.titel, description: klar(a.beschreibung), abstract: klar(a.kurz),
        image: absolut(`/assets/bild/og/${bildName(pfad)}.png`), datePublished: a.veroeffentlicht, dateModified: a.aktualisiert,
        author: { '@id': personId(autor) }, publisher: { '@id': ORG }, mainEntityOfPage: { '@id': `${url}#webseite` }, inLanguage: 'de-DE',
        articleSection: b.name, wordCount: klar(artikelText(a)).split(/\s+/).length, timeRequired: `PT${lesezeit(a)}M`,
        ...(quellenListe.length ? { citation: quellenListe.map((q) => ({ '@type': 'CreativeWork', name: q.quelle, url: q.link })) } : {}),
        ...(angebote.length ? { mentions: angebote.map((x) => ({ '@type': 'Service', name: x.name, url: absolut(produktPfad(x)) })) } : {}),
      }],
      main: `<section class="held artikel-held" aria-labelledby="held-titel"><div class="w held-raster einspaltig">
<div class="erscheint">${brotkrumen([['/kostenlos/', 'Kostenlos'], [null, a.titel]])}${vorzeile(`${a.leitfaden ? 'Leitfaden · ' : ''}${b.name} · ${lesezeit(a)} Minuten Lesezeit`)}<h1 id="held-titel" class="glanz">${e(a.titel)}</h1>
<p class="autor-zeile">Von <a class="unterstrichen" href="/ueber-uns/#${personAnker(autor)}">${e(autor.name)}</a>, ${e(autor.rolle)} · <time datetime="${a.aktualisiert}">${e(datum(a.aktualisiert))}</time></p></div>
</div></section>

<section class="abschnitt" aria-label="Artikel"><div class="w artikel-raster">
<nav class="inhaltsangabe" aria-label="Inhalt dieses Artikels"><p class="etikett">Inhalt</p><ol>${a.abschnitte.map((x) => `<li><a href="#${slug(x.h)}">${e(x.h)}</a></li>`).join('')}</ol></nav>
<article class="artikel">
${kurzGesagt(a.kurz)}
${teile}
${a.vorlagen?.length ? `<aside class="artikel-mitnehmen erscheint" aria-labelledby="mitnehmen-titel"><p class="etikett" id="mitnehmen-titel">Zum Mitnehmen · kostenlos</p><ul class="vorlagen-liste">${a.vorlagen.map(vorlageVon).map((v) => vorlageZeile(v, false)).join('')}</ul></aside>` : ''}
${(() => { const c = checkZuBereich(a.bereich, `wissen_${a.id}`); return c ? `<aside class="artikel-check erscheint" aria-label="${e(c.name)}"><p class="etikett">Kostenlos · ${c.minuten} Minuten</p><p class="artikel-check-titel">${e(c.name)}</p><p>${e(c.text)}</p>${knopf(c.href, `${c.name} starten`)}</aside>` : ''; })()}
${quellenListe.length ? `<section class="quellen" aria-labelledby="quellen-titel"><h2 id="quellen-titel">Quellen</h2><ol>${quellenListe.map((q) => `<li><a href="${e(q.link)}" rel="noopener" target="_blank">${e(q.quelle)}</a></li>`).join('')}</ol></section>` : ''}
</article>
</div></section>

${fragen(a.fragen.map((x) => frageAus(x, a.bereich)), 'Fragen zum Thema')}
<section class="abschnitt" aria-labelledby="passend-titel"><div class="w">${abKopf({ marke: 'Angebote', h2: 'Passende Angebote', id: 'passend-titel' })}${angebotZeilen(angebote)}${netto}</div></section>
${weiter.length ? `<section class="abschnitt" aria-labelledby="weiter-titel"><div class="w">${abKopf({ marke: 'Weiterlesen', h2: 'Mehr zum Thema', id: 'weiter-titel' })}${wissenListe(weiter)}</div></section>` : ''}
${schlussakt({ quelle: `wissen_${a.id}_ende`, bereich: a.bereich })}`,
    });
  }

  // ── Begriffe von A bis Z ──
  {
    const sortiert = [...W.begriffe].sort((x, y) => x.name.localeCompare(y.name, 'de'));
    const buchstabe = (n) => (/^\d/.test(n) ? '0–9' : n[0].toLocaleUpperCase('de').replace('Ä', 'A').replace('Ö', 'O').replace('Ü', 'U'));
    const gruppen = [];
    for (const x of sortiert) { const g = buchstabe(x.name); const da = gruppen.find((y) => y.g === g); if (da) da.liste.push(x); else gruppen.push({ g, liste: [x] }); }
    const BASIS_B = absolut('/begriffe/');
    neu('begriffe/index.html', {
      seo: 'begriffe',
      bildVorzeile: 'Begriffe von A bis Z',
      bildTitel: 'Vertrieb, Sichtbarkeit und KI, kurz erklärt.',
      aktiv: 'kostenlos',
      schema: [{ '@type': 'DefinedTermSet', '@id': `${BASIS_B}#begriffe`, name: 'Begriffe aus Vertrieb, Sichtbarkeit und KI', inLanguage: 'de-DE', hasDefinedTerm: sortiert.map((x) => ({ '@type': 'DefinedTerm', '@id': `${BASIS_B}#${x.id}`, name: x.name, description: klar(x.text), url: `${BASIS_B}#${x.id}`, inDefinedTermSet: { '@id': `${BASIS_B}#begriffe` } })) }],
      main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster einspaltig">
<div class="erscheint">${brotkrumen([['/kostenlos/', 'Kostenlos'], [null, 'Begriffe']])}${vorzeile('Begriffe von A bis Z')}<h1 id="held-titel" class="glanz">${titel('Begriffe,', 'kurz erklärt.')}</h1><p class="lead">Die Wörter, die in Vertrieb, Sichtbarkeit und bei der Einführung von KI immer wieder fallen. So, wie wir sie verwenden.</p>
<nav class="az" aria-label="Buchstaben">${gruppen.map((g) => `<a href="#b-${slug(g.g)}">${e(g.g)}</a>`).join('')}</nav></div>
</div></section>
<section class="abschnitt" aria-label="Begriffe"><div class="w"><div class="begriffe erscheint">
${gruppen.map((g) => `<section class="begriff-gruppe" aria-labelledby="b-${slug(g.g)}"><h2 class="buchstabe" id="b-${slug(g.g)}">${e(g.g)}</h2><dl>${g.liste.map((x) => `<div id="${x.id}"><dt>${e(x.name)}</dt><dd><p>${t(x.text)}</p>${x.link ? textlink(zielAdresse(x.link), ansehenText(zielAdresse(x.link))) : ''}</dd></div>`).join('')}</dl></section>`).join('\n')}
</div></div></section>
${schlussakt({ quelle: 'begriffe_ende' })}`,
    });
  }

  // ── Häufige Fragen: alle an einem Ort ──
  {
    // Fragen aus den Produktblättern; was nur für ein Angebot gilt, sagt die Frage hier dazu (sonst liest man es für beide Mandate).
    const UMBENANNT = { 'Wie viel Zeit kostet mich das?': 'Wie viel Zeit kostet mich der Head of Sales?', 'Wie viel Zeit bringt ihr ein?': 'Wie viel Zeit bringt ihr beim Chief Sales Officer ein?', 'Stellt ihr unsere Vertriebler ein?': 'Stellt ihr als CSO unsere Vertriebler ein?', 'Kann ich später zum Head of Sales wechseln?': 'Kann ich vom CSO zum Head of Sales wechseln?', 'Was passiert am Ende?': 'Was passiert am Ende des CSO-Mandats?' };
    const ausBlatt = (id, ausser) => produktBlatt(angebot(id)).fragen.filter((f) => !ausser.test(f.frage)).map((f) => ({ f: UMBENANNT[f.frage] ?? f.frage, a: f.antwort }));
    const eventFragenAlle = [...F.fragen_bereiche.events.neu, ...F.events.abend.fragen];
    const gruppen = [
      ['vorab', 'Bevor du fragst', F.einwaende],
      ['einstieg', 'Einstieg und Innovations-Check', faqVon(seite.check_faq)],
      ['sichtbarkeit', 'Social Media, Video und Websites', [...F.fragen_bereiche.sichtbarkeit.neu, ...faqVon(['wie-schnell-ist-meine-homepage-fertig', 'kann-ich-spaeter-auf-ein-groesseres', 'sind-eure-videos-ki-generiert']), ...ausBlatt('homepage-story', /Wie schnell|größeres Paket/), ...ausBlatt('video-serie', /Kundenstimmen-Videos/)]],
      ['pr', 'PR & Auftritte', F.fragen_bereiche['pr-kommunikation'].neu],
      ['vertrieb', 'Vertrieb', [...F.fragen_bereiche.vertrieb.neu, ...zuschneiden(faqVon(['was-ist-der-unterschied-zwischen-head', 'was-kostet-der-tagesworkshop-und-was']), 'vertrieb'), ...ausBlatt('head-of-sales', /Unterschied/), ...ausBlatt('cso', /Unterschied|Investoren/)]],
      ['ki-agenten', 'KI-Agenten', F.ki_agenten.fragen],
      ['innovation', 'KI im Unternehmen', F.fragen_bereiche.innovation.neu],
      ['events', F.events.abend.name, eventFragenAlle],
      ['vertraege', 'Preise und Verträge', faqVon(['sind-die-preise-netto', 'gibt-es-rabatt', 'wie-lange-laufen-die-vertraege'])],
    ];
    START.faq = gruppen.flatMap(([k, n, liste]) => liste.map((x) => ({ frage: klar(x.f), antwort: klar(x.a), bereich: k, gruppe: n })));
    seiten.nexoFragen = fragenDatei(START.faq.map((x) => ({ frage: x.frage, antwort: x.antwort, href: `/fragen/#fragen-${x.bereich}` })), 'bauen.mjs (fokus.json)'); // Fragen tippen: js/nexo-fragen.json
    neu('fragen/index.html', {
      seo: 'fragen',
      bildVorzeile: 'Häufige Fragen',
      bildTitel: 'Was du vor dem ersten Gespräch wissen willst.',
      aktiv: 'kostenlos',
      main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster einspaltig">
<div class="erscheint">${brotkrumen([['/kostenlos/', 'Kostenlos'], [null, 'Häufige Fragen']])}${vorzeile('Häufige Fragen')}<h1 id="held-titel" class="glanz">${titel('Häufige Fragen.', 'Kurz beantwortet.')}</h1><p class="lead">Was Gründer und Entscheider uns vor dem ersten Gespräch fragen. Fehlt deine Frage, ${anfrageInline('frage', 'Frage', 'schreib uns')}.</p>
<nav class="az breit" aria-label="Themen">${gruppen.map(([k, n]) => `<a href="#fragen-${k}">${e(n)}</a>`).join('')}</nav></div>
</div></section>
${gruppen.map(([k, n, liste]) => fragen(liste, n, { id: `fragen-${k}`, marke: 'Fragen', hinweis: false })).join('\n')}
${schlussakt({ quelle: 'fragen_ende' })}`,
    });
  }

  // ── Preise: alles auf einer Seite ──
  {
    const frei = [[erstLink(), F.erstgespraech.name, '30 Minuten per Video. Wir klären, ob und womit wir helfen können.'], ['/kostenlos/#checks', 'Zwei Checks', 'Sichtbarkeit und Vertrieb in einem, Innovation im anderen. Ergebnis sofort.'], ['/events/', F.events.abend.name, 'Jeden Monat in Berlin. Auf Einladung, für Gäste und Kunden kostenlos.']];
    const AB = F.events.abend;
    const partner = angebot('abendpartner');
    const angeboteAlle = [...BEREICHE.flatMap(produkteIn), partner];
    // Karten statt Tabellen (31.10., Prüfung Gestaltung): je Angebot Name, Preis, ein Satz, drei Punkte. Der Einstieg je Bereich ist markiert.
    const EINSTIEG = { sichtbarkeit: 'positionierung', vertrieb: 'tagesworkshop' };
    const karte = (a, k) => {
      const pb = produktBlatt(a);
      const pkt = (a.enthalten ?? pb?.immer ?? pb?.bausteine?.map((x) => x.name) ?? a.stufen?.map((x) => `${stufenName(a)} ${x.name} · ${stufenPreis(a, x)}`) ?? []).slice(0, 3);
      return `<li class="preis-karte${EINSTIEG[k] === a.id ? ' einstieg' : ''}"><a href="${paketPfad(a)}">${EINSTIEG[k] === a.id ? '<span class="marke-einstieg">Guter Einstieg</span>' : ''}<h3>${e(F.titel_h1?.[a.id] ?? a.name)}${bald(a) ? ' <span class="marke-bald">Bald</span>' : ''}</h3><p class="karte-preis glanz">${mkPreis(a, preisKurz(a))}</p><p class="karte-zusatz">${e(bald(a) ? 'Festpreis mit klarem Umfang, vorab vereinbart' : [a.preis_zusatz, F.umfang[a.id]].filter(Boolean).join(' · '))}</p><p class="karte-satz">${t(F.kurztexte[a.id] ?? pb?.versprechen ?? a.fuer_wen ?? '')}</p>${pkt.length ? punkte(pkt) : ''}<span class="textlink"><span>${e(paketText(a))}</span> ${PFEIL}</span></a></li>`;
    };
    const karten = (liste, k) => `<ul class="preis-karten erscheint">${liste.map((a) => karte(a, k)).join('')}</ul>`;
    // Reihenfolge der Preisseite (Kevin 31.10.: „Innovation muss immer im Fokus sein … gerade können wir am besten Sales verkaufen, danach
    // Homepages und Erklärvideos, also Sichtbarkeit“): Innovation oben als Fokus-Block, dann Vertrieb, dann Sichtbarkeit; Kostenlos unten.
    // Gilt NUR hier — der Rest der Website behält 01 Sichtbarkeit · 02 Vertrieb · 03 Innovation.
    const PREISE_REIHE = ['innovation', 'vertrieb', 'sichtbarkeit'];
    const rolleKarte = (h, n, preis, z) => `<li class="preis-karte"><a href="${h}"><h3>${e(n)}</h3><p class="karte-preis">${e(preis)}</p><p class="karte-satz">${t(z)}</p><span class="textlink"><span>Mehr erfahren</span> ${PFEIL}</span></a></li>`;
    const freiKarte = (h, n, z) => `<li class="preis-karte"><a href="${h}"><h3>${e(n)}</h3><p class="karte-preis">kostenlos</p><p class="karte-satz">${e(z)}</p><span class="textlink"><span>Mehr erfahren</span> ${PFEIL}</span></a></li>`;
    const kondition = (x) => { const [k, ...v] = String(x).split(': '); return v.length ? `<div><dt>${e(k)}</dt><dd>${t(v.join(': '))}</dd></div>` : `<div><dt>${/Nutzungsrecht/.test(x) ? 'Nutzungsrecht' : /netto/.test(x) ? 'Preise' : 'Allgemein'}</dt><dd>${t(x)}</dd></div>`; };
    neu('preise/index.html', {
      seo: 'preise',
      aktiv: 'leistungen',
      bildVorzeile: 'Preise',
      bildTitel: 'Alle Preise auf einen Blick. Fest und netto.',
      schema: [{ '@type': 'OfferCatalog', '@id': `${absolut('/preise/')}#katalog`, name: 'Preise von MAKE Innovation', numberOfItems: angeboteAlle.length, itemListElement: angeboteAlle.filter((a) => !bald(a)).flatMap((a) => [angebotDaten(a)].flat().map((o) => ({ ...o, itemOffered: { '@type': 'Service', name: a.name, url: absolut(produktPfad(a)) } }))) }],
      main: `<section class="held" aria-labelledby="held-titel"><div class="w held-raster">
<div class="erscheint">${brotkrumen([[null, 'Preise']])}${vorzeile('Preise')}<h1 id="held-titel" class="glanz">${titel('Alle Preise.', 'Offen und netto.')}</h1><p class="lead">Jeder Preis gilt für den beschriebenen Umfang. Den genauen Festpreis bekommst du vor dem Start schriftlich, ohne Abrechnung nach Stunden. Pakete und Details der Angebote stehen bei MAKE Studios und MAKE Revenue, die von MAKE Innovation hier bei uns.</p>
<p class="paket-hinweis erscheint">${t(KURZ.paket_selbst.text)} ${textlink('/?fahrt=1#top', KURZ.paket_selbst.knopf)}</p>
<nav class="az breit" aria-label="Auf dieser Seite">${PREISE_REIHE.map((k) => `<a href="#preise-${k}">${e(bn(k))}</a>`).join('')}<a href="#preise-events">Events</a>${BS_LISTE.length ? '<a href="#preise-bausteine">Bausteine</a>' : ''}<a href="#kostenlos-titel">Kostenlos</a><a href="#konditionen-titel">Konditionen</a></nav></div>
${buehne('festpreis', VIDEOS.preise)}
</div></section>
<section class="abschnitt dunkel preis-fokus" aria-labelledby="preise-innovation"><div class="w">${abKopf({ marke: 'Unser Ziel · Innovation', h2: 'Wir rücken Innovation in den Fokus.', lead: `${B.innovation.satz} Der Weg dorthin führt oft über Vertrieb und Sichtbarkeit, deshalb stehen diese Preise gleich darunter.`, id: 'preise-innovation' })}
<ul class="preis-karten erscheint"><li class="preis-karte einstieg"><a href="${check('preise_fokus')}"><span class="marke-einstieg">Guter Einstieg</span><h3>Innovations-Check</h3><p class="karte-preis">kostenlos</p><p class="karte-satz">Wo dein Unternehmen bei Strategie, KI im Alltag, Abläufen, Daten und Team steht, im Vergleich mit deiner Branche.</p>${punkte(['Kurz: 20 Fragen in rund 10 Minuten, Ergebnis sofort', 'Ausführlich: rund 25 Minuten, Bericht per E‑Mail', 'Danach: das kostenlose Erstgespräch'])}<span class="textlink"><span>Check starten</span> ${PFEIL}</span></a></li>${karten(produkteIn('innovation'), 'innovation').replace(/^<ul class="preis-karten erscheint">|<\/ul>$/g, '')}</ul></div></section>
${PREISE_REIHE.filter((k) => k !== 'innovation').map((k) => `<section class="abschnitt" aria-labelledby="preise-${k}"><div class="w">${abKopf({ marke: bn(k), h2: B[k].paar, lead: F.angebote_lead[k], id: `preise-${k}` })}
${gruppenIn(k).map((g, _, alle) => `${alle.length > 1 && g.name ? `<h3 class="gruppe-titel">${e(g.name)}</h3>` : ''}${karten(g.liste, k)}`).join('\n')}${k === 'sichtbarkeit' ? `<h3 class="gruppe-titel">Dazu buchbar</h3><dl class="daten erscheint">${inhalt.zusatzoptionen.map((z) => `<div><dt>${e(z.name)}<span class="leise">${e(z.fuer)}: ${e(z.leistung)}</span></dt><dd>${e(z.preis)}</dd></div>`).join('')}${aufAnfrage('sichtbarkeit')}</dl>` : ''}</div></section>`).join('\n')}
<section class="abschnitt" aria-labelledby="preise-events"><div class="w">${abKopf({ marke: AB.preise.marke, h2: AB.preise.titel, lead: AB.preise.lead, id: 'preise-events' })}
<ul class="preis-karten erscheint">${rolleKarte('/events/', AB.tabelle.kopf[1], 'kostenlos', AB.preise.gast)}${karte(partner, 'events')}</ul></div></section>
${BS_LISTE.length ? `<section class="abschnitt" id="preise-bausteine" aria-labelledby="preise-bausteine-titel"><div class="w">${abKopf({ marke: 'Einzeln kaufen', h2: 'Bausteine zum Selbermachen.', lead: `Teile aus unserer Arbeit als fertiges Paket: Anleitung, ausgefülltes Beispiel, Bögen. Ab ${(Math.min(...BS_LISTE.map((b) => b.preis)) / 100).toLocaleString('de-DE')}\u00a0€ netto, auf Rechnung.`, id: 'preise-bausteine-titel' })}<ul class="preis-karten erscheint">${[BS_LISTE.find((b) => b.paket), ...BS_LISTE.filter((b) => !b.paket).sort((x, y) => x.preis - y.preis).slice(0, 1), BS_LISTE.find((b) => b.bereich === 'innovation')].filter((b, i, l) => b && l.indexOf(b) === i).map(bausteinKarte).join('')}</ul><div class="knoepfe erscheint">${textlink('/bausteine/', `Alle ${BS_LISTE.length} Bausteine`)}</div></div></section>` : ''}
<section class="abschnitt" aria-labelledby="kostenlos-titel"><div class="w">${abKopf({ marke: 'Der Einstieg', h2: 'Kostenlos', lead: 'Erstgespräch, Innovations-Check und das Gespräch danach kosten nichts und verpflichten zu nichts.', id: 'kostenlos-titel' })}
<ul class="preis-karten frei erscheint">${frei.map(([h, n, z]) => freiKarte(h, n, z)).join('')}</ul></div></section>
<section class="abschnitt" aria-labelledby="konditionen-titel"><div class="w">${abKopf({ marke: 'Gut zu wissen', h2: 'Zahlung und Konditionen', id: 'konditionen-titel' })}
<div class="zwei-teile"><div class="erscheint"><dl class="daten">${inhalt.konditionen.map(kondition).join('')}</dl></div><div class="erscheint"><p>${t(F.preise_nebenkosten)}</p><p class="leise klein-text">Unsere Angebote richten sich an Unternehmen.</p></div></div></div></section>
${schlussakt({ quelle: 'preise_ende' })}`,
    });
  }

  // ── Dateien für Suchmaschinen und KI-Suchen ──
  const htmlSeiten = seiten.filter((s) => s.pfad.endsWith('.html') && s.pfad !== '404.html' && !s.noindex);
  seiten.push({
    pfad: 'robots.txt', datei: true,
    html: SEO.oeffentlich
      ? `User-agent: *\nAllow: /\n\nSitemap: ${absolut('/sitemap.xml')}\n`
      : '# Vorschau: noch nicht für Suchmaschinen freigegeben.\nUser-agent: *\nDisallow: /\n',
  });
  seiten.push({
    pfad: 'sitemap.xml', datei: true,
    html: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${htmlSeiten.map((s) => `<url><loc>${absolut(webPfad(s.pfad))}</loc><lastmod>${s.geaendert}</lastmod></url>`).join('\n')}\n</urlset>\n`,
  });
  seiten.push({
    pfad: 'site.webmanifest', datei: true,
    html: `${JSON.stringify({ name: F.marke.name, short_name: 'MAKE Innovation', description: klar(F.marke.beschreibung), lang: 'de', start_url: '/', display: 'browser', background_color: '#F6F4F0', theme_color: '#F6F4F0', icons: [{ src: '/assets/bild/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/assets/bild/icon-512.png', sizes: '512x512', type: 'image/png' }] }, null, 2)}\n`,
  });
  seiten.push({ pfad: `${SEO.indexnow}.txt`, datei: true, html: `${SEO.indexnow}\n` });

  // llms.txt (Vorschlag llmstxt.org): kurzer Wegweiser für KI-Assistenten, dazu llms-full.txt mit allen Inhalten als Klartext.
  const mdLink = (n, p) => `[${n}](${absolut(p)})`;
  const angebotMd = (a) => `- ${mdLink(a.name, produktPfad(a))}: ${bald(a) ? 'bald, Anfrage schon jetzt möglich, Preis auf Anfrage' : `ab ${erster(a)} netto${a.preis_zusatz ? ` (${klar(a.preis_zusatz)})` : ''}`}. ${klar(F.kurztexte[a.id] ?? produktBlatt(a)?.versprechen ?? a.fuer_wen ?? '')}${bald(a) ? ' Startet in Kürze.' : ''}${a.stufen?.every((x) => x.punkte) ? ` Pakete: ${a.stufen.map((x) => `${x.name} ${stufenPreis(a, x)} (${x.punkte.join(', ')})`).join('; ')}.` : ''}`;
  // Fokus Abend als Klartext: dieselben Angaben wie auf /events/.
  const AB = F.events.abend;
  const abendMd = `${AB.name}: ${klar(AB.ruhig)} ${klar(AB.lead)} ${AB.regeln.join('. ')}.\n\nAblauf: ${AB.ablauf.zeilen.map(([w, n, z]) => `${w} ${n}${z ? ` ${z}` : ''}`).join(' · ')}.\n\nRollen:\n${AB.tabelle.kopf.slice(1).map((r, i) => `- ${r}: ${AB.tabelle.zeilen.map(([m, ...w]) => `${m}: ${klar(w[i])}`).join('; ')}`).join('\n')}\n\n${klar(AB.tabelle.hinweis)}`;
  const faktenMd = [...F.fakten, ['Betreiber', `${anbieter.name}, ${anbieter.adresse.map(klar).join(', ')}`], ['Kontakt', seite.kontakt.mail]].map(([k, v]) => `- ${k}: ${klar(v)}`).join('\n');
  const familieMd = `${klar(FAM.dach_satz)}\n\n${FAM.marken.map((m) => `- [${m.name}](${m.url}): ${klar(m.satz)} Thema: ${m.thema}. Preise und Umfang der Angebote stehen auf dieser Website.`).join('\n')}\n- ${F.marke.name}: KI, Abläufe, Daten, Software und der Innovations-Check, dazu die Preise aller Angebote.`;
  // Leistungen in der Ordnung der Website (28.11.): MAKE Studios (sichtbar werden), MAKE Revenue (planbar verkaufen), MAKE Innovation (KI-Agenten und Umsetzung), Community. PR gehört zu MAKE Studios.
  const bereichMd = (name, nutzen, kurzText, zeilen, marke) => `### ${name}${nutzen ? `: ${nutzen}` : ''}\n\n${marke ? `Dieses Thema liefert die Marke [${marke.name}](${marke.url}).\n\n` : ''}${klar(kurzText)}\n\n${zeilen}`;
  const KI = F.ki_agenten;
  const leistungenMd = [
    ...BEREICHE.map((k) => bereichMd(bn(k), nutzenVon(k), B[k].kurz, `${k === 'sichtbarkeit' ? `Drei Themen: ${B.sichtbarkeit.themen.map((th) => th.name).join(' · ')}.\n` : ''}${k === 'innovation' ? `- ${mdLink('KI-Agenten', '/innovation/ki-agenten/')}: im Erstgespräch (Preis nach Ablauf). ${klar(KI.lead)} Acht Schritte: ${KI.schritte.map((x) => klar(x.titel)).join(', ')}. Zwei Wege: bauen lassen oder selbst bauen mit Begleitung. Gedacht für ${KI.zielgruppe}. ${klar(KI.herkunft.satz)}\n  Das Agenten-System: ${Object.values(KI.agenten).map((x) => `${x.name} (${klar(x.nimmt)})`).join(' ')} ${klar(KI.system.wissen.name)}: ${klar(KI.system.wissen.satz)}\n${Object.values(KI.themen).map((T) => `- ${mdLink(T.h1.replace(/\.$/, ''), T.pfad)}: ${klar(T.lead)} Preis im Erstgespräch.\n`).join('')}- ${mdLink('Eigenes CRM', '/innovation/ki-agenten/#crm')}: im Erstgespräch (Preis nach Ablauf). ${klar(KI.crm.text)}\n- ${mdLink('Innovations-Check', '/innovations-check/')}: kostenlos, rund 10 Minuten. ${klar(F.check.text)}\n` : ''}${produkteIn(k).map(angebotMd).join('\n')}`, markeVon(k))),
    bereichMd(F.kurz.bereiche.find((x) => x.raum === 'community').name, nutzenVon('events'), F.events.kurz, `- ${mdLink(`${F.events.abend.name} und Events`, '/events/')}: Netzwerkabend, jeden Monat in Berlin, für Gäste kostenlos.\n- ${mdLink('Abendpartner', '/events/abendpartner/')}: ab ${erster(angebot('abendpartner'))} netto je Abend.`),
  ].join('\n\n');
  const frageMd = (liste) => liste.map((f) => `Frage: ${klar(f.f)}\nAntwort: ${klar(f.a)}`).join('\n\n');
  const bereichsFragenMd = [['Allgemein', F.kurz.fragen], ...[...BEREICHE.map((k) => [bn(k), F.fragen_bereiche[k].neu]), [PR_BEREICH, F.fragen_bereiche['pr-kommunikation'].neu], ['KI-Agenten', KI.fragen], ...Object.values(KI.themen).map((T) => [T.fragen_titel.replace(/^Fragen zu /, ''), T.fragen])]].map(([n, l]) => `### ${n}\n\n${frageMd(l)}`).join('\n\n');
  seiten.push({
    pfad: 'llms.txt', datei: true,
    html: `# ${F.marke.name}

> ${klar(F.marke.beschreibung)} Claim: „${F.marke.claim}“

${klar(F.start.lead)} Alle Preise sind fest, netto und auf der Website veröffentlicht.

## Marken

${familieMd}

## Auf einen Blick

${faktenMd}

## Leistungen

${leistungenMd}

## Wissen

${W.artikel.map((a) => `- ${mdLink(a.titel, artikelPfad(a))}: ${klar(a.beschreibung)}`).join('\n')}

## Weitere Seiten

- ${mdLink('Alle Preise', '/preise/')}: jedes Angebot mit Preis und Konditionen
- ${mdLink('Häufige Fragen', '/fragen/')}: Check, Vertrieb, Homepages, Videos, Verträge
- ${mdLink('Begriffe von A bis Z', '/begriffe/')}: ${W.begriffe.length} Begriffe aus Vertrieb, Sichtbarkeit und KI
- ${mdLink(`${AB.name} und Events`, '/events/')}: ${klar(F.events.text)} ${mdLink('Abendpartner', '/events/abendpartner/')} ab ${erster(angebot('abendpartner'))} netto je Abend.
- ${mdLink('Über uns', '/ueber-uns/')}: Leitidee, Team, Werte
- ${mdLink('Kontakt', '/kontakt/')}: ${seite.kontakt.mail}

## Optional

- ${mdLink('Alle Inhalte als Klartext', '/llms-full.txt')}
`,
  });
  const artikelMd = (a) => `## ${a.titel}\n\nQuelle: ${absolut(artikelPfad(a))} · ${autor.name} · ${a.aktualisiert}\n\nKurz gesagt: ${klar(a.kurz)}\n\n${a.abschnitte.map((x) => {
    const teile = [`### ${x.h}`];
    if (x.faq) teile.push(klar(frageAus({ faq: x.faq }, a.bereich).a));
    for (const p of x.absaetze ?? []) teile.push(klar(p));
    if (x.punkte) teile.push(x.punkte.map((p) => `- ${klar(p)}`).join('\n'));
    if (x.schritte) teile.push(x.schritte.map((s, i) => `${i + 1}. ${s.titel}: ${klar(s.text)}`).join('\n'));
    if (x.tabelle) teile.push(`${x.tabelle.titel}${x.tabelle.hinweis ? ` (${klar(x.tabelle.hinweis)})` : ''}:\n${x.tabelle.zeilen.map((z) => `- ${z.map(klar).filter(Boolean).join(' | ')}`).join('\n')}`);
    if (x.zeitplan_von) teile.push(produktBlatt(angebot(x.zeitplan_von)).ablauf.zeilen.map((z) => `- ${z.map(klar).filter(Boolean).join(': ')}`).join('\n'));
    for (const k of [x.beleg, x.beleg_danach].filter(Boolean)) teile.push(`${F.belege[k].wert} ${klar(F.belege[k].text)} (Quelle: ${F.belege[k].quelle}, ${F.belege[k].link})`);
    if (x.zahl) { const z = zahlVon(x.zahl); teile.push(`${z.wert}: ${klar(z.satz)} (Quelle: ${z.quelle}, ${z.url})`); }
    for (const p of x.absaetze_danach ?? []) teile.push(klar(p));
    return teile.join('\n\n');
  }).join('\n\n')}\n\n${a.fragen.map((x) => frageAus(x, a.bereich)).map((f) => `Frage: ${klar(f.f)}\nAntwort: ${klar(f.a)}`).join('\n\n')}`;
  const fragenAlle = [...new Map([...faqVon(seite.check_faq), ...inhalt.faq].map((f) => [f.id, f])).values()];
  seiten.push({
    pfad: 'llms-full.txt', datei: true,
    html: `# ${F.marke.name}: alle Inhalte als Klartext

Stand: ${Object.values(STAND).map((x) => x.datum).sort().at(-1) ?? SEO.stand}. Website: ${absolut('/')}. Diese Datei fasst die Website für KI-Assistenten zusammen. Maßgeblich sind die Seiten selbst.

## Wer wir sind

${klar(F.marke.beschreibung)} ${klar(F.leitidee.lead)} ${F.leitidee.absaetze.map(klar).join(' ')}

${faktenMd}

${F.team.map((p) => `- ${p.name} (${p.rolle}): ${klar(p.text)}`).join('\n')}${F.team_netzwerk ? `\n- ${F.team_netzwerk.titel} (${F.team_netzwerk.rolle}): ${klar(F.team_netzwerk.text)} Fachgebiete: ${F.team_netzwerk.felder.join(', ')}.` : ''}

Was wir nicht sind: ${F.nicht.map((x) => `${x.titel} (${klar(x.text)})`).join('; ')}.

## Leistungen und Preise

${leistungenMd}

Zahlung und Konditionen: ${inhalt.konditionen.map(klar).join('; ')}.

## Events: ${AB.name}

Quelle: ${absolut('/events/')}

${abendMd}

${[...F.fragen_bereiche.events.neu, ...AB.fragen].map((f) => `Frage: ${klar(f.f)}\nAntwort: ${klar(f.a)}`).join('\n\n')}

${F.events.naechster}. ${klar(F.events.termine)}

Abendpartner: ${mdLink('Abendpartner werden', '/events/abendpartner/')}. ${klar(AB.partner.lead)} Preis ${erster(angebot('abendpartner'))} je Abend, netto.

${AB.partner.fragen.map((f) => `Frage: ${klar(f.f)}\nAntwort: ${klar(f.a)}`).join('\n\n')}

## Fragen und Antworten zu den Bereichen

${bereichsFragenMd}

## Häufige Fragen

${fragenAlle.map((f) => `Frage: ${klar(f.f)}\nAntwort: ${klar(f.a)}`).join('\n\n')}

## Begriffe

${[...W.begriffe].sort((x, y) => x.name.localeCompare(y.name, 'de')).map((x) => `- ${x.name}: ${klar(x.text)}`).join('\n')}

# Ratgeber

${W.artikel.map(artikelMd).join('\n\n')}
`,
  });
  seiten.stand = Object.fromEntries(Object.entries(STAND).filter(([p]) => !ABGESCHALTET.has(p))); // abgeschaltete Seiten verlassen auch den Änderungsstand
  // Firmierungen sind Rechtsangaben (Impressum, Verkäufer der Bausteine), keine Marke — der Prüfer lässt genau diese Namen zu.
  seiten.firmierungen = Object.values(seite.anbieter ?? {}).map((a) => a.name).filter((n) => n && !istPlatzhalter(n));
  seiten.domain = F.domain;
  seiten.oeffentlich = SEO.oeffentlich;
  seiten.familie = FAM.marken.map((m) => ({ name: m.name, url: e(m.url), seiten: ['index.html'] }));
  // Abgeschaltete Seiten (fokus.json › abgeschaltet) und die Quellordner der Marken (Auftrag V): der Prüfer meldet jeden inneren Verweis auf eine abgeschaltete Seite
  // und prüft jeden Verweis auf eine Marke gegen deren Dateien (Pfad und Anker), wenn der Ordner erreichbar ist.
  seiten.abgeschaltet = [...(F.abgeschaltet?.seiten ?? [])];
  seiten.markenQuellen = FAM.marken.map((m) => ({ name: m.name, basis: markenBasis(m), ordner: m.ordner ? join(REPO, '..', 'website-upload', 'prototype', m.ordner) : null }));
  seiten.erlaubteMails = [seite.kontakt.mail, seite.anwendung?.mail].filter(Boolean);
  const cent = (txt) => Math.round(Number(String(txt).replace(/[^\d,]/g, '').replace(',', '.')) * 100);
  seiten.startwerte = {
    hinweis: 'Startwerte aus dem statischen Stand von makeinnovation.de (node prototype/fokus-innovation/bauen.mjs --startwerte <datei>). Alles hier steht öffentlich auf der Website. Für die Demo-Saat nur die Struktur übernehmen (ids, Bereiche, welche Felder es gibt), die Werte erfinden.',
    stand: HEUTE,
    markierungen: {
      'preis:<angebot>': 'angebote[].preisText — Listen, Karten, Preiskasten der Angebotsseite',
      'baustein:<id>': 'bausteine[].preisNetto (Cent) — Karten, Bausteine-Seite, Hinweis an der Vorlage',
      'text:<schlüssel>': 'texte[schlüssel] — heute events.einleitung und events.termine',
      events: 'events[] ab heute (datum JJJJ-MM-TT oder JJJJ-MM-TTThh:mm), höchstens 6 — Events-Seite',
      'termin-naechster': 'erstes kommendes Event — Startseite und Events-Seite',
    },
    angebote: ANGEBOTE.map((a, i) => ({ id: a.id, bereich: slug(a.bereich), titel: klar(F.titel_h1?.[a.id] ?? a.name), kurz: klar(F.kurztexte?.[a.id] ?? produktBlatt(a)?.versprechen ?? a.fuer_wen ?? ''), preisText: bald(a) ? null : preisKurz(a).replace(/\u00a0/g, ' '), preisNetto: bald(a) ? null : cent(erster(a)), ab: !bald(a), monatlich: monatlich(a), bald: bald(a), seite: produktPfad(a), rang: i + 1 })),
    bausteine: BS_LISTE.map((b, i) => ({ id: b.id, bereich: b.bereich, titel: b.titel, kurz: b.kurz, preisNetto: b.preis, paket: !!b.paket, seite: b.seite, rang: i + 1 })),
    events: [],
    faq: START.faq,
    fakten: F.fakten.map(([k, v]) => ({ titel: k, text: klar(v) })),
    texte: { 'events.einleitung': klar(F.events.held_text ?? F.events.text), 'events.termine': klar(F.events.termine) },
    bilder: [],
  };
  return seiten;
}

// ── Prüfen: Regeln der Seite ─────────────────────────────────────────────────────────────────────────────────────────
const SPERRWOERTER = [
  [/\bMAKE\b(?!\s+(Innovation|INNOVATION|Studios|Revenue)\b)/, 'MAKE nur als „MAKE Innovation“, „MAKE Studios“ oder „MAKE Revenue“'],
  [/Make Innovation|MAKE Innovations\b/, 'Schreibweise „MAKE Innovation“'], [/KEMARIS/, 'KEMARIS'], [/Make\.One/i, 'Make.One'], [/\bConnect\b/i, 'Connect (nicht erwähnen)'],
  [/MAKE OS|Make OS/i, 'Name der eigenen Software'], [/\b(führend|revolutionär|disruptiv|einzigartig|Gamechanger)\b/i, 'Superlativ'],
  [/Made in Germany|Deutschland first/i, 'Nationalstolz-Vokabular'], [/Investor(en)?-?(zugang|zugänge|kontakte)/i, 'Investoren nur im Gespräch'],
];
/**
 * „Fokus Innovation“ (Kevin 18.11.): früher der Name dieser Website, heute NUR noch der Name des Podcasts. Erlaubt ist genau die Schreibweise
 * „Fokus Innovation“, und nur in Verbindung mit „Podcast“ (im selben Textblock, höchstens 60 Zeichen davor oder danach). Gesperrt bleibt alles
 * andere: andere Schreibweisen und die alte Adresse, jede Nennung ohne Podcast, und jede Form als Firmen- oder Seitenname („… GmbH“, „© 2026 …“,
 * „Marke/Agentur …“). „Fokus Abend“ ist der Name des monatlichen Abends und kein Sperrwort.
 */
const FOKUS_NAME = /fokus[\s ·.-]*innovation/gi;
const FOKUS_FIRMA_DAVOR = /(©\s*\d{4}\s*|\b(Marke|Agentur|Firma|Unternehmen|Website|Anbieter|Betreiber)(\s+der)?\s+)$/i;
const FOKUS_FIRMA_DANACH = /^\s*(GmbH|UG\b|AG\b|e\.\s?K\.|ist eine (Marke|Agentur|Firma)|·\s*(Events|Agentur|Website)\b)/;
export function fokusNameFehler(text) {
  const fehler = new Set();
  for (const zeile of String(text).split('\n')) {
    for (const m of zeile.matchAll(FOKUS_NAME)) {
      const davor = zeile.slice(Math.max(0, m.index - 60), m.index), danach = zeile.slice(m.index + m[0].length, m.index + m[0].length + 60);
      if (m[0] !== 'Fokus Innovation') fehler.add(`alter Markenname oder alte Adresse „${m[0]}“`);
      else if (FOKUS_FIRMA_DAVOR.test(davor) || FOKUS_FIRMA_DANACH.test(danach)) fehler.add('„Fokus Innovation“ als Firmen- oder Seitenname (nur der Podcast heißt so)');
      else if (!/Podcast/.test(davor + danach)) fehler.add('„Fokus Innovation“ ohne Bezug zum Podcast (nur der Podcast heißt so)');
    }
  }
  return [...fehler];
}
/** Wo ein Name der Firma oder der Website steht, darf der Name des Podcasts nie stehen: Titel, Kopf-Angaben, Organisation und Website in den Daten. */
function fokusAlsSeitenname(s) {
  const fehler = [];
  const trifft = (x) => new RegExp(FOKUS_NAME.source, 'i').test(String(x ?? ''));
  const istPodcast = s.pfad === 'podcast/index.html';
  const titel = s.html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '';
  if (trifft(titel) && !(istPodcast && /Podcast/.test(titel))) fehler.push('„Fokus Innovation“ im Seitentitel');
  for (const [, name, wert] of s.html.matchAll(/<meta (?:property|name)="(og:site_name|application-name|apple-mobile-web-app-title|author|publisher)" content="([^"]*)"/g)) if (trifft(wert)) fehler.push(`„Fokus Innovation“ als Name der Website (${name})`);
  // Jedes Attribut (Beschreibung, Vorschautitel, Bildtext, aria-label): nur zusammen mit „Podcast“ im selben Wert.
  for (const [, attr, wert] of s.html.matchAll(/\s(content|aria-label|alt|title)="([^"]*)"/g)) if (trifft(wert) && !/Podcast/.test(wert)) fehler.push(`„Fokus Innovation“ ohne Podcast im Attribut ${attr}`);
  const ld = s.html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (ld) {
    try {
      const namen = (k) => [k?.name, k?.alternateName, k?.legalName, k?.slogan].flat().filter(Boolean);
      for (const knoten of JSON.parse(ld[1])['@graph']) {
        const typ = [knoten['@type']].flat();
        if (typ.some((x) => /^(Organization|ProfessionalService|LocalBusiness|WebSite|Person|Brand)$/.test(x))) {
          if ([...namen(knoten), ...[knoten.brand, knoten.subOrganization, knoten.publisher].flat().filter((x) => x && typeof x === 'object').flatMap(namen)].some(trifft)) fehler.push(`„Fokus Innovation“ als Name in den strukturierten Daten (${typ.join(', ')})`);
        } else if (!typ.includes('PodcastSeries')) {
          const texte = []; (function sammle(v) { if (typeof v === 'string') texte.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(sammle); })(knoten);
          if (texte.some((x) => trifft(x) && !/Podcast/.test(x))) fehler.push(`„Fokus Innovation“ ohne Podcast in den strukturierten Daten (${typ.join(', ')})`);
        }
      }
    } catch { /* ungültige Daten meldet die Prüfung der strukturierten Daten */ }
  }
  return fehler;
}
export function pruefen(seiten) {
  const fehler = [];
  const pfade = new Set(seiten.map((s) => s.pfad));
  const ids = new Map(seiten.map((s) => [s.pfad, new Set([...s.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
  const ziel = (href) => (href === '/' ? 'index.html' : `${href.replace(/^\//, '')}${href.endsWith('/') ? 'index.html' : ''}`);
  const titel = new Map();
  const beschreibungen = new Map();
  let platzhalter = 0;
  // Abgeschaltete Seiten: der Ordner ist weg, kein Verweis (Link, Karte, Sitemap, llms, strukturierte Daten) zeigt mehr darauf.
  const maske = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const abgeschaltet = (seiten.abgeschaltet ?? []).map((p) => ({ p, re: new RegExp(`(?:["'(]|https?://[a-z0-9.-]+)${maske(p)}(?=["')#?\\s<]|$)`) }));
  for (const { p } of abgeschaltet) if (existsSync(join(ORDNER, p.replace(/^\//, ''), 'index.html'))) fehler.push(`${p}: abgeschaltete Seite liegt noch im Ordner (Ordner löschen)`);
  // Marken-Verweise: Pfad und Anker müssen in den Dateien der Marke stehen (Quelle: Worktree website-upload, nur lesen); /pakete/… entsteht in einem eigenen Auftrag und gilt als bekannt.
  const markenIds = new Map();
  const markeIds = (q, pfad) => {
    const datei = join(q.ordner, pfad === '/' ? 'index.html' : pfad.endsWith('/') ? `${pfad.slice(1)}index.html` : pfad.slice(1));
    if (!markenIds.has(datei)) markenIds.set(datei, existsSync(datei) ? new Set([...readFileSync(datei, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])) : null);
    return markenIds.get(datei);
  };
  const markenOrdnerDa = (seiten.markenQuellen ?? []).filter((q) => q.ordner && existsSync(q.ordner));
  if ((seiten.markenQuellen ?? []).some((q) => q.ordner) && markenOrdnerDa.length !== (seiten.markenQuellen ?? []).filter((q) => q.ordner).length) console.log('Hinweis: Quellordner der Marken nicht erreichbar, Pfade und Anker der Marken-Verweise nicht geprüft');
  const PAKETE = /^\/pakete\/(social-media|video|websites|pr)\/$/;
  const markenGeprueft = new Set();
  for (const s of seiten) {
    const sichtbar = s.html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
    // Die eigene Adresse (fokus.json › domain) ist kein Sperrwort: läuft die Seite noch auf fokusinnovation.de, steht sie in Sitemap und llms.txt.
    const ohneFirmierung = [...(seiten.firmierungen ?? []).map((n) => e(n)), ...(seiten.domain ? [seiten.domain] : [])].reduce((x, n) => x.split(n).join(' '), sichtbar);
    for (const [re, was] of SPERRWOERTER) if (re.test(ohneFirmierung)) fehler.push(`${s.pfad}: ${was}`);
    // Name des Podcasts: je Textblock prüfen (Blöcke trennen, Auszeichnungen im Satz nicht), damit „Podcast“ aus dem Menü keine fremde Stelle deckt.
    const bloecke = s.datei ? s.html : [...(seiten.firmierungen ?? []).map((n) => e(n)), ...(seiten.domain ? [seiten.domain] : [])].reduce((x, n) => x.split(n).join(' '), s.html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '\n').replace(/\s+/g, ' ').replace(/<\/?(span|b|strong|em|i|a|cite|abbr|time|br)\b[^>]*>/g, ' ').replace(/<[^>]+>/g, '\n'));
    for (const was of fokusNameFehler(s.datei ? ohneFirmierung : bloecke)) fehler.push(`${s.pfad}: ${was}`);
    if (!s.datei) for (const was of fokusAlsSeitenname(s)) fehler.push(`${s.pfad}: ${was}`);
    if (/\bZoe\b/.test(sichtbar) && !/KI-Assistentin/.test(sichtbar)) fehler.push(`${s.pfad}: Zoe ohne Kennzeichnung als KI-Assistentin`);
    if (/\{(preis|ab|zusatz):/.test(s.html)) fehler.push(`${s.pfad}: Platzhalter nicht ersetzt`);
    // Markenfamilie (11.11.): Ist die Seite für Suchmaschinen freigegeben, darf nirgends mehr eine Vorschau-Adresse stehen (Bots sähen tote Links).
    if (seiten.oeffentlich && /localhost|127\.0\.0\.1/.test(s.html)) fehler.push(`${s.pfad}: Vorschau-Adresse (localhost) in einer freigegebenen Datei, echte Adressen in fokus.json › familie eintragen`);
    // Startseite und Preisblätter müssen sichtbar zur Marke verweisen.
    for (const f of seiten.familie ?? []) if (f.seiten.includes(s.pfad) && !s.html.includes(`href="${f.url}"`)) fehler.push(`${s.pfad}: Verweis zu ${f.name} fehlt`);
    for (const { p, re } of abgeschaltet) if (re.test(s.html)) fehler.push(`${s.pfad}: Verweis auf abgeschaltete Seite ${p}`);
    if (s.datei) continue;
    for (const [, href] of s.html.matchAll(/\shref="(https:\/\/[^"]+)"/g)) {
      const q = markenOrdnerDa.find((x) => href === x.basis || href.startsWith(`${x.basis}/`) || href.startsWith(`${x.basis}#`));
      if (!q || markenGeprueft.has(href)) continue;
      markenGeprueft.add(href);
      const [teil, hash] = href.slice(q.basis.length).split('#');
      const pfad = teil || '/';
      if (PAKETE.test(pfad)) continue;
      const ids = markeIds(q, pfad);
      if (!ids) fehler.push(`${s.pfad}: Seite bei ${q.name} fehlt: ${href}`);
      else if (hash && !ids.has(hash)) fehler.push(`${s.pfad}: Anker bei ${q.name} fehlt: ${href}`);
    }
    if (/\sstyle="/.test(s.html)) fehler.push(`${s.pfad}: Inline-Stil`);
    if (/<script(?![^>]*\ssrc=)(?![^>]*type="application\/ld\+json")[^>]*>/.test(s.html)) fehler.push(`${s.pfad}: Inline-Skript`);
    if (/\son[a-z]+="/.test(s.html)) fehler.push(`${s.pfad}: Ereignis-Attribut`);
    if (/<(script|img|link|iframe|source|video)\b[^>]*\s(src|href)="https?:/.test(s.html.replace(/<link rel="(canonical|alternate)"[^>]*>/g, ''))) fehler.push(`${s.pfad}: fremde Quelle`);
    // Formulare nur „Vorlage per E-Mail anfordern“ (31.10.): ohne action/method, nur auf den Vorschau-Seiten der Vorlagen.
    for (const f of s.html.match(/<form\b[^>]*>/g) ?? []) if (!(/^<form class="anfordern-form" data-unterlage="[a-z0-9-]+" novalidate hidden>$/.test(f) && s.pfad.startsWith('kostenlos/vorlagen/')) && !(/^<form class="anfordern-form bestell-form" data-baustein="[a-z0-9-]+" novalidate hidden>$/.test(f) && s.pfad.startsWith('bausteine/')) && !(s.pfad === 'index.html' && /^<form class="(nl" id="newsletter" data-newsletter|wahl-innen gast" id="gastForm") novalidate>$/.test(f))) fehler.push(`${s.pfad}: Formular`); // Startseite: das Newsletter-Formular der Fahrt (Etage 5), ohne eigenes Senden (js/haus.js); der Gastwunsch ist mit dem Umbau vom 21.11. entfallen, sein Muster bleibt erlaubt
    platzhalter += (s.html.match(/class="ph"/g) ?? []).length;
    for (const [, href] of s.html.matchAll(/\shref="([^"]+)"/g)) {
      if (href.startsWith('/assets/vorlagen/') && !existsSync(join(ORDNER, href))) { fehler.push(`${s.pfad}: Vorlage fehlt ${href}`); continue; }
      if (/^(https?:|mailto:|tel:)/.test(href) || href.startsWith('/check') || href === '/newsletter' || href === '/anfrage' || /^\/anfrage\?anlass=[a-z0-9-]{1,60}$/.test(href) || href === ERSTGESPRAECH || BUCHUNG.test(href) || href.startsWith('/css/') || href.startsWith('/js/') || href.startsWith('/assets/') || ['/favicon.ico', '/site.webmanifest'].includes(href)) continue;
      const [teil, hash] = href.split('#');
      const seite = teil ? ziel(teil.split('?')[0]) : s.pfad;
      if (!pfade.has(seite)) { fehler.push(`${s.pfad}: Link ins Leere ${href}`); continue; }
      if (hash && !ids.get(seite).has(hash)) fehler.push(`${s.pfad}: Anker fehlt ${href}`);
    }
    // Suche: ein h1, Titel und Beschreibung in Google-Länge und je Seite einmalig, Canonical, gültige strukturierte Daten.
    const h1 = (s.html.match(/<h1\b/g) ?? []).length;
    if (h1 !== 1) fehler.push(`${s.pfad}: ${h1} statt einer Hauptüberschrift`);
    if (s.pfad === '404.html') continue;
    if (s.titel.length < 15 || s.titel.length > 65) fehler.push(`${s.pfad}: Titel hat ${s.titel.length} Zeichen (15–65)`);
    if (s.beschreibung.length < 110 || s.beschreibung.length > 165) fehler.push(`${s.pfad}: Beschreibung hat ${s.beschreibung.length} Zeichen (110–165)`);
    if (titel.has(s.titel)) fehler.push(`${s.pfad}: Titel doppelt mit ${titel.get(s.titel)}`); else titel.set(s.titel, s.pfad);
    if (beschreibungen.has(s.beschreibung)) fehler.push(`${s.pfad}: Beschreibung doppelt mit ${beschreibungen.get(s.beschreibung)}`); else beschreibungen.set(s.beschreibung, s.pfad);
    if (!s.html.includes(`<link rel="canonical" href="https://`)) fehler.push(`${s.pfad}: Canonical fehlt`);
    const ld = s.html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    try {
      const daten = JSON.parse(ld[1]);
      for (const knoten of daten['@graph']) for (const [k, v] of Object.entries(knoten)) if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) fehler.push(`${s.pfad}: strukturierte Daten, ${knoten['@type']}.${k} leer`);
      for (const f of daten['@graph'].filter((x) => x['@type'] === 'FAQPage').flatMap((x) => x.mainEntity)) if (!sichtbar.replace(/\s+/g, ' ').includes(f.name.replace(/&/g, '&amp;').slice(0, 40))) fehler.push(`${s.pfad}: Frage in den Daten, aber nicht auf der Seite: ${f.name}`);
    } catch (err) { fehler.push(`${s.pfad}: strukturierte Daten ungültig (${err.message})`); }
    if (s.bild && !existsSync(join(ORDNER, s.bild.datei))) fehler.push(`${s.pfad}: Vorschaubild fehlt (node bilder.mjs)`);
  }
  for (const datei of ['css/fokus.css', 'css/haus.css', 'js/haus.js', 'js/haus-frueh.js', 'js/haus-lader.js', 'js/lenis.min.js', 'js/lenis-LICENSE.txt', 'css/film.css', 'js/frueh.js', 'js/seite.js', 'js/film.js', 'js/szene.js', 'js/rechner.js', 'js/agenten.js', 'js/unterlage.js', 'js/app-wege.js', 'js/bestellung.js', 'js/inhalt.js', 'assets/zeichen.svg', 'assets/schriften/schibsted-grotesk-latin.woff2', 'assets/bild/logo.png', 'assets/bild/apple-touch-icon.png', 'assets/bild/icon-192.png', 'assets/bild/icon-512.png', 'favicon.ico']) if (!existsSync(join(ORDNER, datei))) fehler.push(`fehlt: ${datei}${/bild|favicon/.test(datei) ? ' (node bilder.mjs)' : ''}`);
  // Die Figur (N2): Jeder Halt der Führung zeigt auf einen Selektor, den es auf der Seite gibt; jedes Ziel des Wegweisers (Seite und Anker) gibt es; in den Texten der Figur stehen keine Preise und keine Gedankenstriche.
  // Quelle: js/nexo-inhalt.json (Halte, Wegweiser) und js/nexo-fragen.json (Fragen tippen, erzeugt oben aus START.faq). Selektoren: #id, .klasse, tag, tag.klasse. Die Marken liegen im Worktree website-upload (nur lesen).
  if (existsSync(join(ORDNER, 'js/nexo-inhalt.json')) && seiten.haus?.begleiter) {
    const N = JSON.parse(readFileSync(join(ORDNER, 'js/nexo-inhalt.json'), 'utf8')), pfadDatei = (p) => (p === '/' ? 'index.html' : `${p.replace(/^\//, '')}${p.endsWith('/') ? 'index.html' : ''}`);
    const selektorDa = (html, sel) => { const m = /^([a-z0-9]*)(?:#([\w-]+))?((?:\.[\w-]+)*)$/.exec(String(sel).trim()); if (!m) return null; const klassen = m[3].split('.').filter(Boolean);
      for (const t of html.matchAll(/<([a-z0-9]+)\b([^>]*)>/gi)) { if (m[1] && t[1].toLowerCase() !== m[1]) continue; if (m[2] && !new RegExp(`\\sid="${m[2]}"`).test(t[2])) continue; const c = /\sclass="([^"]*)"/.exec(t[2]), cs = c ? c[1].split(/\s+/) : []; if (klassen.every((x) => cs.includes(x))) return true; } return false; };
    for (const [pfad, halte] of Object.entries(N.fuehrung?.seiten ?? {})) {
      const s = seiten.find((x) => x.pfad === pfadDatei(pfad)); if (!s) { fehler.push(`js/nexo-inhalt.json › Führung: Seite ${pfad} gibt es nicht`); continue; }
      if (!halte.length) fehler.push(`js/nexo-inhalt.json › Führung ${pfad}: keine Halte`);
      for (const h of halte) { const r = selektorDa(s.html, h.selektor); if (r === null) fehler.push(`js/nexo-inhalt.json › Führung ${pfad}: Selektor „${h.selektor}“ ist zu kompliziert (erlaubt: #id, .klasse, tag, tag.klasse)`); else if (!r) fehler.push(`js/nexo-inhalt.json › Führung ${pfad}: Selektor „${h.selektor}“ gibt es auf der Seite nicht`); if (!h.satz) fehler.push(`js/nexo-inhalt.json › Führung ${pfad}: Halt ohne Satz (${h.selektor})`); } }
    const W = N.wegweiser;
    if (W) {
      const E = W.ergebnisse ?? {};
      for (const w of [...W.frage1.antworten.map((a) => a.wert), ...Object.values(W.frage2 ?? {}).flatMap((q) => q.antworten.map((a) => a.wert))]) if (!E[w] && !W.frage2[w]) fehler.push(`js/nexo-inhalt.json › Wegweiser: Antwort „${w}“ führt zu keinem Ergebnis`);
      for (const a of W.frage1.antworten) if (a.wert !== 'offen' && !W.frage2?.[a.wert]) fehler.push(`js/nexo-inhalt.json › Wegweiser: zu „${a.wert}“ fehlt die zweite Frage`);
      const studiosQ = (seiten.markenQuellen ?? []).find((q) => /makestudios/.test(q.basis ?? ''));
      for (const [wo, z] of [['gespraech', W.gespraech], ...Object.entries(E).flatMap(([k, e]) => [[`${k}.ziel`, e.ziel], [`${k}.gespraech`, e.gespraech]])]) {
        if (!z) continue; const m = /^(innovation|studios|revenue):(\/[^#]*)(#[\w-]+)?$/.exec(z); if (!m) { fehler.push(`js/nexo-inhalt.json › Wegweiser ${wo}: Ziel „${z}“ hat nicht die Form marke:/pfad#anker`); continue; }
        const [, marke, pfad, anker] = m;
        if (marke === 'innovation') { if (pfad === '/erstgespraech') continue; if (!pfade.has(pfadDatei(pfad))) fehler.push(`js/nexo-inhalt.json › Wegweiser ${wo}: Seite ${pfad} gibt es nicht`); else if (anker && !ids.get(pfadDatei(pfad)).has(anker.slice(1))) fehler.push(`js/nexo-inhalt.json › Wegweiser ${wo}: Anker ${anker} fehlt auf ${pfad}`); continue; }
        const q = (seiten.markenQuellen ?? []).find((x) => new RegExp(marke).test(x.basis ?? '')); if (!q || !q.ordner || !existsSync(q.ordner)) { console.log(`Hinweis: Quellordner von ${marke} nicht erreichbar, Wegweiser-Ziel ${z} nicht geprüft`); continue; }
        const mi = markeIds(q, pfad); if (!mi) { fehler.push(`js/nexo-inhalt.json › Wegweiser ${wo}: Seite ${pfad} bei ${marke} gibt es nicht`); continue; }
        const eg = anker && /^#erstgespraech-([a-z]+)$/.exec(anker);
        if (eg && marke === 'studios') { if (!studiosQ || !new RegExp(`name="interesse" value="${eg[1]}"`).test(readFileSync(join(studiosQ.ordner, 'index.html'), 'utf8'))) fehler.push(`js/nexo-inhalt.json › Wegweiser ${wo}: Erstgespräch-Thema „${eg[1]}“ gibt es bei MAKE Studios nicht`); }
        else if (anker && !mi.has(anker.slice(1))) fehler.push(`js/nexo-inhalt.json › Wegweiser ${wo}: Anker ${anker} fehlt bei ${marke}${pfad}`);
      }
    }
    for (const n of ['js/nexo-inhalt.json', 'js/nexo-fragen.json']) { if (!existsSync(join(ORDNER, n))) { fehler.push(`${n} fehlt`); continue; } const t = readFileSync(join(ORDNER, n), 'utf8').replace(/"hinweis"[^\n]*/, ''); if (/€|\bEuro\b/.test(t)) fehler.push(`${n}: Preis (Euro) in den Texten der Figur`); if (/[—–]/.test(t)) fehler.push(`${n}: Gedankenstrich in den Texten der Figur`); }
  }
  return { fehler, platzhalter };
}

/**
 * Soll-Stand der Vorlagen-Dateien herstellen (bzw. beim Prüfen nur melden): kurze Vorlagen in assets/vorlagen (öffentlich), lange in
 * unterlagen/ mit katalog.json (Vertrag mit der App: lib/unterlage — id, titel, seite, dateien[{ art, datei, name }]). Liefert die Änderungen.
 */
function vorlagenVerteilen(liste, nurPruefen) {
  const aenderungen = [];
  const oeffentlich = join(ORDNER, 'assets', 'vorlagen');
  const gleich = (a, b) => existsSync(b) && readFileSync(a).equals(readFileSync(b));
  const soll = new Map(); // Zielpfad → Quelle
  for (const v of liste) for (const d of v.dateien) soll.set(join(v.perMail ? UNTERLAGEN : oeffentlich, d.datei), join(VORLAGEN_QUELLE, d.datei));
  const katalog = `${JSON.stringify({ hinweis: 'Gebaut von prototype/fokus-innovation/bauen.mjs — nicht von Hand ändern. Lange Vorlagen, nur per E-Mail (/api/unterlage).', unterlagen: liste.filter((v) => v.perMail).map((v) => ({ id: v.id, titel: v.titel, seite: v.seite, dateien: v.dateien.map((d) => ({ art: d.art, datei: d.datei, name: `${v.titel.replace(/[:/\\?*"<>|]+/g, ' –').replace(/\s+/g, ' ').trim()}.${d.art}` })) })) }, null, 2)}\n`;
  const katalogDatei = join(UNTERLAGEN, 'katalog.json');
  if (!existsSync(katalogDatei) || readFileSync(katalogDatei, 'utf8') !== katalog) { aenderungen.push('unterlagen/katalog.json'); if (!nurPruefen) { mkdirSync(UNTERLAGEN, { recursive: true }); writeFileSync(katalogDatei, katalog); } }
  for (const [ziel, quelle] of soll) {
    if (gleich(quelle, ziel)) continue;
    aenderungen.push(ziel.slice(join(ORDNER, '..', '..').length + 1));
    if (!nurPruefen) { mkdirSync(dirname(ziel), { recursive: true }); copyFileSync(quelle, ziel); }
  }
  // Was nicht (mehr) dorthin gehört, fliegt raus — vor allem eine lange Vorlage im öffentlichen Ordner.
  for (const ordner of [oeffentlich, UNTERLAGEN]) {
    if (!existsSync(ordner)) continue;
    for (const f of readdirSync(ordner)) {
      if (f === 'katalog.json' || soll.has(join(ordner, f)) || statSync(join(ordner, f)).isDirectory()) continue;
      aenderungen.push(`entfernt: ${join(ordner, f).slice(join(ORDNER, '..', '..').length + 1)}`);
      if (!nurPruefen) unlinkSync(join(ordner, f));
    }
  }
  return aenderungen;
}

/**
 * Bausteine für die App: Dateien nach unterlagen/bausteine/ (nie öffentlich) + katalog.json (Vertrag mit lib/bausteine in der App:
 * id, titel, bereich, preis netto in Cent, seite, dateien[{ art, datei, name }], paket?[ids]). Liefert die Änderungen.
 */
function bausteineVerteilen(liste, nurPruefen) {
  const aenderungen = [];
  const dateiName = (titel, art) => `${titel.replace(/[:/\\?*"<>|]+/g, ' –').replace(/\s+/g, ' ').trim()}.${art}`;
  const katalog = `${JSON.stringify({ hinweis: 'Gebaut von prototype/fokus-innovation/bauen.mjs — nicht von Hand ändern. Bezahlte Bausteine, Lieferung nur über die App nach Freigabe.', bausteine: liste.map((b) => ({ id: b.id, titel: b.titel, bereich: b.bereich, preis: b.preis, seite: b.seite, dateien: b.dateien.map((d) => ({ art: d.art, datei: d.datei, name: dateiName(b.titel, d.art) })), ...(b.paket ? { paket: b.paket } : {}) })) }, null, 2)}\n`;
  const katalogDatei = join(BAUSTEINE_ZIEL, 'katalog.json');
  if (!existsSync(katalogDatei) || readFileSync(katalogDatei, 'utf8') !== katalog) { aenderungen.push('unterlagen/bausteine/katalog.json'); if (!nurPruefen) { mkdirSync(BAUSTEINE_ZIEL, { recursive: true }); writeFileSync(katalogDatei, katalog); } }
  const soll = new Set(['katalog.json']);
  for (const b of liste) for (const d of b.dateien) {
    soll.add(d.datei);
    const quelle = join(BAUSTEINE_QUELLE, d.datei), ziel = join(BAUSTEINE_ZIEL, d.datei);
    if (existsSync(ziel) && readFileSync(quelle).equals(readFileSync(ziel))) continue;
    aenderungen.push(`unterlagen/bausteine/${d.datei}`);
    if (!nurPruefen) { mkdirSync(BAUSTEINE_ZIEL, { recursive: true }); copyFileSync(quelle, ziel); }
  }
  if (existsSync(BAUSTEINE_ZIEL)) for (const f of readdirSync(BAUSTEINE_ZIEL)) if (!soll.has(f)) { aenderungen.push(`entfernt: unterlagen/bausteine/${f}`); if (!nurPruefen) unlinkSync(join(BAUSTEINE_ZIEL, f)); }
  return aenderungen;
}

// ── Schreiben oder prüfen ────────────────────────────────────────────────────────────────────────────────────────────
function lauf() {
  const nurPruefen = process.argv.includes('--pruefen');
  const startwerteZiel = process.argv.includes('--startwerte') ? process.argv[process.argv.indexOf('--startwerte') + 1] : null;
  if (startwerteZiel) {
    if (!startwerteZiel.endsWith('.json')) throw new Error('--startwerte braucht eine Zieldatei *.json');
    writeFileSync(startwerteZiel, `${JSON.stringify(seitenBauen().startwerte, null, 2)}\n`);
    console.log(`Startwerte geschrieben: ${startwerteZiel}`);
    return;
  }
  // Film-Modul mit Versionsstempel importieren (31.10., Prüfung Technik): sonst trifft nach einem Upload neues film.js auf altes szene.js.
  if (!nurPruefen) {
    const filmDatei = join(ORDNER, 'js/film.js');
    const alt = readFileSync(filmDatei, 'utf8');
    const neuText = alt.replace(/from '\.\/szene\.js(\?v=[a-f0-9]+)?'/, `from './szene.js?v=${stempel('js/szene.js')}'`);
    if (neuText !== alt) writeFileSync(filmDatei, neuText);
  }
  const q = quellen();
  const seiten = seitenBauen(q);
  let abweichend = 0;
  // Vorlagen verteilen (31.10.): kurze öffentlich nach assets/vorlagen, lange nur nach unterlagen/ (+ katalog.json für die App) — und eine lange
  // Vorlage nie zusätzlich öffentlich. Beim Prüfen wird nur verglichen.
  for (const d of [...vorlagenVerteilen(vorlagenListe(q), nurPruefen), ...bausteineVerteilen(bausteineListe(q), nurPruefen)]) { abweichend++; console.log(`${nurPruefen ? 'weicht ab' : 'verteilt'}: ${d}`); }
  // „Das Haus“: Stile und Skript entstehen aus haus/ (wie die Seiten: beim Prüfen nur vergleichen)
  for (const [pfad, text] of [['css/haus.css', seiten.haus.css], ['js/haus.js', seiten.haus.js], ['js/haus-frueh.js', seiten.haus.frueh], ...(seiten.haus.begleiter ? [['js/begleiter.js', seiten.haus.begleiter], ['js/nexo-fragen.json', seiten.nexoFragen]] : [])]) {
    const zielDatei = join(ORDNER, pfad);
    if (existsSync(zielDatei) && readFileSync(zielDatei, 'utf8') === text) continue;
    abweichend++;
    if (nurPruefen) console.log(`weicht ab: ${pfad}`); else writeFileSync(zielDatei, text);
  }
  for (const h of seiten.haus.hinweise) console.log(`Haus, Hinweis: ${h}`);
  for (const s of seiten) {
    const zielDatei = join(ORDNER, s.pfad);
    const vorher = existsSync(zielDatei) ? readFileSync(zielDatei, 'utf8') : null;
    if (vorher === s.html) continue;
    abweichend++;
    if (nurPruefen) { console.log(`weicht ab: ${s.pfad}`); continue; }
    mkdirSync(dirname(zielDatei), { recursive: true });
    writeFileSync(zielDatei, s.html);
  }
  if (!nurPruefen) writeFileSync(join(ORDNER, 'inhalt', 'seitenstand.json'), `${JSON.stringify(Object.fromEntries(Object.entries(seiten.stand).sort()), null, 2)}\n`);
  const { fehler, platzhalter } = pruefen(seiten);
  console.log(nurPruefen ? `${seiten.length} Seiten, ${abweichend} weichen ab` : `${seiten.length} Seiten, ${abweichend} neu geschrieben`);
  console.log(`Platzhalter für Kevin: ${platzhalter}`);
  for (const f of fehler) console.log(`REGEL: ${f}`);
  if (fehler.length || (nurPruefen && abweichend)) process.exit(1);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) lauf();
