// ─── Aktions-Katalog · Runde 2 · Prozesse (19.12.) ─────────────────────────────────────────────
// Teil-Liste des Katalogs (lib/manni/aktionen.ts). Regeln wie in den anderen Teil-Listen; Hilfen lokal definieren (kein Import aus aktionen.ts).
//
// 19.12. (MANNI_ABDECKUNG.md › Runde 2 › PR Prozesse): die Einstell-Schrauben hinter Prozessen und Markttraktion — alles NUR im Modus Business
// (lib/manni/aktion-werkzeug.ts lehnt die Bereiche prozesse · vertrieb · marketing im Modus Privat ab), alles nur als Karte, ausgeführt nur auf ein Ja
// aus der eigenen Sitzung (`freigabe: 'sitzung'`, mit Gewicht `'klick'`, Löschen `wirkung: 'loeschen'`): KEINE dieser Routen steht in lib/manni/innen.ts — ein Ja über einen Kanal (Dienstweg) führt nichts davon aus, und die
// Routen selbst lehnen den Dienstweg ab (Werkstatt, Stellschrauben, Scoring, Vorlagen, Einwände, Vertragsvorlagen).
//   Werkstatt        Entwurf veröffentlichen · Probelauf/Pause schalten                    POST  /api/prozesse/werkstatt        (Stand je Prozess → 409)
//   Stellschrauben   ein Wert der festen Prozesse (Head-Takt, Monatsabschluss, Buchung …)   POST  /api/prozesse/stellschrauben   (Stand des Bestands → 409)
//   Scoring          Schwelle MQL/SQL bzw. Temperatur · Fassung (Standard/bisherig/zurück)  POST  /api/prozesse/stellschrauben/weiter · PATCH /api/crm/scoring
//   Wertelisten      eigene Listen, Takt je Kreis, Vertriebsziele, Nachfass-Schrauben,      POST  /api/crm/stammdaten
//                    Wahrscheinlichkeit je Stufe, Format der Kundennummer, Firmen-Abgleich,
//                    Pflichtangaben
//   Einwände         eigene Antwortsätze je Einwand-Art                                     PATCH /api/crm/einwaende             (Stand → 409)
//   Vorlagen         Playbooks und Event-Vorlagen: ändern · kopieren · Standard · löschen   POST  /api/crm/vorlagen?art=…        (Stand → 409)
//   Vertragsvorlagen aus Gerüst anlegen · Kopfdaten · Prüfvermerk · Archiv · eigene Art     POST  /api/vertraege/vorlagen        (Stand je Vorlage → 409)
// Der PROBELAUF selbst schreibt nichts — er ist deshalb keine Karte, sondern ein Teil des Lese-Werkzeugs `prozess_ansehen` (teil „probelauf“,
// lib/manni/prozesse-einstellungen.ts); dort stehen auch die Kennungen und Stände, die diese Aktionen brauchen (teil „stellschrauben“ / „einstellungen“).
// Nicht hier (mit Grund): Wortlaut von Vertrags-Paragraphen (kein Rechtstext aus dem Gespräch — keine Rechtsberatung), Checkliste/Budget einer
// Event-Vorlage und der Aufbau des Scorings (Blöcke, Kriterien, Stufen — ganze Objekte, die nur der Editor sauber trägt), Regler der Heads und
// Buchungsseiten (gehören zu Agenten bzw. Kalender), Prozess scharf schalten (Budget und Bestandsfälle entscheidet die Person in der Werkstatt).
// Rein, client-sicher, keine Namen/Firmen/Beträge.
import type { AktionDef } from './typen';
import { WEG } from '@/lib/wege';
import { wertDef, wertGueltig } from '@/lib/prozesse/stellschrauben-werte';
import { CRM_STELLSCHRAUBEN } from '@/lib/crm/stellschrauben';
import { vorlageAufloesen } from '@/lib/manni/automatik-vorlage';

const t = (v: unknown, n = 80) => String(v ?? '').slice(0, n);
const mitWert = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
/** Genau EINE der Angaben ist gesetzt? (z. B. Wert ODER „zurück auf die Vorgabe“). */
const genauEins = (...v: unknown[]) => v.filter(x => x !== undefined && x !== false).length === 1;

/** Das Lese-Werkzeug mit den Kennungen und Ständen (teil „stellschrauben“ / „einstellungen“ / „probelauf“ — lib/manni/prozesse-einstellungen.ts). */
const LESER = 'prozess_ansehen';
const PROZESS = /^pz-[a-z0-9-]{4,80}$/;
const KENNUNG = /^[a-z0-9][a-z0-9-]{0,80}$/;
const VORLAGE = /^vv-[a-z0-9-]{4,60}$/;
const UHR = /^([01]\d|2[0-3]):[0-5]\d$/;

// ── Gleichlauf mit den Fachmodulen (Wächter tests/manni-abdeckung2-prozesse.test.ts) ─────────────────────────────────────────────────────
/** Status, die Manni an einem Prozess schalten darf — eine Teilmenge von `PROZESS_STATUS` (nie „aktiv“, nie „archiviert“). */
export const PROZESS_STATUS_MANNI = ['probelauf', 'pausiert'] as const;
/** Felder der Scoring-Schrauben — wie `SCORING_FELDER` in lib/prozesse/stellschrauben.ts. */
export const SCORING_FELDER_IDS = ['marketing', 'sales', 'lau', 'warm', 'heiss'] as const;
const SCORING_NAME: Record<string, string> = { marketing: 'MQL-Schwelle', sales: 'SQL-Schwelle', lau: 'Temperatur „lau“ ab', warm: 'Temperatur „warm“ ab', heiss: 'Temperatur „heiß“ ab' };
export const SCORING_FASSUNGEN = ['standard', 'bisherig', 'zurueck'] as const;
const FASSUNG_SATZ: Record<string, string> = { standard: 'zurück auf den Standard', bisherig: 'die bisherige Rechnung (bis 03.10.)', zurueck: 'die letzte Änderung zurücknehmen' };
/** Eigene Wertelisten — die Listen-Felder von `wertelistenPruefen` in lib/crm/wertelisten.ts. */
export const WERTELISTEN_IDS = ['verlustgruende', 'ergebnisse', 'branchen', 'typen', 'kategorien', 'labels', 'reihen'] as const;
const WERTELISTE_NAME: Record<string, string> = { verlustgruende: 'Verlustgründe', ergebnisse: 'Gesprächsergebnisse', branchen: 'Branchen', typen: 'Lead-Typen', kategorien: 'Kategorien', labels: 'Labels', reihen: 'Event-Reihen' };
/** Höchstens so viele Einträge je Liste aus dem Gespräch — darüber Fehlersatz (nie gekürzt); die Zeichen je Eintrag prüft der Server. */
export const WERTELISTE_MAX = 60;
export const KREISE_IDS = ['A', 'B', 'C', 'D'] as const;
/** Vertriebsziele — wie `ZIEL_FELDER` in lib/crm/wertelisten.ts. */
export const VERTRIEBSZIEL_IDS = ['umsatzNeuMonat', 'sqlMonat', 'gespraecheWoche'] as const;
const ZIEL_NAME: Record<string, string> = { umsatzNeuMonat: 'Umsatz neu je Monat', sqlMonat: 'neue SQL je Monat', gespraecheWoche: 'echte Gespräche je Woche' };
/** Offene Deal-Stufen — wie `STUFEN.filter(s => s.offen)` in lib/crm/pipeline.ts. */
export const OFFENE_STUFEN_IDS = ['qualifiziert', 'bedarf', 'diagnose', 'angebot', 'abschluss'] as const;
const CRM_SCHRAUBEN_IDS = CRM_STELLSCHRAUBEN.map(d => d.id);
/** Einwand-Arten — wie `EINWAND_ARTEN` in lib/crm/einwaende.ts; Grenzen wie `EINWAND_ANTWORT_GRENZEN`. */
export const EINWAND_ARTEN_IDS = ['herkunft', 'preis', 'budget', 'anbieter', 'intern', 'unterlagen', 'kein_interesse', 'kein_bedarf', 'spaeter', 'zustaendig', 'vertrag', 'referenzen'] as const;
export const EINWAND_SAETZE = 5;
export const EINWAND_ZEICHEN = 300;
/** Kanäle eines Playbooks — wie `PLAYBOOK_KANAELE` in lib/crm/vorlagen-regeln.ts. */
export const PLAYBOOK_KANAELE_IDS = ['persoenlich', 'telefon', 'mail', 'linkedin', 'event', 'mix'] as const;
/** Gerüste und feste Arten der Vertragsvorlagen — wie `STARTVORLAGEN` / `VORLAGE_ARTEN` in lib/vertraege/modell.ts. */
export const VERTRAG_GERUESTE = ['start-dienstleistung', 'start-handelsvertreter', 'start-rahmenvertrag', 'start-nda', 'start-avv', 'start-gesellschaftervertrag', 'start-freelancer'] as const;

// ── Listen aus einem Textfeld (rein, getestet) ───────────────────────────────────────────────────────────────────────────────────────────
/** „a; b; c“ bzw. je Zeile ein Eintrag → Liste (leere fallen weg, doppelte auch; Reihenfolge bleibt). */
export function listeAusText(v: unknown): string[] {
  const raus: string[] = [];
  for (const x of String(v ?? '').split(/[;\n]/)) { const s = x.replace(/\s+/g, ' ').trim(); if (s && !raus.some(y => y.toLowerCase() === s.toLowerCase())) raus.push(s); }
  return raus;
}
/** Nachfass-Schritte „Tag: Text“ je Zeile bzw. durch „;“ getrennt (Tag = ganze Zahl ab Start). `null` = eine Zeile passt nicht. */
export function schritteAusText(v: unknown): { text: string; tag: number }[] | null {
  const raus: { text: string; tag: number }[] = [];
  for (const z of String(v ?? '').split(/[;\n]/).map(x => x.trim()).filter(Boolean)) {
    const m = /^(?:tag\s*)?(\d{1,3})\s*[:.)-]\s*(.+)$/i.exec(z);
    if (!m) return null;
    raus.push({ tag: Number(m[1]), text: m[2].replace(/\s+/g, ' ').trim() });
  }
  return raus.length ? raus : null;
}
/** Ablauf eines Events „HH:MM Punkt“ je Zeile bzw. durch „;“ getrennt. `null` = eine Zeile passt nicht. */
export function ablaufAusText(v: unknown): { zeit: string; punkt: string }[] | null {
  const raus: { zeit: string; punkt: string }[] = [];
  for (const z of String(v ?? '').split(/[;\n]/).map(x => x.trim()).filter(Boolean)) {
    const m = /^(\d{2}:\d{2})\s*(?:uhr\s*)?[-–:]?\s*(.+)$/i.exec(z);
    if (!m || !UHR.test(m[1])) return null;
    raus.push({ zeit: m[1], punkt: m[2].replace(/\s+/g, ' ').trim() });
  }
  return raus.length ? raus : null;
}
const einwandSaetze = (f: Readonly<Record<string, unknown>>): string[] => [f.antwort1, f.antwort2, f.antwort3, f.antwort4, f.antwort5].filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim());

const PROZESS_FELD = { typ: 'text', max: 80, beschreibung: 'Kennung des Werkstatt-Prozesses (pz-…, aus prozess_ansehen)' } as const;
const PROZESS_STAND = { liste: 'prozesse', feld: 'stand', idFeld: 'prozess' } as const;
const prozessOk = (f: Readonly<Record<string, unknown>>) => (PROZESS.test(String(f.prozess ?? '')) ? null : 'Nicht vorbereitet: Kennung des Prozesses (pz-…) aus prozess_ansehen — Pakete des Fulfillments (fp-…) und System-Abläufe (sp-…) gehen hier nicht.');
const VORLAGE_STAND = { liste: 'vorlagen', feld: 'stand', idFeld: 'id' } as const;
const VORLAGE_FELD = { typ: 'text', max: 80, beschreibung: 'Kennung der Vertragsvorlage (vv-…, aus marketing_stand mit nur=vertraege)' } as const;
const vorlageOk = (f: Readonly<Record<string, unknown>>) => (VORLAGE.test(String(f.id ?? '')) ? null : 'Nicht vorbereitet: Kennung der Vertragsvorlage (vv-…) aus marketing_stand mit nur=vertraege.');
const KEINE_RECHTSBERATUNG = 'keine Rechtsberatung — anwaltlich prüfen';

// ── Playbooks und Event-Vorlagen: kopieren · Standard · löschen sind für beide Arten gleich (POST /api/crm/vorlagen) ──────────────────────
type VorlagenArt = 'playbook' | 'event';
const ART_WORT: Record<VorlagenArt, string> = { playbook: 'Playbook', event: 'Event-Vorlage' };
const ART_KENNUNG: Record<VorlagenArt, string> = { playbook: 'playbook', event: 'eventvorlage' };
const vorlagenKennungOk = (f: Readonly<Record<string, unknown>>) => (KENNUNG.test(String(f.id ?? '')) ? null : 'Nicht vorbereitet: Kennung der Vorlage aus prozess_ansehen mit teil=einstellungen.');
function vorlagenVerwalten(art: VorlagenArt): AktionDef[] {
  const wort = ART_WORT[art], k = ART_KENNUNG[art];
  const basis = {
    bereich: 'marketing', route: '/api/crm/vorlagen', methode: 'POST', abfrage: `art=${art}`, standDokument: { pfad: 'stand' }, pruefen: vorlagenKennungOk,
    freigabe: 'sitzung', liestAus: LESER,
    zeigen: () => WEG.vorlagenBearbeiten(art),
  } as const;
  const id = { typ: 'text', max: 80, beschreibung: `Kennung der Vorlage (${wort}, aus prozess_ansehen mit teil=einstellungen)` } as const;
  return [
    {
      ...basis, id: `${k}_kopieren`, titel: `${wort} als eigene Vorlage kopieren`, wirkung: 'intern',
      beschreibung: `Legt eine eigene Kopie einer ${wort} an (die wirksame Fassung, zum Anpassen mit ${k}_aendern). Rechtshinweis, Filter und Zuständigkeit bleiben die der Vorgabe.`,
      felder: { id, name: { typ: 'text', max: art === 'playbook' ? 80 : 60, beschreibung: 'Name der Kopie (optional — sonst „… (Kopie)“)' } }, pflicht: ['id'],
      anfrage: (f, _kennung, stand) => ({ art, stand, op: 'kopieren', id: f.id, ...mitWert({ name: f.name }) }),
      vorschau: f => `Eigene Kopie der ${wort} ${t(f.id, 60)}${f.name ? ` als „${t(f.name, 60)}“` : ''}`,
    },
    {
      ...basis, id: `${k}_standard`, titel: `${wort} auf den Standard zurücksetzen`, wirkung: 'intern',
      beschreibung: `Nimmt die eigenen Änderungen an einer ${wort} des Systems wieder heraus (zurück auf die Vorgabe). Eigene Kopien haben keinen Standard — die löscht ${k}_loeschen.`,
      felder: { id }, pflicht: ['id'],
      anfrage: (f, _kennung, stand) => ({ art, stand, op: 'standard', id: f.id }),
      vorschau: f => `${wort} ${t(f.id, 60)} zurück auf den Standard — die eigenen Änderungen daran entfallen`,
    },
    {
      // Wirkung „loeschen“: nur der Klick aus der eigenen Sitzung (nie Dienstweg, Kanal, Ja per Wort oder Taste).
      ...basis, id: `${k}_loeschen`, titel: `Eigene ${wort} löschen`, wirkung: 'loeschen',
      beschreibung: `Löscht EINE eigene ${wort} (Kopie) endgültig — Vorlagen des Systems lassen sich nicht löschen (dafür ${k}_standard). Kein Papierkorb; nur wenn die Person ausdrücklich löschen will.`,
      felder: { id }, pflicht: ['id'],
      anfrage: (f, _kennung, stand) => ({ art, stand, op: 'loeschen', id: f.id }),
      vorschau: f => `Eigene ${wort} ${t(f.id, 60)} wird GELÖSCHT (1 Vorlage, nicht rückholbar; laufende Kampagnen bzw. angelegte Events bleiben)`,
    },
  ];
}

export const AKTIONEN_PROZESSE: readonly AktionDef[] = [
  // ── Werkstatt (POST /api/prozesse/werkstatt — dieselben Knöpfe wie im Kopf der Werkstatt; veröffentlichen und Status nur volle Mitglieder) ──
  {
    // Der Stand je Prozess steht in der Liste der Werkstatt (GET ohne `id`, Feld `stand`) — geändert bis zum Ja → 409 mit „inzwischen geändert“.
    // Offene Befunde (unvollständige Bausteine, fehlendes Freigabe-Schloss …) lehnt der Server ab; laufende Fälle bleiben auf ihrer Version.
    id: 'prozess_veroeffentlichen', freigabe: 'klick', liestAus: LESER, bereich: 'prozesse', titel: 'Prozess-Entwurf veröffentlichen',
    beschreibung: 'Veröffentlicht den ENTWURF eines Werkstatt-Prozesses als neue Version (Name Pflicht, Notiz optional). Laufende Fälle bleiben auf ihrer Version, neue Fälle nehmen die neue; scharf geschaltet wird dadurch nichts. Offene Punkte am Entwurf lehnt der Server ab — vorher prozess_ansehen mit teil=probelauf. Nur volle Mitglieder.',
    route: '/api/prozesse/werkstatt', methode: 'POST', wirkung: 'intern',
    felder: {
      prozess: PROZESS_FELD,
      name: { typ: 'text', max: 80, beschreibung: 'Name der Version, so wie die Person ihn nennt (z. B. „Nachfassen auf drei Tage“)' },
      notiz: { typ: 'text', max: 400, beschreibung: 'Was sich geändert hat (optional)' },
    },
    pflicht: ['prozess', 'name'],
    stand: PROZESS_STAND,
    pruefen: prozessOk,
    anfrage: (f, _kennung, stand) => ({ aktion: 'veroeffentlichen', id: f.prozess, stand, name: f.name, ...mitWert({ notiz: f.notiz }) }),
    vorschau: f => `Entwurf wird als neue Version „${t(f.name, 80)}“ veröffentlicht${f.notiz ? ` · ${t(f.notiz, 120)}` : ''} — laufende Fälle bleiben auf ihrer Version`,
    zeigen: f => WEG.prozesse({ p: String(f.prozess) }),
  },
  {
    id: 'prozess_status', freigabe: 'sitzung', liestAus: LESER, bereich: 'prozesse', titel: 'Prozess pausieren bzw. in den Probelauf',
    beschreibung: 'Schaltet einen Werkstatt-Prozess auf „pausiert“ (läuft nicht mehr an; geht nur, wenn er läuft) oder zurück in den „probelauf“ (Schatten, braucht eine veröffentlichte Version). Aktiv bzw. scharf schaltet NUR die Person in der Werkstatt (Budget, Bestandsfälle). Nur volle Mitglieder.',
    route: '/api/prozesse/werkstatt', methode: 'POST', wirkung: 'intern',
    felder: { prozess: PROZESS_FELD, status: { typ: 'wahl', werte: PROZESS_STATUS_MANNI, beschreibung: 'Neuer Status' } },
    pflicht: ['prozess', 'status'],
    stand: PROZESS_STAND,
    pruefen: prozessOk,
    anfrage: (f, _kennung, stand) => ({ aktion: 'status', id: f.prozess, stand, status: f.status }),
    vorschau: f => (f.status === 'pausiert' ? 'Prozess wird pausiert — neue Läufe starten nicht mehr, bis er wieder läuft' : 'Prozess geht in den Probelauf (Schatten: nichts wird gesendet oder angelegt)'),
    zeigen: f => WEG.prozesse({ p: String(f.prozess) }),
  },
  {
    // 22.12.: eine Vorlage V01–V18 der Kundengewinnung übernehmen — derselbe Weg wie „Übernehmen“ in der Werkstatt (`aus-vorlage`, `einmalig` über die
    // Karten-Kennung). Ergebnis ist ein Entwurf bzw. — mit geprüfter Fassung — ein Probelauf; aktiv/scharf schaltet weiter NUR die Person in der Werkstatt.
    id: 'prozess_aus_vorlage', freigabe: 'sitzung', liestAus: 'automatik_lage', bereich: 'prozesse', titel: 'Prozess aus Vorlage übernehmen',
    beschreibung: 'Übernimmt eine Prozess-Vorlage der Kundengewinnung (V01–V18) in die Werkstatt — als Entwurf bzw. Probelauf (Schatten: nichts wird gesendet oder angelegt). Scharf schaltet NUR die Person in der Werkstatt. vorlage = Nummer (V09), Kennung (kg-v09) oder Name; passen mehrere, fragt Manni nach. Liste: automatik_lage. Nur volle Mitglieder.',
    route: '/api/prozesse/werkstatt', methode: 'POST', wirkung: 'intern',
    felder: { vorlage: { typ: 'text', max: 120, beschreibung: 'Nummer (V01–V18), Kennung (kg-v…) oder Name der Vorlage' } },
    pflicht: ['vorlage'],
    pruefen: f => { const r = vorlageAufloesen(f.vorlage); return r.ok ? null : r.satz; },
    anfrage: (f, kennung) => { const r = vorlageAufloesen(f.vorlage); return { aktion: 'aus-vorlage', vorlageId: r.ok ? r.vorlage.id : '', anfrageId: kennung }; },
    vorschau: f => { const r = vorlageAufloesen(f.vorlage); return r.ok ? `Vorlage ${r.vorlage.nr} „${r.vorlage.titel}“ wird als Prozess angelegt — Entwurf bzw. Probelauf, nichts läuft scharf; scharf schaltet nur die Person in der Werkstatt` : 'Vorlage unklar'; },
    zeigen: () => WEG.prozesse({}),
  },

  // ── Stellschrauben der festen Prozesse (POST /api/prozesse/stellschrauben — Steckbrief der System-Prozesse; nur volle Mitglieder) ──────────
  {
    // Gespeichert werden nur Abweichungen; `null` = zurück auf die Vorgabe. Der Stand des Bestands wird beim Vorbereiten festgehalten (409).
    id: 'stellschraube_setzen', freigabe: 'sitzung', liestAus: LESER, bereich: 'prozesse', titel: 'Stellschraube eines festen Prozesses setzen',
    beschreibung: 'Setzt EINE Stellschraube der festen Abläufe (Uhrzeit/Wochentag/an-aus der Head-Läufe, Fenster des Monatsabschlusses, Haltezeit und Link-Gültigkeit der Buchung, Kapazitäts-Schwellen, Report-Abstand, Überführung). Kennung, Art und Grenzen aus prozess_ansehen mit teil=stellschrauben. Genau eines angeben: zahl (Zahl, Uhrzeit als volle Stunde 0–23, Wochentag 0 = Sonntag … 6 = Samstag), an (Schalter) oder vorgabe=true (zurück auf die Vorgabe).',
    route: '/api/prozesse/stellschrauben', methode: 'POST', wirkung: 'intern',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung der Stellschraube (z. B. buchung.halteMin)' },
      zahl: { typ: 'zahl', beschreibung: 'Neuer Wert bei Zahl, Stunde oder Wochentag' },
      an: { typ: 'bool', beschreibung: 'Neuer Wert bei einem Schalter (true = an)' },
      vorgabe: { typ: 'bool', beschreibung: 'true: zurück auf die Vorgabe' },
    },
    pflicht: ['id'],
    standDokument: { pfad: 'stand' },
    pruefen: f => {
      const d = wertDef(String(f.id ?? ''));
      if (!d) return 'Nicht vorbereitet: diese Stellschraube gibt es nicht — Kennungen stehen in prozess_ansehen mit teil=stellschrauben.';
      if (!genauEins(f.zahl, f.an, f.vorgabe)) return 'Nicht vorbereitet: genau eines angeben — zahl, an oder vorgabe=true.';
      if (f.vorgabe === true) return null;
      const w = d.art === 'schalter' ? f.an : f.zahl;
      return wertGueltig(d, w) ? null : `Nicht vorbereitet: ${d.name} — ${d.art === 'schalter' ? 'an oder aus (Feld an)' : `ganze Zahl ${d.min}–${d.max}${d.einheit ? ` ${d.einheit}` : ''} (Feld zahl)`}.`;
    },
    anfrage: (f, _kennung, stand) => ({ stand, ops: [{ id: f.id, wert: f.vorgabe === true ? null : wertDef(String(f.id))?.art === 'schalter' ? f.an : f.zahl }] }),
    vorschau: f => {
      const d = wertDef(String(f.id));
      const name = d ? `${d.gruppe} · ${d.name}` : t(f.id, 80);
      return f.vorgabe === true ? `${name} → zurück auf die Vorgabe${d ? ` (${d.art === 'schalter' ? (d.vorgabe ? 'an' : 'aus') : d.vorgabe})` : ''}` : `${name} → ${d?.art === 'schalter' ? (f.an ? 'an' : 'aus') : `${String(f.zahl)}${d?.einheit ? ` ${d.einheit}` : ''}`}`;
    },
    zeigen: f => WEG.prozesse({ p: wertDef(String(f.id))?.prozess }),
  },

  // ── Scoring (Markttraktion › Qualifizierung): eine Schwelle bzw. die Fassung ──────────────────────────────────────────────────────────────
  {
    // EIN Feld über die Weiterleitung des Steckbriefs (lib/prozesse/stellschrauben-weiter-server.ts → `scoringSchreiben`): der Server liest die
    // aktuellen Einstellungen, prüft den Stand (409) und die Grenzen (400). Die Route hat kein GET — den Stand liefert prozess_ansehen
    // (teil=einstellungen); ein veralteter oder falscher Stand führt nie etwas aus.
    id: 'scoring_schwelle', freigabe: 'sitzung', liestAus: LESER, bereich: 'vertrieb', titel: 'Scoring-Schwelle setzen',
    beschreibung: 'Setzt EINE Schwelle des Lead-Scorings: marketing (ab so vielen Punkten MQL), sales (SQL) oder die Temperatur-Grenzen lau/warm/heiss (1–100, lau < warm < heiß). Werte und den Stand vorher mit prozess_ansehen teil=einstellungen lesen und stand von dort übernehmen. Genau eines: punkte oder vorgabe=true. Leads, Runde und Heads rechnen danach sofort damit.',
    route: '/api/prozesse/stellschrauben/weiter', methode: 'POST', wirkung: 'intern',
    felder: {
      feld: { typ: 'wahl', werte: SCORING_FELDER_IDS, beschreibung: 'Welche Schwelle' },
      punkte: { typ: 'zahl', beschreibung: 'Neuer Wert in Punkten (ganze Zahl)' },
      vorgabe: { typ: 'bool', beschreibung: 'true: zurück auf den Standard' },
      stand: { typ: 'text', max: 120, beschreibung: 'Stand der Scoring-Einstellungen aus prozess_ansehen teil=einstellungen (Zeile „Scoring · Stand“)' },
    },
    pflicht: ['feld', 'stand'],
    pruefen: f => (!genauEins(f.punkte, f.vorgabe) ? 'Nicht vorbereitet: genau eines angeben — punkte oder vorgabe=true.'
      : f.vorgabe !== true && !(Number.isInteger(f.punkte) && Number(f.punkte) >= 0) ? 'Nicht vorbereitet: punkte ist eine ganze Zahl ab 0.' : null),
    anfrage: f => ({ weg: { art: 'scoring', feld: f.feld, stand: f.stand }, wert: f.vorgabe === true ? null : f.punkte }),
    vorschau: f => `Scoring · ${SCORING_NAME[String(f.feld)] ?? t(f.feld, 20)} → ${f.vorgabe === true ? 'zurück auf den Standard' : `${String(f.punkte)} Punkte`} — Leads und Qualifizierungsrunde rechnen sofort damit`,
    zeigen: () => WEG.qualifizierung(),
  },
  {
    id: 'scoring_fassung', freigabe: 'klick', liestAus: LESER, bereich: 'vertrieb', titel: 'Scoring-Fassung wählen',
    beschreibung: 'Stellt das GANZE Lead-Scoring um: standard (zurück auf den Standard), bisherig (die frühere Rechnung) oder zurueck (die letzte Änderung zurücknehmen). Ersetzt alle eigenen Gewichte — nur wenn die Person es ausdrücklich so will; einzelne Schwellen setzt scoring_schwelle.',
    route: '/api/crm/scoring', methode: 'PATCH', wirkung: 'intern',
    felder: { fassung: { typ: 'wahl', werte: SCORING_FASSUNGEN, beschreibung: 'Welche Fassung gelten soll' } },
    pflicht: ['fassung'],
    standDokument: { pfad: 'stand' },
    anfrage: (f, _kennung, stand) => ({ aktion: f.fassung, stand }),
    vorschau: f => `Lead-Scoring: ${FASSUNG_SATZ[String(f.fassung)] ?? t(f.fassung, 20)} — gilt für alle Leads, die eigene Fassung wird ersetzt (über „zurück“ einmal rückholbar)`,
    zeigen: () => WEG.qualifizierung(),
  },

  // ── Wertelisten und Stammdaten der Markttraktion (POST /api/crm/stammdaten — Teil-Update, der Server prüft und säubert) ───────────────────
  {
    // Eine Liste wird als GANZES gesetzt (so schickt sie auch die Oberfläche): die Karte zeigt die vollständige neue Liste. Feste Werte des
    // Systems bleiben immer; ein entfernter eigener Wert bleibt an Einträgen stehen, die ihn tragen (er steht nur nicht mehr zur Wahl).
    id: 'werteliste_setzen', freigabe: 'klick', liestAus: LESER, bereich: 'vertrieb', titel: 'Eigene Werteliste setzen',
    beschreibung: 'Setzt die EIGENEN Einträge einer Werteliste der Markttraktion als Ganzes (Verlustgründe, Gesprächsergebnisse, Branchen, Lead-Typen, Kategorien, Labels, Event-Reihen). werte = die vollständige neue Liste, mit „;“ getrennt — vorher mit prozess_ansehen teil=einstellungen die heutigen eigenen Einträge lesen und alle mitgeben, die bleiben sollen. leeren=true entfernt alle eigenen Einträge (die festen des Systems bleiben).',
    route: '/api/crm/stammdaten', methode: 'POST', wirkung: 'intern',
    felder: {
      liste: { typ: 'wahl', werte: WERTELISTEN_IDS, beschreibung: 'Welche Liste' },
      werte: { typ: 'text', max: 4000, beschreibung: 'Alle eigenen Einträge, mit „;“ getrennt' },
      leeren: { typ: 'bool', beschreibung: 'true: alle eigenen Einträge entfernen' },
    },
    pflicht: ['liste'],
    pruefen: f => {
      if (!genauEins(f.werte, f.leeren)) return 'Nicht vorbereitet: genau eines angeben — werte (die ganze Liste) oder leeren=true.';
      if (f.leeren === true) return null;
      const l = listeAusText(f.werte);
      if (!l.length) return 'Nicht vorbereitet: werte ist leer — zum Leeren leeren=true.';
      return l.length > WERTELISTE_MAX ? `Nicht vorbereitet: höchstens ${WERTELISTE_MAX} Einträge je Liste aus dem Gespräch (${l.length}) — mehr pflegt die Person unter Stammdaten › Wertelisten.` : null;
    },
    anfrage: f => ({ aktion: 'wertelisten', wertelisten: { [String(f.liste)]: f.leeren === true ? null : listeAusText(f.werte) } }),
    vorschau: f => {
      const name = WERTELISTE_NAME[String(f.liste)] ?? t(f.liste, 20);
      if (f.leeren === true) return `${name}: ALLE eigenen Einträge entfallen (die festen des Systems bleiben)`;
      const l = listeAusText(f.werte);
      return `${name} — die eigenen Einträge sind danach genau diese ${l.length}: ${l.map(x => `„${t(x, 40)}“`).join(', ')} (alle anderen eigenen entfallen)`;
    },
    zeigen: () => WEG.stammdaten('wertelisten'),
  },
  {
    id: 'kontakt_takt', freigabe: 'sitzung', liestAus: LESER, bereich: 'vertrieb', titel: 'Kontakt-Takt je Kreis setzen',
    beschreibung: 'Setzt, nach wie vielen Tagen ein Kontakt eines Kreises (A eng · B wichtig · C locker · D Netzwerk) wieder dran ist (7–730 Tage). Genau eines: tage oder vorgabe=true.',
    route: '/api/crm/stammdaten', methode: 'POST', wirkung: 'intern',
    felder: {
      kreis: { typ: 'wahl', werte: KREISE_IDS, beschreibung: 'Kreis' },
      tage: { typ: 'zahl', beschreibung: 'Tage bis zum nächsten Kontakt (ganze Zahl 7–730)' },
      vorgabe: { typ: 'bool', beschreibung: 'true: zurück auf die Vorgabe' },
    },
    pflicht: ['kreis'],
    pruefen: f => (!genauEins(f.tage, f.vorgabe) ? 'Nicht vorbereitet: genau eines angeben — tage oder vorgabe=true.'
      : f.vorgabe !== true && !(Number.isInteger(f.tage) && Number(f.tage) >= 7 && Number(f.tage) <= 730) ? 'Nicht vorbereitet: tage ist eine ganze Zahl von 7 bis 730.' : null),
    anfrage: f => ({ aktion: 'wertelisten', wertelisten: { kadenzTage: { [String(f.kreis)]: f.vorgabe === true ? null : f.tage } } }),
    vorschau: f => `Kontakt-Takt Kreis ${t(f.kreis, 1)} → ${f.vorgabe === true ? 'zurück auf die Vorgabe' : `alle ${String(f.tage)} Tage`} (gilt für alle Kontakte dieses Kreises ohne eigenen Takt)`,
    zeigen: () => WEG.stammdaten('wertelisten'),
  },
  {
    id: 'vertriebsziel_setzen', freigabe: 'sitzung', liestAus: LESER, bereich: 'vertrieb', titel: 'Vertriebsziel der Stammdaten setzen',
    beschreibung: 'Setzt eines der drei Vertriebsziele der Stammdaten (umsatzNeuMonat in Euro, sqlMonat, gespraecheWoche) — die Messlatte der Kennzahlen der Markttraktion. Genau eines: wert (Zahl ab 0, wie die Person sie nennt) oder entfernen=true. Umsatzziele je Monat der Vertriebsplanung setzt umsatzziel_anlegen.',
    route: '/api/crm/stammdaten', methode: 'POST', wirkung: 'intern',
    felder: {
      ziel: { typ: 'wahl', werte: VERTRIEBSZIEL_IDS, beschreibung: 'Welches Ziel' },
      wert: { typ: 'zahl', beschreibung: 'Zielwert, so wie die Person ihn nennt' },
      entfernen: { typ: 'bool', beschreibung: 'true: das Ziel entfernen' },
    },
    pflicht: ['ziel'],
    pruefen: f => (!genauEins(f.wert, f.entfernen) ? 'Nicht vorbereitet: genau eines angeben — wert oder entfernen=true.' : f.entfernen !== true && !(Number(f.wert) >= 0) ? 'Nicht vorbereitet: wert ist eine Zahl ab 0.' : null),
    anfrage: f => ({ aktion: 'wertelisten', wertelisten: { ziele: { [String(f.ziel)]: f.entfernen === true ? null : f.wert } } }),
    vorschau: f => `Ziel „${ZIEL_NAME[String(f.ziel)] ?? t(f.ziel, 30)}“ → ${f.entfernen === true ? 'entfällt' : String(f.wert)}`,
    zeigen: () => WEG.stammdaten('wertelisten'),
  },
  {
    id: 'markttraktion_stellschraube', freigabe: 'sitzung', liestAus: LESER, bereich: 'vertrieb', titel: 'Stellschraube der Markttraktion setzen',
    beschreibung: `Setzt eine Stellschraube der Markttraktion: ${CRM_STELLSCHRAUBEN.map(d => `${d.id} (${d.name}, ${d.min}–${d.max} ${d.einheit})`).join(' · ')}. Genau eines: wert oder vorgabe=true.`,
    route: '/api/crm/stammdaten', methode: 'POST', wirkung: 'intern',
    felder: {
      id: { typ: 'wahl', werte: CRM_SCHRAUBEN_IDS, beschreibung: 'Welche Stellschraube' },
      wert: { typ: 'zahl', beschreibung: 'Neuer Wert (ganze Zahl in den Grenzen)' },
      vorgabe: { typ: 'bool', beschreibung: 'true: zurück auf die Vorgabe' },
    },
    pflicht: ['id'],
    pruefen: f => {
      if (!genauEins(f.wert, f.vorgabe)) return 'Nicht vorbereitet: genau eines angeben — wert oder vorgabe=true.';
      const d = CRM_STELLSCHRAUBEN.find(x => x.id === f.id);
      return f.vorgabe === true || (d && Number.isInteger(f.wert) && Number(f.wert) >= d.min && Number(f.wert) <= d.max) ? null : `Nicht vorbereitet: ${d?.name ?? 'Wert'} — ganze Zahl ${d?.min}–${d?.max} ${d?.einheit ?? ''}.`.replace(/\s+\./, '.');
    },
    anfrage: f => ({ aktion: 'wertelisten', wertelisten: { stellschrauben: { [String(f.id)]: f.vorgabe === true ? null : f.wert } } }),
    vorschau: f => {
      const d = CRM_STELLSCHRAUBEN.find(x => x.id === f.id);
      return `${d?.name ?? t(f.id, 40)} → ${f.vorgabe === true ? `zurück auf die Vorgabe${d ? ` (${d.vorgabe} ${d.einheit})` : ''}` : `${String(f.wert)} ${d?.einheit ?? ''}`.trim()}`;
    },
    zeigen: () => WEG.stammdaten('wertelisten'),
  },
  {
    id: 'stufe_wahrscheinlichkeit', freigabe: 'sitzung', liestAus: LESER, bereich: 'vertrieb', titel: 'Abschluss-Wahrscheinlichkeit einer Stufe setzen',
    beschreibung: 'Setzt von Hand, mit wie viel Prozent ein Deal einer OFFENEN Stufe in die gewichtete Pipeline und die Prognose eingeht (0–100), bzw. nimmt den Hand-Wert zurück. Genau eines: prozent oder vorgabe=true. Ändert die Prognose-Zahlen aller Deals dieser Stufe.',
    route: '/api/crm/stammdaten', methode: 'POST', wirkung: 'intern',
    felder: {
      stufe: { typ: 'wahl', werte: OFFENE_STUFEN_IDS, beschreibung: 'Offene Stufe' },
      prozent: { typ: 'zahl', beschreibung: 'Wahrscheinlichkeit in Prozent (ganze Zahl 0–100)' },
      vorgabe: { typ: 'bool', beschreibung: 'true: zurück auf den Standard der Stufe' },
    },
    pflicht: ['stufe'],
    pruefen: f => (!genauEins(f.prozent, f.vorgabe) ? 'Nicht vorbereitet: genau eines angeben — prozent oder vorgabe=true.'
      : f.vorgabe !== true && !(Number.isInteger(f.prozent) && Number(f.prozent) >= 0 && Number(f.prozent) <= 100) ? 'Nicht vorbereitet: prozent ist eine ganze Zahl von 0 bis 100.' : null),
    anfrage: f => ({ aktion: 'wahrscheinlichkeit', stufe: f.stufe, p: f.vorgabe === true ? null : f.prozent }),
    vorschau: f => `Stufe ${t(f.stufe, 20)} → ${f.vorgabe === true ? 'zurück auf den Standard' : `${String(f.prozent)} %`} in Pipeline und Prognose`,
    zeigen: () => WEG.stammdaten('wertelisten'),
  },
  {
    id: 'kundennummer_format', freigabe: 'sitzung', bereich: 'vertrieb', titel: 'Format der Kundennummern setzen',
    beschreibung: 'Setzt das Format NEUER Kundennummern der Instanz: genau eine laufende Nummer ({NR} bzw. {NR3}–{NR6}), dazu Buchstaben, Ziffern, - _ . / und optional {JAHR}/{JJ}, höchstens 40 Zeichen. Schon vergebene Nummern bleiben, der Zähler fällt nie. Genau eines: format oder vorgabe=true.',
    route: '/api/crm/stammdaten', methode: 'POST', wirkung: 'intern',
    felder: {
      format: { typ: 'text', max: 40, beschreibung: 'Format, z. B. K-{JJ}-{NR4}' },
      vorgabe: { typ: 'bool', beschreibung: 'true: zurück auf die Vorgabe' },
    },
    pflicht: [],
    pruefen: f => (genauEins(f.format, f.vorgabe) ? null : 'Nicht vorbereitet: genau eines angeben — format oder vorgabe=true.'),
    anfrage: f => ({ aktion: 'kundennummer', format: f.vorgabe === true ? null : f.format }),
    vorschau: f => `Neue Kundennummern: ${f.vorgabe === true ? 'zurück auf das Format der Vorgabe' : `Format „${t(f.format, 40)}“`} — vergebene Nummern bleiben`,
    zeigen: () => WEG.stammdaten('wertelisten'),
  },
  {
    id: 'firmen_abgleichen', freigabe: 'klick', bereich: 'vertrieb', titel: 'Firmen aus den Kontakten abgleichen',
    beschreibung: 'Gleicht die Firmen-Angaben der Kontakte mit der Firmen-Kartei ab: fehlende Firmen werden angelegt, Kontakte mit ihrer Firma verknüpft (Stammdaten › Datenqualität, Knopf „Firmen abgleichen“). Löscht und überschreibt nichts.',
    route: '/api/crm/stammdaten', methode: 'POST', wirkung: 'intern',
    felder: {}, pflicht: [],
    anfrage: () => ({ aktion: 'firmen-abgleich' }),
    vorschau: () => 'Firmen-Abgleich über die ganze Kartei: fehlende Firmen anlegen, Kontakte verknüpfen (nichts wird gelöscht oder überschrieben)',
    zeigen: () => WEG.stammdaten(),
  },
  {
    id: 'pflichtangaben_uebernehmen', freigabe: 'klick', bereich: 'vertrieb', titel: 'Vorgeschlagene Pflichtangaben übernehmen',
    beschreibung: 'Übernimmt die vom System VORGESCHLAGENEN Datenschutz-Pflichtangaben (Herkunft, Rechtsgrundlage, Merker „Fremddaten“) an allen Kontakten, bei denen das Feld noch LEER ist (Stammdaten › Datenschutz, Knopf „Vorschläge übernehmen“). Überschreibt keine Angabe; die Zahl der Kontakte steht dort. Keine rechtliche Bewertung — die Person entscheidet.',
    route: '/api/crm/stammdaten', methode: 'POST', wirkung: 'intern',
    felder: {}, pflicht: [],
    anfrage: () => ({ aktion: 'pflichtangaben' }),
    vorschau: () => `Vorgeschlagene Pflichtangaben (Herkunft, Rechtsgrundlage) werden an allen Kontakten mit leerem Feld eingetragen — nichts wird überschrieben · ${KEINE_RECHTSBERATUNG}`,
    zeigen: () => WEG.stammdaten('datenschutz'),
  },

  // ── Eigene Einwand-Antworten (PATCH /api/crm/einwaende — gelten für den ganzen Haushalt; Rolle „nur Business“ liest nur) ─────────────────
  {
    id: 'einwand_antworten', freigabe: 'sitzung', liestAus: LESER, bereich: 'vertrieb', titel: 'Eigene Einwand-Antworten setzen',
    beschreibung: `Setzt die EIGENEN Antwortsätze einer Einwand-Art (höchstens ${EINWAND_SAETZE} Sätze, je höchstens ${EINWAND_ZEICHEN} Zeichen) — sie ersetzen für diese Art die Standard-Sätze in Power Hour und einwand_antwort. Die Sätze nur in den Worten der Person; die heutigen zeigt einwand_antwort. standard=true = zurück auf die Standard-Sätze. Nichts wird gesendet.`,
    route: '/api/crm/einwaende', methode: 'PATCH', wirkung: 'intern',
    felder: {
      art: { typ: 'wahl', werte: EINWAND_ARTEN_IDS, beschreibung: 'Einwand-Art' },
      antwort1: { typ: 'text', max: EINWAND_ZEICHEN, beschreibung: 'Erster Antwortsatz' },
      antwort2: { typ: 'text', max: EINWAND_ZEICHEN, beschreibung: 'Zweiter Satz (optional)' },
      antwort3: { typ: 'text', max: EINWAND_ZEICHEN, beschreibung: 'Dritter Satz (optional)' },
      antwort4: { typ: 'text', max: EINWAND_ZEICHEN, beschreibung: 'Vierter Satz (optional)' },
      antwort5: { typ: 'text', max: EINWAND_ZEICHEN, beschreibung: 'Fünfter Satz (optional)' },
      standard: { typ: 'bool', beschreibung: 'true: eigene Sätze entfernen, zurück auf den Standard' },
    },
    pflicht: ['art'],
    standDokument: { pfad: 'stand' },
    pruefen: f => (genauEins(einwandSaetze(f).length ? true : undefined, f.standard) ? null : 'Nicht vorbereitet: entweder mindestens einen Antwortsatz angeben oder standard=true.'),
    anfrage: (f, _kennung, stand) => ({ art: f.art, antworten: f.standard === true ? null : einwandSaetze(f), stand }),
    vorschau: f => (f.standard === true ? `Einwand „${t(f.art, 30)}“: eigene Sätze entfallen, es gelten wieder die Standard-Sätze`
      : `Einwand „${t(f.art, 30)}“ — eigene Sätze danach: ${einwandSaetze(f).map(x => `„${t(x, 100)}“`).join(' · ')} (ersetzen die bisherigen eigenen)`),
    zeigen: () => WEG.stammdaten(),
  },

  // ── Playbooks (POST /api/crm/vorlagen?art=playbook — nur volle Mitglieder; Rechtshinweis, Filter und Zuständigkeit sind nie bearbeitbar) ──
  {
    // `speichern` ist ein Teil-Update: nur mitgekommene Felder ändern sich. Werbliche Wörter in Texten für Mail/LinkedIn meldet die Oberfläche
    // als Hinweis (§ 7 UWG) — die Texte bleiben Vorlagen, versendet wird hier nichts.
    id: 'playbook_aendern', freigabe: 'sitzung', liestAus: LESER, bereich: 'marketing', titel: 'Playbook anpassen',
    beschreibung: 'Passt ein Kampagnen-Playbook an (System-Playbook: als Abweichung des Haushalts; eigene Kopie: direkt): Name, Kurzbeschreibung, „Warum es wirkt“, Messgröße, Kanal, Segment-Vorschlag und die Nachfass-Schritte. schritte = ALLE Schritte neu, je Zeile bzw. mit „;“ getrennt als „Tag: Text“ (Tag = Tage ab Start). Nur angegebene Felder ändern sich. Kennungen aus prozess_ansehen teil=einstellungen. Wirkt auf NEU geplante Kampagnen.',
    route: '/api/crm/vorlagen', methode: 'POST', wirkung: 'intern', abfrage: 'art=playbook',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung des Playbooks' },
      name: { typ: 'text', max: 80, beschreibung: 'Name (optional)' },
      kurz: { typ: 'text', max: 200, beschreibung: 'Kurzbeschreibung (optional)' },
      warum: { typ: 'text', max: 1000, beschreibung: 'Warum es wirkt (optional)' },
      kennzahl: { typ: 'text', max: 160, beschreibung: 'Messgröße (optional)' },
      kanal: { typ: 'wahl', werte: PLAYBOOK_KANAELE_IDS, beschreibung: 'Kanal (optional)' },
      segmentId: { typ: 'text', max: 80, beschreibung: 'Kennung eines gespeicherten Segments als Zielgruppe (optional)' },
      segmentWeg: { typ: 'bool', beschreibung: 'true: Segment-Vorschlag entfernen (Zielgruppe der Vorgabe)' },
      schritte: { typ: 'text', max: 6500, beschreibung: 'Alle Nachfass-Schritte „Tag: Text“, mit „;“ oder je Zeile getrennt (optional, höchstens 20)' },
    },
    pflicht: ['id'],
    standDokument: { pfad: 'stand' },
    pruefen: f => {
      const k = vorlagenKennungOk(f);
      if (k) return k;
      if (f.segmentId && f.segmentWeg === true) return 'Nicht vorbereitet: segmentId ODER segmentWeg=true.';
      if (f.schritte !== undefined) {
        const s = schritteAusText(f.schritte);
        if (!s) return 'Nicht vorbereitet: schritte bitte je Schritt als „Tag: Text“ (z. B. „0: Erste Nachricht; 3: Nachfassen“).';
        if (s.length > 20) return `Nicht vorbereitet: höchstens 20 Schritte (${s.length}).`;
      }
      return [f.name, f.kurz, f.warum, f.kennzahl, f.kanal, f.segmentId, f.schritte].some(x => x !== undefined) || f.segmentWeg === true ? null : 'Nicht vorbereitet: nichts zu ändern — mindestens ein Feld angeben.';
    },
    anfrage: (f, _kennung, stand) => ({
      art: 'playbook', stand, op: 'speichern', id: f.id,
      vorlage: { ...mitWert({ name: f.name, kurz: f.kurz, warum: f.warum, kennzahl: f.kennzahl, kanal: f.kanal, segmentId: f.segmentId }), ...(f.segmentWeg === true ? { segmentId: null } : {}), ...(f.schritte !== undefined ? { schritte: schritteAusText(f.schritte) ?? [] } : {}) },
    }),
    vorschau: f => {
      const s = f.schritte !== undefined ? schritteAusText(f.schritte) ?? [] : null;
      const teile = [f.name && `Name „${t(f.name, 60)}“`, f.kurz && 'Kurzbeschreibung', f.warum && '„Warum es wirkt“', f.kennzahl && `Messgröße „${t(f.kennzahl, 60)}“`, f.kanal && `Kanal ${t(f.kanal, 20)}`,
        f.segmentId && `Segment ${t(f.segmentId, 40)}`, f.segmentWeg === true && 'Segment-Vorschlag entfällt', s && `${s.length} Nachfass-Schritte neu (${s.map(x => `Tag ${x.tag}`).join(', ')}) — ersetzen die bisherigen`].filter(Boolean);
      return `Playbook ${t(f.id, 60)}: ${teile.join(' · ')}`;
    },
    zeigen: () => WEG.vorlagenBearbeiten('playbook'),
  },
  ...vorlagenVerwalten('playbook'),

  // ── Event-Vorlagen (POST /api/crm/vorlagen?art=event) ─────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'eventvorlage_aendern', freigabe: 'sitzung', liestAus: LESER, bereich: 'marketing', titel: 'Event-Vorlage anpassen',
    beschreibung: 'Passt eine Event-Vorlage an: Name, Beschreibung, Uhrzeit (HH:MM), Plätze, Soll-Mischung der Gäste (Zielkunden und Kunden in Prozent — immer beide zusammen, höchstens 100) und den Ablauf. ablauf = ALLE Punkte neu als „HH:MM Punkt“, je Zeile bzw. mit „;“ getrennt. Nur angegebene Felder ändern sich; Checkliste und Budget pflegt die Person im Editor. Kennungen aus prozess_ansehen teil=einstellungen. Wirkt auf NEU angelegte Events.',
    route: '/api/crm/vorlagen', methode: 'POST', wirkung: 'intern', abfrage: 'art=event',
    felder: {
      id: { typ: 'text', max: 80, beschreibung: 'Kennung der Event-Vorlage' },
      label: { typ: 'text', max: 60, beschreibung: 'Name (optional)' },
      beschreibung: { typ: 'text', max: 400, beschreibung: 'Beschreibung (optional)' },
      uhrzeit: { typ: 'text', max: 5, beschreibung: 'Beginn HH:MM (optional)' },
      kapazitaet: { typ: 'zahl', beschreibung: 'Plätze, ganze Zahl 1–1000 (optional)' },
      zielkunden: { typ: 'zahl', beschreibung: 'Soll-Anteil Zielkunden in Prozent (nur zusammen mit kunden)' },
      kunden: { typ: 'zahl', beschreibung: 'Soll-Anteil Kunden in Prozent (nur zusammen mit zielkunden)' },
      ablauf: { typ: 'text', max: 6500, beschreibung: 'Alle Ablauf-Punkte „HH:MM Punkt“, mit „;“ oder je Zeile getrennt (optional, höchstens 30)' },
    },
    pflicht: ['id'],
    standDokument: { pfad: 'stand' },
    pruefen: f => {
      const k = vorlagenKennungOk(f);
      if (k) return k;
      if (f.uhrzeit !== undefined && !UHR.test(String(f.uhrzeit))) return 'Nicht vorbereitet: uhrzeit als HH:MM.';
      if ((f.zielkunden === undefined) !== (f.kunden === undefined)) return 'Nicht vorbereitet: die Soll-Mischung braucht zielkunden UND kunden (Prozent, zusammen höchstens 100).';
      if (f.zielkunden !== undefined && !([f.zielkunden, f.kunden].every(x => Number.isInteger(x) && Number(x) >= 0) && Number(f.zielkunden) + Number(f.kunden) <= 100)) return 'Nicht vorbereitet: zielkunden und kunden als ganze Prozent-Zahlen, zusammen höchstens 100.';
      if (f.kapazitaet !== undefined && !(Number.isInteger(f.kapazitaet) && Number(f.kapazitaet) >= 1)) return 'Nicht vorbereitet: kapazitaet ist eine ganze Zahl ab 1.';
      if (f.ablauf !== undefined) {
        const a = ablaufAusText(f.ablauf);
        if (!a) return 'Nicht vorbereitet: ablauf bitte je Punkt als „HH:MM Punkt“ (z. B. „18:30 Einlass; 19:00 Begrüßung“).';
        if (a.length > 30) return `Nicht vorbereitet: höchstens 30 Ablauf-Punkte (${a.length}).`;
      }
      return [f.label, f.beschreibung, f.uhrzeit, f.kapazitaet, f.zielkunden, f.ablauf].some(x => x !== undefined) ? null : 'Nicht vorbereitet: nichts zu ändern — mindestens ein Feld angeben.';
    },
    anfrage: (f, _kennung, stand) => ({
      art: 'event', stand, op: 'speichern', id: f.id,
      vorlage: { ...mitWert({ label: f.label, beschreibung: f.beschreibung, uhrzeit: f.uhrzeit, kapazitaet: f.kapazitaet }), ...(f.zielkunden !== undefined ? { mixZiel: { zielkunden: f.zielkunden, kunden: f.kunden } } : {}), ...(f.ablauf !== undefined ? { ablauf: ablaufAusText(f.ablauf) ?? [] } : {}) },
    }),
    vorschau: f => {
      const a = f.ablauf !== undefined ? ablaufAusText(f.ablauf) ?? [] : null;
      const teile = [f.label && `Name „${t(f.label, 60)}“`, f.beschreibung && 'Beschreibung', f.uhrzeit && `Beginn ${t(f.uhrzeit, 5)}`, f.kapazitaet !== undefined && `${String(f.kapazitaet)} Plätze`,
        f.zielkunden !== undefined && `Soll-Mischung ${String(f.zielkunden)} % Zielkunden / ${String(f.kunden)} % Kunden`, a && `${a.length} Ablauf-Punkte neu — ersetzen die bisherigen`].filter(Boolean);
      return `Event-Vorlage ${t(f.id, 60)}: ${teile.join(' · ')}`;
    },
    zeigen: () => WEG.vorlagenBearbeiten('event'),
  },
  ...vorlagenVerwalten('event'),

  // ── Vertragsvorlagen (POST /api/vertraege/vorlagen — nur volle Mitglieder per Sitzung; den Wortlaut der Paragraphen schreibt nie Manni) ────
  {
    id: 'vertragsvorlage_anlegen', freigabe: 'sitzung', liestAus: 'marketing_stand', bereich: 'marketing', titel: 'Vertragsvorlage aus einem Gerüst anlegen',
    beschreibung: 'Legt eine neue Vertragsvorlage aus einem Gerüst an — NUR Überschriften der Paragraphen, kein Wortlaut; sie startet „nicht anwaltlich geprüft“. Den Text trägt die Person im Editor ein (du formulierst keine Vertragsklauseln — keine Rechtsberatung).',
    route: '/api/vertraege/vorlagen', methode: 'POST', wirkung: 'intern',
    felder: { geruest: { typ: 'wahl', werte: VERTRAG_GERUESTE, beschreibung: 'Welches Gerüst' } },
    pflicht: ['geruest'],
    anfrage: f => ({ aktion: 'geruest', start: f.geruest }),
    vorschau: f => `Neue Vertragsvorlage aus dem Gerüst „${t(f.geruest, 40).replace(/^start-/, '')}“ (nur Überschriften, ungeprüft) · ${KEINE_RECHTSBERATUNG}`,
    zeigen: () => WEG.vertragVorlagen(),
  },
  {
    // `speichern` ohne `paragraphen`/`felder`: der Server behält sie aus der bestehenden Vorlage — hier ändern sich nur die Kopfdaten.
    id: 'vertragsvorlage_aendern', freigabe: 'sitzung', liestAus: 'marketing_stand', bereich: 'marketing', titel: 'Kopfdaten einer Vertragsvorlage ändern',
    beschreibung: 'Ändert die KOPFDATEN einer Vertragsvorlage: Titel, Art (feste Art oder Kennung einer eigenen Art), interne Notiz, Anrede (Sie/Du), Sprache (de/en). Paragraphen und eigene Felder bleiben unverändert — die bearbeitet die Person im Editor. Nur angegebene Felder ändern sich.',
    route: '/api/vertraege/vorlagen', methode: 'POST', wirkung: 'intern',
    felder: {
      id: VORLAGE_FELD,
      titel: { typ: 'text', max: 160, beschreibung: 'Titel (optional)' },
      art: { typ: 'text', max: 60, beschreibung: 'Art: Kennung aus marketing_stand mit nur=vertraege (optional)' },
      notiz: { typ: 'text', max: 1000, beschreibung: 'Interne Notiz zur Vorlage (optional)' },
      anrede: { typ: 'wahl', werte: ['Sie', 'Du'], beschreibung: 'Anrede (optional)' },
      sprache: { typ: 'wahl', werte: ['de', 'en'], beschreibung: 'Sprache (optional)' },
    },
    pflicht: ['id'],
    stand: VORLAGE_STAND,
    pruefen: f => vorlageOk(f) ?? ([f.titel, f.art, f.notiz, f.anrede, f.sprache].some(x => x !== undefined) ? null : 'Nicht vorbereitet: nichts zu ändern — mindestens ein Feld angeben.'),
    anfrage: (f, _kennung, stand) => ({ aktion: 'speichern', id: f.id, stand, felder: mitWert({ titel: f.titel, art: f.art, notiz: f.notiz, anrede: f.anrede, sprache: f.sprache }) }),
    vorschau: f => [f.titel && `Titel „${t(f.titel, 80)}“`, f.art && `Art ${t(f.art, 40)}`, f.notiz && 'Notiz', f.anrede && `Anrede ${t(f.anrede, 3)}`, f.sprache && `Sprache ${t(f.sprache, 2)}`].filter(Boolean).join(' · ') + ' — Paragraphen bleiben unverändert',
    zeigen: f => WEG.vertragVorlagen(String(f.id)),
  },
  {
    // Der Vermerk ist eine Aussage der PERSON („unsere Kanzlei hat geprüft am …“) — Manni prüft nichts und bewertet nichts (RDG).
    id: 'vertragsvorlage_geprueft', freigabe: 'sitzung', liestAus: 'marketing_stand', bereich: 'marketing', titel: 'Prüfvermerk an einer Vertragsvorlage',
    beschreibung: 'Vermerkt an einer Vertragsvorlage „anwaltlich geprüft am …“ (Datum und optional eine Notiz, z. B. wer geprüft hat) bzw. entfernt den Vermerk — NUR wenn die Person sagt, dass eine Anwältin oder ein Anwalt die Vorlage geprüft hat. Du prüfst und bewertest nichts selbst. Ändert sich danach ein Paragraph, zeigt die Ampel „seitdem geändert“.',
    route: '/api/vertraege/vorlagen', methode: 'POST', wirkung: 'intern',
    felder: {
      id: VORLAGE_FELD,
      am: { typ: 'datum', beschreibung: 'Tag der anwaltlichen Prüfung JJJJ-MM-TT' },
      notiz: { typ: 'text', max: 300, beschreibung: 'Notiz zum Vermerk (optional)' },
      entfernen: { typ: 'bool', beschreibung: 'true: den Vermerk entfernen' },
    },
    pflicht: ['id'],
    stand: VORLAGE_STAND,
    pruefen: f => vorlageOk(f) ?? (genauEins(f.am, f.entfernen) ? null : 'Nicht vorbereitet: entweder am (Tag der Prüfung) oder entfernen=true.'),
    anfrage: (f, _kennung, stand) => ({ aktion: 'pruefung', id: f.id, stand, ...(f.entfernen === true ? { loeschen: true } : { am: f.am, ...mitWert({ notiz: f.notiz }) }) }),
    vorschau: f => (f.entfernen === true ? 'Der Vermerk „anwaltlich geprüft“ wird entfernt — die Vorlage gilt wieder als ungeprüft' : `Vermerk nach Angabe der Person: anwaltlich geprüft am ${t(f.am, 10)}${f.notiz ? ` · ${t(f.notiz, 100)}` : ''} (Manni hat nichts geprüft)`),
    zeigen: f => WEG.vertragVorlagen(String(f.id)),
  },
  {
    id: 'vertragsvorlage_archivieren', freigabe: 'sitzung', liestAus: 'marketing_stand', bereich: 'marketing', titel: 'Vertragsvorlage archivieren bzw. zurückholen',
    beschreibung: 'Legt eine Vertragsvorlage ins Archiv (sie steht dann nicht mehr für neue Verträge zur Wahl; bestehende Verträge bleiben) oder holt sie mit zurueck=true wieder heraus. Gelöscht wird nichts.',
    route: '/api/vertraege/vorlagen', methode: 'POST', wirkung: 'intern',
    felder: { id: VORLAGE_FELD, zurueck: { typ: 'bool', beschreibung: 'true: aus dem Archiv zurückholen' } },
    pflicht: ['id'],
    stand: VORLAGE_STAND,
    pruefen: vorlageOk,
    anfrage: (f, _kennung, stand) => ({ aktion: 'archiv', id: f.id, stand, ...(f.zurueck === true ? { zurueck: true } : {}) }),
    vorschau: f => (f.zurueck === true ? 'Vertragsvorlage kommt aus dem Archiv zurück' : 'Vertragsvorlage geht ins Archiv (1 Vorlage, rückholbar; bestehende Verträge bleiben)'),
    zeigen: () => WEG.vertragVorlagen(),
  },
  {
    id: 'vertragsart_anlegen', freigabe: 'sitzung', liestAus: 'marketing_stand', bereich: 'marketing', titel: 'Eigene Vertragsart anlegen',
    beschreibung: 'Legt eine eigene Art für Vertragsvorlagen an (Name, mindestens zwei Zeichen) — danach wählbar an jeder Vorlage. Gibt es die Art schon, bleibt alles, wie es ist.',
    route: '/api/vertraege/vorlagen', methode: 'POST', wirkung: 'intern',
    felder: { label: { typ: 'text', max: 60, beschreibung: 'Name der Art' } },
    pflicht: ['label'],
    pruefen: f => (t(f.label, 60).trim().length >= 2 ? null : 'Nicht vorbereitet: der Name der Art braucht mindestens zwei Zeichen.'),
    anfrage: f => ({ aktion: 'art', label: f.label }),
    vorschau: f => `Neue Vertragsart „${t(f.label, 60)}“`,
    zeigen: () => WEG.vertragVorlagen(),
  },
];
