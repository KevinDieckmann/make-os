// ─── Aktions-Katalog · Runde 2 · Dateien & Planungs-Reste (19.12.) ─────────────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). Regeln wie in den anderen Teil-Listen: Route der Oberfläche, Körper genau wie die Oberfläche
// ihn schickt, Wirkung, Vorschau — rein, client-sicher, keine Namen/Beträge. Hilfen lokal (kein Import aus aktionen.ts).
//
// Planungs-Reste (MANNI_ABDECKUNG.md › Runde 2 › D):
//   nordstern_setzen              PUT   /api/planung/nordstern        Text des Haushalts mit Stand (409), leer = entfernen — nur volle Mitglieder
//   einheit_anlegen               POST  /api/planung/einheiten        Business-Einheit für Ziele/Meilensteine — nur im Modus Business
//   routinen_erinnerung           PATCH /api/planung/routinen-person  „Erinnerungen auch aufs Handy“ der EIGENEN Person (an nur mit Einwilligung (a))
//   routinen_kalender             POST  /api/planung/routinen-person  eigene Routinen-Blöcke jetzt in den Kalender nachziehen
// Nur im Modus Privat (`bereich: 'privat'` — lib/manni/aktion-werkzeug.ts lehnt jede andere Sicht ab, lib/manni/privat-aufloesen.ts kein Konto
// „nur Business“):
//   eigener_meilenstein_anlegen   PATCH /api/state/meilensteine-eigen an einem EIGENEN Ziel (immer Privat)
//   eigener_meilenstein_aendern   PATCH /api/state/meilensteine-eigen mit Stand (409): Titel, Termin, Fortschritt, erledigt, archivieren
//   arbeitsrahmen_setzen          PUT   /api/arbeitsrahmen            die EIGENEN Business-freien Zeiten (ganze Liste, mit Stand → 409)
//   sport_block                   POST  /api/sport/kalender           eine geplante Einheit als Block in den eigenen Kalender (Art. 9: PRIVAT_GESUNDHEIT)
//   ruecklage_setzen              POST  /api/privat                   Rücklage in Euro (kein Geld bewegt sich — eine Angabe für den Privat-Index)
//   privat_schwelle               POST  /api/privat                   eigene Ampel-Schwelle einer Kennzahl des Privat-Index (oder zurück auf die Vorgabe)
// Alle diese Routen nehmen nur die Person selbst per Sitzung (Dienstweg 403) — keine Zeile in lib/manni/innen.ts: ein Ja über einen Kanal führt
// nichts aus, die Karte bleibt liegen.
//
// NICHT hier, mit Grund:
//   · Austausch am Meilenstein (Nachricht, Notiz, Link — POST /api/planung/meilenstein): die Route kennt keinen Bereich; ob der Meilenstein zum
//     Modus gehört, muss der Server VOR der Karte prüfen → eigenes Werkzeug `meilenstein_austausch` (lib/manni/planung-werkzeuge.ts).
//   · Dateien aus dem Chat-Anhang (Beleg, Produkt-/Mandats-Import, Unterlagen): der Körper trägt den Inhalt der Datei — den liest nur der Server
//     aus der Ablage, nie eine reine Katalog-Zeile → Werkzeuge `datei_eingang`/`datei_uebernehmen` (lib/manni/datei-eingang.ts).
import type { AktionDef } from './typen';
import { WEG } from '@/lib/wege';
import { PRIVAT_KENNZAHLEN } from '@/lib/privat/index';

const t = (v: unknown, n = 80) => String(v ?? '').slice(0, n);
const mitWert = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
const SPACE = { typ: 'wahl', werte: ['business', 'privat'], beschreibung: 'Setzt das System aus dem Modus — nicht angeben' } as const;
const KENNUNG = /^[A-Za-z0-9][A-Za-z0-9_.:~-]{0,79}$/;
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const kennungFehler = (v: unknown, was: string, woher: string) => (typeof v === 'string' && KENNUNG.test(v) ? null : `${was}: das ist keine Kennung — lies sie mit ${woher}.`);

export const NORDSTERN_ZEICHEN = 1000;
export const EINHEIT_NUR_BUSINESS = 'Einheiten gibt es nur im Business — im Modus Privat lege ich keine an. Wechsle oben auf Business.';
/** Kennzahlen des Privat-Index, deren Ampel-Schwelle die Person selbst setzen kann (lib/privat/index.ts — Wächter prüft den Gleichlauf). */
export const PRIVAT_SCHWELLEN_IDS: readonly string[] = PRIVAT_KENNZAHLEN.map(k => k.id);

// ── Business-freie Zeiten: „mo-fr 18:00-08:00; sa,so 00:00-24:00“ → Fenster wie die Oberfläche (Tage 0 = Sonntag … 6 = Samstag) ───────────────
export const RAHMEN_FENSTER_MAX = 10;
const TAG_NR: Readonly<Record<string, number>> = { so: 0, mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6 };
const TAG_NAME = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;
export interface RahmenFenster { tage: number[]; von: string; bis: string }

/** Rein (getestet): den Text der Aktion in Fenster lesen — oder ein Satz, warum nicht. Nichts wird geraten oder gekürzt. */
export function rahmenFensterLesen(roh: unknown): { ok: true; fenster: RahmenFenster[] } | { ok: false; fehler: string } {
  const teile = String(roh ?? '').split(';').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (teile.length > RAHMEN_FENSTER_MAX) return { ok: false, fehler: `Höchstens ${RAHMEN_FENSTER_MAX} eigene Zeitfenster.` };
  const fenster: RahmenFenster[] = [];
  for (const [i, teil] of teile.entries()) {
    const m = /^([a-z,\s-]+?)\s+(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/.exec(teil);
    const nein = { ok: false as const, fehler: `Zeitfenster ${i + 1}: so schreiben — „mo-fr 18:00-08:00“ (Tage mo di mi do fr sa so, mit Komma oder von-bis; mehrere Fenster mit Strichpunkt).` };
    if (!m || !HHMM.test(m[2]) || !(HHMM.test(m[3]) || m[3] === '24:00')) return nein;
    const tage = new Set<number>();
    for (const stueck of m[1].split(',').map(x => x.trim()).filter(Boolean)) {
      const [a, b, ...rest] = stueck.split('-').map(x => x.trim());
      if (rest.length || !(a in TAG_NR) || (b !== undefined && !(b in TAG_NR))) return nein;
      if (b === undefined) { tage.add(TAG_NR[a]); continue; }
      // von-bis läuft in Wochenrichtung (fr-mo = Fr, Sa, So, Mo).
      for (let d = TAG_NR[a]; ; d = (d + 1) % 7) { tage.add(d); if (d === TAG_NR[b]) break; }
    }
    if (!tage.size) return nein;
    fenster.push({ tage: [...tage].sort((x, y) => x - y), von: m[2], bis: m[3] });
  }
  return { ok: true, fenster };
}
const fensterText = (f: RahmenFenster) => `${f.tage.map(d => TAG_NAME[d]).join(', ')} ${f.von}–${f.bis}`;
const rahmenAus = (f: Readonly<Record<string, unknown>>): RahmenFenster[] => { const r = rahmenFensterLesen(f.leeren === true ? '' : f.fenster); return r.ok ? r.fenster : []; };

const eigenerMsStand = { liste: 'meilensteine', feld: 'stand', idFeld: 'id' } as const;

export const AKTIONEN_DATEIEN: readonly AktionDef[] = [
  // ── Planung: Nordstern, Einheiten, Routinen-Einstellung ───────────────────────────────────────────────────────────────────────────────
  {
    id: 'nordstern_setzen', bereich: 'planung', titel: 'Nordstern setzen',
    beschreibung: 'Setzt den Nordstern des Haushalts (das gemeinsame Ziel über Jahre, Planung › Jahr) — der GANZE Text wird ersetzt, höchstens 1000 Zeichen; entfernen: true nimmt ihn weg. Nur in den Worten der Person, nichts ergänzen. Den heutigen Text zeigt planung_lage (teil „rahmen“). Konten mit reinem Business-Zugang lesen ihn nur.',
    route: '/api/planung/nordstern', methode: 'PUT', wirkung: 'intern',
    felder: {
      text: { typ: 'text', max: NORDSTERN_ZEICHEN, beschreibung: 'Der neue Nordstern — ganzer Text' },
      entfernen: { typ: 'bool', beschreibung: 'true: den Nordstern entfernen (dann ohne text)' },
    },
    pflicht: [],
    standDokument: { pfad: 'stand' },
    pruefen: f => (f.entfernen === true ? (f.text ? 'Entweder text oder entfernen — nicht beides.' : null) : f.text ? null : 'Es fehlt: text (oder entfernen: true).'),
    anfrage: (f, _k, stand) => ({ text: f.entfernen === true ? '' : f.text, stand }),
    vorschau: f => (f.entfernen === true ? 'Nordstern entfernen — der bisherige Text fällt weg' : `Neuer Nordstern (ersetzt den bisherigen ganz): „${t(f.text, NORDSTERN_ZEICHEN)}“`),
    zeigen: () => WEG.jahr(),
  },
  {
    id: 'einheit_anlegen', bereich: 'planung', titel: 'Business-Einheit anlegen',
    beschreibung: 'Legt eine Business-Einheit an, der Ziele und Meilensteine zugeordnet werden (2–40 Zeichen, höchstens 30 je Haushalt). Gibt es den Namen schon, bleibt alles, wie es ist. Umbenennen und Löschen gibt es nicht. Nur im Modus Business; vorhandene zeigt planung_lage (teil „rahmen“).',
    route: '/api/planung/einheiten', methode: 'POST', wirkung: 'intern',
    felder: { name: { typ: 'text', max: 40, beschreibung: 'Name der Einheit (2–40 Zeichen)' }, space: SPACE },
    pflicht: ['name'],
    pruefen: f => (f.space === 'privat' ? EINHEIT_NUR_BUSINESS : String(f.name ?? '').trim().length < 2 ? 'name: mindestens 2 Zeichen.' : null),
    anfrage: f => ({ name: f.name }),
    vorschau: f => `Einheit „${t(f.name, 40)}“ — danach für Ziele und Meilensteine wählbar (bleibt, lässt sich nicht umbenennen)`,
    zeigen: () => WEG.jahr(),
  },
  {
    id: 'routinen_erinnerung', bereich: 'planung', titel: 'Routinen-Erinnerung aufs Handy',
    beschreibung: 'Schaltet für die Person selbst „Erinnerungen an Routinen auch aufs Handy“ ein oder aus (handy: true/false). Einschalten geht nur mit ihrer Einwilligung zum Verarbeiten von Gesundheitsdaten — sonst lehnt der Server ab; sag das dann ruhig. Den heutigen Stand zeigt planung_lage (teil „rahmen“).',
    route: '/api/planung/routinen-person', methode: 'PATCH', wirkung: 'intern',
    felder: { handy: { typ: 'bool', beschreibung: 'true = Erinnerungen aufs Handy, false = aus' } },
    pflicht: ['handy'],
    anfrage: f => ({ handy: f.handy === true }),
    vorschau: f => (f.handy === true ? 'Erinnerungen an deine Routinen kommen auch aufs Handy' : 'Keine Routinen-Erinnerungen mehr aufs Handy'),
    zeigen: () => WEG.routinen(),
  },
  {
    id: 'routinen_kalender', bereich: 'planung', titel: 'Routinen-Blöcke nachziehen',
    beschreibung: 'Zieht die Kalender-Blöcke der EIGENEN Routinen mit „Kalender-Block“ jetzt nach (sonst macht das der Morgenlauf): legt fehlende an und entfernt nur eigene künftige Routinen-Blöcke, die nicht mehr gelten. Keine Felder. Ohne verbundenen Kalender ändert sich nichts.',
    route: '/api/planung/routinen-person', methode: 'POST', wirkung: 'intern',
    felder: {},
    pflicht: [],
    anfrage: () => ({ aktion: 'kalender' }),
    vorschau: () => 'Kalender-Blöcke deiner Routinen jetzt abgleichen — fehlende anlegen, überholte eigene künftige Routinen-Blöcke entfernen',
    zeigen: () => WEG.routinen(),
  },
  // ── Nur Privat: eigene Meilensteine an eigenen Zielen ─────────────────────────────────────────────────────────────────────────────────
  {
    id: 'eigener_meilenstein_anlegen', bereich: 'privat', titel: 'Eigenen Meilenstein anlegen',
    beschreibung: 'Legt einen EIGENEN Meilenstein an einem eigenen Ziel der Person an (immer Privat, sieht nur sie — außer sie teilt das Ziel). ziel = Kennung eines eigenen Ziels aus planung_lage (teil „eigene“). Für gemeinsame Meilensteine: meilenstein_anlegen.',
    route: '/api/state/meilensteine-eigen', methode: 'PATCH', wirkung: 'intern',
    felder: {
      titel: { typ: 'text', max: 200, beschreibung: 'Titel des Meilensteins' },
      ziel: { typ: 'text', max: 80, beschreibung: 'Kennung des EIGENEN Ziels (ziel=… aus planung_lage, teil „eigene“)' },
      faellig: { typ: 'datum', beschreibung: 'Fällig am JJJJ-MM-TT (optional)' },
      messlatte: { typ: 'text', max: 300, beschreibung: 'Woran „erreicht“ gemessen wird (optional)' },
    },
    pflicht: ['titel', 'ziel'],
    pruefen: f => kennungFehler(f.ziel, 'ziel', 'planung_lage (teil „eigene“)'),
    anfrage: (f, kennung) => ({ ops: [{ op: 'upsert', eintrag: { id: kennung, titel: f.titel, zielId: f.ziel, fortschritt: 0, erledigt: false, ...mitWert({ faellig: f.faellig, messlatte: f.messlatte }) } }] }),
    vorschau: f => `Eigener Meilenstein „${t(f.titel, 120)}“ am eigenen Ziel ${t(f.ziel, 60)}${f.faellig ? ` · fällig ${t(f.faellig, 10)}` : ''}${f.messlatte ? ` · Messlatte „${t(f.messlatte)}“` : ''}`,
    zeigen: f => WEG.ziel(String(f.ziel)),
  },
  {
    id: 'eigener_meilenstein_aendern', bereich: 'privat', titel: 'Eigenen Meilenstein ändern',
    beschreibung: 'Ändert einen EIGENEN Meilenstein der Person: Titel, Termin, Fortschritt (0–100), Messlatte, erledigt (true/false) oder archivieren (true — verschwindet aus den Listen, bleibt gespeichert). Nur die genannten Felder. Kennung aus planung_lage (teil „eigene“).',
    route: '/api/state/meilensteine-eigen', methode: 'PATCH', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des eigenen Meilensteins (eigener_meilenstein=…)' },
      titel: { typ: 'text', max: 200, beschreibung: 'Neuer Titel (optional)' },
      faellig: { typ: 'datum', beschreibung: 'Neuer Termin JJJJ-MM-TT (optional)' },
      fortschritt: { typ: 'zahl', beschreibung: 'Fortschritt 0–100 (optional)' },
      messlatte: { typ: 'text', max: 300, beschreibung: 'Messlatte (optional)' },
      erledigt: { typ: 'bool', beschreibung: 'true = erledigt, false = wieder offen (optional)' },
      archivieren: { typ: 'bool', beschreibung: 'true = ins Archiv (nichts wird gelöscht)' },
    },
    pflicht: ['id'],
    stand: eigenerMsStand,
    pruefen: f => kennungFehler(f.id, 'id', 'planung_lage (teil „eigene“)')
      ?? (['titel', 'faellig', 'fortschritt', 'messlatte', 'erledigt', 'archivieren'].some(k => f[k] !== undefined) ? null : 'Nenne mindestens ein Feld, das sich ändern soll.')
      ?? (f.archivieren === false ? 'archivieren: nur true — zurückholen geht in der Planung aus dem Archiv.' : null)
      ?? (f.fortschritt !== undefined && (!Number.isInteger(f.fortschritt) || Number(f.fortschritt) < 0 || Number(f.fortschritt) > 100) ? 'fortschritt: ganze Zahl von 0 bis 100.' : null),
    anfrage: (f, _k, stand) => ({ ops: [{ op: 'teil', id: f.id, felder: {
      ...mitWert({ titel: f.titel, faellig: f.faellig, fortschritt: f.erledigt === true ? 100 : f.fortschritt, messlatte: f.messlatte }),
      ...(typeof f.erledigt === 'boolean' ? { erledigt: f.erledigt } : {}),
      ...(f.archivieren === true ? { archiviertAm: new Date().toISOString() } : {}),
    }, ...(stand ? { stand } : {}) }] }),
    vorschau: f => [f.titel && `Titel „${t(f.titel, 120)}“`, f.faellig && `fällig ${t(f.faellig, 10)}`, typeof f.fortschritt === 'number' && `Fortschritt ${f.fortschritt} %`, f.messlatte && `Messlatte „${t(f.messlatte)}“`,
      f.erledigt === true && 'erledigt', f.erledigt === false && 'wieder offen', f.archivieren === true && 'ins Archiv — nichts wird gelöscht'].filter(Boolean).join(' · ') || '—',
    zeigen: () => WEG.jahr(),
  },
  // ── Nur Privat: die eigenen Business-freien Zeiten (Familie › Rahmen) ─────────────────────────────────────────────────────────────────
  {
    id: 'arbeitsrahmen_setzen', bereich: 'privat', titel: 'Eigene Business-freie Zeiten setzen',
    beschreibung: 'Setzt die EIGENEN Business-freien Zeiten der Person (zusätzlich zu den gemeinsamen der Familie — die bleiben, wie sie sind). Die eigene Liste wird GANZ ersetzt: lies sie vorher mit planung_lage (teil „rahmen“) und nenne alle Fenster, die bleiben sollen. Schreibweise: „mo-fr 18:00-08:00; sa,so 00:00-24:00“ (bis vor von = über Mitternacht), höchstens 10. leeren: true entfernt alle eigenen.',
    route: '/api/arbeitsrahmen', methode: 'PUT', wirkung: 'intern',
    felder: {
      fenster: { typ: 'text', max: 400, beschreibung: 'Alle eigenen Fenster, mit Strichpunkt getrennt: „<tage> HH:MM-HH:MM“' },
      leeren: { typ: 'bool', beschreibung: 'true: alle eigenen Fenster entfernen (dann ohne fenster)' },
    },
    pflicht: [],
    standDokument: { pfad: 'eigene.stand' },
    pruefen: f => {
      if (f.leeren === true) return f.fenster ? 'Entweder fenster oder leeren — nicht beides.' : null;
      if (!f.fenster) return 'Es fehlt: fenster (oder leeren: true).';
      const r = rahmenFensterLesen(f.fenster);
      return r.ok ? (r.fenster.length ? null : 'Es fehlt: fenster (oder leeren: true).') : r.fehler;
    },
    anfrage: (f, _k, stand) => ({ fenster: rahmenAus(f), stand }),
    vorschau: f => { const l = rahmenAus(f); return l.length ? `Deine eigenen Business-freien Zeiten danach (${l.length}, ersetzt die bisherige eigene Liste): ${l.map(fensterText).join(' · ')}` : 'Alle eigenen Business-freien Zeiten entfernen — die gemeinsamen der Familie bleiben'; },
    zeigen: () => WEG.familie('rahmen'),
  },
  // ── Nur Privat: Sport-Einheit in den Kalender, Rücklage und Schwellen des Privat-Index ────────────────────────────────────────────────
  {
    id: 'sport_block', bereich: 'privat', titel: 'Training in den Kalender',
    beschreibung: 'Trägt EINE geplante Trainings-Einheit der Person als Block in ihren eigenen Kalender ein (privat — andere sehen nur „Belegt“; Titel und Dauer kommen aus dem Plan). einheit und datum aus trainingsplan_lesen (einheit=…). Steht der Block schon da, wird nichts doppelt angelegt.',
    route: '/api/sport/kalender', methode: 'POST', wirkung: 'intern',
    felder: {
      datum: { typ: 'datum', beschreibung: 'Tag der Einheit JJJJ-MM-TT (wie im Plan)' },
      einheit: { typ: 'text', max: 64, beschreibung: 'Kennung der geplanten Einheit (einheit=… aus trainingsplan_lesen)' },
      uhrzeit: { typ: 'text', max: 5, beschreibung: 'Beginn HH:MM' },
    },
    pflicht: ['datum', 'einheit', 'uhrzeit'],
    pruefen: f => (typeof f.einheit === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(f.einheit) ? null : 'einheit: die Kennung aus trainingsplan_lesen (einheit=…).')
      ?? (typeof f.uhrzeit === 'string' && HHMM.test(f.uhrzeit) ? null : 'uhrzeit: HH:MM (z. B. 07:30).'),
    anfrage: f => ({ datum: f.datum, einheitId: f.einheit, startMin: Number(String(f.uhrzeit).slice(0, 2)) * 60 + Number(String(f.uhrzeit).slice(3, 5)) }),
    vorschau: f => `Geplante Einheit am ${t(f.datum, 10)} um ${t(f.uhrzeit, 5)} als privater Block in deinen Kalender (Dauer aus dem Plan)`,
    zeigen: () => WEG.sport('training'),
  },
  {
    id: 'ruecklage_setzen', bereich: 'privat', titel: 'Rücklage eintragen',
    beschreibung: 'Trägt die Rücklage des Haushalts in Euro ein (Stand = heute) — eine Angabe für den Privat-Index (Notgroschen), es wird kein Geld bewegt. Betrag genau so, wie die Person ihn nennt. entfernen: true nimmt die Angabe weg.',
    route: '/api/privat', methode: 'POST', wirkung: 'intern',
    felder: {
      betrag: { typ: 'zahl', beschreibung: 'Rücklage in Euro (0 bis 100 Mio.)' },
      entfernen: { typ: 'bool', beschreibung: 'true: die Angabe entfernen (dann ohne betrag)' },
    },
    pflicht: [],
    pruefen: f => (f.entfernen === true ? (f.betrag !== undefined ? 'Entweder betrag oder entfernen — nicht beides.' : null)
      : typeof f.betrag !== 'number' ? 'Es fehlt: betrag (oder entfernen: true).' : f.betrag < 0 || f.betrag > 1e8 ? 'betrag: 0 bis 100 Mio. Euro.' : null),
    anfrage: f => ({ ruecklage: f.entfernen === true ? null : Math.round(Number(f.betrag) * 100) / 100 }),
    vorschau: f => (f.entfernen === true ? 'Angabe zur Rücklage entfernen' : `Rücklage ${Number(f.betrag).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })} (Stand heute) — nur eine Angabe, kein Geld bewegt sich`),
    zeigen: () => WEG.privatIndex('ruecklage'),
  },
  {
    id: 'privat_schwelle', bereich: 'privat', titel: 'Schwelle im Privat-Index setzen',
    beschreibung: 'Setzt für EINE Kennzahl des Privat-Index die eigenen Ampel-Schwellen (gruen und rot als Zahl in der Einheit der Kennzahl) — oder stellt mit zuruecksetzen: true die Vorgabe wieder her. Bei „mehr ist besser“ liegt gruen über rot, sonst darunter; der Server lehnt Unpassendes ab.',
    route: '/api/privat', methode: 'POST', wirkung: 'intern',
    felder: {
      kennzahl: { typ: 'wahl', werte: PRIVAT_SCHWELLEN_IDS, beschreibung: 'Kennung der Kennzahl' },
      gruen: { typ: 'zahl', beschreibung: 'Ab hier grün' },
      rot: { typ: 'zahl', beschreibung: 'Ab hier rot' },
      zuruecksetzen: { typ: 'bool', beschreibung: 'true: zurück auf die Vorgabe (dann ohne gruen/rot)' },
    },
    pflicht: ['kennzahl'],
    pruefen: f => (f.zuruecksetzen === true ? (f.gruen !== undefined || f.rot !== undefined ? 'Entweder gruen und rot oder zuruecksetzen — nicht beides.' : null)
      : typeof f.gruen === 'number' && typeof f.rot === 'number' ? (f.gruen === f.rot ? 'gruen und rot dürfen nicht gleich sein.' : null) : 'Es fehlen: gruen und rot (oder zuruecksetzen: true).'),
    anfrage: f => ({ schwelle: f.zuruecksetzen === true ? { id: f.kennzahl, zuruecksetzen: true } : { id: f.kennzahl, gruen: f.gruen, rot: f.rot } }),
    vorschau: f => (f.zuruecksetzen === true ? `Kennzahl ${t(f.kennzahl, 40)}: Schwellen zurück auf die Vorgabe` : `Kennzahl ${t(f.kennzahl, 40)}: grün ab ${f.gruen}, rot ab ${f.rot}`),
    zeigen: f => WEG.privatIndex('index', String(f.kennzahl)),
  },
];
