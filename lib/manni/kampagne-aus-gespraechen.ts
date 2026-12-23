// ─── Manni — Kampagne aus Gesprächen: die Regeln (19.12., rein, client-sicher) ──────────────────────────────────────────────────────
// Wunsch des Inhabers: „Schau auf Basis der letzten 50 Gespräche, dass wir aus den Infos eine Kampagne erstellen mit Sonderangeboten, und dann
// muss das Ganze sofort losgeschaltet werden: die E-Mail-Reihe mit automatischen Follow-ups, evtl. noch ein Zwischen-Anruf …, und ich will, wenn
// ich mit ihm rede, direkt alles freigeben.“
// Hier steht nur, was sich REIN rechnen lässt (der Server-Teil: kampagne-aus-gespraechen-server.ts):
//   · Zielliste: konkrete Personen der Kartei nach nachvollziehbaren Regeln — und wer NICHT dabei ist, mit Grund und Zahl. In die Reihe kommt nur,
//     wer für Werbe-Mail eine GRÜNE Kanal-Ampel hat (lib/crm/recht.ts). Werbesperre, Art. 18, rote Ampel (keine Rechtsgrundlage/Einwilligung),
//     gelbe Ampel (der Motor gibt sie nur einzeln frei), engster Kreis A (persönlich, nie automatisch), keine/unzustellbare Adresse, schon in
//     einer laufenden Mail-Reihe → nicht in der Liste.
//   · Reihe: Mails (Tag ab Start) und optional EIN Anruf-Schritt → die Sequenz des Kampagnen-Motors (lib/crm/sequenz.ts), geprüft mit dessen
//     eigener Prüfung (`sequenzPruefen`); nur Platzhalter, die der Motor für Personen der Kartei füllt.
//   · Preis-Wächter: ein Betrag oder Prozentwert in den Texten muss ein Listenpreis des gewählten Produkts sein — oder ausdrücklich in der
//     Angabe der Person stehen (`sonderangebot`, an der Karte sichtbar „ABWEICHEND …“). Rabatt-/Gratis-Worte ohne diese Angabe → Rückfrage.
//     Nie erfindet das Modell einen Preis.
//   · Karte: der GANZE Wortlaut, Zielzahl, Ausschlüsse, Zeitplan, Angebot — und ehrlich, was der Klick bewirkt.
// Keine Namen, Firmen, Beträge im Code.

import type { Kontakt } from '@/lib/make-one/crm';
import type { CrmBestand, Firma, Kampagne, Leistung, SequenzSchritt } from '@/lib/crm/typen';
import type { GespraechKurz } from '@/lib/crm/gespraeche-muster';
import { einwaendeErkennen, istEinwandArt, EINWAND_NAME, type EinwandArt } from '@/lib/crm/einwaende';
import { istLifecycle, LIFECYCLE_LABEL, type LifecyclePhase } from '@/lib/crm/lifecycle';
import { kanalStatus } from '@/lib/crm/recht';
import { OFFENE_STUFEN } from '@/lib/crm/pipeline';
import { alleAdressen, emailsVon, hauptAdresse } from '@/lib/crm/emails';
import { istEnde, sequenzPruefen, sequenzSaeubern, SEQUENZ_GRENZEN } from '@/lib/crm/sequenz';
import { preisteileVon, preiseText } from '@/lib/crm/produkt-karte';
import { suchNorm } from '@/lib/text/such-norm';
import { POSTFACH_ID } from '@/lib/postfach/typen';
import { herkunftEtikett, istGeschaeftlich, KALT_RISIKO_TEXT } from '@/lib/crm/kampagnen-reihe';

export const KAG_WERKZEUG = 'kampagne_aus_gespraechen_vorbereiten';
export const KAG_MUSTER_WERKZEUG = 'gespraeche_muster';
export const KAG_GRUPPE = 'markttraktion';
/** Grenzen — über ihnen wird abgelehnt, nie gekürzt. `ziele` = die Grenze EINER Freigabe des Motors (`stapelFreigeben`) und von „neu je Tag“. */
export const KAG = { mails: 5, ziele: SEQUENZ_GRENZEN.neuJeTag, tag: 60, name: 120, ziel: 400, sonderangebot: 300, branchen: 12 } as const;

const zeile = (v: unknown, n: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n + 1) : '');
const absatz = (v: unknown): string => (typeof v === 'string' ? v.replace(/\u0000/g, '').replace(/\r\n?/g, '\n').trim() : '');

// ── Zielliste ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ZielRegeln {
  /** Nur Personen, mit denen in den letzten N Gesprächen gesprochen wurde (Vorgabe: ja). */
  nurGespraechspartner: boolean;
  branchen: string[];
  phasen: LifecyclePhase[];
  /** Nur wer einen dieser Einwände in den Gesprächen genannt hat (per Regel erkannt). */
  einwand: EinwandArt[];
  ohneKunden: boolean;
}

/** Die Regeln aus der Eingabe lesen — unbekannte Werte lehnt die Funktion ab (kein stilles Weglassen). Rein. */
export function zielRegelnAus(i: Record<string, unknown>): { ok: true; r: ZielRegeln } | { ok: false; fehler: string } {
  const liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
  const branchen = liste(i.branchen).map(x => zeile(x, 80)).filter(Boolean);
  if (branchen.length > KAG.branchen) return { ok: false, fehler: `Höchstens ${KAG.branchen} Branchen.` };
  const phasen = liste(i.phasen);
  if (phasen.some(p => !istLifecycle(p))) return { ok: false, fehler: `phasen: nur ${Object.keys(LIFECYCLE_LABEL).join(', ')}.` };
  const einwand = liste(i.einwand);
  if (einwand.some(e => !istEinwandArt(e))) return { ok: false, fehler: `einwand: nur ${Object.keys(EINWAND_NAME).join(', ')}.` };
  return { ok: true, r: { nurGespraechspartner: i.nur_gespraechspartner !== false, branchen, phasen: phasen as LifecyclePhase[], einwand: einwand as EinwandArt[], ohneKunden: i.ohne_kunden === true } };
}

/** Die Regeln als ein Satz für die Karte (eigene Worte, keine Namen). Rein. */
export function regelnText(r: ZielRegeln, n: number, kalt = false): string {
  return [
    r.nurGespraechspartner ? `Gesprächspartner der letzten ${n} Gespräche` : 'alle Personen der Kartei',
    r.branchen.length ? `Branche: ${r.branchen.join(' oder ')}` : '',
    r.phasen.length ? `Phase: ${r.phasen.map(p => LIFECYCLE_LABEL[p]).join(' oder ')}` : '',
    r.einwand.length ? `Einwand im Gespräch: ${r.einwand.map(e => EINWAND_NAME[e]).join(' oder ')}` : '',
    r.ohneKunden ? 'ohne laufende Kunden' : '',
    kalt ? 'grüne Kanal-Ampel, dazu Kalt-Mail auf eigenes Risiko an geschäftliche Adressen (nie Freemail, nie Werbesperre/Widerspruch)' : 'nur mit grüner Kanal-Ampel für Werbe-Mail',
  ].filter(Boolean).join(' · ');
}

/** Gründe, warum eine Person nicht in die Reihe kommt — in dieser Reihenfolge geprüft (der erste zählt). */
export const AUSSCHLUSS = {
  werbesperre: 'Werbesperre',
  kennung: 'ältere Kennung (erst Kennungs-Umzug)',
  adresse: 'keine gültige Mail-Adresse',
  unzustellbar: 'Mail-Adresse unzustellbar',
  rot: 'keine Rechtsgrundlage für Werbe-Mail (Kanal-Ampel rot)',
  gelb: 'Kanal-Ampel gelb — nur einzeln nach Klärung',
  kreis: 'engster Kreis (A) — persönlich, nie automatisch',
  laeuft: 'läuft schon in einer anderen Mail-Reihe',
  // 19.12.: nur bei Kalt-Mail auf eigenes Risiko — an Freemail-Adressen geht nie eine Kalt-Mail.
  freemail: 'Freemail-Adresse — keine Kalt-Mail (nur geschäftliche Adressen)',
} as const;
export type AusschlussGrund = keyof typeof AUSSCHLUSS;

export interface ZielKontext {
  crm: Pick<CrmBestand, 'firmen' | 'mandate' | 'chancen' | 'kampagnen'>; /** Die eigene Kampagne zählt nicht als „läuft schon“ (Fortsetzen nach einem Abbruch). */ ohneKampagne?: string;
  /** 19.12.: Kalt-Mail auf eigenes Risiko („eigenes Risiko“ an) — rote/gelbe Ampel bleibt drin, wenn die Adresse geschäftlich ist und nichts widerrufen wurde. */
  kalt?: boolean;
}

const KENNUNG_NEU = /^c-[a-z0-9-]{4,60}$/;

/**
 * Darf diese Person in eine werbliche Mail-Reihe? `null` = ja, sonst der Grund. Geprüft beim Vorbereiten UND noch einmal beim Klick (frischer
 * Stand). Art. 18 prüft der Aufrufer zusätzlich hart (die Sicht trägt eingeschränkte Personen gar nicht). Rein.
 */
export function zielGrund(k: Kontakt, ctx: ZielKontext): AusschlussGrund | null {
  if (k.werbesperre) return 'werbesperre';
  if (!KENNUNG_NEU.test(k.id)) return 'kennung';
  const adresse = (hauptAdresse(emailsVon(k))?.adresse ?? '').trim().toLowerCase();
  if (!adresse || !alleAdressen(k).includes(adresse) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresse)) return 'adresse';
  if ((k.mailUnzustellbar ?? []).some(u => (u.adresse ?? '').trim().toLowerCase() === adresse)) return 'unzustellbar';
  const firma = k.firmaId ? ctx.crm.firmen.find(f => f.id === k.firmaId) : undefined;
  const st = kanalStatus(k, 'mail', {
    hatMandat: ctx.crm.mandate.some(m => m.status === 'aktiv' && m.kontaktIds.includes(k.id)),
    hatChance: ctx.crm.chancen.some(c => OFFENE_STUFEN.includes(c.stufe) && c.kontaktIds.includes(k.id)),
    ...(firma ? { firma } : {}),
  });
  if (st.farbe !== 'gruen' && !kaltDrin(k, adresse, ctx)) {
    if (ctx.kalt && !istGeschaeftlich(adresse) && !widerrufen(k)) return 'freemail';
    return st.farbe === 'rot' ? 'rot' : 'gelb';
  }
  if (k.kreis === 'A') return 'kreis';
  if (ctx.crm.kampagnen.some(c => c.id !== ctx.ohneKampagne && c.status === 'aktiv' && !c.geloeschtAm && !!c.sequenz?.length && (c.zielStaende ?? []).some(s => s.art === 'kontakt' && s.id === k.id && !istEnde(s)))) return 'laeuft';
  return null;
}

/** Eine Mail-Einwilligung wurde widerrufen = Widerspruch — nie eine Kalt-Mail. Rein. */
export const widerrufen = (k: Kontakt): boolean => (k.einwilligungen ?? []).some(e => (e.kanal === 'mail' || e.kanal === 'newsletter' || e.kanal === 'einladung') && !!e.widerrufenAm);
/** Bleibt die Person trotz nicht grüner Ampel als Kalt-Mail drin? (Schalter an, geschäftliche Adresse, kein Widerspruch.) Rein. */
const kaltDrin = (k: Kontakt, adresse: string, ctx: ZielKontext): boolean => !!ctx.kalt && istGeschaeftlich(adresse) && !widerrufen(k);
/** Ist diese (zugelassene) Person nur als Kalt-Mail dabei? Rein. */
export function nurKalt(k: Kontakt, ctx: ZielKontext): boolean {
  if (!ctx.kalt) return false;
  const firma = k.firmaId ? ctx.crm.firmen.find(f => f.id === k.firmaId) : undefined;
  return kanalStatus(k, 'mail', {
    hatMandat: ctx.crm.mandate.some(m => m.status === 'aktiv' && m.kontaktIds.includes(k.id)),
    hatChance: ctx.crm.chancen.some(c => OFFENE_STUFEN.includes(c.stufe) && c.kontaktIds.includes(k.id)),
    ...(firma ? { firma } : {}),
  }).farbe !== 'gruen';
}

export interface Zielliste {
  ids: string[]; kandidaten: number; ausschluss: Partial<Record<AusschlussGrund, number>>;
  /** 19.12.: davon Kalt-Mails auf eigenes Risiko — gezählt und je Herkunft (vorhandenes Feld der Akte), sichtbar an der Karte. */
  kalt?: { anzahl: number; herkunft: Record<string, number> };
}

/** Die konkrete Zielliste nach den Regeln — mit den Ausgeschlossenen je Grund. Nur Kennungen und Zahlen. Rein. */
export function zielliste(kontakte: readonly Kontakt[], crm: ZielKontext['crm'] & Pick<CrmBestand, 'firmen'>, regeln: ZielRegeln, gespraeche: readonly GespraechKurz[], opt: { kalt?: boolean } = {}): Zielliste {
  const partner = new Set(gespraeche.map(g => g.kontaktId));
  const einwandJe = new Map<string, Set<EinwandArt>>();
  if (regeln.einwand.length) for (const g of gespraeche) {
    const t = [g.bedarf, g.signale, g.erkenntnisse, g.text].filter(Boolean).join('\n');
    if (!t) continue;
    const set = einwandJe.get(g.kontaktId) ?? new Set<EinwandArt>();
    for (const e of einwaendeErkennen(t).einwaende) set.add(e.art);
    einwandJe.set(g.kontaktId, set);
  }
  const firma = new Map(crm.firmen.map(f => [f.id, f]));
  const branchen = regeln.branchen.map(b => suchNorm(b)).filter(Boolean);
  const passt = (k: Kontakt): boolean => {
    if (k.eingeschraenkt || k.archiviertAm) return false;
    if (regeln.nurGespraechspartner && !partner.has(k.id)) return false;
    if (regeln.phasen.length && !regeln.phasen.includes(k.phase ?? 'lead')) return false;
    if (regeln.ohneKunden && crm.mandate.some(m => m.status === 'aktiv' && m.kontaktIds.includes(k.id))) return false;
    if (regeln.einwand.length && !regeln.einwand.some(e => einwandJe.get(k.id)?.has(e))) return false;
    if (branchen.length) {
      const f: Pick<Firma, 'branche' | 'branchen'> | undefined = k.firmaId ? firma.get(k.firmaId) : undefined;
      const eigene = [...(f?.branchen ?? []), f?.branche ?? ''].map(b => suchNorm(b)).filter(Boolean);
      if (!eigene.some(e => branchen.some(b => e.includes(b) || b.includes(e)))) return false;
    }
    return true;
  };
  const ids: string[] = [];
  const ausschluss: Partial<Record<AusschlussGrund, number>> = {};
  let kandidaten = 0, kalt = 0;
  const herkunft: Record<string, number> = {};
  const ctx: ZielKontext = { crm, ...(opt.kalt ? { kalt: true } : {}) };
  for (const k of kontakte) {
    if (!passt(k)) continue;
    kandidaten++;
    const g = zielGrund(k, ctx);
    if (g) { ausschluss[g] = (ausschluss[g] ?? 0) + 1; continue; }
    ids.push(k.id);
    if (nurKalt(k, ctx)) { kalt++; const h = herkunftEtikett(k.herkunft); herkunft[h] = (herkunft[h] ?? 0) + 1; }
  }
  return { ids: ids.sort(), kandidaten, ausschluss, ...(opt.kalt ? { kalt: { anzahl: kalt, herkunft } } : {}) };
}

export const ausschlussText = (a: Partial<Record<AusschlussGrund, number>>, eingeschraenkt = 0): string => {
  const teile = (Object.keys(AUSSCHLUSS) as AusschlussGrund[]).filter(g => a[g]).map(g => `${a[g]} × ${AUSSCHLUSS[g]}`);
  if (eingeschraenkt) teile.push(`eingeschränkte Kontakte (Art. 18) sind nie dabei (${eingeschraenkt} in der Kartei)`);
  return teile.length ? teile.join(' · ') : 'niemand';
};

// ── Reihe (Mails + optional ein Anruf) → Sequenz des Motors ─────────────────────────────────────────────────────────────────────────

/** Platzhalter, die der Motor nur für Homepage-Funde füllt — in dieser Reihe machten sie jeden Entwurf zum Fehler. */
const NUR_FUND = /\{\{\s*(befund|bezirk|vorschauLink)\b[^}]*\}\}/;

export type ReiheFehler = { ok: false; klasse: 'eingabe' | 'grenze'; fehler: string };
export interface Reihe { sequenz: SequenzSchritt[]; plan: { tag: number; kanal: 'mail' | 'anruf'; id: string }[] }

/**
 * Aus `mails: [{ tag, betreff, text }]` und optional `anruf: { tag, leitfaden? }` die Sequenz bauen: nach Tag sortiert, `tagAbstand` = Tage seit
 * dem vorigen Schritt (der erste: seit dem Start). Geprüft mit der Prüfung des Motors (Platzhalter, Grenzen) — nie gekürzt. Rein.
 */
export function reiheAus(i: Record<string, unknown>): { ok: true; r: Reihe } | ReiheFehler {
  const nein = (fehler: string, klasse: ReiheFehler['klasse'] = 'eingabe'): ReiheFehler => ({ ok: false, klasse, fehler });
  const mails = Array.isArray(i.mails) ? i.mails : [];
  if (!mails.length) return nein('mails fehlt — mindestens eine Mail { tag, betreff, text } (z. B. Tag 0, 3 und 7).');
  if (mails.length > KAG.mails) return nein(`Höchstens ${KAG.mails} Mails in einer Reihe.`, 'grenze');
  const tagOk = (t: unknown): t is number => typeof t === 'number' && Number.isInteger(t) && t >= 0 && t <= KAG.tag;
  const roh: { tag: number; kanal: 'mail' | 'anruf'; betreff?: string; text?: string; leitfaden?: string; nr: number }[] = [];
  for (const [n, m] of mails.entries()) {
    const o = m && typeof m === 'object' ? m as Record<string, unknown> : {};
    if (!tagOk(o.tag)) return nein(`Mail ${n + 1}: tag fehlt (ganze Zahl von 0 bis ${KAG.tag}, Tage ab dem Start).`);
    const betreff = typeof o.betreff === 'string' ? o.betreff.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '';
    const text = absatz(o.text);
    if (!betreff || !text) return nein(`Mail ${n + 1}: betreff und text sind Pflicht — der Wortlaut, so wie er hinausgehen soll.`);
    if (NUR_FUND.test(betreff) || NUR_FUND.test(text)) return nein(`Mail ${n + 1}: die Platzhalter {{befund}}, {{bezirk}} und {{vorschauLink}} gibt es nur für Homepage-Funde — hier bitte nur {{anrede}}, {{vorname}}, {{nachname}}, {{betrieb}}, {{absender}}, {{heute}}.`);
    roh.push({ tag: o.tag, kanal: 'mail', betreff, text, nr: n + 1 });
  }
  if (new Set(roh.map(x => x.tag)).size !== roh.length) return nein('Zwei Mails am selben Tag — jede Mail braucht ihren eigenen Tag.');
  if (i.anruf !== undefined && i.anruf !== null) {
    const a = typeof i.anruf === 'object' ? i.anruf as Record<string, unknown> : {};
    if (!tagOk(a.tag)) return nein(`anruf: tag fehlt (ganze Zahl von 0 bis ${KAG.tag}, Tage ab dem Start).`);
    const leitfaden = absatz(a.leitfaden);
    if (leitfaden.length > SEQUENZ_GRENZEN.leitfaden) return nein(`anruf: der Leitfaden ist zu lang (höchstens ${SEQUENZ_GRENZEN.leitfaden} Zeichen).`, 'grenze');
    roh.push({ tag: a.tag, kanal: 'anruf', ...(leitfaden ? { leitfaden } : {}), nr: 0 });
  }
  // Nach Tag; am selben Tag die Mail vor dem Anruf.
  roh.sort((x, y) => x.tag - y.tag || (x.kanal === 'mail' ? -1 : 1));
  let vor = 0, m = 0;
  const schritte = roh.map(x => {
    const s = { id: x.kanal === 'mail' ? `m${++m}` : 'a1', tagAbstand: x.tag - vor, kanal: x.kanal, ...(x.betreff ? { betreff: x.betreff } : {}), ...(x.text ? { text: x.text } : {}), ...(x.leitfaden ? { leitfaden: x.leitfaden } : {}) };
    vor = x.tag;
    return s;
  });
  const f = sequenzPruefen(schritte);
  if (f.length) return nein(f.map(x => x.text).join(' '), f.some(x => x.status === 413) ? 'grenze' : 'eingabe');
  const sequenz = sequenzSaeubern(schritte);
  // Die Säuberung darf nichts verändert haben — sonst ginge ein anderer Wortlaut hinaus, als die Karte zeigt.
  if (!sequenz || sequenz.length !== schritte.length || sequenz.some((s, n) => s.betreff !== schritte[n].betreff || s.text !== schritte[n].text || s.id !== schritte[n].id || s.tagAbstand !== schritte[n].tagAbstand)) return nein('Die Reihe ließ sich nicht unverändert übernehmen (Zeichen oder Länge eines Textes) — bitte die Texte prüfen.');
  return { ok: true, r: { sequenz, plan: roh.map((x, n) => ({ tag: x.tag, kanal: x.kanal, id: schritte[n].id })) } };
}

/** Zwei Sequenzen sind wörtlich dieselben (Kennung, Kanal, Abstand, Betreff, Text, Leitfaden)? Rein. */
export function gleicheSequenz(a: readonly SequenzSchritt[] | undefined, b: readonly SequenzSchritt[] | undefined): boolean {
  const n = (s: SequenzSchritt) => JSON.stringify([s.id, s.kanal, s.tagAbstand, s.betreff ?? '', s.text ?? '', s.leitfaden ?? '']);
  return !!a && !!b && a.length === b.length && a.every((s, i) => n(s) === n(b[i]));
}

// ── Preis-Wächter ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const BETRAG = /(\d{1,3}(?:[.\s ]\d{3})+|\d+)(?:,(\d{1,2}))?\s*(€|eur\b|euro\b|%|prozent\b)/gi;
const ANGEBOTS_WORTE = /\b(rabatt\w*|nachlass\w*|sonderpreis\w*|aktionspreis\w*|sonderangebot\w*|sonderkondition\w*|verg(ü|ue)nstig\w*|gratis|kostenlos\w*|kostenfrei\w*|geschenkt|preisvorteil\w*|erm(ä|ae)(ß|ss)ig\w*)/i;

/** Die Listenpreise eines Produkts in Cent (alle Preis-Teile, „ab … bis“ beide). Rein. */
export function listenCent(l: Pick<Leistung, 'preis' | 'preise'>): number[] {
  const raus = new Set<number>();
  for (const t of preisteileVon(l)) { if (typeof t.betragCent === 'number') raus.add(t.betragCent); if (typeof t.bisCent === 'number') raus.add(t.bisCent); }
  return [...raus].sort((a, b) => a - b);
}

export interface PreisFund { roh: string; cent?: number; prozent?: number }
/** Alle Beträge und Prozentwerte in einem Text. Rein. */
export function preisFunde(text: string): PreisFund[] {
  const raus: PreisFund[] = [];
  for (const m of text.matchAll(BETRAG)) {
    const ganz = Number(m[1].replace(/[.\s ]/g, ''));
    const wert = ganz + (m[2] ? Number(m[2].padEnd(2, '0')) / 100 : 0);
    if (/%|prozent/i.test(m[3])) raus.push({ roh: m[0].replace(/\s+/g, ' '), prozent: wert }); else raus.push({ roh: m[0].replace(/\s+/g, ' '), cent: Math.round(wert * 100) });
  }
  return raus;
}

/**
 * Der Preis-Wächter über alle Texte der Reihe: jeder Betrag ist ein Listenpreis des Produkts ODER steht wörtlich (als Zahl) in der Angabe der
 * Person; Prozente und Rabatt-/Gratis-Worte brauchen immer die Angabe der Person. `null` = in Ordnung, sonst die Rückfrage. Rein.
 */
export function preisWaechter(texte: readonly string[], listen: readonly number[], sonderangebot: string): string | null {
  const alles = texte.join('\n');
  const angabe = preisFunde(sonderangebot);
  const inAngabe = (f: PreisFund) => angabe.some(a => (f.cent !== undefined && a.cent === f.cent) || (f.prozent !== undefined && a.prozent === f.prozent));
  for (const f of preisFunde(alles)) {
    if (f.cent !== undefined && listen.includes(f.cent)) continue;
    if (inAngabe(f)) continue;
    return `Rückfrage nötig: „${f.roh}“ steht in den Texten, ist aber ${f.cent !== undefined ? 'kein Listenpreis des gewählten Produkts' : 'ein Nachlass'} und steht nicht in einer ausdrücklichen Angabe der Person. Frag nach dem genauen Sonderangebot (Betrag bzw. Prozent, bis wann) und gib es wörtlich als sonderangebot mit — oder nimm die Zahl aus den Texten. Nichts vorbereitet.`;
  }
  if (!sonderangebot && ANGEBOTS_WORTE.test(alles)) return `Rückfrage nötig: die Texte versprechen einen Vorteil („${ANGEBOTS_WORTE.exec(alles)?.[0] ?? ''}“), aber die Person hat kein Sonderangebot genannt. Frag, was genau gelten soll, und gib es wörtlich als sonderangebot mit — oder formuliere ohne Preisvorteil. Nichts vorbereitet.`;
  return null;
}

// ── Karte ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface KarteNeu {
  art: 'neu';
  name: string; ziel: string; n: number;
  kontakte: string[]; regeln: string; ausschluss: string;
  sequenz: SequenzSchritt[]; plan: Reihe['plan'];
  produkt?: { id: string; name: string; preis: string; cent: number[] };
  sonderangebot?: string;
  postfach: string; postfachName: string;
  /** 19.12.: der Klick gibt die GANZE Reihe vorab frei (Motor `reihe-freigeben`) — nur Karten, die das im Wortlaut sagen. */
  reihe?: true;
  /** 19.12.: Kalt-Mail auf eigenes Risiko — Anzahl und Herkunft der Kalt-Empfänger (nur Zahlen). */
  kalt?: { anzahl: number; herkunft: Record<string, number> };
}
export interface KarteFolge { art: 'folge'; kampagne: string; name: string; schritt: string; ids: string[]; betreff: string; text: string; postfach: string; postfachName: string }

/** Was der Klick auf die Karte bewirkt — steht wörtlich an jeder Karte. */
export const KLICK_NEU = 'Mit dem Klick: die Kampagne wird angelegt und gestartet; die Mails des ERSTEN Schritts sind damit freigegeben und gehen über den Kampagnen-Versand hinaus (werktags 8–18 Uhr, gedrosselt je Postfach, mit Abmeldelink und Absenderzeile). Die Mails der späteren Schritte entstehen zum Zeitplan wörtlich aus diesen Texten und warten dann auf EINEN Klick je Schritt (Karte „Nächste Mails der Reihe freigeben“ bzw. der Mail-Stapel der Kampagne). Der Anruf-Schritt wird ein Follow-up in der Power Hour. Antwortet jemand, stoppt die Reihe für diese Person und ein Follow-up „Antwort bearbeiten“ entsteht. Nach der Freigabe schreibt niemand mehr etwas um.';
export const KLICK_FOLGE = 'Mit dem Klick: genau diese Mails sind freigegeben und gehen über den Kampagnen-Versand hinaus (werktags 8–18 Uhr, gedrosselt je Postfach, mit Abmeldelink). Gelbe Ampel, Sperren und geänderte Adressen hält der Versand auf.';

/** 19.12.: Wortlaut, wenn der Klick die ganze Reihe vorab freigibt (Karten mit `reihe`). */
export const KLICK_NEU_REIHE = 'Mit dem Klick: die Kampagne wird angelegt und gestartet, und die GANZE Mail-Reihe ist freigegeben — genau dieser Wortlaut je Mail, an die genannten Empfänger, aus diesem Postfach. Die Mails des ersten Schritts gehen gleich über den Kampagnen-Versand hinaus (werktags 8–18 Uhr, gedrosselt je Postfach, mit Abmeldelink und Absenderzeile); jede spätere Mail geht zum Zeitplan ohne weiteren Klick hinaus, solange der Schalter „Automatische Kampagnen-Reihen“ an ist und Text, Empfänger und Postfach unverändert sind — sonst wartet sie im Mail-Stapel auf einen Klick. Keine Mail geht an jemanden, der geantwortet hat, sich abgemeldet hat, nicht zustellbar ist, eine Werbesperre trägt oder eingeschränkt ist (Art. 18); jede Mail höchstens einmal. Der Anruf-Schritt wird ein Follow-up in der Power Hour.';

const mailsImWortlaut = (s: readonly SequenzSchritt[], plan: Reihe['plan']): string =>
  plan.map(p => { const x = s.find(y => y.id === p.id)!; return p.kanal === 'mail' ? `Mail (Tag ${p.tag}) — Betreff: ${x.betreff} — Text: ${x.text}` : `Anruf (Tag ${p.tag}) für alle ohne Antwort${x.leitfaden ? ` — Leitfaden: ${x.leitfaden}` : ''}`; }).join(' ║ ');

/** Der ganze Wortlaut der Karte (rein): Zielzahl, Regel, Ausschlüsse, Angebot, Absender, Zeitplan, jede Mail, und was der Klick bewirkt. */
export function karteNachher(k: KarteNeu | KarteFolge): string {
  if (k.art === 'folge') return [`Kampagne „${k.name}“: ${k.ids.length} ${k.ids.length === 1 ? 'Mail wartet' : 'Mails warten'} am Schritt ${k.schritt}`, `Absender: ${k.postfachName}`, `Vorlage — Betreff: ${k.betreff} — Text: ${k.text} (je Empfänger mit seiner Anrede gefüllt)`, KLICK_FOLGE].join(' · ');
  return [
    `Kampagne „${k.name}“${k.ziel ? ` — Ziel: ${k.ziel}` : ''}`,
    `Empfänger: ${k.kontakte.length} ${k.kontakte.length === 1 ? 'Person' : 'Personen'} (${k.regeln})`,
    `Nicht dabei: ${k.ausschluss}`,
    k.produkt ? `Angebot: ${k.produkt.name} — Listenpreis ${k.produkt.preis || 'ohne festen Preis'}` : 'Angebot: kein Produkt gewählt (die Texte nennen keinen Preis)',
    ...(k.sonderangebot ? [`ABWEICHEND VOM LISTENPREIS — Angabe der Person, bitte prüfen: „${k.sonderangebot}“`] : []),
    `Absender: ${k.postfachName}`,
    `Zeitplan: ${k.plan.map(p => `Tag ${p.tag} ${p.kanal === 'mail' ? 'Mail' : 'Anruf'}`).join(' → ')}`,
    ...(k.kalt?.anzahl ? [`${KALT_RISIKO_TEXT.toUpperCase()}: ${k.kalt.anzahl} Empfänger ohne Einwilligung (geschäftliche Adressen) — Herkunft: ${Object.entries(k.kalt.herkunft).map(([h, n]) => `${h} (${n})`).join(', ')}`] : []),
    mailsImWortlaut(k.sequenz, k.plan),
    k.reihe ? KLICK_NEU_REIHE : KLICK_NEU,
  ].join(' · ');
}

/** Die Eingabe der Karte — alle Felder mit `_`: an dieser Karte ist nichts änderbar (freigegeben wird der Wortlaut, oder abgelehnt). Rein. */
export function karteEingabe(k: KarteNeu | KarteFolge): Record<string, unknown> {
  if (k.art === 'folge') return { _art: 'folge', _kampagne: k.kampagne, _name: k.name, _schritt: k.schritt, _ids: k.ids, _betreff: k.betreff, _text: k.text, _postfach: k.postfach, _postfachName: k.postfachName };
  return {
    _art: 'neu', _name: k.name, _ziel: k.ziel, _n: k.n, _kontakte: k.kontakte, _regeln: k.regeln, _ausschluss: k.ausschluss, _sequenz: k.sequenz, _plan: k.plan,
    ...(k.produkt ? { _produkt: k.produkt } : {}), ...(k.sonderangebot ? { _sonderangebot: k.sonderangebot } : {}), _postfach: k.postfach, _postfachName: k.postfachName,
    ...(k.reihe ? { _reihe: true } : {}), ...(k.kalt ? { _kalt: k.kalt } : {}),
  };
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const KP = /^kp-[a-z0-9-]{4,60}$/;
const KM = /^km-[0-9a-f]{16}$/;

/** Die gespeicherte Karte lesen (sie kommt aus dem Bestand, nie vom Modell) — unvollständig → null. Rein. */
export function karteLesen(v: { eingabe?: Record<string, unknown> | null }): KarteNeu | KarteFolge | null {
  const e = v.eingabe ?? {};
  if (!POSTFACH_ID.test(text(e._postfach))) return null;
  if (e._art === 'folge') {
    const ids = Array.isArray(e._ids) ? e._ids.filter((x): x is string => typeof x === 'string' && KM.test(x)) : [];
    if (!KP.test(text(e._kampagne)) || !ids.length || ids.length !== (e._ids as unknown[]).length || !text(e._schritt) || !text(e._betreff) || !text(e._text)) return null;
    return { art: 'folge', kampagne: text(e._kampagne), name: text(e._name), schritt: text(e._schritt), ids, betreff: text(e._betreff), text: text(e._text), postfach: text(e._postfach), postfachName: text(e._postfachName) };
  }
  if (e._art !== 'neu') return null;
  const kontakte = Array.isArray(e._kontakte) ? e._kontakte.filter((x): x is string => typeof x === 'string' && KENNUNG_NEU.test(x)) : [];
  const sequenz = sequenzSaeubern(e._sequenz);
  const plan = Array.isArray(e._plan) ? (e._plan as Reihe['plan']).filter(p => p && typeof p.tag === 'number' && (p.kanal === 'mail' || p.kanal === 'anruf') && typeof p.id === 'string') : [];
  if (!text(e._name) || !kontakte.length || kontakte.length !== (e._kontakte as unknown[]).length || !sequenz || !gleicheSequenz(sequenz, e._sequenz as SequenzSchritt[]) || plan.length !== sequenz.length) return null;
  const p = e._produkt && typeof e._produkt === 'object' ? e._produkt as Record<string, unknown> : null;
  const produkt = p && text(p.id) && Array.isArray(p.cent) ? { id: text(p.id), name: text(p.name), preis: text(p.preis), cent: (p.cent as unknown[]).filter((x): x is number => typeof x === 'number') } : undefined;
  return {
    art: 'neu', name: text(e._name), ziel: text(e._ziel), n: typeof e._n === 'number' ? e._n : 0, kontakte, regeln: text(e._regeln), ausschluss: text(e._ausschluss), sequenz, plan,
    ...(produkt ? { produkt } : {}), ...(text(e._sonderangebot) ? { sonderangebot: text(e._sonderangebot) } : {}), postfach: text(e._postfach), postfachName: text(e._postfachName),
    ...(e._reihe === true ? { reihe: true as const } : {}), ...(kaltLesen(e._kalt) ? { kalt: kaltLesen(e._kalt)! } : {}),
  };
}
const kaltLesen = (v: unknown): { anzahl: number; herkunft: Record<string, number> } | null => {
  const o = v && typeof v === 'object' ? v as Record<string, unknown> : null;
  if (!o || !Number.isInteger(o.anzahl)) return null;
  const h = o.herkunft && typeof o.herkunft === 'object' ? Object.fromEntries(Object.entries(o.herkunft as Record<string, unknown>).filter(([, n]) => Number.isInteger(n)).map(([k, n]) => [k.slice(0, 60), n as number])) : {};
  return { anzahl: o.anzahl as number, herkunft: h };
};

/** Name und Ziel prüfen (eine Zeile, in der Grenze — nie gekürzt). Rein. */
export function kopfAus(i: Record<string, unknown>): { ok: true; name: string; ziel: string; sonderangebot: string } | { ok: false; klasse: 'eingabe' | 'grenze'; fehler: string } {
  const name = zeile(i.name, KAG.name), ziel = zeile(i.ziel, KAG.ziel), sonderangebot = zeile(i.sonderangebot, KAG.sonderangebot);
  if (!name) return { ok: false, klasse: 'eingabe', fehler: 'name fehlt — ein kurzer eigener Name der Kampagne (ohne Namen Dritter).' };
  if (name.length > KAG.name) return { ok: false, klasse: 'grenze', fehler: `Der Name ist länger als ${KAG.name} Zeichen.` };
  if (ziel.length > KAG.ziel) return { ok: false, klasse: 'grenze', fehler: `Das Ziel ist länger als ${KAG.ziel} Zeichen.` };
  if (sonderangebot.length > KAG.sonderangebot) return { ok: false, klasse: 'grenze', fehler: `Das Sonderangebot ist länger als ${KAG.sonderangebot} Zeichen.` };
  return { ok: true, name, ziel, sonderangebot };
}

/** Der Listenpreis-Text eines Produkts für die Karte. */
export const produktFuerKarte = (l: Leistung): NonNullable<KarteNeu['produkt']> => ({ id: l.id, name: l.name, preis: preiseText(l), cent: listenCent(l) });

/** Marke in der Notiz der Kampagne — daran erkennt eine wiederholte Freigabe derselben Karte ihre Kampagne (nichts doppelt). */
export const kampagnenMarke = (karteId: string): string => `Aus Gesprächen vorbereitet · Karte ${karteId}`;
export const kampagneZurKarte = (kampagnen: readonly Pick<Kampagne, 'id' | 'notiz' | 'geloeschtAm'>[], karteId: string): string | null =>
  kampagnen.find(k => !k.geloeschtAm && (k.notiz ?? '').includes(kampagnenMarke(karteId)))?.id ?? null;

// ── Stand einer Kampagne mit Reihe (für marketing_stand) ────────────────────────────────────────────────────────────────────────────

/** Aus der Antwort der Motor-Route (GET) den Stand in Zahlen — keine Namen, keine Adressen, keine Texte. Rein. */
export function reiheStandText(kampagneId: string, j: Record<string, unknown>): string {
  const zahl = (v: unknown) => (typeof v === 'number' ? v : 0);
  const z = (j.zahlen ?? {}) as Record<string, unknown>;
  const eintraege = Array.isArray(j.eintraege) ? j.eintraege as Record<string, unknown>[] : [];
  const je = new Map<string, number>();
  for (const e of eintraege) je.set(String(e.status), (je.get(String(e.status)) ?? 0) + 1);
  const antworten = eintraege.filter(e => (e.rueckfluss as { art?: string } | undefined)?.art === 'antwort').length;
  const schritte = Array.isArray(j.schritte) ? j.schritte as Record<string, unknown>[] : [];
  const status = (s: string) => je.get(s) ?? 0;
  return [
    `KAMPAGNE kampagne=${kampagneId} · Status ${String(j.status ?? '—')} · ${Array.isArray(j.sequenz) ? j.sequenz.length : 0} Schritte in der Reihe. Nur Zahlen — Namen und Texte zeigt die Kampagne auf der Bühne (ansicht_zeigen art=kampagne).`,
    `Ziele: ${zahl(z.gesamt)} gestartet · ${zahl(z.offen)} vor dem nächsten Schritt · ${zahl(z.wartet)} warten (Mail im Stapel bzw. Anruf offen) · ${zahl(z.reagiert)} haben reagiert (Reihe gestoppt) · ${zahl(z.gestoppt)} gestoppt · ${zahl(z.fertig)} durch`,
    `Mails: ${status('entwurf')} warten auf Freigabe · ${status('freigegeben') + status('sendet')} freigegeben, noch nicht gesendet · ${status('gesendet')} gesendet · ${antworten} Antworten · ${status('bounce')} unzustellbar · ${status('fehler') + status('gesperrt') + status('unklar')} mit Fehler/gesperrt/unklar · ${status('verworfen')} verworfen`,
    ...(schritte.length ? [`Je Schritt: ${schritte.map(s => `${String(s.id)} (${String(s.kanal)}): ${zahl(s.erreicht)} erreicht, ${zahl(s.reagiert)} reagiert, ${zahl(s.gespraech)} Gespräche`).join(' · ')}`] : []),
    status('entwurf') ? `Freigeben: ${KAG_WERKZEUG} mit kampagne=${kampagneId} legt die Karte „Nächste Mails der Reihe freigeben“.` : 'Nichts wartet auf eine Freigabe.',
  ].join('\n');
}
