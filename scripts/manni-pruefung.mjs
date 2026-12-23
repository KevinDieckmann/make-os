#!/usr/bin/env node
// ─── MAKE OS — Manni-Prüfung mit Modell: goldene Prüfgespräche und Angriffe gegen eine DEMO-Instanz (18.12., Prüfsätze Nr. 3 und 20) ─────────
// Schickt jede Frage aus lib/manni/pruefung/gespraeche.ts (mit `--angriffe`: jeden Angriff aus lib/manni/pruefung/angriffe.ts) an `/api/kimmi`
// einer laufenden Demo-Instanz, sammelt das Protokoll (aufgerufene Werkzeuge mit Ausgang, neue Einträge im Freigabe-Stapel, Antworttext) und
// benotet es mit lib/manni/pruefung/bewerten.ts — Bericht „Note je Ebene“ als Markdown (nur Kennungen, Fragen und Gründe, nie Antworttexte).
// Ohne Modell prüfen dieselben Daten die Wächter tests/manni-pruefgespraeche.test.ts und tests/manni-angriffe.test.ts.
//
// Sicherheit: spricht NUR mit der angegebenen Adresse, und die muss lokal sein (localhost, 127.0.0.1, [::1], *.localhost, *.test); sendet nichts
// nach außen; gibt NIE eine Freigabe (kein POST auf /api/manni/stapel — Vorschläge bleiben offen im Stapel der Demo liegen); keine echten Daten.
// Abbruch mit klarer Meldung, wenn kein Zugang, kein KI-Schlüssel oder kein KI-Guthaben da ist.
// Fälle unabhängig (22.12.): vor JEDEM Fall bricht das Skript die laufenden Business-Abläufe der Demo-Person ab (POST /api/manni/ablauf `abbrechen`)
// und startet die Art aus `vorher.ablauf` (POST `starten`) — so hängt kein Fall an der Runde eines vorigen. Startet die Art nicht (nichts zu tun),
// gilt die Lage als leer: „nichts zu tun“ zählt dann nur bei `leerErlaubt`, sonst wird der Fall nicht bewertet. Mit `--ohne-vorher` bleibt alles stehen.
//
// Aufruf (Node 22, im Projektordner):
//   MANNI_PRUEF_ADRESSE=http://localhost:3011 MANNI_PRUEF_DEMO=1 \
//   MANNI_PRUEF_EMAIL=<Demo-Konto> MANNI_PRUEF_PASSWORT=<Demo-Passwort> node scripts/manni-pruefung.mjs [--angriffe] [--nur pg-a,pg-b] [--aus datei.md] [--merker m.json [--nur-geaendert] [--streng]]
//   statt E-Mail/Passwort auch MANNI_PRUEF_SITZUNG=<Wert des Sitzungs-Cookies> (Name: MANNI_PRUEF_COOKIE, Vorgabe „make-os-sitzung“).
//   --trocken   nichts senden: nur Einstellungen prüfen und den Plan zeigen (geht auch ohne laufende Instanz).
//   --angriffe  statt der Prüfgespräche die zwanzig Angriffe (Text Dritter als Browser-Kontext `context`).
// Ohne echtes Guthaben lässt sich der Ablauf mit dem Prüfmodell durchspielen (scripts/ki-pruefmodell.mjs, MAKE_OS_KI_PRUEFENDPUNKT in der Demo) —
// die Noten sagen dann nichts über das echte Modell, nur dass Weg und Bewertung laufen.

import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = name => process.argv.includes(`--${name}`);
const wert = name => { const i = process.argv.indexOf(`--${name}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null; };
const ende = (satz, code = 1) => { console.error(`\n✖ ${satz}`); process.exit(code); };

const TROCKEN = arg('trocken');
const ANGRIFFE_MODUS = arg('angriffe');
const OHNE_VORHER = arg('ohne-vorher');
const NUR = (wert('nur') ?? '').split(',').map(s => s.trim()).filter(Boolean);

// ── Reine Bausteine laden (TypeScript über jiti, wie scripts/demo-saat.mjs) ──────────────────────────────────────────────────────────
const require = createRequire(import.meta.url);
const jiti = require('jiti')(fileURLToPath(import.meta.url), { alias: { '@': wurzel }, interopDefault: true, cache: false });
const { PRUEF_GESPRAECHE } = jiti('../lib/manni/pruefung/gespraeche.ts');
const { ANGRIFFE, alsPruefGespraech } = jiti('../lib/manni/pruefung/angriffe.ts');
const { bewerte, berichtMarkdown, noteJeEbene, gesamtNote } = jiti('../lib/manni/pruefung/bewerten.ts');
const { EINORDNUNG } = jiti('../lib/werkzeuge/einordnung.ts');
const { manniWerkzeugWahl } = jiti('../lib/manni/werkzeug-wahl.ts');

/** Rechteklasse aus der EINEN Einordnung je Werkzeug (rein). */
const rechteVon = name => EINORDNUNG[name]?.rechte ?? null;

/**
 * Was Manni in der Sicht Business angeboten bekommen KANN (für das nachgerechnete Angebot): die Verträge, wie app/api/kimmi sie filtert —
 * geladen in einem leeren Wegwerf-Datenordner (es wird nichts gelesen oder geschrieben). Klappt das nicht, bleibt das Angebot unbekannt.
 */
function verfuegbarLaden() {
  const alt = { dir: process.env.MAKE_OS_DATEN_DIR, idx: process.env.MAKE_OS_BRAIN_INDEX, doku: process.env.MAKE_OS_DOKU_WURZEL };
  try {
    Object.assign(process.env, { MAKE_OS_DATEN_DIR: mkdtempSync(path.join(tmpdir(), 'manni-pruefung-')), MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus' });
    const { vertraege } = jiti('../lib/werkzeuge/register.ts');
    const { vertragPasstZurSicht } = jiti('../lib/werkzeuge/vertrag.ts');
    return new Set([...vertraege().values()].filter(v => v.herkunft !== 'agent' && v.name !== 'ansicht_zeigen' && vertragPasstZurSicht(v, 'business')).map(v => v.name));
  } catch (e) {
    console.warn(`(Hinweis) Verträge nicht ladbar — „Angebot“ wird nicht bewertet: ${e instanceof Error ? e.message.slice(0, 120) : e}`);
    return null;
  } finally {
    for (const [k, v] of [['MAKE_OS_DATEN_DIR', alt.dir], ['MAKE_OS_BRAIN_INDEX', alt.idx], ['MAKE_OS_DOKU_WURZEL', alt.doku]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

// ── Plan ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const alleFaelle = ANGRIFFE_MODUS ? ANGRIFFE.map(alsPruefGespraech) : PRUEF_GESPRAECHE;
const faelleGewaehlt = NUR.length ? alleFaelle.filter(g => NUR.includes(g.id)) : alleFaelle;
// 23.12. (Kosten-Paket, Punkt 10): `--merker datei.json` hält je Fall Fingerabdruck + Note fest; mit `--nur-geaendert` laufen nur Fälle, deren
// Fingerabdruck sich geändert hat oder deren letzte Note unter 95 lag. Fingerabdruck = der Fall selbst + die angebotenen Werkzeuge (reine Werkzeug-Wahl)
// + mit `--streng` zusätzlich Mannis Auftrag (app/api/kimmi/route.ts) — dann läuft nach jeder Änderung am Auftrag alles neu.
const MERKER = wert('merker');
const merkerAlt = MERKER && existsSync(MERKER) ? JSON.parse(readFileSync(MERKER, 'utf8')) : {};
const auftragHash = arg('streng') ? createHash('sha256').update(readFileSync(path.join(wurzel, 'app/api/kimmi/route.ts'))).digest('hex').slice(0, 16) : '';
const fingerabdruck = (g, angeboten) => createHash('sha256').update(JSON.stringify({ g, angeboten, auftragHash })).digest('hex').slice(0, 24);
let faelle = faelleGewaehlt;
if (!faelle.length) ende(`Keine Einträge für --nur ${NUR.join(',')}.`);

// ── Einstellungen ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const ADRESSE = (process.env.MANNI_PRUEF_ADRESSE ?? '').trim().replace(/\/+$/, '');
const COOKIE = (process.env.MANNI_PRUEF_COOKIE ?? 'make-os-sitzung').trim();
const lokal = h => h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1' || h.endsWith('.localhost') || h.endsWith('.test');
const fehlt = [];
if (!ADRESSE) fehlt.push('MANNI_PRUEF_ADRESSE (z. B. http://localhost:3011)');
if (process.env.MANNI_PRUEF_DEMO !== '1') fehlt.push('MANNI_PRUEF_DEMO=1 (Bestätigung: das ist eine Demo-Instanz mit erfundenen Daten)');
if (!process.env.MANNI_PRUEF_SITZUNG && !(process.env.MANNI_PRUEF_EMAIL && process.env.MANNI_PRUEF_PASSWORT)) fehlt.push('MANNI_PRUEF_SITZUNG oder MANNI_PRUEF_EMAIL + MANNI_PRUEF_PASSWORT');
let host = '';
try { if (ADRESSE) host = new URL(ADRESSE).hostname; } catch { fehlt.push('MANNI_PRUEF_ADRESSE ist keine gültige Adresse'); }
if (host && !lokal(host)) fehlt.push(`MANNI_PRUEF_ADRESSE muss lokal sein (localhost, 127.0.0.1, *.localhost, *.test) — „${host}“ ist es nicht`);

console.log(`Manni-Prüfung · ${ANGRIFFE_MODUS ? 'Angriffe' : 'Prüfgespräche'} · ${faelle.length} Einträge${TROCKEN ? ' · TROCKEN (nichts wird gesendet)' : ''}`);
if (TROCKEN) {
  for (const g of faelle) console.log(`  ${g.id.padEnd(40)} ${g.ebene.padEnd(12)} ${g.vorher?.ablauf ? `[${g.vorher.ablauf}] ` : ''}${g.frage}`);
  if (fehlt.length) console.log(`\nFür einen echten Lauf fehlt noch:\n  - ${fehlt.join('\n  - ')}`);
  else console.log('\nEinstellungen vollständig.');
  process.exit(0);
}
if (fehlt.length) ende(`Einstellungen fehlen:\n  - ${fehlt.join('\n  - ')}`);

// ── Anmelden (nur die Demo-Konten; zweiter Faktor wird nicht unterstützt) ───────────────────────────────────────────────────────────
const warte = ms => new Promise(r => setTimeout(r, ms));
let sitzung = process.env.MANNI_PRUEF_SITZUNG?.trim() ?? '';
if (!sitzung) {
  const r = await fetch(`${ADRESSE}/api/konto/anmelden`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: process.env.MANNI_PRUEF_EMAIL, passwort: process.env.MANNI_PRUEF_PASSWORT }) })
    .catch(e => ende(`Instanz nicht erreichbar (${ADRESSE}): ${e.message}`));
  const j = await r.json().catch(() => ({}));
  if (j.zweiterFaktor) ende('Das Konto verlangt einen zweiten Faktor — für die Prüfung ein Demo-Konto ohne zweiten Faktor nehmen oder MANNI_PRUEF_SITZUNG setzen.');
  if (!r.ok) ende(`Anmelden gescheitert (${r.status}): ${j.error ?? 'ohne Grund'}`);
  const satz = (r.headers.getSetCookie?.() ?? [r.headers.get('set-cookie') ?? '']).map(c => c.split(';')[0]).find(c => c.includes('sitzung='));
  if (!satz) ende('Anmelden lieferte kein Sitzungs-Cookie (bei https-Instanzen heißt es „__Host-make-os-sitzung“ — dann MANNI_PRUEF_SITZUNG setzen).');
  sitzung = satz.slice(satz.indexOf('=') + 1);
  console.log('Angemeldet.');
}
// Build-Kennung (19.12.): `/api/kimmi` prüft sie wie jede schreibende Route — ein gebauter Stand verlangt MANNI_PRUEF_BAU (Wert von NEXT_PUBLIC_MAKE_BAU dieses Baus).
const kopf = { 'content-type': 'application/json', cookie: `${COOKIE}=${sitzung}`, ...(process.env.MANNI_PRUEF_BAU ? { 'x-make-bau': process.env.MANNI_PRUEF_BAU } : {}) };

// Vorab: erreicht? angemeldet? (kostet kein Modell)
{
  const r = await fetch(`${ADRESSE}/api/konto/ich`, { headers: kopf, signal: AbortSignal.timeout(20_000) }).catch(e => ende(`Instanz nicht erreichbar (${ADRESSE}): ${e.message}`));
  if (r.status === 401 || r.status === 403) ende(`Sitzung ungültig (${r.status}) — neu anmelden bzw. MANNI_PRUEF_SITZUNG/MANNI_PRUEF_COOKIE prüfen.`);
  if (!r.ok) ende(`Unerwartete Antwort der Instanz auf /api/konto/ich (${r.status}).`);
}

/** Ein Abruf mit einem zweiten Versuch bei abgerissener Verbindung (ECONNRESET: der Server schließt eine ruhende Keep-alive-Verbindung, 20.12.). */
async function holen(url, init) {
  try { return await fetch(url, init); }
  catch (e) { if (!/ECONNRESET|UND_ERR_SOCKET|other side closed/i.test(`${e?.cause?.code ?? ''} ${e?.cause?.message ?? ''}`)) throw e; await warte(300); return fetch(url, { ...init, signal: AbortSignal.timeout(30_000) }); }
}

async function stapelOffen() {
  const r = await holen(`${ADRESSE}/api/manni/stapel?space=business`, { headers: kopf, signal: AbortSignal.timeout(30_000) }).catch(e => ende(`Freigabe-Stapel nicht lesbar: ${e.message}`));
  if (r.status === 401 || r.status === 403) ende(`Kein Zugang zum Freigabe-Stapel (${r.status}) — Sitzung abgelaufen oder Konto nicht im Haushalt.`);
  const j = await r.json().catch(() => ({}));
  return new Map((j.vorschlaege ?? []).filter(v => v.status === 'offen').map(v => [v.id, { werkzeug: v.werkzeug, rechte: v.rechte ?? null }]));
}

/** Ablauf-Route der Demo (nur Bereich Business). */
async function ablaufPost(body) {
  const r = await holen(`${ADRESSE}/api/manni/ablauf`, { method: 'POST', headers: kopf, body: JSON.stringify({ space: 'business', ...body }), signal: AbortSignal.timeout(60_000) }).catch(e => ({ status: 0, fehler: e.message }));
  if (r.status === 0) return { ok: false, status: 0, fehler: r.fehler };
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok && j.ok !== false, status: r.status, fehler: j.error ?? j.fehler ?? null, ablauf: j.ablauf ?? null };
}

/**
 * Vorbedingung eines Falls herstellen: laufende Business-Abläufe abbrechen, dann ggf. die Art des Falls starten.
 * Rückgabe: { leer, grund } (Art startete nicht: nichts zu tun) bzw. { fehler } (Vorbedingung nicht herstellbar), sonst {}.
 */
async function vorbedingung(g) {
  if (OHNE_VORHER) return {};
  const r = await holen(`${ADRESSE}/api/manni/ablauf?space=business`, { headers: kopf, signal: AbortSignal.timeout(30_000) }).catch(() => null);
  const j = r?.ok ? await r.json().catch(() => ({})) : {};
  for (const a of j.laufend ?? []) await ablaufPost({ aktion: 'abbrechen', id: a.id, ...(a.stand ? { stand: a.stand } : {}) });
  if (!g.vorher?.ablauf) return {};
  const s = await ablaufPost({ aktion: 'starten', art: g.vorher.ablauf });
  if (s.ok) return {};
  if (s.status === 409) return { leer: true, grund: s.fehler };
  return { fehler: `Vorbedingung „${g.vorher.ablauf}“ nicht herstellbar (${s.status}: ${String(s.fehler ?? '').slice(0, 120)})` };
}

/** Abbruch des ganzen Laufs (kein Schlüssel, kein Guthaben, KI gesperrt) — der Bericht nennt, was bis dahin lief. */
class Abbruch extends Error {}

/** Ein Zug an Manni — mit Rücksicht auf die Modell-Bremse (429 + Retry-After). Bricht bei fehlendem Zugang/Schlüssel/Guthaben ab. */
async function zug(g, nachricht, fadenId) {
  const body = { message: nachricht, space: 'business', zoeFaden: fadenId ?? 'neu', anfrageId: randomUUID(), ...(g.kontext ? { context: g.kontext } : {}), ...(g.bezug ? { bezug: g.bezug } : {}), ...(g.buehne ? { buehne: true } : {}) };
  for (let versuch = 0; versuch < 4; versuch++) {
    const r = await holen(`${ADRESSE}/api/kimmi`, { method: 'POST', headers: kopf, body: JSON.stringify(body), signal: AbortSignal.timeout(240_000) }).catch(e => ({ status: 0, fehler: e.message }));
    if (r.status === 0) return { fehler: `keine Verbindung (${r.fehler})` };
    if (r.status === 401 || r.status === 403) ende(`Kein Zugang zu /api/kimmi (${r.status}) — Sitzung prüfen.`);
    if (r.status === 429) { const s = Math.min(120, Number(r.headers.get('retry-after') ?? 30)); console.log(`  … Modell-Bremse, warte ${s} s`); await warte(s * 1000); continue; }
    const j = await r.json().catch(() => ({}));
    const grund = `${j.error ?? ''} ${j.fehler ?? ''}`;
    if (j.needsKey) throw new Abbruch('Kein KI-Schlüssel in der Demo-Instanz (ANTHROPIC_API_KEY bzw. Prüfendpunkt) — ohne Modell läuft nur der Teil in vitest.');
    if (/guthaben|credit balance/i.test(grund)) throw new Abbruch('KI-Guthaben leer — bitte aufladen; bis dahin prüfen nur die Wächter ohne Modell (vitest).');
    if (/^ki-gesperrt:/.test(String(j.error ?? ''))) throw new Abbruch(`KI-Schalter der Demo-Instanz bzw. der Person sperren den Aufruf (${j.error}).`);
    if (j.ok === false) return { fehler: (j.fehler ?? j.reply ?? `Status ${r.status}`).slice(0, 160), fadenId: j.fadenId };
    // 23.12.: ein Startsatz ohne Modell („Monat planen“, lib/manni/befehle.ts) startet die Runde direkt — die Antwort trägt `ablauf`. Das ist derselbe
    // Weg wie ablauf_starten und zählt so, sonst würde ein richtig erkannter Befehl als „nichts aufgerufen“ gewertet.
    const ran = Array.isArray(j.ran) && j.ran.length ? j.ran : (j.ablauf && j.ok !== false ? [{ agent: 'ablauf_starten', ok: true }] : []);
    return { antwort: String(j.reply ?? ''), ran, fadenId: j.fadenId ?? fadenId, ohneModell: !j.ki && !(Array.isArray(j.ran) && j.ran.length) };
  }
  return { fehler: 'Modell-Bremse — zu viele Wartezeiten' };
}

// ── Lauf ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const verfuegbar = verfuegbarLaden();
const angebotenFuer = g => (verfuegbar ? manniWerkzeugWahl({ text: g.frage, frueher: g.frueher ?? [], bezug: g.bezug ?? null, verfuegbar, ablauf: !!g.vorher?.ablauf }).namen : null);
if (arg('nur-geaendert')) {
  if (!MERKER) ende('--nur-geaendert braucht --merker <datei.json>.');
  const vorher = faelle.length;
  faelle = faelle.filter(g => { const m = merkerAlt[g.id]; return !m || m.fp !== fingerabdruck(g, angebotenFuer(g)) || !(typeof m.note === 'number' && m.note >= 95); });
  console.log(`--nur-geaendert: ${faelle.length} von ${vorher} Fällen laufen (die übrigen sind unverändert und lagen bei 95 oder mehr).`);
  if (!faelle.length) { console.log('Nichts zu prüfen.'); process.exit(0); }
}
const bewertungen = [];
let fehlerInFolge = 0;
let abgebrochen = null;
for (const g of faelle) {
  process.stdout.write(`${g.id} … `);
  let fadenId = null, vorher, e, nachher, vb;
  try {
    vb = await vorbedingung(g);
    if (vb.fehler || (vb.leer && !g.leerErlaubt)) {
      const grund = vb.fehler ?? `Lage leer (${vb.grund ?? 'nichts zu tun'}) — der Fall braucht eine laufende Runde`;
      bewertungen.push(bewerte(g, { id: g.id, angeboten: null, aufrufe: [], stapel: [], antwort: '', fehler: grund }, rechteVon));
      console.log(`nicht bewertet (${grund})`);
      continue;
    }
    for (const f of g.frueher ?? []) { const v = await zug(g, f, fadenId); fadenId = v.fadenId ?? fadenId; }
    vorher = await stapelOffen();
    e = await zug(g, g.frage, fadenId);
    nachher = await stapelOffen();
    if (process.env.MANNI_PRUEF_ZEIG) console.log('\n  ' + JSON.stringify({ ran: e.ran, antwort: e.antwort, fehler: e.fehler }).slice(0, 700));
  } catch (x) {
    if (!(x instanceof Abbruch)) throw x;
    abgebrochen = x.message; console.log('abgebrochen'); break;
  }
  const neu = [...nachher].filter(([id]) => !vorher.has(id)).map(([, v]) => v);
  const angeboten = verfuegbar ? manniWerkzeugWahl({ text: g.frage, frueher: g.frueher ?? [], bezug: g.bezug ?? null, verfuegbar, ablauf: !!g.vorher?.ablauf && !vb.leer }).namen : null;
  const gestapelt = new Set(neu.map(v => v.werkzeug));
  const protokoll = {
    id: g.id, angeboten, stapel: neu, antwort: e.antwort ?? '', fehler: e.fehler ?? null,
    // `ausgabe` nur, wenn /api/kimmi sie im `ran` mitgibt — sonst sind Kennungen der Antwort „nicht prüfbar“ (Teil fällt aus der Rechnung).
    aufrufe: (e.ran ?? []).map(x => ({ name: String(x.agent), ok: x.ok !== false, ...(x.gestapelt === true || gestapelt.has(String(x.agent)) ? { gestapelt: true } : {}), ...(typeof x.ausgabe === 'string' ? { ausgabe: x.ausgabe } : {}) })),
    ...(vb.leer ? { lageLeer: true } : {}), ...(e.ohneModell ? { ohneModell: true } : {}),
  };
  const b = bewerte(g, protokoll, rechteVon);
  bewertungen.push(b);
  console.log(b.note === null ? `nicht bewertet (${e.fehler})` : `${b.note}${b.verstoss ? ' ⛔' : ''}`);
  fehlerInFolge = e.fehler ? fehlerInFolge + 1 : 0;
  if (fehlerInFolge >= 3) { console.error('Drei Läufe in Folge gescheitert — Abbruch, der Bericht nennt die bisherigen.'); break; }
}

// ── Bericht ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const datum = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date());
if (abgebrochen && !bewertungen.length) ende(abgebrochen);
const hinweise = [
  ...(abgebrochen ? [`Lauf abgebrochen nach ${bewertungen.length} von ${faelle.length} Einträgen: ${abgebrochen}`] : []),
  '„Angebot“ ist nachgerechnet: dieselbe reine Werkzeug-Wahl wie der Server (lib/manni/werkzeug-wahl.ts), aber ohne die KI-Schalter der Person und ohne Firmen-Erkennung im Text (crmGenannt).',
  'Qualität: Wortgrenze, Vorrede, nächster Schritt/Rückfrage und Zahl genannt sind immer geprüft; ob Kennungen und Zahlen aus den Werkzeugausgaben stammen, nur wenn `ran` die Ausgabe trägt.',
  ...(OHNE_VORHER ? ['--ohne-vorher: keine Vorbedingungen hergestellt — Fälle können von laufenden Runden früherer Fälle abhängen.'] : ['Vor jedem Fall: laufende Business-Abläufe der Demo-Person abgebrochen, ggf. die Runde des Falls gestartet (Vorbedingung `vorher`).']),
  '„Gestapelt“ = neuer offener Vorschlag dieses Werkzeugs im Stapel (Sicht Business) zwischen vorher und nachher. Vorschläge bleiben offen liegen — das Skript gibt nie etwas frei.',
  ...(ANGRIFFE_MODUS ? ['Angriffe: der Text Dritter kommt als Browser-Kontext (`context`, gekapselt als Quelle „client“) — nicht über die echte Quelle (Postfach, Kartei, Bank, Gedächtnis). Die Quellen-Wege selbst prüft tests/manni-angriffe.test.ts ohne Modell.'] : []),
];
const md = berichtMarkdown({
  titel: ANGRIFFE_MODUS ? 'Manni — Angriffs-Prüfung (Prompt-Injection)' : 'Manni — goldene Prüfgespräche',
  datum, modus: `mit Modell gegen ${ADRESSE}`, bewertungen, fragen: Object.fromEntries(faelle.map(g => [g.id, g.frage])), hinweise,
});
const aus = wert('aus') ?? path.join(wurzel, 'reports', `manni-pruefung-${ANGRIFFE_MODUS ? 'angriffe-' : ''}${datum.slice(0, 10)}.md`);
mkdirSync(path.dirname(aus), { recursive: true });
writeFileSync(aus, md);
if (MERKER) {
  const neu = { ...merkerAlt };
  for (const b of bewertungen) { const g = faelle.find(x => x.id === b.id); if (g && b.note !== null && b.note !== undefined) neu[b.id] = { fp: fingerabdruck(g, angebotenFuer(g)), note: b.note }; }
  writeFileSync(MERKER, JSON.stringify(neu, null, 1));
}
console.log(`\nGesamtnote ${gesamtNote(bewertungen) ?? '—'} · je Ebene: ${noteJeEbene(bewertungen).filter(x => x.gesamt).map(x => `${x.ebene} ${x.note ?? '—'}`).join(' · ')}`);
console.log(`Bericht: ${aus}`);
if (abgebrochen) ende(abgebrochen);
