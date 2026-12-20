// ─── Check auf der Website — die Strecke im Browser (13.12., statische Fassung) ────────────────────────────────────────────────
// Bildet die Aktionen von POST /api/check nach (start · stand · antwort · ueberspringen · kontakt · ohne-kontakt · wahl · ergebnis),
// rechnet aber im Browser: Reihenfolge nur aus lib/check/ablauf.ts, Zahlen nur aus lib/check/auswertung.ts — dieselben reinen
// Funktionen wie die Route. Kein Server, keine KI. Der Stand liegt nur im Browser (localStorage). Erst mit Kontaktdaten geht etwas
// hinaus: EIN Formular-Aufruf an den Versand-Dienst (Adresse aus den Einstellungen der Seite, kein Schlüssel) mit Kontakt, Punkten,
// Stufe, Datum und Fassung — nie die einzelnen Antworten. Scheitert der Aufruf, bleibt die Eingabe stehen (die Karte zeigt den Grund).

import { vorlageVon, STANDARD_VORLAGE } from '@/lib/check/katalog';
import { antwortPruefen, frageVon, kurzFertig, phaseVon, ueberspringbar } from '@/lib/check/ablauf';
import { leadPunkte } from '@/lib/check/auswertung';
import { ergebnisAnsicht, ergebnisVorschau, berichtGesperrt } from '@/lib/check/ergebnis';
import { vorschauSaetze } from '@/lib/check/manni-texte';
import { ablaufStand, stromFuerBrowser, schritteMitAngeboten } from '@/lib/check/strom';
import type { CheckSitzung, CheckEinstellungen } from '@/lib/check/speicher';

export interface LokalEinstellungen {
  /** Formular-Adressen des Versand-Dienstes (ohne Abfrage-Teil). Fehlt `check`, bleibt alles im Browser. */
  formulare: { check?: string; newsletter?: string };
  /** Listen-Kennung des Newsletters im Formular (Feld `lists_<feld>[]`). */
  newsletter?: { feld: string; liste: string; fassung: string };
  /** Fassung der Fragen je Check (geht als CHECK_FASSUNG mit). */
  checkFassung: string;
  hinweisFassung: string;
  gespraech: { satz: string; pfad?: string };
  angebote?: CheckEinstellungen['angebote'];
}

type Antwort = { status: number; d: Record<string, unknown> };
type Sitzung = CheckSitzung & { gesendet?: string };

const EMAIL_OK = /^[^\s@<>"',;:]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/i;
const QUELLE_OK = /^[a-z0-9_-]{1,40}$/;
const KONTAKT_NACH_MS = 20_000;
const NICHT_ANGENOMMEN = 'Das hat leider nicht geklappt. Bitte lade die Seite neu und versuche es noch einmal.';
const SITZUNG_WEG = 'Diese Sitzung gibt es nicht (mehr). Starte den Check einfach neu.';
const VERSAND_FEHLER = 'Deine Angaben sind gerade nicht angekommen. Bitte versuche es gleich noch einmal.';
const ort = (id: string) => `make-check-lokal:${id}`;
const text = (x: unknown, max: number): string | null => (typeof x === 'string' ? (x.trim().length <= max ? x.trim() : null) : '');
const nein = (fehler: string, status = 400): Antwort => ({ status, d: { ok: false, fehler } });
const zufall = (): string => {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
};

/**
 * Datensparsam (13.12., Härtung): E-Mail, Firma und Telefon bleiben nur im Arbeitsspeicher der offenen Seite. Im Speicher des Browsers
 * stehen die Antworten und vom Kontakt nur der Vorname (für die Anrede) — wer das Gerät später nutzt, findet dort keine Adresse.
 */
const kontakte = new Map<string, NonNullable<Sitzung['kontakt']>>();

function lesen(id: unknown, token: unknown): Sitzung | null {
  if (typeof id !== 'string' || typeof token !== 'string' || !/^[a-z0-9-]{8,60}$/.test(id)) return null;
  try {
    const s = JSON.parse(localStorage.getItem(ort(id)) ?? 'null') as Sitzung | null;
    if (!s || s.id !== id || s.tokenHash !== token) return null;
    const k = kontakte.get(id);
    return k ? { ...s, kontakt: k } : s;
  } catch { return null; }
}
function merken(s: Sitzung): Sitzung {
  const neu = { ...s, geaendert: new Date().toISOString() };
  if (neu.kontakt?.email) kontakte.set(neu.id, neu.kontakt);
  const sparsam: Sitzung = neu.kontakt ? { ...neu, kontakt: { vorname: neu.kontakt.vorname, email: '', firma: '', newsletterWunsch: neu.kontakt.newsletterWunsch, hinweisFassung: neu.kontakt.hinweisFassung, am: neu.kontakt.am } } : neu;
  try { localStorage.setItem(ort(s.id), JSON.stringify(sparsam)); } catch { /* ohne Speicher: läuft bis zum Neuladen weiter */ }
  return neu;
}

/** Herkunft der Kampagne aus der Adresse (`?utm_campaign=`) — sonst leer. */
export function utmKampagne(suche: string): string {
  const w = new URLSearchParams(suche).get('utm_campaign') ?? '';
  return /^[\w .:+-]{1,80}$/.test(w) ? w : '';
}

/** EIN Formular-Aufruf an den Versand-Dienst. Die Antwort ist JSON `{ success }` (wie das eigene Formular des Dienstes es liest). */
export async function formularSenden(adresse: string, felder: Record<string, string | string[]>): Promise<{ ok: true } | { ok: false; feld?: string }> {
  const fd = new FormData();
  // Leere Angaben gehen nicht mit: der Dienst würde damit ein schon bekanntes Feld des Kontakts leeren (echte Sendung am 13.12. geprüft).
  for (const [k, w] of Object.entries(felder)) for (const x of Array.isArray(w) ? w : [w]) if (x !== '') fd.append(k, x);
  fd.append('email_address_check', '');
  fd.append('locale', 'de');
  fd.append('html_type', 'simple');
  try {
    const r = await fetch(`${adresse}?isAjax=1`, { method: 'POST', body: fd, mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
    const j = await r.json().catch(() => null) as { success?: boolean; errors?: Record<string, string> } | null;
    if (r.ok && j?.success === true) return { ok: true };
    const feld = j?.errors ? Object.keys(j.errors)[0] : undefined;
    return { ok: false, ...(feld ? { feld } : {}) };
  } catch { return { ok: false }; }
}

export function lokalerCheck(e: LokalEinstellungen, suche: string) {
  /** Kontakt + Ergebnis an den Versand-Dienst — nur, wenn beides da ist und sich die Punktzahl seit dem letzten Mal geändert hat. */
  async function versenden(s: Sitzung): Promise<{ s: Sitzung; ok: boolean; feld?: string }> {
    const v = vorlageVon(s.vorlage);
    // Ohne Adresse im Arbeitsspeicher (Seite neu geladen) geht nichts hinterher — die erste Sendung ist schon angekommen.
    if (!v || !s.kontakt?.email || s.kontaktStand !== 'erfasst' || !e.formulare.check) return { s, ok: true };
    const { saeulen } = ergebnisAnsicht(v, s.antworten);
    const marke = `${saeulen.gesamt}|${saeulen.stufe}`;
    if (s.gesendet === marke) return { s, ok: true };
    const heute = new Date();
    // Das Formular des Dienstes nimmt das Datum nur als TT-MM-JJJJ an (echte Sendung am 13.12. geprüft: JJJJ-MM-TT wird abgelehnt).
    const datum = `${String(heute.getDate()).padStart(2, '0')}-${String(heute.getMonth() + 1).padStart(2, '0')}-${heute.getFullYear()}`;
    const r = await formularSenden(e.formulare.check, {
      EMAIL: s.kontakt.email, VORNAME: s.kontakt.vorname, NACHNAME: '', FIRMA: s.kontakt.firma, TELEFON: s.kontakt.telefon ?? '',
      CHECK_PUNKTE: String(saeulen.gesamt), CHECK_STUFE: `Stufe ${saeulen.stufe}: ${saeulen.stufe_name}`, CHECK_DATUM: datum,
      CHECK_FASSUNG: `${v.id}-${e.checkFassung}`, HINWEIS_FASSUNG: e.hinweisFassung, QUELLE: 'check', UTM_KAMPAGNE: utmKampagne(suche),
    });
    if (!r.ok) return { s, ok: false, ...(r.feld ? { feld: r.feld } : {}) };
    return { s: merken({ ...s, gesendet: marke }), ok: true };
  }

  return async function rufe(b: Record<string, unknown>): Promise<Antwort> {
    const aktion = typeof b.aktion === 'string' ? b.aktion : '';

    if (aktion === 'start') {
      if (typeof b.webseite === 'string' && b.webseite.trim()) return nein(NICHT_ANGENOMMEN);
      const v = vorlageVon(typeof b.vorlage === 'string' ? b.vorlage : STANDARD_VORLAGE);
      if (!v) return nein('Den Check gibt es hier gerade nicht.', 404);
      const quelle = typeof b.quelle === 'string' && QUELLE_OK.test(b.quelle) ? b.quelle : undefined;
      const umfang = v.seite.umfang && (b.umfang === 'kurz' || b.umfang === 'lang') ? b.umfang : undefined;
      const jetzt = new Date().toISOString();
      const token = zufall();
      const s = merken({ id: `ck-${zufall()}`, vorlage: v.id, tokenHash: token, gestartet: jetzt, geaendert: jetzt, ...(quelle ? { quelle } : {}), antworten: {}, uebersprungen: [], kontaktStand: 'offen', ...(umfang ? { umfang } : {}) });
      return { status: 201, d: { ok: true, sitzung: s.id, token, ...stromFuerBrowser(v, s) } };
    }

    const s0 = lesen(b.sitzung, b.token);
    const v = s0 ? vorlageVon(s0.vorlage) : null;
    if (!s0 || !v) return nein(SITZUNG_WEG, 404);
    const strom = (s: Sitzung, mehr: Record<string, unknown> = {}): Antwort => ({ status: 200, d: { ok: true, ...stromFuerBrowser(v, s), ...mehr } });

    if (aktion === 'stand') return strom(s0, { sitzung: s0.id });

    if (aktion === 'antwort' || aktion === 'ueberspringen') {
      const f = frageVon(v, typeof b.frage === 'string' ? b.frage : '');
      if (!f) return nein('Diese Frage gibt es nicht.');
      const phase = phaseVon(v, ablaufStand(s0), f.id);
      if (!phase) return nein('Diese Frage ist gerade nicht dran.');
      if (aktion === 'ueberspringen') {
        if (!ueberspringbar(f, phase)) return nein('Diese Frage gehört zum Kurzcheck. Bitte wähle eine Antwort.');
        const rest = { ...s0.antworten };
        delete rest[f.id];
        return strom(merken({ ...s0, antworten: rest, uebersprungen: s0.uebersprungen.includes(f.id) ? s0.uebersprungen : [...s0.uebersprungen, f.id] }));
      }
      const p = antwortPruefen(f, b);
      if (!p.ok) return nein(p.fehler, p.status);
      return strom(merken({ ...s0, antworten: { ...s0.antworten, [f.id]: { ...p.antwort, am: new Date().toISOString() } }, uebersprungen: s0.uebersprungen.filter(x => x !== f.id) }));
    }

    if (aktion === 'kontakt') {
      if (typeof b.webseite === 'string' && b.webseite.trim()) return nein(NICHT_ANGENOMMEN);
      if (Date.now() - Date.parse(s0.gestartet) < KONTAKT_NACH_MS) return nein(NICHT_ANGENOMMEN);
      const vorname = text(b.vorname, 60), firma = text(b.firma, 120), telefon = text(b.telefon, 40);
      const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
      if (vorname === null || firma === null || telefon === null) return nein('Eine Angabe ist zu lang.', 413);
      if (!vorname || !firma) return nein('Bitte Vorname und Firma angeben.');
      if (!EMAIL_OK.test(email)) return nein('Bitte eine gültige E-Mail-Adresse angeben.');
      if (telefon && !/^\+?[\d ()/-]{6,30}$/.test(telefon)) return nein('Die Telefonnummer sieht nicht richtig aus.');
      const a5 = frageVon(v, 'A5');
      const rolle = typeof b.rolle === 'string' && a5?.optionen?.some(o => o.id === b.rolle) ? b.rolle : null;
      if (!rolle) return nein('Bitte wähle deine Rolle.');
      if (!kurzFertig(v, ablaufStand(s0))) return nein('Erst die Fragen des Kurzchecks, dann die Kontaktdaten.');
      const nl = b.newsletter === true ? e.newsletter : undefined;
      if (b.newsletter === true && (!nl || !e.formulare.newsletter || b.newsletterFassung !== nl.fassung)) return nein('Der Text zum Newsletter hat sich geändert. Bitte lade die Seite neu.', 409);
      const jetzt = new Date().toISOString();
      const mit: Sitzung = {
        ...s0, kontaktStand: 'erfasst',
        kontakt: { vorname, email, firma, ...(telefon ? { telefon } : {}), newsletterWunsch: b.newsletter === true, hinweisFassung: e.hinweisFassung, am: jetzt },
        antworten: { ...s0.antworten, A5: { optionIds: [rolle], am: jetzt } },
      };
      // Erst hinaus, dann merken: kommt der Kontakt nicht an, bleibt die Karte mit den Eingaben stehen (nichts gilt als erfasst).
      const r = await versenden(mit);
      if (!r.ok) return nein(r.feld === 'EMAIL' ? 'Bitte prüfe deine E-Mail-Adresse.' : VERSAND_FEHLER, 502);
      const s = merken({ ...r.s, kontaktStand: 'erfasst' });
      // Newsletter-Wunsch: eigene Anmeldung mit Bestätigungsmail (der Dienst schickt sie). Ein Fehler hier hält den Check nicht auf.
      if (nl && e.formulare.newsletter) void formularSenden(e.formulare.newsletter, { EMAIL: email, [`lists_${nl.feld}[]`]: [nl.liste], OPT_IN: '1', HINWEIS_FASSUNG: nl.fassung });
      return strom(s);
    }

    if (aktion === 'ohne-kontakt') {
      if (!kurzFertig(v, ablaufStand(s0))) return nein('Erst die Fragen des Kurzchecks.');
      return strom(merken({ ...s0, kontaktStand: s0.kontaktStand === 'erfasst' ? 'erfasst' : 'uebersprungen' }));
    }

    if (aktion === 'wahl') {
      const wahl = b.wahl === 'mehr' ? 'mehr' : b.wahl === 'ergebnis' ? 'ergebnis' : null;
      if (!wahl) return nein('wahl: ergebnis oder mehr.');
      if (!(kurzFertig(v, ablaufStand(s0)) && (s0.kontaktStand !== 'offen' || s0.umfang === 'lang'))) return nein('Erst der Kurzcheck und die Kontakt-Frage.');
      return strom(merken({ ...s0, wahl }));
    }

    if (aktion === 'ergebnis') {
      if (!kurzFertig(v, ablaufStand(s0)) || s0.kontaktStand === 'offen') return nein('Erst der Kurzcheck und die Kontakt-Frage.');
      const { ergebnis, saeulen, profil, ansicht } = ergebnisAnsicht(v, s0.antworten);
      const lead = leadPunkte(v.leadScoring, profil, ergebnis, {});
      const jetzt = new Date().toISOString();
      let s = merken({
        ...s0, wahl: 'ergebnis', abgeschlossen: s0.abgeschlossen ?? jetzt,
        ergebnis: { am: jetzt, gesamt: saeulen.gesamt, stufe: saeulen.stufe, stufeName: saeulen.stufe_name, genauigkeit: ansicht.genauigkeit, dimensionen: ergebnis.dimensionen as Record<string, number>, saeulen: saeulen.werte, lead },
      });
      // Ausführlich ohne Kontakt: nur die Vorschau (wie auf dem Server) — den ganzen Bericht gibt es mit Kontaktdaten.
      if (berichtGesperrt(s, { umfangWahl: !!v.seite.umfang, genauigkeit: ansicht.genauigkeit })) return strom(s, { ansicht: ergebnisVorschau(ansicht, vorschauSaetze(ansicht, false)) });
      // Hat sich die Punktzahl nach weiteren Fragen geändert, geht der neue Stand hinterher (still — das Ergebnis steht schon da).
      s = (await versenden(s)).s;
      const kontaktDa = s.kontaktStand === 'erfasst' && !!s.kontakt;
      return strom(s, {
        ansicht: { ...ansicht, schritte: schritteMitAngeboten(ansicht.schritte, { angebote: e.angebote }) },
        gespraech: e.gespraech,
        ...(kontaktDa ? { bericht: { perMail: false } } : {}),
      });
    }

    return nein('Unbekannte Aktion.');
  };
}
