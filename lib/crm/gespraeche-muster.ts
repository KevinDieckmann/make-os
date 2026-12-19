// ─── Markttraktion — Muster aus den letzten Gesprächen (19.12., rein, client-sicher) ────────────────────────────────────────────────
// Wunsch des Inhabers: „Schau auf Basis der letzten 50 Gespräche, dass wir aus den Infos eine Kampagne erstellen.“
// Was hier ein „Gespräch“ ist — EINE Regel (`istGespraech`), aus dem, was die Kartei schon trägt (Aktivitäten am Kontakt):
//   · Art „gespraech“, „termin“ (Meeting) und „antwort“ (die Person hat geantwortet)
//   · Art „anruf“ nur mit einem Ergebnis, bei dem wirklich gesprochen wurde (Gespräch, Termin, Rückruf, kein Bedarf)
//   · jede andere Aktivität mit ausgefüllter Notizvorlage (Bedarf, Erkenntnisse, Signale) — das sind die Notizen aus der Power Hour
// Nicht dabei: System-/Stufen-/Übergabe-Einträge, ausgehende Mails ohne Notiz, Mail-Verläufe der Inbox und Wortlaut-Protokolle von Meetings
// (die liegen je Person im Postfach bzw. beim Termin — sie hier zu mischen, hieße Text Dritter aus fremden Postfächern zu lesen).
// Gezählt wird ohne Modell: Einwände über `einwaendeErkennen` (lib/crm/einwaende.ts), genannte Produkte über die Produktliste, Branchen und
// Phasen aus der Kartei. Die Texte selbst (Notizen) sind Text Dritter — sie verlassen diese Datei nur als gekürzte, pseudonymisierte Auszüge
// für die EINE Synthese (lib/crm/gespraeche-muster-server.ts). Keine Namen, Firmen, Beträge im Code.

import type { Aktivitaet, Kontakt } from '@/lib/make-one/crm';
import type { Firma, Leistung } from './typen';
import { einwaendeErkennen, EINWAND_NAME, type EinwandArt } from './einwaende';
import { suchNorm } from '@/lib/text/such-norm';

export const GESPRAECHE_VORGABE = 50;
export const GESPRAECHE_MAX = 200;
/** Auszug je Feld und Gesamtgrenze der Auszüge für die Synthese — darüber wird gezählt („n weitere nicht im Auszug“), nie still verschluckt. */
export const AUSZUG = { feld: 320, gesamt: 24_000 } as const;

const GESPROCHEN: ReadonlySet<string> = new Set(['gespraech', 'termin', 'rueckruf', 'kein_bedarf']);
const NIE: ReadonlySet<string> = new Set(['system', 'stufe', 'uebergabe']);
const mitNotiz = (a: Pick<Aktivitaet, 'notiz'>): boolean => !!(a.notiz?.bedarf?.trim() || a.notiz?.erkenntnisse?.trim() || a.notiz?.signale?.trim());

/** Ist diese Aktivität ein Gespräch im Sinne der Auswertung? Rein. */
export function istGespraech(a: Pick<Aktivitaet, 'art' | 'ergebnis' | 'notiz'>): boolean {
  if (NIE.has(a.art)) return false;
  if (a.art === 'gespraech' || a.art === 'termin' || a.art === 'antwort') return true;
  if (a.art === 'anruf') return !!a.ergebnis && GESPROCHEN.has(a.ergebnis) || mitNotiz(a);
  return mitNotiz(a);
}

export interface GespraechKurz {
  kontaktId: string;
  firmaId?: string;
  /** Tag des Ereignisses (`wann`, sonst `am`) — JJJJ-MM-TT. */
  tag: string;
  art: string;
  ergebnis?: string;
  bedarf?: string; signale?: string; erkenntnisse?: string; text?: string;
}

const tagAus = (a: Pick<Aktivitaet, 'am' | 'wann'>): string => String(a.wann ?? a.am ?? '').slice(0, 10);

/**
 * Die letzten `n` Gespräche über alle Kontakte der SICHT (der Aufrufer gibt nur Kontakte herein, die die Person sehen darf — ohne Art. 18,
 * fremde private Notizen schon entfernt: lib/manni/crm-sicht.ts). Jüngste zuerst; nichts aus der Zukunft. Rein.
 */
export function gespraecheSammeln(kontakte: readonly Kontakt[], heute: string, n = GESPRAECHE_VORGABE): GespraechKurz[] {
  const alle: GespraechKurz[] = [];
  for (const k of kontakte) {
    if (k.eingeschraenkt) continue; // doppelte Sicherung — die Sicht trägt sie ohnehin nicht
    for (const a of k.aktivitaeten ?? []) {
      if (!istGespraech(a)) continue;
      const tag = tagAus(a);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tag) || tag > heute) continue;
      const firmaId = (a as { firmaId?: string }).firmaId ?? k.firmaId;
      alle.push({
        kontaktId: k.id, ...(firmaId ? { firmaId } : {}), tag, art: a.art, ...(a.ergebnis ? { ergebnis: a.ergebnis } : {}),
        ...(a.notiz?.bedarf?.trim() ? { bedarf: a.notiz.bedarf.trim() } : {}), ...(a.notiz?.signale?.trim() ? { signale: a.notiz.signale.trim() } : {}),
        ...(a.notiz?.erkenntnisse?.trim() ? { erkenntnisse: a.notiz.erkenntnisse.trim() } : {}), ...(a.text?.trim() ? { text: a.text.trim() } : {}),
      });
    }
  }
  alle.sort((x, y) => y.tag.localeCompare(x.tag) || x.kontaktId.localeCompare(y.kontaktId));
  return alle.slice(0, Math.min(GESPRAECHE_MAX, Math.max(1, n)));
}

const ganzerText = (g: GespraechKurz): string => [g.bedarf, g.signale, g.erkenntnisse, g.text].filter(Boolean).join('\n');

export interface Zaehler { name: string; anzahl: number; id?: string }
export interface GespraechsMuster {
  anzahl: number; kontakte: number; firmen: number;
  zeitraum: { von: string; bis: string } | null;
  einwaende: (Zaehler & { art: EinwandArt })[];
  /** Produkte der Produktliste, deren Name in einem Gespräch fiel. */
  produkte: Zaehler[];
  branchen: Zaehler[];
  phasen: Zaehler[];
  kaufsignale: { termin: number; rueckruf: number; signalNotiert: number; bedarfNotiert: number; keinBedarf: number; abmeldung: number };
}

const zaehle = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
const sortiert = (m: Map<string, number>, name: (k: string) => string = k => k): Zaehler[] =>
  [...m.entries()].map(([id, anzahl]) => ({ id, name: name(id), anzahl })).sort((a, b) => b.anzahl - a.anzahl || a.name.localeCompare(b.name));

/** Die Muster ZÄHLEN — ohne Modell, nur Zahlen und Namen aus eigenen Listen (Einwand-Arten, Produktliste, Branchen, Phasen). Rein. */
export function musterZaehlen(g: readonly GespraechKurz[], ctx: { kontakte: readonly Pick<Kontakt, 'id' | 'phase' | 'firmaId'>[]; firmen: readonly Pick<Firma, 'id' | 'branche' | 'branchen'>[]; leistungen: readonly Pick<Leistung, 'id' | 'name' | 'geloeschtAm'>[] }): GespraechsMuster {
  const kontakt = new Map(ctx.kontakte.map(k => [k.id, k]));
  const firma = new Map(ctx.firmen.map(f => [f.id, f]));
  const produkte = ctx.leistungen.filter(l => !l.geloeschtAm && suchNorm(l.name).length >= 4).map(l => ({ id: l.id, name: l.name, norm: suchNorm(l.name) }));
  const einw = new Map<string, number>(), prod = new Map<string, number>(), bran = new Map<string, number>(), phas = new Map<string, number>();
  const ks = { termin: 0, rueckruf: 0, signalNotiert: 0, bedarfNotiert: 0, keinBedarf: 0, abmeldung: 0 };
  const personen = new Set<string>(), firmen = new Set<string>();
  for (const x of g) {
    personen.add(x.kontaktId);
    if (x.firmaId) firmen.add(x.firmaId);
    const t = ganzerText(x);
    if (t) {
      const e = einwaendeErkennen(t);
      if (e.abmeldung) ks.abmeldung++;
      for (const y of e.einwaende) zaehle(einw, y.art);
      const n = suchNorm(t);
      for (const p of produkte) if (n.includes(p.norm)) zaehle(prod, p.id);
    }
    if (x.ergebnis === 'termin') ks.termin++;
    if (x.ergebnis === 'rueckruf') ks.rueckruf++;
    if (x.ergebnis === 'kein_bedarf') ks.keinBedarf++;
    if (x.signale) ks.signalNotiert++;
    if (x.bedarf) ks.bedarfNotiert++;
  }
  // Branche und Phase je PERSON einmal (nicht je Gespräch) — sonst zählte ein gesprächiger Kontakt mehrfach.
  for (const id of personen) {
    const k = kontakt.get(id);
    zaehle(phas, k?.phase ?? 'lead');
    const f = k?.firmaId ? firma.get(k.firmaId) : undefined;
    const b = (f?.branchen?.length ? f.branchen : f?.branche ? [f.branche] : []).map(s => s.trim()).filter(Boolean);
    for (const name of new Set(b)) zaehle(bran, name);
  }
  const tage = g.map(x => x.tag).sort();
  return {
    anzahl: g.length, kontakte: personen.size, firmen: firmen.size, zeitraum: tage.length ? { von: tage[0], bis: tage[tage.length - 1] } : null,
    einwaende: sortiert(einw, k => EINWAND_NAME[k as EinwandArt] ?? k).map(z => ({ ...z, art: z.id as EinwandArt })),
    produkte: sortiert(prod, id => produkte.find(p => p.id === id)?.name ?? id), branchen: sortiert(bran), phasen: sortiert(phas), kaufsignale: ks,
  };
}

/** Die Muster als Zeilen — nur Zahlen und eigene Listen-Namen (kein Text Dritter). Rein. */
export function musterZeilen(m: GespraechsMuster): string[] {
  const liste = (z: readonly Zaehler[], n = 8) => (z.length ? z.slice(0, n).map(x => `${x.name}${x.id && x.id !== x.name && /^[a-z0-9][a-z0-9:_-]*$/i.test(x.id) && !EINWAND_NAME[x.id as EinwandArt] ? ` [${x.id}]` : ''} (${x.anzahl})`).join(' · ') + (z.length > n ? ` · … und ${z.length - n} weitere` : '') : '—');
  const k = m.kaufsignale;
  return [
    `Gespräche: ${m.anzahl} mit ${m.kontakte} Personen aus ${m.firmen} Firmen${m.zeitraum ? ` (${m.zeitraum.von} bis ${m.zeitraum.bis})` : ''}`,
    `Einwände (per Regel erkannt): ${liste(m.einwaende)}`,
    `Genannte Produkte (Produktliste): ${liste(m.produkte)}`,
    `Branchen der Gesprächspartner: ${liste(m.branchen)}`,
    `Phasen der Gesprächspartner: ${liste(m.phasen)}`,
    `Kaufsignale: ${k.termin} Termine vereinbart · ${k.rueckruf} Rückrufe · ${k.signalNotiert} mit notiertem Signal · ${k.bedarfNotiert} mit notiertem Bedarf · ${k.keinBedarf} „kein Bedarf“ · ${k.abmeldung} Abmeldungen`,
  ];
}

// ── Pseudonymisierung und Auszüge für die Synthese ──────────────────────────────────────────────────────────────────────────────────

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const TELEFON = /(?<![\p{L}\p{N}])(?:\+|00)?\d[\d\s/().-]{6,}\d(?![\p{L}\p{N}])/gu;

/**
 * Namen aus einem Text nehmen: Personen → `[K<n>]`, Firmen → `[F<n>]`, Mail-Adressen und Telefonnummern → Platzhalter. Längste Namen zuerst,
 * nur an Wortgrenzen; Nachnamen allein ab 4 Zeichen. Rein — die Zuordnung verlässt die Funktion nicht (es gibt kein „zurück“).
 */
export function namenEntferner(kontakte: readonly Pick<Kontakt, 'id' | 'vorname' | 'nachname'>[], firmen: readonly Pick<Firma, 'id' | 'name'>[]): (text: string) => string {
  const paare: { muster: string; ersatz: string }[] = [];
  kontakte.forEach((k, i) => {
    const v = (k.vorname ?? '').trim(), n = (k.nachname ?? '').trim();
    if (v && n) { paare.push({ muster: `${v} ${n}`, ersatz: `[K${i + 1}]` }); paare.push({ muster: `${n}, ${v}`, ersatz: `[K${i + 1}]` }); }
    if (n.length >= 4) paare.push({ muster: n, ersatz: `[K${i + 1}]` });
  });
  firmen.forEach((f, i) => { const n = (f.name ?? '').trim(); if (n.length >= 3) paare.push({ muster: n, ersatz: `[F${i + 1}]` }); });
  paare.sort((a, b) => b.muster.length - a.muster.length);
  // In Blöcken, damit der Ausdruck auch bei großer Kartei klein bleibt.
  const bloecke: { re: RegExp; nach: Map<string, string> }[] = [];
  for (let i = 0; i < paare.length; i += 400) {
    const teil = paare.slice(i, i + 400);
    bloecke.push({ re: new RegExp(`(?<![\\p{L}\\p{N}])(?:${teil.map(p => escape(p.muster)).join('|')})(?![\\p{L}\\p{N}])`, 'giu'), nach: new Map(teil.map(p => [p.muster.toLowerCase(), p.ersatz])) });
  }
  return (text: string) => {
    let t = text.normalize('NFC').replace(MAIL, '[Adresse]').replace(TELEFON, '[Nummer]');
    for (const b of bloecke) t = t.replace(b.re, m => b.nach.get(m.toLowerCase()) ?? '[K]');
    return t;
  };
}

const kuerzen = (s: string | undefined, n: number): string => { const t = (s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

/**
 * Die Auszüge für die EINE Synthese: je Gespräch eine Zeile aus den vorhandenen Feldern (Bedarf, Signale, Erkenntnisse — der freie Text nur, wenn
 * keins davon gefüllt ist), pseudonymisiert, je Feld höchstens `AUSZUG.feld` Zeichen. Über `AUSZUG.gesamt` wird abgebrochen und gezählt. Rein.
 */
export function auszuege(g: readonly GespraechKurz[], ohneNamen: (t: string) => string): { zeilen: string[]; ohneText: number; nichtImAuszug: number } {
  const zeilen: string[] = [];
  let ohneText = 0, laenge = 0, nichtImAuszug = 0;
  const personen = new Map<string, number>();
  for (const x of g) {
    const teile = [x.bedarf && `Bedarf: ${kuerzen(x.bedarf, AUSZUG.feld)}`, x.signale && `Signale: ${kuerzen(x.signale, AUSZUG.feld)}`, x.erkenntnisse && `Erkenntnisse: ${kuerzen(x.erkenntnisse, AUSZUG.feld)}`].filter(Boolean) as string[];
    if (!teile.length && x.text) teile.push(`Notiz: ${kuerzen(x.text, AUSZUG.feld)}`);
    if (!teile.length) { ohneText++; continue; }
    if (!personen.has(x.kontaktId)) personen.set(x.kontaktId, personen.size + 1);
    const zeile = `#${zeilen.length + 1} · Person ${personen.get(x.kontaktId)} · ${x.art}${x.ergebnis ? `/${x.ergebnis}` : ''} · ${ohneNamen(teile.join(' | '))}`;
    if (laenge + zeile.length > AUSZUG.gesamt) { nichtImAuszug++; continue; }
    zeilen.push(zeile); laenge += zeile.length + 1;
  }
  return { zeilen, ohneText, nichtImAuszug };
}

export interface MusterSynthese { bedarfe: string[]; einwaende: string[]; kaufsignale: string[]; segmente: string[]; angebotsIdeen: string[] }
export const SYNTHESE_FELDER = ['bedarfe', 'einwaende', 'kaufsignale', 'segmente', 'angebotsIdeen'] as const;
const SYNTHESE_GRENZEN = { jeFeld: 6, zeichen: 220 } as const;

/**
 * Die Antwort der Synthese säubern: nur die fünf Listen, je höchstens sechs kurze Sätze; jeder Satz noch einmal durch den Namens-Entferner,
 * Platzhalter werden zu neutralen Worten, und was nach Preis aussieht (Betrag, Prozent) fällt weg — Preise kommen nie aus dem Modell. Rein.
 */
export function syntheseSaeubern(roh: unknown, ohneNamen: (t: string) => string): MusterSynthese | null {
  const o = roh && typeof roh === 'object' ? roh as Record<string, unknown> : null;
  if (!o) return null;
  const satz = (v: unknown): string | null => {
    if (typeof v !== 'string') return null;
    let t = ohneNamen(v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim());
    t = t.replace(/\[K\d*\]/g, 'ein Kontakt').replace(/\[F\d*\]/g, 'eine Firma').replace(/\[(Adresse|Nummer)\]/g, '').replace(/\s+/g, ' ').trim();
    if (!t || PREIS_MUSTER.test(t)) return null;
    return t.length > SYNTHESE_GRENZEN.zeichen ? `${t.slice(0, SYNTHESE_GRENZEN.zeichen - 1)}…` : t;
  };
  const liste = (v: unknown) => (Array.isArray(v) ? v.map(satz).filter((x): x is string => !!x).slice(0, SYNTHESE_GRENZEN.jeFeld) : []);
  const s: MusterSynthese = { bedarfe: liste(o.bedarfe), einwaende: liste(o.einwaende), kaufsignale: liste(o.kaufsignale), segmente: liste(o.segmente), angebotsIdeen: liste(o.angebotsIdeen) };
  return SYNTHESE_FELDER.some(f => s[f].length) ? s : null;
}

/** Sieht nach einem Preis oder Rabatt aus: Betrag mit Währung bzw. Prozent. (Dieselbe Erkennung nutzt der Preis-Wächter der Kampagne.) */
export const PREIS_MUSTER = /\d[\d.\s]*(?:,\d{1,2})?\s*(?:€|eur\b|euro\b|%|prozent\b)|(?:€|eur\s)\s*\d/i;
