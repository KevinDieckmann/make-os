// ─── MAKE OS — Manni' Werkzeuge (Implementierungen) ────────────────────────
// Bis 07.09. steckten diese Funktionen in app/api/kimmi/route.ts. Sie stehen
// jetzt für sich, weil das Register (register.ts) sie mit Risiko-Stufe,
// Trockenlauf und Protokoll umgibt — und weil eine 711-Zeilen-Route, in der
// Werkzeug, Schleife und Ausführung durcheinanderliegen, nicht prüfbar ist.
//
// Diese Datei enthält NUR die Wirkung. Was ein Werkzeug darf, entscheidet
// register.ts; ob es ausgeführt oder in den Stapel gelegt wird, entscheidet
// die Route.

import { loadJson, updateJson } from '@/lib/store/local-db';
import { PRIO_NAME, tagDe } from './vorschau-text';
import { aufgabenVonMeilenstein, fortschrittAusAufgaben } from '@/lib/planung/meilenstein-aufgaben';
import { meilensteineSichtbarFuer } from '@/lib/planung/eigene-ziele-sicht-server';
import { ZIEL_HORIZONTE, type ZieleDatei } from '@/lib/planung/typen';
import { ladeAufgaben, ladeAufgabenSicht } from '@/lib/aufgaben/speicher';
import { elternAusText } from '@/lib/aufgaben/ebenen';
import type { Op as EinkaufOp } from '@/lib/ernaehrung/modell';
import { localDay, tagePlus } from '@/lib/zeit';
import { landKurzname } from '@/lib/aufgaben/feiertage';
import { termineFuerManni } from '@/lib/kalender/manni-sicht-server';
import { GEHOERT_ZU_PRIVAT, finanzOrtAus, finanzOrtName, gehoertZuPrivat, istGesellschaft } from '@/lib/einheiten';
import type { FaktArt } from './gedaechtnis';
import { projektUnterlagen, dateiLesen } from './aufgaben-unterlagen';
import { AUFGABEN_WERKZEUGE } from './aufgaben-werkzeuge';
import { AKTION_WERKZEUGE } from '@/lib/manni/aktion-werkzeug';
import { VORGANG_WERKZEUGE } from '@/lib/manni/vorgang-werkzeuge';
import { ABLAUF_WERKZEUGE } from '@/lib/manni/ablauf-werkzeuge';
import { MAIL_WERKZEUGE } from '@/lib/manni/mail-entwurf';
import { MAIL_NEU_WERKZEUG, MAIL_NEU_WERKZEUGE } from '@/lib/manni/mail-neu';
import { FOLLOWUP_REGEL_WERKZEUGE } from '@/lib/manni/followup-regel-werkzeuge';
import { AUTOMATIK_WERKZEUGE } from '@/lib/manni/automatik-werkzeuge';
import { VERTRIEB_ASSIST_WERKZEUGE } from '@/lib/manni/vertrieb-assist-werkzeuge';
import { KUNDENGEWINNUNG_WERKZEUGE } from '@/lib/manni/kundengewinnung-werkzeuge';
import { MEHRKANAL_WERKZEUGE } from '@/lib/manni/mehrkanal-server';
import { BRAIN_AUFTRAG_WERKZEUGE } from '@/lib/manni/brain-auftraege';
import { BRAIN_VORSCHLAG_WERKZEUGE } from '@/lib/manni/brain-vorschlag-werkzeuge';
import { NOTIZ_AENDERN_WERKZEUGE } from '@/lib/manni/notiz-aendern-werkzeug';
import { TERMIN_WERKZEUGE } from '@/lib/manni/termin-werkzeug';
import { TERMIN_VERKNUEPFEN_WERKZEUGE } from '@/lib/manni/termin-verknuepfen';
import { BUCHUNGSANFRAGEN_WERKZEUGE } from '@/lib/manni/buchungsanfragen';
import { VISITENKARTE_WERKZEUGE } from '@/lib/manni/visitenkarte-werkzeug';
import { PLANUNG_WERKZEUGE } from '@/lib/manni/planung-werkzeuge';
import { PLAN_PRUEFEN_WERKZEUGE } from '@/lib/manni/plan-pruefen';
import { DATEI_EINGANG_WERKZEUGE } from '@/lib/manni/datei-eingang';
import { GESPRAECH_AUSWERTEN_WERKZEUGE } from '@/lib/manni/gespraech-auswerten-server';
import { HEUTE_WERKZEUGE } from '@/lib/manni/heute-werkzeuge';
import { PROJEKT_WERKZEUGE } from '@/lib/manni/projekt-werkzeuge';
import { INBOX_WERKZEUGE } from '@/lib/manni/inbox-werkzeuge';
import { LIEFERUNG_WERKZEUGE } from '@/lib/manni/lieferung-werkzeuge';
import { VERTRIEB_HILFE_WERKZEUGE } from '@/lib/manni/vertrieb-hilfe-werkzeuge';
import { VERTRIEB_HEBEL_WERKZEUGE } from '@/lib/manni/vertrieb-hebel-werkzeuge';
import { ARBEIT_WERKZEUGE } from './arbeit-werkzeug';
import { SPORT_WERKZEUGE } from './sport-werkzeuge';
import { PRIVAT_A7_WERKZEUGE } from './privat-werkzeuge';
import { GESUNDHEIT_WERKZEUGE } from './gesundheit-werkzeuge';
import { LEBEN_WERKZEUGE } from './leben-server';
import { PRIVAT_VAULT_WERKZEUGE } from './privat-vault-werkzeuge';
import { MARKETING_A3_WERKZEUGE } from './marketing-werkzeuge';
import { KANAELE_WERKZEUGE } from './kanaele-werkzeuge';
import { EXTERN_WERKZEUGE } from './extern-oeffnen';
import { RUECKFRAGE_WERKZEUGE } from './rueckfrage';
import { WAECHTER_WERKZEUGE } from './waechter-werkzeuge';
import { AUSBLICK_WERKZEUGE } from './ausblick-werkzeug';
import { A6_WERKZEUGE } from './unternehmen-werkzeuge';
import { CRM_LESE_LAEUFE, suche_kontakt as sucheKontaktSicht, crm_lage as crmLageSicht } from './crm-werkzeuge';
import { CRM_VORSCHLAG_LAUF, ausVorschlag } from './crm-vorschlag';
import { innen, innenFehler, innenKlasse, innenNein } from './innen';
import { planZugangFuer } from '@/lib/finanzen/haushalt/zugriff';
import { istFokusHorizont } from '@/lib/planung/fokus';
import { fokusSichtFuer } from '@/lib/planung/fokus-server';
import { setzeKontostand, erfasseRechnung, erfasseZahlung, erfassePlanposten, setzeZiele } from './finanz-werkzeuge';
import { neueKennung } from '@/lib/kennung';
import type { PlanArt } from '@/types/planer';
import { blockAnlegen } from '@/lib/planung/bloecke-server';
import { verbunden as icloudVerbunden } from '@/lib/kalender/icloud';
import { blockKollision } from '@/lib/planung/bloecke';
import { planTag } from '@/lib/planung/zeitstrahl';
import { vornameVon } from '@/lib/manni/grundauftrag';
import { fehlschlag, istWerkzeugErgebnis, type WerkzeugErgebnis, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';

// ── Manni plant: Block in den Kalender der Person (Vorgabe: „dass da auch drin geplant werden kann"). Seit F2 M8
// (29.09., Vorgabe „Manni schreibt nur über den Stapel“) ist `plan_block` freigabepflichtig (Register, Gruppe „kalender“):
// der Aufruf aus dem Gespräch oder einem Lauf legt einen Vorschlag in den Stapel, erst der Klick führt diese Funktion aus
// (`erzwingen`). Angelegt wird über den Blöcke-Weg (lib/planung/bloecke-server.ts `blockAnlegen`: iCloud-Termin der Art
// Fokus/Block im Kalender der Person → kalender-bezug → Änderungsprotokoll, ohne Teilnehmer) — nie über den Apple-Altweg,
// NIE über feste Termine (Kollision `blockKollision` bei der Freigabe, gelesen ohne Netz).
const PLAN_ARTEN_MANNI = ['fokus', 'reha', 'erholung', 'routine', 'pause', 'aufgabe', 'block'] as const;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const KEINE_PERSON_PLAN = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';

async function planBlock(input: Record<string, unknown>, _o?: unknown, person?: string): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON_PLAN); // Regel 5: nie ein Rückfall auf eine feste Person
  const date = String(input.date ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fehlschlag('eingabe', 'Fehlgeschlagen: date muss YYYY-MM-DD sein.');
  if (date < localDay()) return fehlschlag('eingabe', `Fehlgeschlagen: ${date} liegt in der Vergangenheit — plane ab heute (${localDay()}).`);
  // V3 (10.10., Werkzeug-Verträge; AGENTEN_KONZEPT_V2.md A4 S2 nannte genau diese Stelle): Uhrzeit, Dauer und Titel werden NICHT mehr still
  // geklemmt bzw. gekürzt — das Schema (Fenster 06:00–21:45, Raster 15, Dauer 15–240, Titel ≤ 120) prüft die Hülle vorher; wer das Werkzeug
  // direkt ruft, bekommt hier dieselbe klare Ablehnung.
  const startMin = Number(input.startMin);
  const dauerMin = Number(input.dauerMin);
  if (!Number.isInteger(startMin) || startMin < 6 * 60 || startMin > 22 * 60 - 15 || startMin % 15) return fehlschlag('eingabe', 'Fehlgeschlagen: startMin muss zwischen 360 und 1305 liegen, im 15-Minuten-Raster (540 = 09:00).');
  if (!Number.isInteger(dauerMin) || dauerMin < 15 || dauerMin > 240 || dauerMin % 15) return fehlschlag('eingabe', 'Fehlgeschlagen: dauerMin muss zwischen 15 und 240 liegen, im 15-Minuten-Raster.');
  const titel = String(input.titel ?? '').trim();
  if (!titel || titel.length > 120) return fehlschlag('eingabe', 'Fehlgeschlagen: titel fehlt oder ist länger als 120 Zeichen.');
  if (input.art !== undefined && input.art !== null && !(PLAN_ARTEN_MANNI as readonly string[]).includes(String(input.art))) return fehlschlag('eingabe', `Fehlgeschlagen: art ist eine von ${[...PLAN_ARTEN_MANNI].join(', ')}.`);
  const art = (PLAN_ARTEN_MANNI as readonly string[]).includes(String(input.art)) ? String(input.art) as PlanArt : 'block';
  const ende = startMin + dauerMin;
  if (!icloudVerbunden()) return fehlschlag('voruebergehend', 'Fehlgeschlagen: iCloud ist nicht verbunden — Blöcke sind Termine im Kalender.');

  // Feste Termine — nichts wird überplant. Über denselben Lesepfad wie Manni (R-Z #K4, für die Person gefiltert: private
  // der anderen nur „Belegt“, abgesagte fehlen). Ab dem Vortag gelesen: ein Termin über Mitternacht zählt mit (F2 M5).
  const kal = await termineFuerManni(person, tagePlus(date, -1), tagePlus(date, 1));
  const kollision = blockKollision(kal.termine, person, date, startMin, ende);
  if (kollision) return fehlschlag('konflikt', `Kollision mit festem Termin „${kollision.titel}“ (${hhmm(kollision.s)}–${hhmm(Math.min(kollision.e, 24 * 60 - 1))}) am ${date} — nicht eingeplant. Schlage eine freie Zeit vor.`);

  // Business-frei (08.10., Lücke 7, lib/arbeitsrahmen/regel.ts): Arbeit (Fokus, Aufgabe, eigener Block) kommt nie in eine
  // Business-freie Zeit der Person — Reha, Routine und Pause schon. Der Satz nennt keine Zeiten und keinen Grund aus der Familie.
  {
    const { istArbeitsBlock, ueberlappt } = await import('@/lib/arbeitsrahmen/regel');
    if (istArbeitsBlock(art === 'fokus' ? 'fokus' : 'block', art === 'fokus' || art === 'block' ? null : art)) {
      const { businessFreiFensterFuer } = await import('@/lib/arbeitsrahmen/server');
      const spannen = await businessFreiFensterFuer(person, date, tagePlus(date, 1)).catch(() => []);
      if (ueberlappt(spannen, `${date}T${hhmm(startMin)}:00`, ende >= 24 * 60 ? `${tagePlus(date, 1)}T00:00:00` : `${date}T${hhmm(ende)}:00`)) {
        return fehlschlag('sperre', `Nicht eingeplant: ${date} ${hhmm(startMin)}–${hhmm(Math.min(ende, 24 * 60 - 1))} liegt in einer Business-freien Zeit — dort plant Manni keine Arbeit. Schlage eine Zeit außerhalb vor (freie_zeit).`);
      }
    }
  }

  try {
    await blockAnlegen(person, { date, startMin, dauerMin, titel, art }, { art: 'zoe', person });
  } catch (e) {
    return fehlschlag('voruebergehend', `Fehlgeschlagen: ${e instanceof Error ? e.message.slice(0, 200) : 'Kalender nicht erreichbar.'}`);
  }
  return `Eingeplant: „${titel}“ am ${date}, ${hhmm(startMin)}–${hhmm(ende)} (${art}) — als Block im Kalender (iCloud), frei verschiebbar.`;
}

// ── Manni sucht freie Zeit (K6a, 29.09.; Verbindung aus K4): NUR lesen, über die EINE Lesefunktion `freieZeitFuer`
// (lib/kalender/freie-zeit.ts — dieselbe wie „Mit … planen“, Buchungsseite und Angebot). Liefert nur Zeiten, nie Titel:
// private Termine der anderen Person sind darin nur „belegt“ (maskiert je Person). Legt nichts an — einen Termin
// schlägt Manni danach vor, angelegt wird erst per Klick.
const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
async function freieZeit(input: Record<string, unknown>, _o?: unknown, person?: string): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON_PLAN); // S1 #17: kein Rückfall auf eine feste Person (Regel 5)
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Fehlgeschlagen: freie Zeit nur für Personen des Haushalts.');
  const roh = Array.isArray(input.personen) ? input.personen.map(String) : typeof input.personen === 'string' ? String(input.personen).split(',') : [];
  const personen = Array.from(new Set([person, ...roh.map(x => x.trim().toLowerCase()).filter(x => /^[a-z0-9-]{1,40}$/.test(x))])).slice(0, 4);
  for (const p of personen) if (!(await personImHaushaltDesInhabers(p))) return fehlschlag('rechte', `Fehlgeschlagen: ${p} gehört nicht zum Haushalt — freie Zeit nur für Personen des Haushalts.`);
  const dauerMin = Math.max(10, Math.min(480, Math.round(Number(input.dauerMin) || 60)));
  const tage = Math.max(1, Math.min(30, Math.round(Number(input.tage) || 7)));
  const von = /^\d{4}-\d{2}-\d{2}$/.test(String(input.von ?? '')) && String(input.von) >= localDay() ? String(input.von) : undefined;
  const { freieZeitFuer } = await import('@/lib/kalender/freie-zeit');
  // Business-freie Zeiten (08.10., Lücke 7) bietet `freieZeitFuer` nie an — K1 rechnet sie als belegt.
  const r = await freieZeitFuer({ personen, dauerMin, tage, grenze: 40, ...(von ? { von } : {}) });
  if (!r.vorschlaege.length) return `Keine gemeinsame freie Zeit von ${dauerMin} Min. für ${personen.join(' + ')} zwischen ${r.von} und ${r.bis} (Arbeitszeit aus der Wochenvorlage, Feiertage ${landKurzname()}, Abwesenheiten, Business-freie Zeiten).`;
  const zeilen = r.vorschlaege.slice(0, 12).map(v => `- ${WT[new Date(`${v.tag}T12:00:00Z`).getUTCDay()]} ${v.tag} ${v.start.slice(11, 16)}–${v.ende.slice(11, 16)}${v.feiertag ? ` (Feiertag ${v.feiertag})` : ''}`);
  return `Freie Zeit (${dauerMin} Min.) für ${personen.join(' + ')} von ${r.von} bis ${r.bis} — ${r.vorschlaege.length} Möglichkeiten, die ersten ${zeilen.length}:\n${zeilen.join('\n')}\nNur ein Vorschlag: einen Termin legt erst ein Klick im Kalender an.`;
}

// ─── Manni als Eingabe-Schicht: die Person ruft zu, Manni schreibt in die Stores.
// Interne Buchführung (nichts geht nach außen) — jede Erfassung wird im Chat
// knapp bestätigt und erscheint sofort in Finanzplanung/Meilensteinen/Markttraktion.

// Finanzen (09.10., Funde der Abdeckungs-Analyse #1/#3): setze_kontostand, erfasse_rechnung, erfasse_zahlung, erfasse_planposten und
// setze_ziele schreiben NUR über die Routen (lib/manni/finanz-werkzeuge.ts → lib/manni/innen.ts) — Zugang, Fassung/409, Protokoll, Buchung
// bei „bezahlt“, Business-Gesellschaft ohne stillen Rückfall. Vorher hier direkt mit updateJson.
export { planpostenFirma, FINANZPLAN_ALTWEG_WERKZEUGE } from './finanz-werkzeuge';
const eurW = (n: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Math.round(n || 0));

/** Eine Auswahl per Namensteil: genau ein Treffer (ein exakter Name gewinnt), sonst ein typisierter Fehlschlag (V3: mehrdeutig = Eingabe, keiner = nicht gefunden). */
function treffer<T extends { id: string; titel: string }>(liste: readonly T[], teil: string, was: string): T | WerkzeugErgebnis {
  const s = teil.trim().toLowerCase();
  const exakt = liste.filter(x => x.titel.trim().toLowerCase() === s);
  const l = exakt.length === 1 ? exakt : liste.filter(x => x.titel.toLowerCase().includes(s));
  if (l.length === 1) return l[0];
  return l.length
    ? fehlschlag('eingabe', `Fehlgeschlagen: ${was} „${teil}“ ist nicht eindeutig (${l.slice(0, 4).map(x => x.titel).join(' · ')}) — genauer benennen.`)
    : fehlschlag('nicht_gefunden', `Fehlgeschlagen: Kein ${was} passt zu „${teil}“.`);
}

/**
 * Meilenstein ändern (09.10., Funde der Abdeckungs-Analyse #5): NUR über `PATCH /api/state/meilensteine` (lib/manni/innen.ts) — mit Stand
 * (409, wenn inzwischen geändert), `listePatchen` (Protokoll), Kette und Bezugsprüfung (`kettePruefen`, `meilensteinBezugPruefen`: Bereiche
 * getrennt, Ziel im geteilten Bestand), `ohneToteVerweise`, Fortschritt-Regel, Liste je Meilenstein (`meilensteinStrukturSichern`) und
 * Ziele nachziehen — vorher schrieb das Werkzeug mit `updateJson` an alledem vorbei. Hier wird nur gesucht (was die Person sehen darf)
 * und die Änderung als `teil` gebaut.
 */
async function setzeMeilenstein(input: Record<string, unknown>, _origin?: string, person?: string): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON_PLAN);
  const suche = String(input.titel ?? '').trim().toLowerCase();
  if (!suche) return fehlschlag('eingabe', 'Fehlgeschlagen: titel fehlt.');
  const fortschritt = input.fortschritt != null && isFinite(Number(input.fortschritt)) ? Math.max(0, Math.min(100, Math.round(Number(input.fortschritt)))) : undefined;
  const erledigt = input.erledigt === true;
  // Verschieben (30.09.): jedes echte Datum bis 10 Jahre um heute — ausdrücklich auch im nächsten Jahr.
  const faellig = input.faellig != null && input.faellig !== '' ? planTag(input.faellig, localDay()) : undefined;
  if (faellig === null) return fehlschlag('eingabe', 'Fehlgeschlagen: faellig als Datum YYYY-MM-DD angeben (höchstens 10 Jahre voraus).');
  // Ziel und Kette (01.10., Ziel ↔ Meilenstein): `ziel` = Teil des Ziel-Titels (leer = Bezug lösen), `wartet_auf` = Teile der
  // Titel der Vorgänger (leere Liste = Kette lösen). Gilt wie alles hier nur über den Stapel (Register: freigabepflichtig).
  const zielText = input.ziel !== undefined ? String(input.ziel ?? '').trim() : undefined;
  const wartetRoh = input.wartet_auf !== undefined ? (Array.isArray(input.wartet_auf) ? input.wartet_auf : [input.wartet_auf]).map(x => String(x ?? '').trim()).filter(Boolean) : undefined;
  let zielWahl: { id: string; titel: string } | null = null;
  if (zielText) {
    const zd = await loadJson<ZieleDatei>('ziele');
    // EINE Konto-Sicht (09.10., E4-Rest): ein Konto „nur Business“ wählt (und sieht in der Rückfrage) nur Ziele des Business.
    const [{ privatAusgeblendetFuer }, { zieleOhnePrivat }] = await Promise.all([import('@/lib/zugang/konto-sicht-server'), import('@/lib/planung/bereich-sicht')]);
    const ohnePrivat = await privatAusgeblendetFuer(person).catch(() => true);
    const roh = ZIEL_HORIZONTE.flatMap(h => (Array.isArray(zd?.[h]) ? zd![h] : []).filter(z => !z.abgeleitetVon));
    // Gründungsfahrplan (14.10., Abnahme-Reste 2): ohne Zugang zur Firmen-Akte gibt es sein Ziel nicht — auch nicht zur Wahl.
    const { ohneFahrplanFuer } = await import('@/lib/planung/bereich-sicht-server');
    const alle = await ohneFahrplanFuer(ohnePrivat ? zieleOhnePrivat(roh) : roh, person, 'ziel');
    const t = treffer(alle, zielText, 'Ziel');
    if (istWerkzeugErgebnis(t)) return t;
    zielWahl = t;
  }
  // Lesen wie die Oberfläche: die Route liefert nur, was die Person sehen darf (eigene Ziele nur geteilt, 08.10.), je Zeile mit Stand.
  type Ms = { id: string; titel: string; fortschritt: number; erledigt: boolean; abgeleitetVon?: string; stand?: string };
  const g = await innen('/api/state/meilensteine', 'GET', null, person);
  if (innenNein(g)) return fehlschlag(innenKlasse(g), `Fehlgeschlagen: ${innenFehler(g)}`);
  const sichtbar = (Array.isArray(g.json.meilensteine) ? g.json.meilensteine : []) as Ms[];
  const m = sichtbar.find(x => x.titel.toLowerCase().includes(suche));
  if (!m) return fehlschlag('nicht_gefunden', `Fehlgeschlagen: Kein Meilenstein passt zu „${input.titel}“. Offene: ${sichtbar.filter(x => !x.erledigt).slice(0, 5).map(x => x.titel).join(' · ')}`);
  const felder: Record<string, unknown> = {};
  const teile: string[] = [];
  if (faellig) {
    felder.faellig = faellig;
    teile.push(`auf ${faellig.slice(8)}.${faellig.slice(5, 7)}.${faellig.slice(0, 4)} verschoben`);
  }
  if (zielText !== undefined) {
    // Ohne Ziel: `null` — JSON verwirft `undefined`; die Säuberung (lib/planung/meilensteine.ts) lässt das Feld dann weg.
    if (zielWahl) { felder.zielId = zielWahl.id; teile.push(`zahlt auf das Ziel „${zielWahl.titel}“ ein`); }
    else { felder.zielId = null; teile.push('ohne Ziel-Bezug'); }
  }
  if (wartetRoh) {
    const ids: string[] = [];
    for (const t of wartetRoh) {
      const w = treffer(sichtbar.filter(x => x.id !== m.id), t, 'Meilenstein');
      if (istWerkzeugErgebnis(w)) return w;
      if (!ids.includes(w.id)) ids.push(w.id);
    }
    felder.wartetAuf = ids.length ? ids : null;
    teile.push(ids.length ? `wartet auf ${ids.map(id => `„${sichtbar.find(x => x.id === id)?.titel}“`).join(', ')}` : 'wartet auf niemanden mehr');
  }
  // Aus einem Jahresziel abgeleitet: das eigene Datum/Ziel/Kette gilt — sonst zöge die Kaskade es zurück.
  if (m.abgeleitetVon && (faellig || zielText !== undefined || wartetRoh)) felder.angepasst = true;
  // Fortschritt-Regel (30.09., lib/planung/meilenstein-aufgaben.ts): mit Aufgaben rechnet er sich aus ihnen — dann nicht von Hand.
  const errechnet = fortschrittAusAufgaben(aufgabenVonMeilenstein(await ladeAufgaben(), m.id));
  if (erledigt) { felder.erledigt = true; felder.fortschritt = 100; felder.erledigtAm = localDay(); teile.push('abgehakt ✓'); }
  else if (fortschritt != null && errechnet !== null) teile.push(`nicht von Hand gesetzt — der Fortschritt rechnet sich aus seinen Aufgaben (${errechnet} %); Aufgaben abhaken oder den Meilenstein als erledigt setzen`);
  else if (fortschritt != null) { felder.fortschritt = fortschritt; teile.push(`auf ${fortschritt}% gesetzt`); }
  if (!Object.keys(felder).length) return teile.length ? `Erfasst: Meilenstein „${m.titel}“ ${teile.join(' und ')}.` : fehlschlag('eingabe', 'Nichts geändert — fortschritt, erledigt, faellig, ziel oder wartet_auf angeben.');
  // Als ganzer Eintrag (`upsert` mit Stand) wie die Oberfläche — dann zieht die Route auch die Liste des Meilensteins nach
  // (`meilensteinStrukturSichern`); `null` lässt die Säuberung ein Feld weg (Ziel/Kette lösen).
  const { stand, ...ohneStand } = m;
  const r = await innen('/api/state/meilensteine', 'PATCH', { ops: [{ op: 'upsert', eintrag: { ...ohneStand, ...felder }, ...(stand ? { stand } : {}) }] }, person);
  if (r.status === 409 && Array.isArray(r.json.konflikte) && (r.json.konflikte as unknown[]).length) return fehlschlag('konflikt', `Fehlgeschlagen: Der Meilenstein „${m.titel}“ wurde inzwischen geändert — nichts überschrieben, bitte noch einmal.`);
  if (innenNein(r)) return fehlschlag(innenKlasse(r), `Fehlgeschlagen: ${innenFehler(r).replace(/^Abgelehnt: /, '')}`);
  return `Erfasst: Meilenstein „${m.titel}“ ${teile.join(' und ')}.`;
}

/**
 * Fokus-Satz setzen — seit 09.10. NUR über `PUT /api/planung/fokus` (Privat und Business liegen getrennt, auch in den Daten): `fuer`
 * wir = Unser Fokus (Standard), ich = Mein Fokus der auslösenden Person; `space` privat|business (ohne Angabe
 * Privat, bei einem Konto „nur Business“ Business). Der Stand kommt aus derselben Lesestelle (lib/planung/fokus-server.ts) — 409 statt
 * Überschreiben, über 300 Zeichen 413 (nie gekürzt).
 */
async function setzeFokus(input: Record<string, unknown>, _origin?: string, person?: string): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON_PLAN);
  const h = String(input.horizont ?? '');
  if (!istFokusHorizont(h)) return fehlschlag('eingabe', 'Fehlgeschlagen: horizont tag|woche|monat|quartal|jahr nötig.');
  const zugang = await planZugangFuer(person);
  if (!zugang) return fehlschlag('rechte', 'Fehlgeschlagen: Der Fokus gehört zu einem Haushalt — dieses Konto hat keinen.');
  const bereich = input.space === 'privat' || input.space === 'business' ? input.space : zugang.sicht === 'privat' ? 'privat' : 'business';
  const wessen = input.fuer === 'ich' ? 'mein' : 'unser';
  // Fokus des Jahres je Jahr (30.09.): `jahr` nur beim Horizont Jahr, höchstens 10 Jahre um heute.
  const laufend = Number(localDay().slice(0, 4));
  const jahr = h === 'jahr' && input.jahr != null ? Number(input.jahr) : laufend;
  if (!Number.isInteger(jahr) || Math.abs(jahr - laufend) > 10) return fehlschlag('eingabe', 'Fehlgeschlagen: jahr als Jahreszahl angeben (höchstens 10 Jahre um heute).');
  const s = await fokusSichtFuer(person, bereich, { jahr });
  if ('fehler' in s) return fehlschlag('rechte', `Fehlgeschlagen: ${s.fehler}`);
  const text = String(input.text ?? '');
  const zelle = wessen === 'unser' ? s.horizonte[h].unser : s.horizonte[h].mein;
  const r = await innen('/api/planung/fokus', 'PUT', { bereich, wessen, horizont: h, ...(h === 'jahr' ? { jahr } : {}), text, stand: zelle.stand }, person);
  if (r.status === 409) return fehlschlag('konflikt', 'Fehlgeschlagen: Der Fokus wurde inzwischen geändert — nichts überschrieben, bitte noch einmal.');
  if (innenNein(r)) return fehlschlag(innenKlasse(r), `Fehlgeschlagen: ${innenFehler(r)}`);
  const wer = wessen === 'unser' ? 'Unser Fokus' : 'Mein Fokus';
  return `Erfasst: ${wer} (${h}${h === 'jahr' && jahr !== laufend ? ` ${jahr}` : ''}, ${bereich === 'privat' ? 'Privat' : 'Business'}) = „${text.trim()}“. ${h === 'jahr' && jahr !== laufend ? `Gilt ab Januar ${jahr}.` : 'Steht auf Heute und in Planung › Fokus und lenkt die Planung.'}`;
}

// ── Gesundheit (23.09.): die Griffe, die ein Satz auslöst ───────────────────
// Eine Person antwortet abends auf Telegram mit einem Satz („Routine gemacht, Stimmung 4,
// dankbar für ein gutes Gespräch“) — und Manni schreibt mehrere Bestände. Jedes
// Werkzeug ist frei: es erfasst nur, was die Person selbst gesagt hat.

/** Persönliche Bestände brauchen eine ausdrücklich benannte Person — kein Rückfall auf den Inhaber (26.09.). */
const KEINE_PERSON = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';
const HEUTE_ODER = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : localDay());

/**
 * Routine abhaken (09.10., Funde klein): Kategorie „Aufgaben & Ziele“ statt „Gesundheit“ (lib/datenschutz/ki-werkzeuge.ts) — eine
 * Business-Routine braucht keine Gesundheits-Einwilligung „an die KI“. Geschrieben wird wie in der Oberfläche (PUT /api/state/health:
 * `health-log` ist Art. 9) nur mit Einwilligung (a); Privat-Routinen (ihre Namen gehen an das Modell, oft Gesundheit) zusätzlich nur mit
 * (b) „an die KI“ — ohne (b) werden sie weder abgehakt noch aufgezählt.
 */
async function hakeRoutine(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const { routineAusZuruf } = await import('@/lib/gesundheit/eintraege');
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const wer = person;
  const { gesundheitStandFuer } = await import('@/lib/datenschutz/gesundheit-einwilligung');
  const g = await gesundheitStandFuer(wer);
  if (!g.verarbeitungErlaubt) return fehlschlag('sperre', 'Abgelehnt: Für das Abhaken fehlt die Einwilligung dieser Person (Einstellungen › Datenschutz › Gesundheit) — Routinen stehen im Gesundheits-Log. Nichts gespeichert.');
  const f = await loadJson<{ routinen?: { id: string; label: string; aktiv: boolean; owner?: string; space?: string; einheit?: string; tagesZiel?: number; uhrzeiten?: string[]; zaehlWort?: string }[] }>('routinen');
  const { tagesZielVon } = await import('@/lib/planung/rhythmus');
  // Nur Routinen, die diese Person sieht (eigene + gemeinsame) — nie die der anderen abhaken oder aufzählen.
  const { spaceVonRoutine } = await import('@/lib/planung/routinen');
  const privatAn = g.ki.an;
  // Business-Routinen sind Planung: nur mit eingeschaltetem Bereich „Aufgaben & Ziele“ (System › Datenschutz).
  const { kiSchalterFuer } = await import('@/lib/datenschutz/ki-einstellungen');
  const planungAn = (await kiSchalterFuer(wer)).bereiche.aufgaben;
  // EINE Konto-Sicht (09.10., E4-Rest): `routinenSichtbarFuer` — ein Konto „nur Business“ hakt (und nennt) keine Routine des Privat-Bereichs,
  // auch nicht mit (b); außerhalb des Haushalts keine.
  const { routinenSichtbarFuer } = await import('@/lib/planung/bereich-sicht-server');
  // Sicht (Prüf-Funde 11.10.): in der Sicht Business nur Business-Routinen, in Privat nur Privat-Routinen — weder abhaken noch aufzählen (vorher
  // nannte der Fehlertext im Business-Gespräch alle Privat-Routinen).
  const alle = (await routinenSichtbarFuer((f?.routinen ?? []).filter(r => r.aktiv), wer))
    .filter(r => { const sp = spaceVonRoutine(r as Parameters<typeof spaceVonRoutine>[0]); return (!kontext?.sicht || sp === kontext.sicht) && (sp === 'privat' ? privatAn : planungAn); });
  const zurufe = Array.isArray(input.routinen) ? (input.routinen as unknown[]).map(String) : [String(input.routine ?? '')];
  const ids = zurufe.map(z => routineAusZuruf(z, alle)).filter((x): x is string => !!x);
  if (!ids.length) return fehlschlag('nicht_gefunden', `Keine Routine passt zu „${zurufe.join(', ')}“. Es gibt: ${alle.map(r => r.label).join(' · ') || '—'}${kontext?.sicht === 'business' ? ' (in der Sicht Business nur Business-Routinen)' : !privatAn ? ' (Privat-Routinen nur mit der Einwilligung „An die KI geben“)' : ''}${kontext?.sicht === 'privat' ? ' (in der Sicht Privat nur Privat-Routinen)' : planungAn ? '' : ' (Business-Routinen: Bereich „Aufgaben & Ziele“ ist für Manni ausgeschaltet)'}`);
  const erledigt = input.erledigt !== false;
  const datum = HEUTE_ODER(input.datum);
  // Routinen 2 (10.10.): Zähler („2 Gläser getrunken“) und mehrmals täglich — `anzahl` zählt hoch (bzw. mit erledigt=false herunter); einfache
  // Routinen wie bisher an/aus. Geschrieben NUR über `routineHaken` (lib/planung/routinen-haken-server.ts: Zähler + Haken in einer Sperre).
  const anzahl = input.anzahl === undefined ? undefined : Number(input.anzahl);
  const { routineHaken } = await import('@/lib/planung/routinen-haken-server');
  const zeilen: string[] = [];
  for (const id of [...new Set(ids)]) {
    const r = alle.find(x => x.id === id);
    const zaehlt = !!r && tagesZielVon(r) > 1;
    const op = zaehlt ? { art: erledigt ? 'plus' as const : 'minus' as const, ...(anzahl ? { n: anzahl } : {}) } : { art: erledigt ? 'an' as const : 'aus' as const };
    const e = await routineHaken(wer, id, op, datum);
    if (!e.ok) return fehlschlag('nicht_gefunden', e.fehler);
    zeilen.push(e.ziel > 1 ? `${e.routine?.label ?? id} ${e.ist}/${e.ziel}${r?.zaehlWort ? ` ${r.zaehlWort}` : ''}${e.ist >= e.ziel ? ' — geschafft' : ''}` : (e.routine?.label ?? id));
  }
  return `${erledigt ? 'Abgehakt' : 'Zurückgenommen'}: ${zeilen.join(', ')} (${datum === localDay() ? 'heute' : datum}).`;
}

/**
 * Gesundheits-Werkzeuge schreiben nur wie die Oberfläche (09.10., Merge gesundheit-module): Einwilligung (a) der Person zuerst
 * (`gesundheitVerarbeitungErlaubt`, Art. 9), dann das Modul der Person (`moduleFuer`, lib/gesundheit/module-server.ts — ein
 * ausgeschaltetes Modul nimmt nichts an; nie schaltet ein Manni-Eintrag ein Modul über den Altbestand „von selbst“ ein).
 */
async function gesundheitsModulSperre(person: string, modul: 'haut' | 'serie'): Promise<WerkzeugErgebnis | null> {
  const { gesundheitVerarbeitungErlaubt } = await import('@/lib/datenschutz/gesundheit-einwilligung');
  if (!(await gesundheitVerarbeitungErlaubt(person))) return fehlschlag('sperre', 'Abgelehnt: Für Gesundheitsdaten fehlt die Einwilligung dieser Person (Einstellungen › Datenschutz). Nichts gespeichert.');
  const [{ moduleFuer }, { modulAusText }] = await Promise.all([import('@/lib/gesundheit/module-server'), import('@/lib/gesundheit/module')]);
  if (!(await moduleFuer(person))[modul]) return fehlschlag('sperre', `Abgelehnt: ${modulAusText(modul)} Nichts gespeichert.`);
  return null;
}

async function hautEintrag(input: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const { saeubereHaut, hautTrend } = await import('@/lib/gesundheit/eintraege');
  const { speicherFuer } = await import('./raum');
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const sperreHaut = await gesundheitsModulSperre(person, 'haut');
  if (sperreHaut) return sperreHaut;
  const e = saeubereHaut(input, new Date().toISOString());
  if (!e) return fehlschlag('eingabe', 'Fehlgeschlagen: juckreiz (0–10) fehlt.');
  const datum = HEUTE_ODER(input.datum);
  const log = await updateJson<Record<string, typeof e>>(speicherFuer('haut', person), current => ({ ...(current ?? {}), [datum]: e }));
  const t = hautTrend(log, localDay());
  const trend = t.richtung === 'besser' ? ' Die Woche ist besser als die davor.' : t.richtung === 'schlechter' ? ' Die Woche ist schlechter als die davor.' : '';
  return `Haut notiert: Juckreiz ${e.juckreiz}/10${e.schub ? ', Schub' : ''}${e.ausloeser ? `, Auslöser ${e.ausloeser}` : ''}.${trend}`;
}

/** „Setz Tomaten und 500 g Lachs auf die Liste“ — Einkaufsliste des Haushalts (26.09.). */
async function einkaufSetzen(input: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Fehlgeschlagen: die Einkaufsliste gehört zum Haushalt des Inhabers.');
  const roh = Array.isArray(input.posten) ? input.posten : [input.posten];
  const posten = roh.map(x => String(x ?? '').trim()).filter(Boolean).slice(0, 20);
  if (!posten.length) return fehlschlag('eingabe', 'Fehlgeschlagen: keine Posten genannt.');
  const { sauberDatei, wendeAn, postenParsen, postenAus, aufDerListe, grenzFehler } = await import('@/lib/ernaehrung/modell');
  const gesetzt: string[] = [], schonDa: string[] = [];
  // Nie still kürzen/verwerfen (29.11.): Liste voll oder Posten zu lang → nichts gespeichert, Fehlschlag mit Satz.
  let grenze: string | null = null;
  await updateJson('ernaehrung', cur => {
    const f = sauberDatei(cur as Parameters<typeof sauberDatei>[0]);
    const ops: EinkaufOp[] = [];
    for (const t of posten) {
      const { text, menge } = postenParsen(t);
      if (aufDerListe(text, f.einkauf)) { schonDa.push(text); continue; }
      ops.push({ liste: 'einkauf', op: 'upsert', eintrag: { ...postenAus(text, f.lebensmittel, { menge, quelle: 'zoe' }) } });
      gesetzt.push(menge ? `${menge} ${text}` : text);
    }
    if (!ops.length) return f;
    const r = wendeAn(f, ops, person);
    grenze = grenzFehler(r.abgelehnt);
    return grenze ? f : r.datei;
  });
  if (grenze) return fehlschlag('eingabe', `Fehlgeschlagen: ${grenze}`);
  return `${gesetzt.length ? `Auf der Einkaufsliste: ${gesetzt.join(', ')}.` : ''}${schonDa.length ? ` Stand schon drauf: ${schonDa.join(', ')}.` : ''}`.trim() || 'Nichts zu tun.';
}

async function journalEintrag(input: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  // Wie die Oberfläche (PATCH /api/state/journal): das Journal trägt Gesundheitsdaten (seit 09.10. auch den Tages-Check) — nur mit
  // Einwilligung (a) der Person (Bestandskonten ohne Erklärung wie bisher).
  { const { gesundheitVerarbeitungErlaubt } = await import('@/lib/datenschutz/gesundheit-einwilligung'); if (!(await gesundheitVerarbeitungErlaubt(person))) return fehlschlag('sperre', 'Abgelehnt: Für Gesundheitsdaten fehlt die Einwilligung dieser Person (Einstellungen › Datenschutz). Nichts gespeichert.'); }
  const { speicherFuer } = await import('./raum');
  const datum = HEUTE_ODER(input.datum);
  const t = (v: unknown, n = 800) => { const s = String(v ?? '').trim().slice(0, n); return s || undefined; };
  const z = (v: unknown) => { const n = Number(v); return isFinite(n) && n >= 1 && n <= 5 ? Math.round(n) : undefined; };
  const neu = {
    ...(t(input.gut) ? { gut: t(input.gut) } : {}),
    ...(t(input.dankbar) ? { dankbar: t(input.dankbar) } : {}),
    ...(t(input.hart) ? { hart: t(input.hart) } : {}),
    ...(t(input.text, 2000) ? { text: t(input.text, 2000) } : {}),
    ...(z(input.stimmung) ? { mood: z(input.stimmung) } : {}),
    ...(z(input.energie) ? { energy: z(input.energie) } : {}),
    ...(z(input.stress) ? { stress: z(input.stress) } : {}),
  };
  // Tages-Check (09.10.): dieselbe Säuberung wie PATCH /api/state/journal — unbekannte Frage → Fehler, nichts still verworfen.
  const { checkEingangSaeubern, checkAnwenden } = await import('@/lib/gesundheit/tages-check');
  let check: Record<string, boolean | null> | null = null;
  if (input.check !== undefined && input.check !== null) {
    const c = checkEingangSaeubern(input.check);
    if (!c.ok) return fehlschlag('eingabe', `Fehlgeschlagen: ${c.fehler}`);
    check = c.werte;
  }
  if (!Object.keys(neu).length && !check) return fehlschlag('eingabe', 'Fehlgeschlagen: nichts zum Eintragen (gut, dankbar, hart, text, stimmung, energie, stress, check).');
  await updateJson<Record<string, Record<string, unknown>>>(speicherFuer('journal', person), current => {
    const log = current ?? {};
    const tag: Record<string, unknown> = { ...(log[datum] ?? {}), ...neu, at: new Date().toISOString() };
    if (check) { const c = checkAnwenden(tag.check, check); if (c) tag.check = c; else delete tag.check; }
    return { ...log, [datum]: tag };
  });
  return `Journal ${datum === localDay() ? 'heute' : datum}: ${[...Object.keys(neu), ...(check ? ['Tages-Check'] : [])].join(', ')} festgehalten.`;
}

async function streakEintrag(input: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const { saeubereStreak, streakStand } = await import('@/lib/gesundheit/eintraege');
  const { speicherFuer } = await import('./raum');
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const sperreSerie = await gesundheitsModulSperre(person, 'serie');
  if (sperreSerie) return sperreSerie;
  const e = saeubereStreak({ ...input, craving: input.verlangen ?? input.craving }, new Date().toISOString());
  if (!e) return fehlschlag('eingabe', 'Fehlgeschlagen: sauber (true/false) fehlt.');
  const datum = HEUTE_ODER(input.datum);
  const log = await updateJson<Record<string, typeof e>>(speicherFuer('streak', person), current => ({ ...(current ?? {}), [datum]: e }));
  const st = streakStand(log, localDay());
  if (!e.sauber) return 'Notiert. Ein Datum, kein Urteil — morgen zählt wieder von vorn.';
  return `Sauber seit ${st.sauberTage} Tag${st.sauberTage === 1 ? '' : 'en'}${typeof e.craving === 'number' ? `, Verlangen ${e.craving}/10` : ''}.`;
}

// 24.09.: Kunden leben als Mandate im CRM (lib/crm) — eine Wahrheit statt zwei.
// 28.09. (Integritätsprüfung): kein Teilstring-Treffer mehr („Beispiel“ traf „Beispiel AG“ UND „Beispielbau“ und
// schrieb in das erste) — nur ein exakter Name (ohne Rechtsform, `mandatTreffer`) oder die Kennung; sonst Rückfrage.
// Geschrieben wird über den normalen Mandat-Weg (`wendeCrmAn`: Säuberung, Grenzen, Stand-Regeln).
async function setzeKunde(input: Record<string, unknown>, _o?: string, person?: string): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const name = String(input.name ?? '').trim().slice(0, 120);
  const mandatId = String(input.mandat_id ?? '').trim().slice(0, 80);
  if (!name && !mandatId) return fehlschlag('eingabe', 'Fehlgeschlagen: name fehlt.');
  const status = ({ aktiv: 'aktiv', gespraech: 'verhandlung', ruht: 'pausiert' } as const)[String(input.status) as 'aktiv' | 'gespraech' | 'ruht'];
  const cashflow = isFinite(Number(input.cashflow)) && Number(input.cashflow) > 0 ? Math.round(Number(input.cashflow)) : undefined;
  const schritt = input.naechsterSchritt ? String(input.naechsterSchritt).slice(0, 300) : undefined;
  const { aendereCrm, wendeCrmAn } = await import('@/lib/crm/speicher');
  const { mandatTreffer } = await import('@/lib/crm/mandat-treffer');
  let aktion = '';
  let fehler = '';
  const jetzt = new Date().toISOString();
  await aendereCrm(b => {
    const t = mandatTreffer(b.mandate, { name, id: mandatId || undefined });
    if (t.art === 'mehrdeutig') {
      fehler = `Nicht eindeutig — meinst du ${t.kandidaten.map(m => `„${m.kunde}“ (${m.titel}) [${m.id}]`).join(' oder ')}? Bitte mit mandat_id oder dem genauen Namen erneut. Nichts geändert.`;
      return b;
    }
    if (t.art === 'aehnlich') {
      fehler = `Kein Mandat heißt genau „${name}“. Ähnlich: ${t.kandidaten.map(m => `„${m.kunde}“ [${m.id}]`).join(', ')}. Bitte den genauen Namen oder die mandat_id nennen — oder ausdrücklich neu anlegen (neu: true). Nichts geändert.`;
      if (input.neu !== true) return b;
    }
    if (t.art === 'treffer') {
      const m = t.mandat;
      const felder: Record<string, unknown> = {
        ...(status ? { status } : {}),
        ...(cashflow != null ? { honorar: { ...m.honorar, betrag: cashflow, basis: 'monat' as const } } : {}),
        ...(schritt ? { offen: [...m.offen, `Nächster Schritt: ${schritt}`] } : {}),
      };
      if (!Object.keys(felder).length) { aktion = `${m.kunde}: nichts zu ändern`; return b; }
      const r = wendeCrmAn(b, [{ liste: 'mandate', op: 'teil', id: m.id, felder }], jetzt, person);
      if (r.grenze.length || r.sperren.length || r.konflikte.length || r.abgelehnt?.length || !r.angewandt) { fehler = [...r.grenze, ...r.fehler, ...(r.abgelehnt ?? [])].join(' · ') || 'Mandat nicht geändert.'; return b; }
      aktion = `${m.kunde} aktualisiert${status ? ` (${status})` : ''}${cashflow != null ? `, ${eurW(cashflow)}/Monat` : ''}${schritt ? `, nächster Schritt: ${schritt}` : ''}`;
      return r.bestand;
    }
    if (!name) { fehler = `Kein Mandat mit der Kennung ${mandatId}.`; return b; }
    fehler = '';
    const eintrag = {
      id: neueKennung('m'), kunde: name, kontaktIds: [], titel: 'Mandat', art: 'retainer', gesellschaft: 'offen', status: status ?? 'verhandlung', vertragUnterschrieben: false,
      verlaengerung: 'offen', honorar: { betrag: cashflow ?? 0, basis: 'monat', netto: true }, ustSatz: 19, rechnungsrhythmus: 'monatlich', zahlungszielTage: 14, ziele: [],
      health: { beteiligung: null, umsetzung: null, wirkung: null, zahlung: null, stimmung: null }, leistungen: [], offen: schritt ? [`Nächster Schritt: ${schritt}`] : [], geaendert: jetzt,
    };
    const r = wendeCrmAn(b, [{ liste: 'mandate', op: 'upsert', eintrag }], jetzt, person);
    if (r.grenze.length || r.sperren.length || r.konflikte.length || r.abgelehnt?.length || !r.angewandt) { fehler = [...r.grenze, ...r.fehler, ...(r.abgelehnt ?? [])].join(' · ') || 'Mandat nicht angelegt.'; return b; }
    aktion = `${name} als Mandat angelegt (${status ?? 'verhandlung'})`;
    return r.bestand;
  });
  if (fehler) return fehlschlag('eingabe', `Nicht ausgeführt: ${fehler}`);
  return `Erfasst: ${aktion}. Sichtbar unter Produkte & Mandate (links in der Leiste).`;
}

/**
 * Postfach lesen — Vorgabe: „Wenn ich ihm sage, hol dir die Infos, soll er den Agenten wirklich angreifen und die Information
 * rausholen.“ Seit 06.10. (Inbox 2) aus dem EINEN Strom der eigenen Postfächer der Person (Gmail + IMAP, lib/inbox/zoe-sicht.ts) — nie
 * die Post einer anderen Person, nie ohne Person. Nur Kopf und Ausschnitt (KI-Grundsatz: Volltext nur beim Entwurf auf Klick).
 * Read-only — es wird nie geantwortet, verschoben oder gelöscht.
 */
async function liesPostfach(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  // Sicht (Prüf-Funde 11.10.): nur die Postfächer dieses Bereichs — derselbe Leser wie im Agenten-Bereich (Inbox 2 filtert serverseitig).
  if (kontext?.sicht) {
    try { return await (await import('@/lib/agenten/werkzeuge')).postfachImBereich(person, kontext.sicht, input); }
    catch (err) { return fehlschlag('voruebergehend', `Postfach nicht lesbar: ${err instanceof Error ? err.message.slice(0, 160) : 'Fehler'}`); }
  }
  const suche = String(input.suche ?? '').trim().slice(0, 60);
  const anzahl = Math.min(20, Math.max(1, Number(input.anzahl) || (suche ? 5 : 20)));
  try {
    const { postfachFuerManni } = await import('@/lib/inbox/manni-sicht');
    return (await postfachFuerManni(person, suche, anzahl)).text;
  } catch (err) {
    return fehlschlag('voruebergehend', `Postfach nicht lesbar: ${err instanceof Error ? err.message.slice(0, 160) : 'Fehler'}`);
  }
}

/**
 * Tagesform eintragen — damit Manni Werte, die er gerade gelesen oder von
 * der Person gehört hat, direkt ablegen kann, statt sie auf /os/gesundheit zu
 * schicken. Nur was übergeben wurde, wird geschrieben.
 */
async function setzeVitalwerte(input: Record<string, unknown>, origin: string, person?: string): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const zahl = (v: unknown, min: number, max: number) => {
    const n = Number(v);
    return isFinite(n) && n >= min && n <= max ? n : undefined;
  };
  const vitals = {
    rec: zahl(input.recovery, 0, 100),
    sleep: zahl(input.schlaf, 0, 24),
    hrv: zahl(input.hrv, 0, 300),
    rhr: zahl(input.ruhepuls, 20, 200),
    ...(input.notiz ? { note: String(input.notiz).slice(0, 400) } : {}),
  };
  const gesetzt = Object.entries(vitals).filter(([, v]) => v !== undefined);
  if (!gesetzt.length) return fehlschlag('eingabe', 'Fehlgeschlagen: keine gültigen Werte übergeben (recovery 0–100, schlaf 0–24, hrv, ruhepuls).');

  const datum = /^\d{4}-\d{2}-\d{2}$/.test(String(input.datum ?? '')) ? String(input.datum) : localDay();
  try {
    const r = await fetch(`${origin}/api/state/vitals`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY ?? '', 'x-make-person': person },
      body: JSON.stringify({ date: datum, vitals }),
      signal: AbortSignal.timeout(30_000),
    });
    const d = await r.json();
    if (!d.ok) return fehlschlag('intern', `Nicht gespeichert: ${String(d.error ?? '').slice(0, 200)}`);
    const text = [
      vitals.rec != null ? `Recovery ${vitals.rec}%` : null,
      vitals.sleep != null ? `Schlaf ${vitals.sleep} h` : null,
      vitals.hrv != null ? `HRV ${vitals.hrv}` : null,
      vitals.rhr != null ? `Ruhepuls ${vitals.rhr}` : null,
    ].filter(Boolean).join(' · ');
    return `Eingetragen für ${datum}: ${text}. Steht jetzt im Gesundheits-Cockpit und in jeder Tagesform-Rechnung.`;
  } catch (err) {
    return fehlschlag('intern', `Nicht gespeichert: ${err instanceof Error ? err.message.slice(0, 160) : 'Fehler'}`);
  }
}

/**
 * Aufgabe anlegen — seit 07.09. ein echtes Werkzeug statt eines Knopfes.
 *
 * Vorher schlug Manni eine Aufgabe vor und die Person musste sie per Klick
 * bestätigen. Festlegung vom 06.09.: Aufgaben anlegen ist freie Hand.
 * Die Route hat eine eigene Dublettensperre — dieselbe Aufgabe zweimal
 * anzulegen ist also auch dann ausgeschlossen, wenn zwei Wege sie erzeugen.
 */
/** Meilenstein aus einer Angabe (Kennung oder Teil des Titels, offene zuerst) — sonst undefined. */
async function meilensteinAus(v: unknown, person?: string): Promise<string | undefined> {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (!s) return undefined;
  // Nur, was die Person sehen darf (08.10.: kein Meilenstein an einem nicht geteilten eigenen Ziel einer anderen Person).
  const l = await meilensteineSichtbarFuer((await loadJson<{ meilensteine?: { id: string; titel: string; erledigt?: boolean; zielId?: string; abgeleitetVon?: string }[] }>('meilensteine'))?.meilensteine, person ?? null);
  const m = l.find(x => x.id === v) ?? l.filter(x => !x.erledigt).find(x => x.titel.toLowerCase().includes(s)) ?? l.find(x => x.titel.toLowerCase().includes(s));
  return m?.id;
}

async function erstelleAufgabe(input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const title = String(input.title ?? '').trim().slice(0, 300);
  if (!title) return fehlschlag('eingabe', 'Fehlgeschlagen: title fehlt.');
  const PRIOS = ['low', 'medium', 'high', 'critical'];
  // Für wen: eine Person des Haushalts (Speichername aus den Konten) oder „both“ — nie eine feste Liste im Code (09.10.).
  // Unbekannt → keine Angabe (die anlegende Person), wie bisher.
  const { haushaltsSpeicher } = await import('@/lib/aufgaben/sicht');
  const WER = [...(await haushaltsSpeicher().catch(() => [] as string[])), 'both'];
  const body = {
    title,
    description: input.why ? String(input.why).slice(0, 800) : undefined,
    priority: PRIOS.includes(String(input.priority)) ? String(input.priority) : 'medium',
    owner: WER.includes(String(input.wer)) ? String(input.wer) : undefined,
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(input.faellig ?? '')) ? String(input.faellig) : undefined,
    // Space (26.09.): Manni kennt den aktiven Space und legt die Aufgabe dort ab.
    space: input.space === 'privat' || input.space === 'business' ? String(input.space) : undefined,
    // Einheit (27.09.): Business — Kerneinheit oder eigene; die Route säubert und verwirft sie bei Privat. Seit 05.10. auch bei Privat eine
    // Privat-Einheit („Selbstständigkeit“) — die Aufgabe landet dann in deren Space unter Privat.
    einheit: typeof input.einheit === 'string' && input.einheit.trim() && (input.space !== 'privat' || gehoertZuPrivat(finanzOrtAus(input.einheit))) ? input.einheit.trim().slice(0, 40) : undefined,
    // Meilenstein (30.09.): Teil des Namens → die Aufgabe landet in seiner Liste (Space/Projekt/Liste vom Meilenstein).
    meilensteinId: await meilensteinAus(input.meilenstein, person),
  };
  if (input.meilenstein !== undefined && input.meilenstein !== '' && !body.meilensteinId) return fehlschlag('nicht_gefunden', `Fehlgeschlagen: kein Meilenstein passt zu „${String(input.meilenstein).slice(0, 80)}“.`);
  // Unteraufgabe auf jeder Ebene (01.10.): `unter` = Titel/Pfad/Kennung der übergeordneten Aufgabe — gesucht nur in dem, was die
  // Person sehen darf („nur ich“). Den Ort erbt sie von dort; Tiefe/Kreis prüft der Schreibweg (bis AUFGABEN_EBENEN_MAX).
  // 22.12. (Abdeckung): Wiederholung, „wartet auf“, CRM-Bezug — geprüft wie bei aufgabe_aendern; der Bezug geht mit der Anlage (die Route säubert ihn),
  // Wiederholung und „wartet auf“ danach über denselben Schreibweg wie aufgabe_aendern (Kreise → 409).
  const { extrasLesen, hatExtras } = await import('@/lib/manni/aufgaben-extras');
  const ex = extrasLesen(input);
  if (!ex.ok) return fehlschlag('eingabe', `Aufgabe nicht angelegt: ${ex.fehler}`);
  if (ex.extras.wiederholung === null) return fehlschlag('eingabe', 'Aufgabe nicht angelegt: wiederholung false gibt es nur beim Ändern (Serie beenden).');
  if (ex.extras.bezug) {
    const { bezugPruefen } = await import('@/lib/manni/aufgaben-werkzeuge');
    const nein = await bezugPruefen(ex.extras.bezug, { space: input.space === 'privat' ? 'privat' : undefined } as Pick<import('@/types/tasks').Task, 'spaceId' | 'space'>, person ?? undefined);
    if (nein) return fehlschlag('eingabe', `Aufgabe nicht angelegt: ${nein}`);
  }
  // 24.12. (Aufgaben je Firma): Ort über `space_id` (z. B. die Gesellschaft g-… des Registers) und/oder `liste` — geprüft mit `istSpaceId` UND gegen die Spaces
  // der Person im Bereich (`aufgabeOrtAufloesen`, nur gelesen); die Route nimmt spaceId/listeId/projectId wie aus der Oberfläche. Ohne beides alles wie bisher.
  let ort: { spaceId: string; listeId?: string; projectId?: string; name: string } | null = null;
  if ((typeof input.space_id === 'string' && input.space_id.trim()) || (typeof input.liste === 'string' && input.liste.trim())) {
    if (!person) return fehlschlag('rechte', 'Aufgabe nicht angelegt: ohne Person kein Space.');
    if (body.meilensteinId || (typeof input.unter === 'string' && input.unter.trim())) return fehlschlag('eingabe', 'Aufgabe nicht angelegt: space_id/liste nicht zusammen mit meilenstein oder unter — der Ort kommt dann von dort.');
    const { bereichVonSpace, istSpaceId } = await import('@/lib/aufgaben/struktur');
    const sid = typeof input.space_id === 'string' ? input.space_id.trim() : '';
    const bereich = sid && istSpaceId(sid) ? bereichVonSpace(sid) : input.space === 'privat' ? 'privat' : 'business';
    if (input.space && (input.space === 'privat' || input.space === 'business') && input.space !== bereich) return fehlschlag('rechte', 'Aufgabe nicht angelegt: dieser Space liegt nicht in diesem Bereich.');
    // Die Sicht des Gesprächs gewinnt: ein Space des anderen Bereichs wird nie angenommen (Business nie Privat und umgekehrt).
    const sicht = kontext?.sicht === 'privat' || kontext?.sicht === 'business' ? kontext.sicht : null;
    if (sicht && sicht !== bereich) return fehlschlag('rechte', 'Aufgabe nicht angelegt: dieser Space liegt nicht im Bereich des Gesprächs.');
    const { aufgabeOrtAufloesen } = await import('@/lib/manni/projekt-werkzeuge');
    const o = await aufgabeOrtAufloesen(person, bereich, input.space_id, input.liste);
    if (!o.ok) return fehlschlag(o.klasse, `Aufgabe nicht angelegt: ${o.fehler}`);
    ort = o.ort;
    if (ort) { body.space = bereich; body.einheit = undefined; }
  }
  let parentId: string | undefined;
  if (typeof input.unter === 'string' && input.unter.trim()) {
    const e = elternAusText((await ladeAufgabenSicht(person ?? null)).tasks, input.unter.slice(0, 300));
    if ('fehler' in e) return fehlschlag('eingabe', `Aufgabe nicht angelegt: ${e.fehler}`);
    parentId = e.id;
  }
  try {
    const r = await fetch(`${origin}/api/tasks/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY ?? '', ...(person ? { 'x-make-person': person } : {}) },
      body: JSON.stringify({ ...body, ...(parentId ? { parentId } : {}), ...(ex.extras.bezug ? { bezug: ex.extras.bezug } : {}), ...(ort ? { spaceId: ort.spaceId, ...(ort.listeId ? { listeId: ort.listeId, projectId: ort.projectId } : {}) } : {}) }),
      signal: AbortSignal.timeout(30_000),
    });
    const d = await r.json();
    if (!d.ok) return fehlschlag('intern', `Aufgabe nicht angelegt: ${String(d.error ?? '').slice(0, 160)}`);
    if (d.duplikat) return `Gab es schon: „${title}“ steht bereits offen im Board — keine zweite angelegt.`;
    let extra = '';
    if (hatExtras(input) && (ex.extras.wiederholung || ex.extras.wartetAuf) && typeof d.id === 'string' && person) {
      const [{ aufgabeManniAendern }, { extrasAnwenden }] = await Promise.all([import('@/lib/manni/aufgaben-werkzeuge'), import('@/lib/manni/aufgaben-extras')]);
      // 23.12. (Härtung 3): „wartet auf“ nur auf Aufgaben desselben Bereichs wie die neue Aufgabe (wie beim Ändern).
      const { spaceVonAufgabe } = await import('@/lib/make-one/space-regeln');
      const alleSicht = (await ladeAufgabenSicht(person)).tasks;
      const neu = alleSicht.find(t => t.id === d.id);
      const bereichNeu = neu ? spaceVonAufgabe(neu) : (input.space === 'privat' ? 'privat' : 'business');
      const sichtbar = new Set(alleSicht.filter(t => spaceVonAufgabe(t) === bereichNeu).map(t => t.id));
      const nur = { ...(ex.extras.wiederholung ? { wiederholung: ex.extras.wiederholung } : {}), ...(ex.extras.wartetAuf ? { wartetAuf: ex.extras.wartetAuf } : {}) };
      const e = await aufgabeManniAendern(d.id, t => { const x = extrasAnwenden(t, nur, sichtbar, localDay()); return 'fehler' in x ? { fehler: x.fehler, status: 400 } : { task: { ...x.task, updatedAt: new Date().toISOString() } }; }, { person, zoe: true });
      extra = e.ok ? ' Wiederholung bzw. „wartet auf“ gesetzt.' : ` Angelegt, aber Wiederholung/„wartet auf“ nicht gesetzt: ${e.fehler.slice(0, 160)}`;
    }
    // Rundgang 09.10. („Agenten live“): deutsch angeführt, Priorität und Datum in Worten — der Satz steht als Ergebnis unter Freigaben.
    return `Angelegt: „${title}“${parentId ? ' als Unteraufgabe' : ''}${body.priority !== 'medium' ? ` (${PRIO_NAME[String(body.priority)] ?? body.priority})` : ''}${body.dueDate ? `, fällig ${tagDe(body.dueDate)}` : ''}${body.einheit ? ` · ${body.einheit}` : ''}${body.meilensteinId ? ' · am Meilenstein' : ''}${ex.extras.bezug ? ' · mit Bezug zur Markttraktion' : ''}${ort ? ` · in ${ort.name}` : ''}. Steht im Board.${extra}`;
  } catch (err) {
    return fehlschlag('intern', `Aufgabe nicht angelegt: ${err instanceof Error ? err.message.slice(0, 140) : 'Fehler'}`);
  }
}

/**
 * Mehrere Agenten auf einmal losschicken — Bedingung vom 06.09.
 *
 * Der Unterschied zu run_agent: run_agent läuft IN dem Aufruf, auf den die Person
 * wartet (drei Runden, vier Läufe, dann ist das Zeitfenster zu). Das hier legt
 * die Aufträge in die Warteschlange; der Arbeiter nimmt sie sich und lässt sie
 * nebeneinander laufen, so viele wie die Maschine trägt. Die Person bekommt sofort
 * eine Antwort und sieht die Ergebnisse einlaufen.
 */
/** Höchstzahl Aufträge je Aufruf von `starte_auftraege` — darüber wird abgelehnt, nie gekürzt. */
export const AUFTRAEGE_MAX = 20;
async function starteAuftraege(input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const roh = Array.isArray(input.auftraege) ? input.auftraege : [];
  const auftraege = roh
    .map(x => (x && typeof x === 'object' ? x as Record<string, unknown> : null))
    .filter(Boolean)
    .map(x => ({
      art: 'agent' as const,
      name: String(x!.agent ?? '').trim(),
      auftrag: x!.auftrag ? String(x!.auftrag).slice(0, 4000) : undefined,
      anlass: input.anlass ? String(input.anlass).slice(0, 200) : undefined,
    }))
    .filter(a => a.name);
  if (!auftraege.length) return fehlschlag('eingabe', 'Fehlgeschlagen: keine Agenten angegeben.');
  // Nie still kürzen (09.10., Takt-Fund — vorher `.slice(0, 20)`: der 21. Auftrag fiel weg, das Modell hielt ihn für eingereiht). Über der
  // Grenze wird NICHTS eingereiht, und das Modell erfährt es in einem Satz.
  if (auftraege.length > AUFTRAEGE_MAX) return fehlschlag('grenze', `Nicht eingereiht: höchstens ${AUFTRAEGE_MAX} Aufträge je Aufruf (genannt: ${auftraege.length}) — nichts gestartet. Bitte aufteilen und in Teilen schicken.`);
  // Härtetest 09.10.: nur Fach-Agenten — Systemläufe des Takts (Morgenlauf, Löschfristen, Agenten-Lauf `faden` …) startet kein Gespräch;
  // sie liefen sonst auf Zuruf (oder auf einen eingeschleusten Satz) mit Modellkosten bzw. Wirkung außerhalb ihres Takts.
  const { SYSTEM_LAEUFE } = await import('./agenten');
  const system = auftraege.filter(a => (SYSTEM_LAEUFE as readonly string[]).includes(a.name));
  if (system.length) return fehlschlag('eingabe', `Nicht eingereiht: ${system.map(a => a.name).join(', ')} ist kein Fach-Agent (läuft nur im Takt).`);
  // Agenten, die die Kartei lesen, nur für Personen im Haushalt des Inhabers (28.09., K1).
  if (auftraege.some(a => (CRM_AGENTEN as readonly string[]).includes(a.name)) && !(await crmWerkzeugErlaubt(person))) return fehlschlag('rechte', KEIN_CRM);
  // Sicht des Gesprächs (Prüf-Funde 11.10.): dieselbe Regel wie `run_agent` (lib/agenten/werkzeuge.ts `fachAgentInSicht`) — im Business-Gespräch kein
  // Fach-Agent, der aus Privat schöpft, und umgekehrt. Sicherheitsprüfung 19.12. (c2): bei der Freigabe aus dem Stapel gibt `fuehreAus` keine Sicht mit,
  // wohl aber den Bereich des Vorschlags — er gilt dann als Sicht. Sonst lief ein als Karte abgelegter `run_agent` (oder eine per „Ändern & freigeben“
  // bzw. „Bereich wählen“ umgestellte Karte) mit einem Agenten des anderen Bereichs.
  const laufSicht = kontext?.sicht ?? kontext?.bereich ?? null;
  if (laufSicht) {
    const { fachAgentInSicht } = await import('@/lib/agenten/werkzeuge');
    const fremdeSicht = auftraege.filter(a => !fachAgentInSicht(a.name, laufSicht));
    if (fremdeSicht.length) return fehlschlag('rechte', `Nicht eingereiht: ${fremdeSicht.map(a => a.name).join(', ')} gehört nicht in die Sicht ${laufSicht === 'business' ? 'Business' : 'Privat'} — nichts gestartet.`);
  }

  try {
    const r = await fetch(`${origin}/api/manni/auftraege`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY ?? '', ...(person ? { 'x-make-person': person } : {}) },
      body: JSON.stringify({ auftraege }),
      signal: AbortSignal.timeout(20_000),
    });
    const d = await r.json();
    if (!d.ok) return fehlschlag('intern', `Aufträge nicht eingereiht: ${String(d.error ?? '').slice(0, 160)}`);
    const namen = auftraege.map(a => a.name).join(', ');
    return `${d.angelegt} Aufträge laufen jetzt im Hintergrund (${namen})`
      + `${d.schonDa ? `, ${d.schonDa} liefen schon` : ''}. `
      + 'Sag der Person, dass sie parallel laufen und die Ergebnisse unter /os/stapel einlaufen — sie muss nicht warten.';
  } catch (err) {
    return fehlschlag('voruebergehend', `Warteschlange nicht erreichbar: ${err instanceof Error ? err.message.slice(0, 140) : 'Fehler'}`);
  }
}

/**
 * Sich etwas merken. Entscheidung vom 06.09.: sofort, nicht auf
 * Nachfrage — dafür sichtbar in einer Liste, aus der die Person rauswerfen kann.
 */
async function faktMerken(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const ARTEN = ['person', 'firma', 'vorliebe', 'entscheidung', 'termin', 'zahl', 'sonstiges'];
  const thema = String(input.thema ?? '').trim().slice(0, 120);
  const satz = String(input.satz ?? '').trim().slice(0, 500);
  if (!thema || !satz) return fehlschlag('eingabe', 'Fehlgeschlagen: thema und satz nötig.');
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const { merke, GedaechtnisVoll } = await import('./gedaechtnis');
  const GEMEINSAM = ['gemeinsam', 'beide', 'both'];
  let neu: boolean;
  try {
    ({ neu } = await merke({
      art: (ARTEN.includes(String(input.art)) ? String(input.art) : 'sonstiges') as FaktArt,
      raum: GEMEINSAM.includes(String(input.raum ?? '')) ? 'gemeinsam' : person,
      thema, satz,
      woher: input.woher ? String(input.woher).slice(0, 200) : undefined,
      bis: /^\d{4}-\d{2}-\d{2}$/.test(String(input.bis ?? '')) ? String(input.bis) : undefined,
      // Bereich (09.10. spät): aus dem Vorschlag bzw. der Regel — nie aus der Eingabe des Modells. Ohne Bereich bleibt der Merksatz neutral.
      ...(kontext?.bereich === 'privat' || kontext?.bereich === 'business' ? { bereich: kontext.bereich } : {}),
      // 18.12.: nach fremdem Text vorgeschlagen (Freigabe aus dem Stapel) → Marke `fremd` (nur vom Server, nie aus der Eingabe des Modells).
      ...(kontext?.vorschlagFremd === true ? { fremd: true as const } : {}),
    }, { person }));
  } catch (e) {
    // Gedächtnis voll (09.10., Agenten-Datenschicht): nie still kürzen — der 413-Satz geht an das Modell („Fehlgeschlagen: …“, nichts gemerkt).
    if (e instanceof GedaechtnisVoll) return fehlschlag('grenze', e.message);
    throw e;
  }
  return neu
    ? `Gemerkt: ${thema} — ${satz}`
    : `Wusste ich schon: ${thema} — ${satz} (nicht doppelt abgelegt).`;
}

/** Business-Index lesen (25.09.) — nur für den Haushalt des Inhabers, wie das Cockpit. */
async function businessIndex(input: Record<string, unknown>, _origin: string, person?: string): Promise<WerkzeugRueckgabe> {
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!person || !(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Kein Zugang: Der Business-Index gehört zum Haushalt des Inhabers.');
  const { businessText } = await import('@/lib/business/fuer-chef');
  const { scopeAus } = await import('@/lib/business/register');
  // Seit 05.10. gehört die Selbstständigkeit zu Privat — der Business-Index führt sie nicht (ehrlich sagen statt still „Gesamt“).

  if (istGesellschaft(input.sicht) && gehoertZuPrivat(input.sicht)) return `${GEHOERT_ZU_PRIVAT(input.sicht)} Der Business-Index rechnet nur die Gesellschaften im Business; ihre Zahlen stehen unter Finanzen › Privat › Planung.`;
  const sicht = scopeAus(input.sicht);
  return businessText(sicht, typeof input.kennzahl === 'string' && input.kennzahl ? input.kennzahl : undefined);
}

/**
 * Gesellschafts-Register lesen (04.10.): eigene Gesellschaften mit Status, Rechtsform, Kapital, Anteilen (Prozent aus den
 * Nennbeträgen), Vorgänger und laufenden Verträgen samt Stichtagen — nur Haushalt des Inhabers, nur lesen. Notizen und
 * Klausel-Texte gehen bewusst nicht mit (Cap-Table ist sensibel; Manni nennt Zahlen, wie sie stehen).
 */
async function gesellschaftenLesen(input: Record<string, unknown>, _origin: string, person?: string): Promise<WerkzeugRueckgabe> {
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!person || !(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Kein Zugang: Das Gesellschafts-Register gehört zum Haushalt des Inhabers.');
  const { haushaltFuer } = await import('@/lib/finanzen/haushalt/zugriff');
  const h = await haushaltFuer(person);
  if (!h) return fehlschlag('rechte', 'Kein Zugang: Ohne Haushalt am Konto gibt es kein Register.');
  const { ladeRegister } = await import('@/lib/gesellschaften/server');
  const m = await import('@/lib/gesellschaften/modell');
  const bm = await import('@/lib/gesellschaften/beschluesse');
  const heute = localDay();
  const alle = m.alleGesellschaften(await ladeRegister(h.haushalt));
  const frage = typeof input.name === 'string' ? input.name.toLocaleLowerCase('de-DE').trim() : '';
  const liste = frage ? alle.filter(g => m.anzeigeName(g).toLocaleLowerCase('de-DE').includes(frage) || (g.firmierung ?? '').toLocaleLowerCase('de-DE').includes(frage)) : alle;
  if (!liste.length) return fehlschlag('nicht_gefunden', `Keine Gesellschaft passt zu „${frage}“. Im Register: ${alle.map(m.anzeigeName).join(', ')}.`);
  const name = (b: { art: string; id: string }) => (b.art === 'gesellschaft' ? m.anzeigeName(alle.find(x => x.id === b.id) ?? { id: b.id as never }) : b.art === 'person' ? `Person ${b.id}` : b.art === 'firma' ? `CRM-Firma ${b.id}` : `CRM-Kontakt ${b.id}`);
  return liste.map(g => {
    const a = m.anteile(g);
    const z = [
      `${m.anzeigeName(g)} — ${m.statusLabel(g.status)}${g.rechtsform ? ` · ${m.rechtsformLabel(g.rechtsform)}` : ''}${g.sitz || g.ort ? ` · Sitz ${g.sitz || g.ort}` : ''}${g.register ? ` · ${g.register}` : ''}`,
      g.stammkapitalCent !== undefined ? `  Stammkapital ${m.euroText(g.stammkapitalCent)}${g.eingezahltCent !== undefined ? `, eingezahlt ${m.euroText(g.eingezahltCent)}` : ''}` : '',
      a.zeilen.length ? `  Gesellschafter: ${a.zeilen.map(x => `${name(x.g.wer)} ${x.prozent.toLocaleString('de-DE')} % (${m.euroText(x.g.nennbetragCent)})`).join('; ')}${a.hinweis ? ` — ${a.hinweis}` : ''}` : '',
      g.vorgaengerId ? `  Hervorgegangen aus: ${m.vorgaengerKette(g.id, alle).map(id => m.anzeigeName(alle.find(x => x.id === id) ?? { id })).join(' ← ')}` : '',
      ...m.haelt(g.id, alle).map(x => `  Hält ${x.prozent.toLocaleString('de-DE')} % an ${m.anzeigeName(alle.find(y => y.id === x.an) ?? { id: x.an })}`),
      ...m.aktiveEintraege(g.vertraege).filter(v => v.status !== 'beendet').map(v => `  Vertrag: ${v.titel} (${m.vertragArtLabel(v.art)}, ${m.vertragStatusLabel(v.status)})${v.ende ? ` bis ${v.ende}` : ''}${v.kuendigenBis ? `, kündigen bis ${v.kuendigenBis}` : ''}`),
      m.registerLuecken(g).length ? `  Noch offen: ${m.registerLuecken(g).join(', ')}` : '',
      // Beschluss-Buch (10.10.): gültige Fassung von Gegenstand/Satzung und die jüngsten Beschlüsse — nur lesen; Wortlaut der Beschlüsse nicht.
      ...bm.standAm(g, heute, heute).filter(x => x.fassung && (x.merkmal === 'gegenstand' || x.merkmal === 'satzung'))
        .map(x => `  ${bm.merkmalLabel(x.merkmal)} (gültig ab ${x.fassung!.ab}): ${(x.wert ?? '').length > 300 ? `${x.wert!.slice(0, 299)}…` : x.wert}`),
      ...bm.buchListe(g.beschluesse).slice(-8).reverse().map(({ b, nr }) => `  Beschluss ${bm.nummerText(nr)} vom ${b.datum}: ${b.titel} (${bm.artLabel(b.art)}, ${bm.statusLabelB(b.status)})`),
      ...bm.beschluesseOhneEintragung([g], heute).map(x => `  Offen: ${x.text}`),
    ].filter(Boolean);
    return z.join('\n');
  }).join('\n\n') + '\n(Quelle: Register /os/unternehmen — Hinweis, keine Rechtsberatung.)';
}

/** Monatsabschluss eintragen (25.09.) — läuft nur nach Freigabe (Register: freigabe). */
async function monatsabschlussErfassen(input: Record<string, unknown>, _origin: string, person?: string): Promise<WerkzeugRueckgabe> {
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!person || !(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Kein Zugang: Der Business-Index gehört zum Haushalt des Inhabers.');
  const { speichereAbschluss } = await import('@/lib/business/speicher');
  // Nur genannte Zahlen weitergeben — fehlende Felder bleiben, wie sie sind.
  const roh = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  const r = await speichereAbschluss(roh, person);
  if (!r.ok) return fehlschlag('eingabe', `Nicht eingetragen: ${r.fehler}`);
  return `Monatsabschluss ${finanzOrtName(r.eintrag.firma)} ${r.eintrag.monat} gespeichert — der Business-Index rechnet damit (/os/finanzen?s=business).`;
}

/** Gesundheits-Index lesen (26.09.): die eigene Person — oder eine, die ihre Gesundheit teilt. */
async function gesundheitsIndex(input: Record<string, unknown>, _origin: string, person?: string): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const fuer = typeof input.person === 'string' && /^[a-z0-9-]{1,40}$/.test(input.person) ? input.person : person;
  // Art. 9 (05.10.): an die KI nur mit Einwilligung — eigene Werte mit (b); fremde nur, wenn die Person (b) UND (c)
  // „mit dem Partner teilen, auch an dessen Manni“ erklärt hat und mit dir teilt. Vorher reichte „teilt“ allein.
  const { gesundheitFuerManni } = await import('@/lib/datenschutz/gesundheit-einwilligung');
  if (!(await gesundheitFuerManni(fuer, person))) {
    return fuer === person
      ? fehlschlag('sperre', 'Kein Zugang: Gesundheitsdaten gehen nur mit deiner Einwilligung „An die KI geben“ an Manni (Einstellungen › Datenschutz).')
      : fehlschlag('rechte', 'Kein Zugang: Diese Person gibt ihre Gesundheitsdaten nicht an deine Manni frei.');
  }
  const { gesundheitsIndexFuer } = await import('@/lib/gesundheit/speicher');
  const { schwellenText } = await import('@/lib/business/text');
  const pi = await gesundheitsIndexFuer(fuer);
  const alle = pi.saeulen.flatMap(s => s.kennzahlen);
  const AMPEL = { gruen: 'grün', gelb: 'gelb', rot: 'rot', grau: 'fehlt' } as const;
  if (typeof input.kennzahl === 'string' && input.kennzahl) {
    const k = alle.find(x => x.id === input.kennzahl);
    if (!k) return fehlschlag('eingabe', `Unbekannte Kennzahl „${input.kennzahl}“. Es gibt: ${alle.map(x => x.id).join(', ')}`);
    if (!k.gemessen) return `${k.label}: noch nicht messbar — ${k.quelle}.${k.pflegen ? ` Schließen: ${k.pflegen.text} (${k.pflegen.href}).` : ''}`;
    const punkte = k.details.slice(0, 3).map(d => `${d.titel}${d.wert ? ` ${d.wert}` : ''}${d.unter ? ` (${d.unter})` : ''}`).join(' · ');
    return `${k.label}: ${k.anzeige} — ${AMPEL[k.ampel]} (${schwellenText(k)}). Formel: ${k.formel}. Gerechnet: ${k.quelle}.${punkte ? ` Dahinter: ${punkte}.` : ''}`;
  }
  const rot = alle.filter(k => k.ampel === 'rot').map(k => `${k.label} ${k.anzeige}`);
  return `Gesundheits-Index ${fuer === person ? '' : `von ${fuer} `}: ${pi.index ?? '—'} (${pi.label}) · ${pi.saeulen.map(s => `${s.label} ${s.score ?? '—'}`).join(' · ')}.` +
    `${rot.length ? ` Rot: ${rot.join(', ')}.` : ' Nichts rot.'}${pi.hebel ? ` Größter Hebel: ${pi.hebel.label}.` : ''} ${pi.luecken} Messlücke${pi.luecken === 1 ? '' : 'n'} — /os/gesundheit?s=index. Struktur und Tracking, keine ärztliche Beratung.`;
}

/** Idee, Fehler oder Wunsch an MAKE OS selbst — landet im Bauplan unter „Ideen“ (nie direkt in „Bereit“). */
async function bauplanNotieren(input: Record<string, unknown>, _origin: string, person?: string): Promise<WerkzeugRueckgabe> {
  const { karteAnlegen } = await import('@/lib/bauplan/speicher');
  const { ARTEN } = await import('@/lib/bauplan/form');
  // Bilder und Seite kommen nur aus der Oberfläche, nie aus dem Gespräch.
  if (!person) return fehlschlag('rechte', KEINE_PERSON); // S1 #17: kein Rückfall auf eine feste Person (Regel 5)
  const k = await karteAnlegen({ ...input, bilder: undefined, seite: undefined, quelle: 'Manni' }, person);
  if (!k) return fehlschlag('eingabe', 'Fehlgeschlagen: titel nötig.');
  return `Im Bauplan notiert (Ideen): „${k.titel}“ — ${ARTEN.find(a => a.id === k.art)?.label ?? 'Verbesserung'}, Bereich ${k.bereich}.`;
}

/** Im eigenen Gedächtnis nachsehen, bevor geraten wird. */
async function fragGedaechtnis(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const { lies } = await import('./gedaechtnis');
  const thema = input.thema ? String(input.thema).slice(0, 120) : undefined;
  // Nur der eigene und der gemeinsame Raum — aus dem der anderen Person nichts.
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  // Im Gespräch eines Bereichs nur dessen Merksätze und die neutralen (09.10. spät, dieselbe Stelle wie der Prompt: `lies({ bereich })`).
  const treffer = await lies({ thema, anzahl: 30, raum: person, bereich: kontext?.bereich ?? null });
  if (!treffer.length) return thema ? `Nichts gemerkt zu „${thema}“.` : 'Das Gedächtnis ist noch leer.';
  return `GEDÄCHTNIS (${treffer.length}):\n` + treffer.map(f => `• [${f.art}] ${f.thema}: ${f.satz}${f.woher ? ` (${f.woher})` : ''}`).join('\n');
}

// ── Das Gehirn: die Notizen im Vault (Baustein 4b) ────────────────────────

// Die Sicht: im Gespräch die Person, für die Manni arbeitet; ohne Person
// (Hintergrundlauf) ein Agent mit der Sicht des Haushalts — und Agenten bekommen nie Privates (Vertraulichkeitsregeln §1).
// Aufgelöst aus den Konten in lib/manni/vault.ts (09.10.: keine feste Person mehr).
// Sicht Business (Prüf-Funde 11.10.): wie ein Business-Head — die Agenten-Sicht der Person, nie `scope: privat` (auch nicht die eigenen privaten Notizen).
const sichtFuer = async (person?: string, kontext?: WerkzeugKontext) => { const { AGENT } = await import('./vault'); return person ? (kontext?.sicht === 'business' ? { person, agent: true } : { person }) : AGENT; };

async function sucheWissen(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const frage = String(input.frage ?? '').trim().slice(0, 300);
  if (!frage) return fehlschlag('eingabe', 'Fehlgeschlagen: frage fehlt.');
  const { suche } = await import('./vault');
  const { treffer, durchsucht } = await suche(frage, Math.min(8, Math.max(1, Number(input.anzahl) || 5)), await sichtFuer(person, kontext));
  if (!treffer.length) return `Nichts gefunden zu „${frage}“ (${durchsucht} Notizen durchsucht).`;
  return `WISSEN — ${treffer.length} von ${durchsucht} Notizen:\n\n` + treffer.map(t =>
    `QUELLE ${t.id}\nTITEL ${t.titel} · ${t.bereich}${t.scope === 'privat' ? ' · 🔒 PRIVAT' : ''}${t.stand ? ` · Stand ${t.stand}` : ''}${t.ueberschriften.length ? `\nABSCHNITTE ${t.ueberschriften.slice(0, 4).join(' · ')}` : ''}\n${t.ausschnitt}`,
  ).join('\n\n───\n\n')
  + '\n\nNenne die Quelle, aus der du zitierst. 🔒 PRIVAT heißt: nur im Gespräch mit der Person selbst verwenden — nie in Mails, Entwürfe, Briefings oder Texte nach außen.';
}

async function liesNotiz(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const id = String(input.notiz ?? '').trim();
  if (!id) return fehlschlag('eingabe', 'Fehlgeschlagen: notiz fehlt.');
  const { notiz } = await import('./vault');
  const d = await notiz(id, 12_000, await sichtFuer(person, kontext));
  if (!d.ok) return fehlschlag('voruebergehend', `Notiz nicht lesbar: ${d.fehler}`);
  return `NOTIZ ${d.pfad} — ${d.titel}${d.scope === 'privat' ? ' · 🔒 PRIVAT' : ''}${d.stand ? ` · Stand ${d.stand}` : ''}${d.oben ? `\nGÜLTIGER STAND (oberster 🔴-Block):\n${d.oben}\n───` : ''}\n\n${d.text}`;
}

async function notizAnlegen(input: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const { legeAn } = await import('./vault');
  const d = await legeAn(String(input.titel ?? ''), String(input.text ?? ''), { person, scope: input.privat === true ? 'privat' : 'intern' });
  return d.ok ? `Protokoll angelegt: ${d.pfad} — steht in deinem Obsidian-Brain.` : fehlschlag('intern', `Nicht angelegt: ${d.fehler}`);
}

async function notizErgaenzen(input: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const { haengeAn } = await import('./vault');
  const d = await haengeAn(String(input.notiz ?? ''), String(input.text ?? ''), { titel: input.titel ? String(input.titel) : undefined, person });
  return d.ok ? `Ergänzt: ${d.pfad} — als datierter Block angehängt, nichts überschrieben.` : fehlschlag('intern', `Nicht ergänzt: ${d.fehler}`);
}


// ── Markttraktion (Kartei): Kontakte finden, notieren, ansprechen ──────────────────────────────
// Vorgabe vom 18.09.: „damit wir Kunden ansprechen können." Es gibt bewusst
// KEIN Werkzeug zum Versenden: das bleibt eiserne Regel 3. Seit 29.09. (Vorgabe „Manni schreibt
// nur über den Stapel“, Paket D-B #90) sind notiere_kontakt, chance_anlegen und uebergeben
// freigabepflichtig (lib/manni/register.ts) — sie laufen erst nach dem Klick im Stapel.

/** Art. 18 zentral (29.09., #72/#92): eingeschränkte Personen findet Manni gar nicht erst. */
async function ladeKontakte() {
  return (await import('@/lib/crm/verarbeitung')).kontakteFuerVerarbeitung();
}

async function kontaktFinden(hinweis: string) {
  const { findeKontakte } = await import('@/lib/make-one/crm');
  // Art. 18 (28.09., C7): eingeschränkte Personen findet Manni nicht — sie werden weder gezeigt noch verarbeitet (seit 29.09. im Leser).
  const alle = await ladeKontakte();
  const direkt = alle.find(k => k.id === hinweis);
  if (direkt) return { treffer: direkt, alle };
  const l = findeKontakte(alle, hinweis, 3);
  return { treffer: l[0], alle, mehrere: l.length > 1 ? l : undefined };
}

// suche_kontakt läuft seit 28.09. (C7) über crm_suche in lib/manni/crm-werkzeuge.ts — dieselben Leitplanken wie alle CRM-Leser.

/**
 * notiere_kontakt — seit 25.09. die Schnellnotiz: „Hab mit Marc telefoniert,
 * will Angebot bis Freitag“ setzt Verlauf (art + ergebnis), Notiz (bedarf)
 * und nächsten Schritt in EINEM Aufruf.
 *
 * Seit 09.10. (Funde der Abdeckungs-Analyse #4) über DEN Weg der Oberfläche und von `crm_vorschlag`: `POST /api/crm/aktivitaet`
 * (lib/manni/innen.ts) — vorher schrieb das Werkzeug mit `aendereKontakte` direkt und ließ dabei die Anlass-Pflicht bei gelber
 * Telefon-Ampel (§ 7 Abs. 2 UWG), die Sperrliste bei „sperre“, die CRM-Folgen (Deal-Ampel, Follow-ups, Kampagnen) und die
 * Idempotenz aus. Name, Eingabe und Stufe (freigabepflichtig) bleiben; die Vorschlags-Kennung der Freigabe macht eine Wiederholung
 * wirkungslos und kennzeichnet den Eintrag als „aus Manni, freigegeben von …“.
 */
async function notiereKontakt(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const hinweis = String(input.kontakt ?? '').trim().slice(0, 160);
  if (!hinweis) return fehlschlag('eingabe', 'Fehlgeschlagen: kontakt fehlt (Name, Firma oder ID).');
  const { manniNotiz } = await import('@/lib/crm/erfassen');
  const e = manniNotiz(input, localDay());
  if (typeof e === 'string') return fehlschlag('eingabe', e);
  const { treffer, mehrere } = await kontaktFinden(hinweis);
  if (!treffer) return fehlschlag('nicht_gefunden', `Kein Kontakt zu „${hinweis}“ gefunden — erst mit suche_kontakt nachsehen.`);
  const { STUFEN, STUFE_LABEL, anzeigename } = await import('@/lib/make-one/crm');
  if (mehrere) return fehlschlag('eingabe', `Mehrdeutig — meinst du ${mehrere.map(k => `${anzeigename(k)}${k.firma ? ` (${k.firma})` : ''} [${k.id}]`).join(' oder ')}? Bitte mit der ID erneut.`);
  const stufe = STUFEN.includes(input.stufe as never) ? String(input.stufe) : undefined;
  const anlass = String(input.anlass ?? '').replace(/\s+/g, ' ').trim().slice(0, 600);
  const vorschlagId = kontext?.vorschlagId ?? neueKennung('v');
  const r = await innen('/api/crm/aktivitaet', 'POST', {
    id: treffer.id, art: e.art, text: e.text, ergebnis: e.ergebnis, notiz: e.notiz, stufe, wiedervorlage: e.wiedervorlage, naechster: e.naechster,
    ...(anlass ? { anlass } : {}), vorschlagId,
  }, person);
  if (r.json.anlassPflicht) return fehlschlag('sperre', 'Nicht notiert: Anruf bei gelber Telefon-Ampel nur mit konkretem Anlass aus der Beziehung (mutmaßliche Einwilligung, § 7 Abs. 2 UWG) — bitte den Anlass nennen (anlass).');
  if (r.json.eingeschraenkt) return fehlschlag('sperre', 'Nicht notiert: die Verarbeitung dieser Person ist eingeschränkt (Art. 18 DSGVO).');
  if (innenNein(r)) return fehlschlag(innenKlasse(r), `Fehlgeschlagen: ${innenFehler(r)}`);
  if (r.json.schonDa) return `Stand schon da: ${anzeigename(treffer)} · ${e.art} — derselbe Vorschlag, nichts doppelt notiert.`;
  const n = r.json.kontakt as import('@/lib/make-one/crm').Kontakt | undefined;
  if (!n) return fehlschlag('nicht_gefunden', 'Fehlgeschlagen: Kontakt beim Schreiben nicht mehr gefunden.');
  const teile = [
    `Notiert: ${anzeigename(n)} · ${e.art}${e.ergebnis ? ` · ${e.ergebnis}` : ''}`,
    e.notiz?.bedarf ? `Bedarf: ${e.notiz.bedarf}` : '',
    e.naechster ? `nächster Schritt „${e.naechster.text}“ bis ${e.naechster.datum}${e.datumAngenommen ? ' (kein Datum genannt — in 5 Tagen angenommen, bei Bedarf ändern)' : ''}` : '',
    n.werbesperre ? 'WERBESPERRE gesetzt (auch auf der Sperrliste)' : `jetzt ${STUFE_LABEL[n.stufe]}${n.wiedervorlage ? ` · Wiedervorlage ${n.wiedervorlage}` : ''}`,
  ].filter(Boolean);
  return `${teile.join(' · ')}.${typeof r.json.hinweis === 'string' && r.json.hinweis ? ` ${r.json.hinweis}` : ''}`;
}

async function entwurfAnsprache(input: Record<string, unknown>, _o?: string, person?: string): Promise<WerkzeugRueckgabe> {
  const hinweis = String(input.kontakt ?? '').trim().slice(0, 160);
  if (!hinweis) return fehlschlag('eingabe', 'Fehlgeschlagen: kontakt fehlt (Name, Firma oder ID).');
  const { treffer, mehrere } = await kontaktFinden(hinweis);
  if (!treffer) return fehlschlag('nicht_gefunden', `Kein Kontakt zu „${hinweis}“ gefunden.`);
  const { anzeigename } = await import('@/lib/make-one/crm');
  if (mehrere) return fehlschlag('eingabe', `Mehrdeutig — ${mehrere.map(k => `${anzeigename(k)} [${k.id}]`).join(' oder ')}? Bitte mit der ID.`);
  const { entwurfFuer } = await import('@/lib/ansprache');
  const r = await entwurfFuer(treffer, { lauf: 'gespraech', person: person ?? null, kategorien: ['crm'], anzahl: 1 });
  if (!r.ok) return fehlschlag('intern', `Entwurf fehlgeschlagen: ${r.fehler}`);
  const { ampel } = await import('@/lib/crm/recht');
  const wege = ampel(treffer).map(c => `${c.kanal} ${c.farbe === 'gruen' ? 'zulässig' : c.farbe === 'gelb' ? 'nur persönlich' : 'NICHT zulässig'}`).join(', ') || 'kein Kanal hinterlegt';
  return `ANSPRACHE-ENTWURF für ${anzeigename(treffer)}${treffer.firma ? ` (${treffer.firma})` : ''} — Kanäle: ${wege}\n\nBETREFF: ${r.entwurf.betreff}\n\nE-MAIL:\n${r.entwurf.email}\n\nLINKEDIN:\n${r.entwurf.linkedin}\n\n${r.entwurf.hinweis}\nNichts wurde versendet. Wenn die Person es geschickt hat, mit notiere_kontakt (art: mail oder linkedin) festhalten.`;
}

// ─── Markttraktion (24.09. nachts): Chance anlegen, Lage abfragen ─────────────────────

/** Kontakt an eine andere Person des Teams übergeben (25.09.) — Verlauf, nächster Schritt, Aufgabe. Nichts wird versendet. */
async function kontaktUebergeben(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', 'Nicht verfügbar: Übergeben geht nur im Gespräch mit einer Person des Haushalts.');
  const hinweis = String(input.kontakt ?? '').trim().slice(0, 160);
  if (!hinweis) return fehlschlag('eingabe', 'Fehlgeschlagen: kontakt fehlt (Name, Firma oder ID).');
  const { treffer, mehrere } = await kontaktFinden(hinweis);
  if (!treffer) return fehlschlag('nicht_gefunden', `Kein Kontakt zu „${hinweis}“ — erst mit suche_kontakt nachsehen.`);
  const { anzeigename } = await import('@/lib/make-one/crm');
  if (mehrere) return fehlschlag('eingabe', `Mehrdeutig — ${mehrere.map(k => `${anzeigename(k)} [${k.id}]`).join(' oder ')}? Bitte mit der ID.`);
  const { uebergeben } = await import('@/lib/crm/uebergabe');
  const r = await uebergeben({ art: 'kontakt', id: treffer.id, an: String(input.an ?? ''), notiz: input.notiz ? String(input.notiz) : undefined, frist: input.frist ? String(input.frist) : undefined }, person, { art: 'zoe', person }, { quelle: 'zoe', ...(kontext?.freigegebenVon ? { freigegebenVon: kontext.freigegebenVon } : {}) });
  return r.ok ? `Übergeben: ${r.text}.` : fehlschlag('intern', `Fehlgeschlagen: ${r.fehler}`);
}

/**
 * Deal anlegen — seit 27.09. über den EINEN Anlageweg (lib/crm/deal-anlegen.ts), seit 09.10. (Funde #4) über dessen Route
 * `POST /api/crm/deal` (lib/manni/innen.ts) wie `crm_vorschlag` › deal_anlegen: Firma per Kennung, Kernfragen vom Lead, Pflicht zum
 * nächsten Schritt, kein zweiter offener Deal ohne Absicht, Lead wird SQL. Feste Kennung aus der Vorschlags-Kennung — eine Wiederholung
 * derselben Freigabe legt keinen zweiten Deal an.
 */
async function chanceAnlegen(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', 'Fehlgeschlagen: CRM-Werkzeuge nur im Auftrag einer Person im Haushalt (Regel 5).');
  const hinweis = String(input.kontakt ?? '').trim().slice(0, 160);
  if (!hinweis) return fehlschlag('eingabe', 'Fehlgeschlagen: kontakt fehlt (Name, Firma oder ID).');
  const { treffer, mehrere } = await kontaktFinden(hinweis);
  if (!treffer) return fehlschlag('nicht_gefunden', `Kein Kontakt zu „${hinweis}“ — erst mit suche_kontakt nachsehen oder in der Markttraktion › Kontakte anlegen.`);
  const { anzeigename } = await import('@/lib/make-one/crm');
  if (mehrere) return fehlschlag('eingabe', `Mehrdeutig — ${mehrere.map(k => `${anzeigename(k)} [${k.id}]`).join(' oder ')}? Bitte mit der ID.`);
  const { STUFEN } = await import('@/lib/crm/pipeline');
  const stufe = STUFEN.some(x => x.id === input.stufe && x.offen) ? String(input.stufe) : undefined;
  const betrag = Number(input.wert_monat) > 0 ? Math.round(Number(input.wert_monat)) : Number(input.wert_einmalig) > 0 ? Math.round(Number(input.wert_einmalig)) : 0;
  const basis = Number(input.wert_monat) > 0 ? 'monat' : 'einmalig';
  const schritt = String(input.naechster_schritt ?? '').trim().slice(0, 300);
  const datum = /^\d{4}-\d{2}-\d{2}$/.test(String(input.faellig ?? '')) ? String(input.faellig) : undefined;
  if (!schritt || !datum) return fehlschlag('eingabe', 'Fehlgeschlagen: naechster_schritt und faellig (YYYY-MM-DD) sind Pflicht — ohne nächsten Schritt verliert sich der Deal.');
  const id = kontext?.vorschlagId ? ausVorschlag('ch', kontext.vorschlagId) : undefined;
  if (id && ((await loadJson<{ chancen?: { id: string }[] }>('crm'))?.chancen ?? []).some(c => c.id === id)) return 'Deal stand schon da (derselbe Vorschlag) — nichts doppelt angelegt.';
  const r = await innen('/api/crm/deal', 'POST', {
    aktion: 'anlegen', ...(id ? { id } : {}), titel: String(input.titel ?? '').trim().slice(0, 160) || undefined, kontaktIds: [treffer.id], art: 'retainer',
    wert: { betrag, basis }, schritt: { text: schritt, datum }, stufe, besitzer: person, trotzdem: input.trotzdem === true,
  }, person);
  if (innenNein(r)) {
    const offen = r.json.offen as { id?: string } | undefined;
    if (id && offen?.id === id) return 'Deal stand schon da (derselbe Vorschlag) — nichts doppelt angelegt.';
    return fehlschlag(innenKlasse(r), `Fehlgeschlagen: ${innenFehler(r)}${offen?.id ? ` (offener Deal: ${offen.id})` : ''}`);
  }
  const c = r.json.chance as { titel?: string; stufe?: string } | undefined;
  // Quelle aus der Herkunft des Leads (08.10., 2.5), SQL nur bei erfüllten Kriterien (2.3) — die Antwort der Route sagt es.
  return `Deal angelegt: ${String(r.json.text ?? `„${c?.titel ?? ''}“`)} (${anzeigename(treffer)})${betrag ? ` · ${betrag} € ${basis === 'monat' ? 'im Monat' : 'einmalig'}` : ' · noch ohne Wert'} · nächster Schritt ${datum}: ${schritt}`;
}

// crm_lage läuft seit 28.09. (C7) über lib/manni/crm-werkzeuge.ts (gekapselt, ohne eingeschränkte Kontakte).

// ─── Haushaltsfinanzen (24.09.) ─────────────────────────────────────────────
// Nur für Personen mit Haushalt. Ohne benannte Person (Hintergrundlauf, Rück-
// nahme aus dem Protokoll) verweigern die Werkzeuge — private Finanzen gibt es
// nie „im Auftrag von niemandem“.

async function haushaltDer(person?: string) {
  const { haushaltFuer } = await import('@/lib/finanzen/haushalt/zugriff');
  return haushaltFuer(person ?? null);
}
const KEIN_HAUSHALT = 'Nicht verfügbar: Die Haushaltsfinanzen gibt es nur im Gespräch mit einer Person des Haushalts — nicht im Hintergrund und nicht für andere Konten.';

async function haushaltStand(_i: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const z = await haushaltDer(person); if (!z) return fehlschlag('rechte', KEIN_HAUSHALT);
  const { ladeHaushalt } = await import('@/lib/finanzen/haushalt/speicher');
  const { standText } = await import('@/lib/finanzen/haushalt/manni');
  return standText(await ladeHaushalt(z.haushalt));
}

async function haushaltBuchungen(input: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const z = await haushaltDer(person); if (!z) return fehlschlag('rechte', KEIN_HAUSHALT);
  const { ladeHaushalt } = await import('@/lib/finanzen/haushalt/speicher');
  const { buchungenSuchen } = await import('@/lib/finanzen/haushalt/manni');
  return buchungenSuchen(await ladeHaushalt(z.haushalt), { suche: input.suche ? String(input.suche) : undefined, monat: input.monat ? String(input.monat) : undefined, kategorie: input.kategorie ? String(input.kategorie) : undefined });
}

async function haushaltZuordnen(input: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const z = await haushaltDer(person); if (!z) return fehlschlag('rechte', KEIN_HAUSHALT);
  const { ladeHaushalt } = await import('@/lib/finanzen/haushalt/speicher');
  const { regelLernen } = await import('@/lib/finanzen/haushalt/aktionen');
  const { normal } = await import('@/lib/finanzen/haushalt/regeln');
  const h = await ladeHaushalt(z.haushalt);
  const kat = h.stamm.kategorien.find(k => normal(k.name) === normal(String(input.kategorie ?? '')));
  if (!kat) return fehlschlag('nicht_gefunden', `Fehlgeschlagen: Kategorie „${String(input.kategorie ?? '')}“ gibt es nicht. Vorhanden: ${h.stamm.kategorien.map(k => k.name).join(', ')}.`);
  const e = await regelLernen(z.haushalt, { muster: String(input.muster ?? ''), kategorie_id: kat.id, rueckwirkend: input.rueckwirkend !== false, ganzes_wort: true }, false);
  return `Gemerkt: „${String(input.muster)}“ → ${kat.name}. ${e.geaendert} Buchung${e.geaendert === 1 ? '' : 'en'} zugeordnet.`;
}

async function haushaltRechnungBezahlt(input: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const z = await haushaltDer(person); if (!z) return fehlschlag('rechte', KEIN_HAUSHALT);
  const { ladeHaushalt, patchen } = await import('@/lib/finanzen/haushalt/speicher');
  const { normal } = await import('@/lib/finanzen/haushalt/regeln');
  const { heuteBerlin } = await import('@/lib/finanzen/haushalt/monat');
  const h = await ladeHaushalt(z.haushalt);
  const s = normal(String(input.rechnung ?? ''));
  const r = h.belege.filter(b => b.art === 'rechnung' && !b.erledigt && (normal(b.empfaenger ?? '').includes(s) || normal(b.bezeichnung).includes(s)));
  if (r.length !== 1) return r.length ? fehlschlag('eingabe', `Nicht eindeutig: ${r.map(b => b.empfaenger || b.bezeichnung).join(', ')}.`) : fehlschlag('nicht_gefunden', `Keine offene Rechnung zu „${String(input.rechnung ?? '')}“.`);
  const e = await patchen(z.haushalt, 'belege', [{ op: 'upsert', stand: r[0].stand, eintrag: { ...r[0], erledigt: true, bezahlt_am: heuteBerlin() } }]);
  return e.ok ? `Als bezahlt vermerkt: ${r[0].empfaenger || r[0].bezeichnung}.` : fehlschlag('intern', `Fehlgeschlagen: ${e.fehler}`);
}

async function haushaltRechnungErfassen(input: Record<string, unknown>, _o: string, person?: string): Promise<WerkzeugRueckgabe> {
  const z = await haushaltDer(person); if (!z) return fehlschlag('rechte', KEIN_HAUSHALT);
  const { patchen } = await import('@/lib/finanzen/haushalt/speicher');
  const betrag = Number(input.betrag);
  const e = await patchen(z.haushalt, 'belege', [{ op: 'upsert', eintrag: {
    art: 'rechnung', empfaenger: String(input.an ?? ''), bezeichnung: String(input.wofuer ?? input.an ?? 'Rechnung'),
    betrag: Number.isFinite(betrag) ? Math.round(betrag * 100) : null, faellig_am: /^\d{4}-\d{2}-\d{2}$/.test(String(input.faellig ?? '')) ? String(input.faellig) : null,
    // 08.10. spät: Vorname aus dem Konto der auslösenden Person (vorher: wer nicht die zweite Person war, hieß wie die erste).
    verursacher: await vornameVon(person ?? z.person), einheit: 'privat', erledigt: false,
  } }]);
  return e.ok ? `Offene Rechnung erfasst: ${String(input.an ?? '')}${Number.isFinite(betrag) ? ` über ${eurW(betrag)}` : ''}.` : fehlschlag('intern', `Fehlgeschlagen: ${e.fehler}`);
}

// ─── Markttraktion nur im Haushalt des Inhabers (28.09., Integritätsprüfung K1) ─────
// Kartei, Deals, Mandate gehören dem Haushalt des Inhabers — wie `karteiZugang` für die Routen. Vorher bot Manni die
// CRM-Werkzeuge jedem angemeldeten Konto an, und die Werkzeuge lasen/schrieben die Kartei ohne Prüfung. Jetzt:
// kimmi bietet sie nur an, wenn `crmWerkzeugErlaubt(person)`, UND jedes Werkzeug prüft selbst (`nurImHaushalt`) —
// auch bei Freigabe aus dem Stapel, Rücknahme und Aufträgen. Ohne Person: KEINE_PERSON (Regel 5).
export const CRM_WERKZEUGE = ['crm_lage', 'suche_kontakt', 'notiere_kontakt', 'entwurf_ansprache', 'chance_anlegen', 'uebergeben', 'setze_kunde',
  // Manni sieht und unterstützt die ganze Markttraktion (28.09., C7): lesen (lib/manni/crm-werkzeuge.ts) und vorschlagen (crm-vorschlag.ts).
  'crm_suche', 'kontakt_akte', 'firma_akte', 'pipeline', 'mandate_lage', 'angebote_lage', 'kampagnen_lage', 'events_lage', 'besuche_lage', 'marketing_lage',
  'kennzahlen', 'sales_lage', 'qualifizierung_lage', 'stammdaten_lage', 'datenqualitaet', 'crm_datei_lesen', 'heads_lage', 'crm_vorschlag',
  // 19.12.: neue Mail an einen Kontakt der Kartei (lib/manni/mail-neu.ts) — nur als Karte, Empfänger nur als Kontakt-Kennung.
  'mail_neu_vorbereiten'] as const;
/** Agenten, deren Lauf die Kartei liest (run_agent) — nur im Haushalt des Inhabers anbieten. */
export const CRM_AGENTEN = ['crm', 'outreach', 'prospect', 'head-sales', 'head-marketing', 'head-event'] as const;
export const KEIN_CRM = 'Nicht ausgeführt: Die Markttraktion gehört zum Haushalt des Inhabers — für dieses Konto nicht verfügbar.';
export async function crmWerkzeugErlaubt(person: string | null | undefined): Promise<boolean> {
  if (!person) return false;
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  return personImHaushaltDesInhabers(person);
}
/**
 * Was die Ausführung über ihren Anlass weiß (29.09., Paket D-B #94): `freigegebenVon` = die Person, die den Vorschlag im
 * Stapel freigegeben hat (nur bei der Freigabe gesetzt, von `fuehreAus` — nie aus der Eingabe des Modells).
 */
export interface WerkzeugKontext {
  freigegebenVon?: string;
  /**
   * Die Kennung des Vorschlags, der gerade freigegeben wird (09.10., „Manni-Schreibwege“) — gesetzt NUR von `fuehreAus` bei der Freigabe
   * aus dem Stapel, nie aus der Eingabe des Modells. Schreibwerkzeuge leiten daraus feste Kennungen ab (`ausVorschlag`), damit eine
   * Wiederholung derselben Freigabe nichts doppelt anlegt, und die Aktivitäts-Route kennzeichnet damit „aus einem Manni-Vorschlag“.
   */
  vorschlagId?: string;
  /**
   * Das Manni-Gespräch, aus dem der Aufruf kommt (Paket 4a, 09.10.): Thread und Marken des Zugs — gesetzt NUR vom Server (kimmi über
   * `fuehreAus`), nie aus der Eingabe des Modells. `an_head` hängt den Head-Thread daran und vererbt die Marken.
   */
  zoe?: { fadenId?: string; fremdGelesen?: boolean; vertraulich?: boolean; /** E-Mail-Adressen, die WÖRTLICH in der Nachricht der Person dieses Zugs stehen (19.12., lib/manni/adresse-im-satz.ts) — liest nur der Server aus der Nachricht, nie ein Modell. */ adressen?: readonly string[] };
  /**
   * Der Agent, der aufruft (Durchstich 09.10.) — Anlass „<Head>: …“ (lib/agenten/gespraech.ts `anlassVon`), gesetzt NUR vom Agenten-Bereich über
   * `fuehreAus`. Werkzeuge, die selbst in den Stapel legen (`crm_vorschlag`), schreiben ihn in den Anlass — so zählt der Vorschlag beim Head
   * (Freigaben-Zähler, „Als Nächstes“, Annahmequote: lib/agenten/katalog.ts `headVonVorschlag`).
   */
  herkunft?: string;
  /**
   * Bereich (09.10. spät, lib/manni/bereich.ts) — gesetzt NUR von `fuehreAus`: bei der Freigabe der Bereich des Vorschlags, sonst der des
   * Gesprächs. „Fakt merken“ legt den Merksatz in diesem Bereich ab, „frag_gedaechtnis“ liest nur diesen Bereich und Neutrales.
   */
  bereich?: 'privat' | 'business';
  /**
   * Sicht des Laufs (Prüf-Funde 11.10.) — gesetzt NUR von `fuehreAus` (nie bei der Freigabe aus dem Stapel): Manni = der Space der Seite bzw.
   * „nur Business“ des Kontos, Head = sein Bereich. Werkzeuge mit Bereich „beide“ liefern dann NUR Daten dieses Bereichs (Postfach, Arbeitssuche,
   * Wissen, Routinen) bzw. lehnen einen Head des anderen Bereichs ab (`an_head`, `head_fragen`) — „Sicht X bekommt nichts aus Y“.
   */
  sicht?: 'privat' | 'business';
  /**
   * 18.12. (Bank-Härtung): der freigegebene Vorschlag entstand nach fremdem Text (`Vorschlag.fremdGelesen`) — gesetzt NUR von `fuehreAus` bei der
   * Freigabe. „Fakt merken“ markiert den Merksatz dann mit `fremd` (er geht nur gekapselt und gekennzeichnet in Prompts).
   */
  vorschlagFremd?: boolean;
}
type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;
const nurImHaushalt = (lauf: Lauf): Lauf => async (input, origin, person, kontext) => {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  if (!(await crmWerkzeugErlaubt(person))) return fehlschlag('rechte', KEIN_CRM);
  return lauf(input, origin, person, kontext);
};

export const WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  create_task: { gruppe: 'aufgaben', lauf: erstelleAufgabe },
  starte_auftraege: { gruppe: 'auftraege', lauf: starteAuftraege },
  fakt_merken: { gruppe: 'gedaechtnis', lauf: faktMerken },
  bauplan_notieren: { gruppe: 'bauplan', lauf: bauplanNotieren },
  business_index: { gruppe: 'business', lauf: businessIndex },
  gesellschaften_lesen: { gruppe: 'business', lauf: gesellschaftenLesen },
  // 13.12. Nacht (Vision Control V3): Manni liest die Prozesse über die offiziellen Routen (lib/manni/prozesse-lage.ts).
  prozesse_lage: { gruppe: 'business', lauf: async (i, o, p) => (await import('@/lib/manni/prozesse-lage')).prozesseLage(i, o, p) },
  // 18.12. (lib/manni/lage-werkzeuge.ts): Rechnungen einzeln (über GET /api/rechnung), die Runde „Was hängt“, der Vertriebs-Wochenbericht — prüfen den Haushalt selbst.
  brevo_lage: { gruppe: 'markttraktion', lauf: async (i, o, p) => (await import('@/lib/manni/lage-werkzeuge')).brevoLageWerkzeug(i, o, p) },
  finanzen_lage: { gruppe: 'business', lauf: async (i, o, p, k) => (await import('@/lib/manni/finanz-lage')).finanzenLage(i, o, p, { sicht: k?.sicht ?? null }) },
  rechnungen_lage: { gruppe: 'business', lauf: async (i, o, p) => (await import('@/lib/manni/lage-werkzeuge')).rechnungenLage(i, o, p) },
  // 19.12. (Abdeckung P3 Finanzen): Buchungen, Regeln, Konten, Steuer-Fristen, Planung der Gesellschaften lesen — über die Routen wie ein Klick, nur Business.
  buchhaltung_lage: { gruppe: 'business', lauf: async (i, o, p, k) => (await import('@/lib/manni/finanz-werkzeuge')).buchhaltungLage(i, o, p, { sicht: k?.sicht ?? null }) },
  was_haengt: { gruppe: 'crm', lauf: async (i, o, p) => (await import('@/lib/manni/lage-werkzeuge')).wasHaengt(i, o, p) },
  vertrieb_woche: { gruppe: 'crm', lauf: async (i, o, p) => (await import('@/lib/manni/lage-werkzeuge')).vertriebWoche(i, o, p) },
  monatsabschluss_erfassen: { gruppe: 'finanzen', lauf: monatsabschlussErfassen },
  suche_wissen: { gruppe: 'wissen', lauf: sucheWissen },
  lies_notiz: { gruppe: 'wissen', lauf: liesNotiz },
  notiz_anlegen: { gruppe: 'wissen', lauf: notizAnlegen },
  notiz_ergaenzen: { gruppe: 'wissen', lauf: notizErgaenzen },
  haushalt_stand: { gruppe: 'haushalt', lauf: haushaltStand },
  haushalt_buchungen: { gruppe: 'haushalt', lauf: haushaltBuchungen },
  haushalt_zuordnen: { gruppe: 'haushalt', lauf: haushaltZuordnen },
  haushalt_rechnung_bezahlt: { gruppe: 'haushalt', lauf: haushaltRechnungBezahlt },
  haushalt_rechnung_erfassen: { gruppe: 'haushalt', lauf: haushaltRechnungErfassen },
  frag_gedaechtnis: { gruppe: 'gedaechtnis', lauf: fragGedaechtnis },
  plan_block: { gruppe: 'planer', lauf: planBlock },
  freie_zeit: { gruppe: 'kalender', lauf: freieZeit },
  // Selbst nachsehen statt verweisen — so vorgegeben.
  lies_postfach: { gruppe: 'inbox', lauf: liesPostfach },
  setze_vitalwerte: { gruppe: 'gesundheit', lauf: setzeVitalwerte },
  setze_ziele: { gruppe: 'finanzen', lauf: setzeZiele },
  erfasse_planposten: { gruppe: 'finanzen', lauf: erfassePlanposten },
  // 20.12.: Liquiplan lesen (Kennungen zum Ändern/Entfernen) — Gruppe finanzen: nur mit privatem Finanzzugang wie das Schreib-Werkzeug.
  liquiplan_lage: { gruppe: 'finanzen', lauf: async (i, o, p, k) => (await import('@/lib/manni/finanz-werkzeuge')).liquiplanLage(i, o, p, k) },
  setze_kontostand: { gruppe: 'finanzen', lauf: setzeKontostand },
  erfasse_rechnung: { gruppe: 'finanzen', lauf: erfasseRechnung },
  erfasse_zahlung: { gruppe: 'finanzen', lauf: erfasseZahlung },
  setze_meilenstein: { gruppe: 'meilensteine', lauf: setzeMeilenstein },
  setze_fokus: { gruppe: 'fokus', lauf: setzeFokus },
  setze_kunde: { gruppe: 'kunden', lauf: nurImHaushalt(setzeKunde) },
  hake_routine: { gruppe: 'gesundheit', lauf: hakeRoutine },
  gesundheits_index: { gruppe: 'gesundheit', lauf: gesundheitsIndex },
  haut_eintrag: { gruppe: 'gesundheit', lauf: hautEintrag },
  journal_eintrag: { gruppe: 'gesundheit', lauf: journalEintrag },
  einkauf_setzen: { gruppe: 'gesundheit', lauf: einkaufSetzen },
  streak_eintrag: { gruppe: 'gesundheit', lauf: streakEintrag },
  suche_kontakt: { gruppe: 'kontakte', lauf: nurImHaushalt(sucheKontaktSicht) },
  notiere_kontakt: { gruppe: 'kontakte', lauf: nurImHaushalt(notiereKontakt) },
  entwurf_ansprache: { gruppe: 'kontakte', lauf: nurImHaushalt(entwurfAnsprache) },
  chance_anlegen: { gruppe: 'kontakte', lauf: nurImHaushalt(chanceAnlegen) },
  uebergeben: { gruppe: 'kontakte', lauf: nurImHaushalt(kontaktUebergeben) },
  crm_lage: { gruppe: 'kontakte', lauf: nurImHaushalt(crmLageSicht) },
  // Markttraktion ganz (28.09., C7): lesen gekapselt mit Leitplanken; crm_vorschlag legt nur in den Stapel (Art „crm“).
  ...Object.fromEntries(Object.entries(CRM_LESE_LAEUFE).map(([n, lauf]) => [n, { gruppe: 'markttraktion', lauf: nurImHaushalt(lauf) }])),
  crm_vorschlag: { gruppe: 'crm', lauf: nurImHaushalt(CRM_VORSCHLAG_LAUF) },
  // Projekt- und Aufgaben-Dateien lesen (28.09., C2): nur im Haushalt, nur die Aufgaben-Ablage, gekapselt.
  projekt_unterlagen: { gruppe: 'aufgaben-dateien', lauf: nurImHaushalt(projektUnterlagen) },
  datei_lesen: { gruppe: 'aufgaben-dateien', lauf: nurImHaushalt(dateiLesen) },
  // Manni-Aufgaben (28.09., C4): meine_aufgaben, aufgabe_an_zoe — prüfen den Haushalt selbst (lib/manni/aufgaben-werkzeuge.ts).
  ...AUFGABEN_WERKZEUGE,
  // Manni handelt (13.12., F1): aktion_vorbereiten legt nur eine Karte in den Stapel (Art „manni“) — prüft den Haushalt selbst.
  ...AKTION_WERKZEUGE,
  // 18.12.: fruehere_gespraeche (nur eigene Manni-Threads im Bereich der Sicht), regel_anlegen (Karte; angelegt erst auf das Ja) — prüfen Person und Haushalt selbst.
  ...VORGANG_WERKZEUGE,
  // 18.12. (Vision Control F1): geführte Abläufe (lib/ablauf) — starten, weiter, Lage; prüfen Person, Haushalt und Bereich selbst.
  ...ABLAUF_WERKZEUGE,
  // 18.12.: Mail-Antwort als Entwurf (lib/manni/mail-entwurf.ts), Termine lesen/vorbereiten (lib/manni/termin-werkzeug.ts).
  ...MAIL_WERKZEUGE,
  // 19.12.: neue Mail an einen Kontakt der Kartei als Karte (lib/manni/mail-neu.ts) — wie jedes Werkzeug der Markttraktion nur im Haushalt des
  // Inhabers (`CRM_WERKZEUGE`, `nurImHaushalt`); die Sicht prüft es selbst (nur Business).
  [MAIL_NEU_WERKZEUG]: { gruppe: MAIL_NEU_WERKZEUGE[MAIL_NEU_WERKZEUG].gruppe, lauf: nurImHaushalt(MAIL_NEU_WERKZEUGE[MAIL_NEU_WERKZEUG].lauf) },
  // 19.12.: Follow-up-Regel (lib/manni/followup-regel-werkzeuge.ts) — Karte, eigene Regeln lesen, abbrechen; prüfen Person, Haushalt und Sicht selbst.
  ...FOLLOWUP_REGEL_WERKZEUGE,
  ...AUTOMATIK_WERKZEUGE, // 22.12.: automatik_lage, deals_in_gefahr, prognose (lib/manni/automatik-werkzeuge.ts)
  ...VERTRIEB_ASSIST_WERKZEUGE, // 23.12.: deals_haengen, leads_eingeschlafen, vertrieb_montag, angebot_im_anruf (lib/manni/vertrieb-assist-werkzeuge.ts)
  ...KUNDENGEWINNUNG_WERKZEUGE, // 22.12. (Kundengewinnung 2.6): funde_stand, funde_suche_vorbereiten, antworten_woche, einwaende_haeufig
  // 19.12. spät: Mehrkanal-Ablauf je Leadgruppe als Karte (lib/manni/mehrkanal-server.ts) — prüft Person, Haushalt, Sicht und darfSteuern selbst.
  ...MEHRKANAL_WERKZEUGE,
  // 19.12. spät: Auftrag für Claude und Lernsatz ins Brain (lib/manni/brain-auftraege.ts) — Karte; geschrieben erst auf das Ja, prüfen die Person selbst.
  ...BRAIN_AUFTRAG_WERKZEUGE,
  ...BRAIN_VORSCHLAG_WERKZEUGE, // 24.12.: Brain-Vorschläge lesen/entscheiden, Brain-Regel anlegen/ändern (Karte)
  ...NOTIZ_AENDERN_WERKZEUGE, // 23.12.: Brain-Notiz ändern/verknüpfen — nur als Karte (lib/manni/notiz-aendern-werkzeug.ts)
  // 19.12. (Versand über das Postfach der Gesellschaft): Angebot/Rechnung mit PDF als Karte, eigene Postfächer lesen — beide prüfen Person und Haushalt selbst.
  beleg_mail_vorbereiten: { gruppe: MAIL_NEU_WERKZEUGE.beleg_mail_vorbereiten.gruppe, lauf: nurImHaushalt(MAIL_NEU_WERKZEUGE.beleg_mail_vorbereiten.lauf) },
  postfaecher_lage: { gruppe: MAIL_NEU_WERKZEUGE.postfaecher_lage.gruppe, lauf: nurImHaushalt(MAIL_NEU_WERKZEUGE.postfaecher_lage.lauf) },
  ...TERMIN_WERKZEUGE,
  ...TERMIN_VERKNUEPFEN_WERKZEUGE, // Gegenprüfung 18.12. (Punkt 4)
  ...BUCHUNGSANFRAGEN_WERKZEUGE, // 22.12. Abdeckung: offene Buchungsanfragen lesen
  ...VISITENKARTE_WERKZEUGE, // 22.12. Abdeckung: Visitenkarte aus dem Chat-Foto
  ...PLANUNG_WERKZEUGE,
  ...PLAN_PRUEFEN_WERKZEUGE, // 23.12. Planen per Stimme: Zeit · Geld · To-dos lesen
  ...DATEI_EINGANG_WERKZEUGE, // 19.12. (Abdeckung Runde 2 · D): Datei aus dem Chat-Anhang — Vorschau, Import, Ablage
  ...GESPRAECH_AUSWERTEN_WERKZEUGE, // 19.12. (Gespräch → Kontakt): Transkript auswerten → Bündel Karten über crm_vorschlag
  ...HEUTE_WERKZEUGE, ...PROJEKT_WERKZEUGE, ...INBOX_WERKZEUGE, // A5b (18.12.)
  // 18.12. (A4): Lieferung und Prozesse lesen (lib/manni/lieferung-werkzeuge.ts).
  ...LIEFERUNG_WERKZEUGE,
  // 19.12. (Vertrieb mit Manni, lib/manni/vertrieb-hilfe-werkzeuge.ts): Einwand einordnen + Antwortvorschläge, Termin-Brief per Regel — nur lesen, nur Business.
  ...VERTRIEB_HILFE_WERKZEUGE,
  ...VERTRIEB_HEBEL_WERKZEUGE, // 23.12.: anruf_vorbereiten · vertrieb_naechste_schritte · deal_gruende
  // Eine Suche über Brain und App (29.09., B3): suche_arbeit — prüft den Haushalt selbst (lib/manni/arbeit-werkzeug.ts).
  ...ARBEIT_WERKZEUGE,
  // Trainingsplan lesen/vorschlagen (09.10., lib/manni/sport-werkzeuge.ts): nur die eigene Person, Gruppe „gesundheit“ (Einwilligung (a)+(b)).
  ...SPORT_WERKZEUGE,
  // Modus Privat (18.12., A7, lib/manni/privat-werkzeuge.ts): Routinen/Einkauf/Familie lesen, Training/Mahlzeit/Familien-Eintrag über die Routen.
  ...PRIVAT_A7_WERKZEUGE,
  // 24.12.: eigene Gesundheit lesen (Woche, Pläne, Routinen-Raster, Behandlungen) — nur Modus Privat, Einwilligung (b).
  ...GESUNDHEIT_WERKZEUGE,
  ...LEBEN_WERKZEUGE,
  ...PRIVAT_VAULT_WERKZEUGE,
  // 18.12. (A3, lib/manni/marketing-werkzeuge.ts): Netzwerk/Events/Redaktion lesen (nur Kennungen), Event-Notiz, Kampagne zuordnen, Netzwerk-Erinnerung — prüfen Haushalt und Sicht selbst.
  ...MARKETING_A3_WERKZEUGE,
  // 19.12. (Runde 2, Paket K, lib/manni/kanaele-werkzeuge.ts): Kennungen für Website/Social/Brevo/WhatsApp lesen; Mail aus Brevo-Vorlage bzw. WhatsApp an
  // einen Kontakt als Karte — prüfen Haushalt und Sicht selbst (nur Business).
  ...KANAELE_WERKZEUGE,
  // 19.12. (lib/manni/extern-oeffnen.ts): LinkedIn/WhatsApp/Anruf/Mail eines Kontakts als Knopf — prüft Haushalt, Sicht und Art. 18 selbst (nur Business).
  ...EXTERN_WERKZEUGE,
  ...RUECKFRAGE_WERKZEUGE,
  // 25.12. (lib/manni/waechter-werkzeuge.ts): „Sag mir Bescheid, wenn …“ — eigene Kennzahl-Wächter je Bereich (Bereich nur aus dem Gespräch).
  ...WAECHTER_WERKZEUGE,
  // 25.12. (lib/manni/ausblick-werkzeug.ts): die nächsten 14 Tage des Bereichs als Bild — dieselbe Rechnung wie die Karte auf Heute.
  ...AUSBLICK_WERKZEUGE,
  // 18.12. (A6, lib/manni/unternehmen-werkzeuge.ts): Unternehmens-Lage (nur Business) und Freigaben-Lage (je Sicht) — nur lesen, ohne Text Dritter.
  ...A6_WERKZEUGE,
  // Manni steuert die Heads (09.10., Paket 4a, lib/agenten/zoe-heads.ts): Auftrag in einen Thread des Heads bzw. eine kurze Frage —
  // nur Heads, die die AUSLÖSENDE Person sieht (lib/agenten/sicht.ts). Dynamisch geladen (der Agenten-Kern liest dieses Register).
  // Fulfillment eines Mandats lesen (10.10., C3, lib/fulfillment/analyse/zoe-werkzeug.ts) — prüft Haushalt und Personenteil-Zugang selbst.
  fulfillment_lage: { gruppe: 'crm', lauf: async (i, o, p) => (await import('@/lib/fulfillment/analyse/manni-werkzeug')).fulfillmentLage(i, o, p) },
  an_head: { gruppe: 'agenten', lauf: async (i, o, p, k) => (await import('@/lib/agenten/manni-heads')).anHead(i, o, p, k) },
  head_fragen: { gruppe: 'agenten', lauf: async (i, o, p, k) => (await import('@/lib/agenten/manni-heads')).headFragen(i, o, p, k) },
};
