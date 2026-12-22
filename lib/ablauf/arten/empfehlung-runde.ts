// ─── Ablauf-Art „Empfehlungen anfragen“ (22.12., Vertrieb geschärft; Logik der Prozess-Vorlage V14) — Bereich Business ────────────────────────
// Im Moment sichtbarer Wirkung um ein Intro bitten: Mandate, deren Laufzeit in `ER.umEndeTage` Tagen endet bzw. vor so vielen Tagen endete, oder bei denen ein
// Ziel erreicht ist — nur, wenn die Gesundheit des Mandats passt (Health ≥ `ER.healthMin`, falls bewertet) und die Person dort nicht schon in den letzten
// `ER.abstandTage` Tagen gefragt wurde (Marke: Aktivität mit Bezug `empfehlung-<mandat>`). Gelesen NUR über `crmSicht`; je Mandat EIN Ansprechpartner
// (der erste nicht ausgenommene Kontakt). In `daten` nur Kennungen und Zahlen.
//   entwurf      Mail an den Kunden mit der Bitte um ein Intro als Karte (crm_vorschlag `nachricht_entwurf`, nur Text zum Kopieren). Kein Versand an die
//                empfohlene Person aus dem System (doppelte Zustimmung — der Kunde leitet selbst weiter).
//   erledigt     „Gefragt“ → Aktivität `notiz` mit Bezug `empfehlung-<mandat>` über POST /api/crm/aktivitaet (die Marke für den Abstand).
//   ueberspringen · abschliessen (schreibt nichts).

import { anzeigename } from '@/lib/make-one/crm';
import { ausgenommen } from '@/lib/crm/einschraenkung';
import { nichtsZuTun } from '../typen';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import type { Mandat } from '@/lib/crm/typen';
import type { Kontakt } from '@/lib/make-one/crm';

export const EMPFEHLUNG_RUNDE_ART = 'empfehlung-runde';
export const ER = { anzahl: 10, umEndeTage: 45, healthMin: 75, abstandTage: 120, entwurfZeichen: 3000, betreffZeichen: 160, abschluss: 'abschluss' } as const;
export const EMPFEHLUNG_RUNDE_AKTIONEN = ['entwurf', 'erledigt', 'ueberspringen', 'abschliessen'] as const;

export interface ErEintrag { mandatId: string; kontaktId: string; anlass: 'ende' | 'ziel'; endeIn?: number; ergebnis?: 'gefragt'; entwurf?: number; entfallen?: boolean }
export interface ErDaten { datum: string; eintraege: ErEintrag[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const zahl = (v?: string) => { const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.').replace(/[^0-9.-]/g, '')); return v && Number.isFinite(n) ? n : null; };
const tagMinus = (tag: string, n: number) => new Date(Date.parse(`${tag}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
export const empfehlungBezug = (mandatId: string) => `empfehlung-${mandatId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 64);

export function erDaten(a: Pick<Ablauf, 'daten'>): ErDaten {
  const d = a.daten as Partial<ErDaten>;
  return { datum: typeof d.datum === 'string' ? d.datum : '', eintraege: Array.isArray(d.eintraege) ? (d.eintraege as ErEintrag[]).filter(x => x && typeof x.mandatId === 'string' && typeof x.kontaktId === 'string') : [] };
}

/** Ist ein Ziel des Mandats erreicht? Nur, wenn Ziel UND Ist als Zahl dastehen (rein). */
export const zielErreicht = (m: Pick<Mandat, 'ziele'>) => (m.ziele ?? []).some(z => { const ziel = zahl(z.ziel), ist = zahl(z.ist); return ziel !== null && ist !== null && ziel > 0 && ist >= ziel; });

/**
 * Welche Mandate in die Runde gehören (rein, V14): aktiv oder beendet, nicht gelöscht, zuständig die Person (oder ohne Angabe), Ende in ±`ER.umEndeTage`
 * Tagen oder ein Ziel erreicht, Health ≥ Mindestwert, falls bewertet, Ansprechpartner nicht ausgenommen, nicht in `ER.abstandTage` schon gefragt.
 */
export function erRunde(
  mandate: readonly Mandat[], kontakt: (id: string) => Kontakt | undefined, lage: (m: Mandat) => { endeIn: number | null; health: number | null; ampel: string | null },
  person: string, heute: string, n: number,
): ErEintrag[] {
  const seit = tagMinus(heute, ER.abstandTage);
  const raus: (ErEintrag & { rang: number })[] = [];
  for (const m of mandate) {
    if (m.geloeschtAm || (m.status !== 'aktiv' && m.status !== 'beendet')) continue;
    if (m.zustaendig && m.zustaendig !== person && m.zustaendig !== 'beide') continue;
    const l = lage(m);
    // Nur die Health zählt: die Ampel steht ≤ 60 Tage vor dem Ende immer auf rot („Verlängerung offen“) — gerade dann ist die Frage richtig.
    if (l.health !== null && l.health < ER.healthMin) continue;
    const umsEnde = l.endeIn !== null && Math.abs(l.endeIn) <= ER.umEndeTage;
    const ziel = zielErreicht(m);
    if (!umsEnde && !ziel) continue;
    const kt = m.kontaktIds.map(kontakt).find((k): k is Kontakt => !!k && !ausgenommen(k));
    if (!kt) continue;
    const bezug = empfehlungBezug(m.id);
    if ((kt.aktivitaeten ?? []).some(x => x.bezug === bezug && String(x.am ?? '').slice(0, 10) >= seit)) continue;
    raus.push({ mandatId: m.id, kontaktId: kt.id, anlass: ziel ? 'ziel' : 'ende', ...(l.endeIn !== null ? { endeIn: l.endeIn } : {}), rang: ziel ? 0 : Math.abs(l.endeIn ?? 999) });
  }
  return raus.sort((a, b) => a.rang - b.rang || a.mandatId.localeCompare(b.mandatId)).slice(0, n).map(({ rang: _r, ...x }) => x);
}

async function sicht(person: string) {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  return crmSicht(person);
}
const KEIN_CRM = 'Empfehlungen anfragen gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.';

async function rundeFuer(s: NonNullable<Awaited<ReturnType<typeof sicht>>>, person: string, n: number) {
  const { mandatLage } = await import('@/lib/crm/kunden');
  return erRunde(s.crm.mandate, id => (s.eingeschraenkt.has(id) ? undefined : s.kontakt(id)), m => mandatLage(m, s.heute), person, s.heute, n);
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const s = await sicht(start.person);
  if (!s) return nein(403, KEIN_CRM);
  const eintraege = await rundeFuer(s, start.person, ER.anzahl);
  if (!eintraege.length) return nichtsZuTun('Gerade steht kein Mandat für eine Empfehlungsfrage an (Ende nah oder Ziel erreicht, Gesundheit gut, nicht kürzlich gefragt) — nichts gestartet.');
  return {
    ok: true,
    schritte: [
      ...eintraege.map((e, i) => ({ id: `m${i + 1}`, titel: `Mandat ${i + 1}`, zusatz: e.anlass === 'ziel' ? 'Ziel erreicht' : `Ende ${e.endeIn! >= 0 ? `in ${e.endeIn}` : `vor ${-e.endeIn!}`} Tagen`, ziel: { seite: 'kontakt' as const, kennung: e.kontaktId } })),
      { id: ER.abschluss, titel: 'Abschluss', zusatz: 'Empfehlungsrunde abschließen' },
    ],
    daten: { datum: start.heute, eintraege } as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const s = await sicht(k.person);
  if (!s) return a.schritte;
  const d = erDaten(a);
  return a.schritte.map((x, i) => {
    const e = d.eintraege[i];
    if (!e || x.id === ER.abschluss) return x;
    if (s.eingeschraenkt.has(e.kontaktId)) return { ...x, titel: 'Eingeschränkter Kontakt' };
    const m = s.crm.mandate.find(y => y.id === e.mandatId);
    const kt = s.kontakt(e.kontaktId);
    return { ...x, titel: (m?.kunde ?? x.titel).slice(0, 120), zusatz: [kt ? anzeigename(kt) : undefined, x.zusatz].filter(Boolean).join(' · ').slice(0, 200) };
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = erDaten(a);
  const i = a.stelle;
  const x = d.eintraege[i];
  const rest = Math.max(0, d.eintraege.length - i - 1);
  const mit = (patch: Partial<ErEintrag>) => ({ ...d, eintraege: d.eintraege.map((y, j) => (j === i ? { ...y, ...patch } : y)) }) as unknown as Record<string, unknown>;

  if (e.aktion === 'abschliessen') {
    const gefragt = d.eintraege.filter(y => y.ergebnis === 'gefragt').length;
    const entwuerfe = d.eintraege.reduce((s, y) => s + (y.entwurf ?? 0), 0);
    const offen = d.eintraege.filter(y => !y.ergebnis && !y.entfallen).length;
    return { ok: true, fertig: true, abschlussSchritt: ER.abschluss, daten: { ...a.daten, bilanz: { mandate: d.eintraege.length, gefragt, entwuerfe, offen } } as Record<string, unknown>,
      meldung: `Empfehlungsrunde abgeschlossen. Bilanz: ${d.eintraege.length} Mandate — ${gefragt} gefragt, ${entwuerfe} Entwürfe als Karte, ${offen} offen geblieben.` };
  }
  if (!x) return nein(409, 'Alle Mandate sind durch — jetzt nur noch „abschliessen“.');
  if (e.kontakt !== undefined && e.kontakt !== null && e.kontakt !== x.kontaktId) return nein(409, `Der aktuelle Schritt gehört zu Kontakt ${x.kontaktId} (Schritt ${i + 1}) — nichts geändert.`);
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Mandat ${i + 1} übersprungen — noch ${rest} offen.` };

  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  const kt = s.eingeschraenkt.has(x.kontaktId) ? undefined : s.kontakt(x.kontaktId);
  if (!kt || ausgenommen(kt)) return { ok: true, schritt: 'uebersprungen', zusatz: 'Kontakt nicht mehr ansprechbar', daten: mit({ entfallen: true }), meldung: `Mandat ${i + 1} übersprungen: der Kontakt ist nicht mehr ansprechbar — nichts geändert. Noch ${rest} offen.` };

  if (e.aktion === 'entwurf') {
    const t = typeof e.text === 'string' ? e.text.trim() : '';
    if (!t) return nein(400, 'entwurf braucht „text“ (die Bitte um ein Intro in den Worten, die die Person freigeben soll).');
    if (t.length > ER.entwurfZeichen) return nein(413, `Der Entwurf ist zu lang (höchstens ${ER.entwurfZeichen} Zeichen) — nichts vorbereitet.`);
    const betreff = text(e.betreff);
    if (betreff.length > ER.betreffZeichen) return nein(413, `Der Betreff ist zu lang (höchstens ${ER.betreffZeichen} Zeichen) — nichts vorbereitet.`);
    const { crmVorschlag } = await import('@/lib/manni/crm-vorschlag');
    const { istWerkzeugErgebnis } = await import('@/lib/werkzeuge/vertrag');
    const r = await crmVorschlag({ art: 'nachricht_entwurf', kontakt: x.kontaktId, kanal: e.kanal === 'linkedin' ? 'linkedin' : 'mail', text: t, ...(betreff ? { betreff } : {}) }, '', k.person, { sicht: 'business', zoe: { fremdGelesen: !!k.fremdGelesen } });
    const id = istWerkzeugErgebnis(r) ? r.vorschlagId : undefined;
    if (!id) return nein(409, `Kein Entwurf vorbereitet (Werbesperre, Kanal-Ampel rot oder Angabe fehlt — ${istWerkzeugErgebnis(r) ? r.klasse ?? 'eingabe' : 'eingabe'}).`);
    return { ok: true, zusatz: 'Entwurf liegt als Karte', daten: mit({ entwurf: (x.entwurf ?? 0) + 1 }), vorschlagId: id,
      meldung: `VORGESCHLAGEN, NICHT VERSENDET — die Bitte um ein Intro zu Mandat ${x.mandatId} liegt als Karte ${id} im Freigabe-Stapel (nur Text zum Kopieren). Nach dem Senden: „erledigt“.` };
  }

  if (e.aktion !== 'erledigt') return nein(400, 'Aktion unbekannt.');
  const bezug = empfehlungBezug(x.mandatId);
  if ((kt.aktivitaeten ?? []).some(y => y.bezug === bezug && y.am.slice(0, 10) === k.heute)) return { ok: true, schritt: 'fertig', zusatz: 'gefragt', daten: mit({ ergebnis: 'gefragt' }), meldung: `War heute schon als gefragt vermerkt — nichts doppelt. Noch ${rest} offen.` };
  if (brauchtKarte(k)) return zugAlsKarte(k, {
    ablaufId: a.id, titel: 'Empfehlungen · gefragt', nachher: `Mandat ${x.mandatId}: „um eine Empfehlung gebeten“ am Kontakt vermerkt.`, eingabe: { aktion: 'erledigt' },
    zusatz: 'Vermerk wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT VERMERKT — „gefragt“ zu Mandat ${x.mandatId} liegt als Karte ${v} im Freigabe-Stapel.`,
  });
  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
  const r = await innen('/api/crm/aktivitaet', 'POST', { id: x.kontaktId, art: 'notiz', text: 'Um eine Empfehlung gebeten', bezug }, k.person);
  if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht vermerkt: ${innenFehler(r)}`);
  return { ok: true, schritt: 'fertig', zusatz: 'gefragt', wirkt: true, daten: mit({ ergebnis: 'gefragt' }), meldung: `Vermerkt — Empfehlung bei Mandat ${x.mandatId} erfragt. Noch ${rest} offen.` };
}

async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = erDaten(a);
  const x = d.eintraege[a.stelle];
  const stand = `Zähler: ${d.eintraege.filter(y => y.ergebnis === 'gefragt').length} gefragt · ${d.eintraege.length} in der Runde`;
  if (!x) return { ok: true, text: `Alle Mandate sind durch — es fehlt nur noch „abschliessen“. ${stand}` };
  return { ok: true, text: [
    `Aktuell Mandat ${a.stelle + 1} von ${d.eintraege.length} · ${x.mandatId} · Kontakt ${x.kontaktId} · Anlass ${x.anlass === 'ziel' ? 'Ziel erreicht' : `Mandatsende ${x.endeIn! >= 0 ? `in ${x.endeIn}` : `vor ${-x.endeIn!}`} Tagen`}`,
    stand,
    'Kunde und Namen sieht die Person auf der Bühne. Aktionen: entwurf (text, kanal, betreff — Bitte um ein Intro, nur Karte; nie an die empfohlene Person selbst) · erledigt (gefragt) · ueberspringen.',
  ].join('\n') };
}

export const EMPFEHLUNG_RUNDE: AblaufArt = {
  art: EMPFEHLUNG_RUNDE_ART, bereich: 'business', titel: 'Empfehlungen anfragen',
  beschreibung: 'Mandate kurz vor oder nach dem Ende bzw. mit erreichtem Ziel nacheinander: eine Bitte um ein Intro als Mail-Entwurf vorbereiten und „gefragt“ vermerken.',
  aktionen: EMPFEHLUNG_RUNDE_AKTIONEN, kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
