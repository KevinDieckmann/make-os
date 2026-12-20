// ─── Brevo — Homepage-Leads: die Einhänger an den Quellen (Server, 15.11.2026) ───────────────────────────────────────────────────────
// Je Kanal EINE Funktion, die aus dem Vorgang in MAKE OS die Fakten baut (`LeadFakten`, lib/brevo/lead-daten.ts) und sie vormerkt
// (lib/brevo/lead-daten-server.ts: Ausgang bzw. Probelauf). Die Quellen rufen nur diese Funktionen — nach dem Speichern in MAKE OS, ohne Netz,
// und keine wirft (ein Fehler hier darf nie einen Formular-Weg aufhalten). Ohne eingerichtetes Brevo geschieht nichts (kein Lesen, kein Bestand).
//
// Was die Fakten tragen dürfen, steht in lead-daten.ts. Wichtig für den Check: gelesen werden NUR das gespeicherte Ergebnis (Zahlen), die Kennungen
// der GEWÄHLTEN Optionen der Profilfragen und deren Bezeichnung aus dem Katalog — nie `freitext`, `optionText`, `anmerkung`, Beleg-Antworten oder
// einzelne Antworten je Frage (Wächter: tests/brevo-lead-daten.test.ts).
// Nie für eine unbestätigte Adresse (Kevin 31.10.: trifft die Adresse eine vorhandene Person, wird nur angehängt — nichts ausgelöst).

import { STANDARD_VORLAGE } from '@/lib/check/katalog';
import { brevoKonfiguriert } from './konfig';
import type { BausteinFakten, CheckFakten, LeadFakten, TerminFakten } from './lead-daten';
import type { CheckSitzung } from '@/lib/check/speicher';
import type { CheckVorlage } from '@/lib/check/typen';
import { profilAus } from '@/lib/check/auswertung';
import { gruppenWerte } from '@/lib/check/ergebnis';
import { dimensionName } from '@/lib/check/manni-texte';
import { localDay } from '@/lib/zeit';

async function vormerken(kontaktId: string, kennung: string, fakten: LeadFakten): Promise<void> {
  try {
    if (!brevoKonfiguriert()) return;
    const { brevoLeadVormerken } = await import('./lead-daten-server');
    await brevoLeadVormerken({ kontaktId, kennung, fakten });
  } catch { /* nie einen Formular-Weg aufhalten */ }
}

// ── Check ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const TAG_AUS = (iso: string | undefined, ersatz: Date): string => {
  const ms = iso ? Date.parse(iso) : NaN;
  return localDay(Number.isFinite(ms) ? new Date(ms) : ersatz);
};

/** Bezeichnung der gewählten Option einer Profilfrage (Feld `feld` im Abschnitt A) — aus dem Katalog, nie ein eigener Text der Person. */
function profilBezeichnung(v: CheckVorlage, s: CheckSitzung, feld: string): string | undefined {
  for (const a of v.katalog.abschnitte) {
    if (a.id !== 'A') continue;
    for (const f of a.fragen) {
      if (f.feld !== feld) continue;
      const o = f.optionen?.find(x => x.id === s.antworten[f.id]?.optionIds?.[0]);
      return o?.code && o.code !== 'keine_angabe' ? o.text : undefined;
    }
  }
  return undefined;
}

/**
 * Die Fakten eines abgeschlossenen Checks (rein, exportiert für den Wächtertest) — null, solange Ergebnis oder Lead fehlen bzw. die Adresse
 * unbestätigt ist. `marke`: die Einstellung des Checks (Instanz), nie fest im Code.
 */
export function checkFakten(v: CheckVorlage, s: CheckSitzung, o: { marke?: string; jetzt?: Date } = {}): CheckFakten | null {
  const e = s.ergebnis;
  if (!e || s.crm?.status !== 'ok' || !s.crm.kontaktId || s.crm.unbestaetigt) return null;
  const genau = e.genauigkeit === 'genau';
  // Kurz oder ausführlich nur, wo die Vorlage die Wahl anbietet — sonst ist die Kennung der Vorlage die Art (z. B. der zweite Check).
  // `kurz`/`ausfuehrlich` nur beim Haupt-Check; jeder weitere Check behält seine Kennung, auch wenn er seit 13.12. eine ausführliche Fassung hat (`genau` sagt, welche es war).
  const art = v.seite.umfang && v.id === STANDARD_VORLAGE ? ((s.umfang ? s.umfang === 'lang' : genau) ? 'ausfuehrlich' : 'kurz') : v.id;
  const saeulen = e.saeulen ?? {};
  const gruppen = gruppenWerte(v.regeln.gruppen, saeulen);
  const wertVon = (key: string): number | undefined => {
    const g = gruppen.find(x => x.key === key)?.wert;
    return typeof g === 'number' ? g : typeof saeulen[key] === 'number' ? saeulen[key] : undefined;
  };
  const sichtbarkeit = wertVon('sichtbarkeit'), vertrieb = wertVon('vertrieb');
  // Der Hebel: der schwächste Bereich — bei Säulen eine Säule (Name aus der Vorlage), sonst eine Dimension.
  const saeulenNamen = new Map((v.regeln.saeulen ?? []).map(x => [x.key, x] as const));
  const schwach = (werte: Record<string, number | undefined>): string | undefined =>
    Object.entries(werte).filter((x): x is [string, number] => typeof x[1] === 'number').sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))[0]?.[0];
  const mitSaeulen = Object.keys(saeulen).some(k => k !== 'innovation' && saeulenNamen.has(k));
  const hebelKey = mitSaeulen ? schwach(Object.fromEntries(Object.entries(saeulen).filter(([k]) => saeulenNamen.has(k)))) : schwach(e.dimensionen);
  const hebel = hebelKey ? (mitSaeulen ? saeulenNamen.get(hebelKey)?.name : dimensionName(hebelKey as Parameters<typeof dimensionName>[0])) : undefined;
  // Interesse: der schwächere der zwei Werte (gleich → beide); mit Säulen der Bereich des Angebots der schwächsten Säule; sonst die Innovation.
  let interesse: string[];
  if (typeof sichtbarkeit === 'number' && typeof vertrieb === 'number') interesse = sichtbarkeit === vertrieb ? ['sichtbarkeit', 'vertrieb'] : [sichtbarkeit < vertrieb ? 'sichtbarkeit' : 'vertrieb'];
  else if (mitSaeulen && hebelKey && saeulenNamen.get(hebelKey)?.angebot) interesse = [saeulenNamen.get(hebelKey)!.angebot as string];
  else interesse = ['innovation'];
  const profil = profilAus(v.katalog, s.antworten);
  return {
    kanal: 'check', vorlage: v.id, art, datum: TAG_AUS(e.am, o.jetzt ?? new Date()), genau,
    punkte: e.gesamt, stufe: e.stufe, stufeName: e.stufeName, klasse: e.lead?.klasse, score: e.lead?.punkte,
    ...(typeof sichtbarkeit === 'number' ? { sichtbarkeit } : {}), ...(typeof vertrieb === 'number' ? { vertrieb } : {}),
    ...(hebel ? { hebel } : {}), ...(Object.keys(e.dimensionen ?? {}).length ? { bereiche: e.dimensionen } : {}), interesse,
    branche: profilBezeichnung(v, s, 'branche'), mitarbeiter: profilBezeichnung(v, s, 'groesse'), umsatzKlasse: profilBezeichnung(v, s, 'umsatz'), ziel: profilBezeichnung(v, s, 'ziel'),
    ...(typeof profil.startup === 'boolean' ? { startup: profil.startup } : {}),
    ...(s.quelle ? { quelle: s.quelle } : {}), ...(o.marke ? { marke: o.marke } : {}),
  };
}

/** Check abgeschlossen: Ergebnis UND Lead da. Aufgerufen, wo sich eines von beiden ändert (Ergebnis, Kontakt-Schritt, Nachholen). */
export async function leadAusCheck(sitzungId: string): Promise<void> {
  try {
    if (!brevoKonfiguriert()) return;
    const [{ ladeCheckBestand, ladeCheckEinstellungen }, { vorlageVon }] = await Promise.all([import('@/lib/check/speicher'), import('@/lib/check/katalog')]);
    const s = (await ladeCheckBestand()).sitzungen.find(x => x.id === sitzungId);
    const v = s ? vorlageVon(s.vorlage) : null;
    if (!s || !v) return;
    const e = await ladeCheckEinstellungen();
    const fakten = checkFakten(v, s, { ...(e.marke ? { marke: e.marke } : {}) });
    if (fakten && s.crm?.kontaktId) await vormerken(s.crm.kontaktId, s.id, fakten);
  } catch { /* nie den Check aufhalten */ }
}

// ── Termin ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Termin angefragt, bestätigt, abgesagt. `start` = Beginn des Termins (Berliner Wandzeit bzw. ISO — nur der Tag zählt), `titel` = Titel der Buchungsseite.
 * `nurNachBestaetigt`: nur melden, wenn für diese Buchung schon „bestätigt“ vorgemerkt wurde (eine Absage ohne gemeldete Bestätigung sagt Brevo nichts —
 * und „bestätigt“ ging nur für eine neu angelegte Person bzw. eine bestätigte Adresse).
 */
export async function leadAusTermin(p: { kontaktId: string; buchungId: string; status: TerminFakten['status']; start: string; titel?: string; nurNachBestaetigt?: boolean }): Promise<void> {
  try {
    if (!/^\d{4}-\d{2}-\d{2}/.test(p.start) || !brevoKonfiguriert()) return;
    const basis = { kanal: 'termin' as const, datum: p.start.slice(0, 10), ...(p.titel ? { art: p.titel } : {}) };
    if (p.nurNachBestaetigt) {
      const { leadVorgemerkt } = await import('./lead-daten-server');
      if (!(await leadVorgemerkt({ ...basis, status: 'bestaetigt' }, p.buchungId))) return;
    }
    await vormerken(p.kontaktId, p.buchungId, { ...basis, status: p.status });
  } catch { /* nie die Buchung aufhalten */ }
}

// ── Vorlage, Baustein ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Vorlage angefordert. `kennung` = das Follow-up der Anfrage (je Anforderung eines). Titel und Thema aus dem Katalog. */
export async function leadAusVorlage(p: { kontaktId: string; kennung: string; id: string; titel: string; thema?: string }): Promise<void> {
  await vormerken(p.kontaktId, p.kennung, { kanal: 'vorlage', id: p.id, titel: p.titel, ...(p.thema ? { thema: p.thema } : {}) });
}

/** Baustein bestellt bzw. geliefert. Titel aus der Bestellung (Momentaufnahme des Katalogs), Bereich aus dem Katalog — nie Preis oder Anschrift. */
export async function leadAusBaustein(p: { kontaktId: string; bestellId: string; status: BausteinFakten['status']; bausteinId: string; titel: string }): Promise<void> {
  try {
    if (!brevoKonfiguriert()) return;
    const { bausteinVon } = await import('@/lib/bausteine/server');
    const bereich = (await bausteinVon(p.bausteinId).catch(() => null))?.bereich;
    await vormerken(p.kontaktId, p.bestellId, { kanal: 'baustein', status: p.status, id: p.bausteinId, titel: p.titel, ...(bereich ? { bereich } : {}) });
  } catch { /* nie die Bestellung aufhalten */ }
}

// ── Newsletter, Nachricht, Sperre ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Newsletter bestätigt (Double-Opt-in, Einwilligung in der Akte). `bestaetigt` = Zeitpunkt des Klicks. */
export async function leadAusNewsletter(p: { kontaktId: string; anmeldungId: string; bestaetigt?: string }): Promise<void> {
  await vormerken(p.kontaktId, p.anmeldungId, { kanal: 'newsletter', datum: TAG_AUS(p.bestaetigt, new Date()) });
}

/** Nachricht eingegangen. `anlass` = die Kennung aus dem Formular (nur bekannte Formen, lib/kontaktformular/regeln.ts) — nie der Text. */
export async function leadAusNachricht(p: { kontaktId: string; kennung: string; anlass?: string }): Promise<void> {
  await vormerken(p.kontaktId, p.kennung, { kanal: 'nachricht', ...(p.anlass ? { anlass: p.anlass } : {}) });
}

/** Werbesperre gesetzt (Feld + Ereignis; die Blockliste selbst setzt die Funktion `sperre`). */
export async function leadAusSperre(kontaktId: string, jetzt = new Date()): Promise<void> {
  await vormerken(kontaktId, kontaktId, { kanal: 'sperre', datum: localDay(jetzt) });
}
