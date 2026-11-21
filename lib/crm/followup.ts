// ─── Follow-up-Ebene (rein, getestet, 27.09.) ───────────────────────────────
// Kevin: „Die ganze Follow-up-Ebene muss sauber eingepflegt werden.“ Bis dahin
// lagen fällige Dinge an acht Stellen. Diese Datei macht daraus EINE Liste:
//   · echte Follow-ups (Bestand crm.followups, Status offen)
//   · und, solange die alten Felder noch leben, „virtuelle“ Einträge daraus:
//     nächster Schritt und Wiedervorlage am Kontakt, nächster Schritt am Deal,
//     Nachfassen nach einem Event (Teilnahme ohne followUpAm), Review am Mandat,
//     die Wiedervorlage am geparkten Deal (K6a, 29.09. — Befund 2 der Kalender-Verbindungskarte: kam nie hoch)
//     und die Kadenz je Kreis (A 30 · B 60 · C 90 · D 180 Tage ohne Kontakt).
// Wer Fälliges zeigt (Follow-up-Liste, Power Hour, Glocke, Heute, Akte), liest NUR hier — nie die alten Felder selbst.
// Virtuelle Einträge haben Kennungen `v:<quelle>:<id>`; erledigt oder verschoben
// werden sie über die Route, die dann das alte Feld ändert oder ein echtes
// Follow-up daraus macht.

import type { Kontakt, AktivitaetArt, Ergebnis } from '@/lib/make-one/crm';
import { anzeigename, letzterKontaktVon, KREIS_TAKT } from '@/lib/make-one/crm';
import type { CrmBestand, FollowUp, FollowUpArt, FollowUpBezugArt, Wertelisten } from './typen';
import { OFFENE_STUFEN } from './pipeline';
import { haeltBeziehung, zustaendig, BEIDE } from './team';
import { followUpBis } from './events';
import { nachfassText } from './marke';
import { ausgenommen } from '@/lib/crm/einschraenkung';
import { reviewZaehlt } from './review';
import { tagVon } from '@/lib/zeit';

export const FOLLOWUP_ARTEN: { id: FollowUpArt; label: string }[] = [
  { id: 'anruf', label: 'Anruf' }, { id: 'mail', label: 'Mail' }, { id: 'linkedin', label: 'LinkedIn' }, { id: 'termin', label: 'Termin' }, { id: 'nachricht', label: 'Nachricht' }, { id: 'sonstig', label: 'Sonstiges' },
];
export const VERSCHIEBEN_TAGE = [1, 3, 7] as const;
/** Wie weit die Liste nach vorn schaut. */
export const HORIZONT_TAGE = 14;

export type Gruppe = 'ueberfaellig' | 'heute' | 'woche' | 'spaeter';
export type VirtuelleQuelle = 'schritt' | 'wiedervorlage' | 'dealschritt' | 'dealwiedervorlage' | 'nachfassen' | 'review' | 'kadenz';

export interface Faellig {
  /** echte Follow-up-Kennung oder `v:<quelle>:<id>` */
  id: string;
  virtuell: boolean;
  quelle: FollowUp['quelle'] | VirtuelleQuelle;
  art: FollowUpArt;
  text: string;
  faellig: string;
  uhrzeit?: string;
  kontaktId?: string;
  name: string;
  firma?: string;
  bezug: { art: FollowUpBezugArt; id: string; titel?: string };
  zustaendig: string;
  /** Tage über dem Termin (positiv = überfällig). */
  tageUeber: number;
  gruppe: Gruppe;
  verschoben?: number;
  /** Termin, an dem das Follow-up hängt (Schlüssel) — die Anzeige leitet Titel/Zeit daraus ab (F2 M4). */
  terminUid?: string;
}

// ── Erledigen: Aktivitäts-Art und Deal-Schritt (08.10., Woche 1 · 4.4/4.6) ──────────────────────────────────────────────
/** Welche Aktivität ein erledigtes Follow-up am Kontakt hinterlässt — je Art (Nachricht = Mail, Sonstiges = Notiz). */
export const AKT_ART: Record<FollowUpArt, AktivitaetArt> = { anruf: 'anruf', mail: 'mail', linkedin: 'linkedin', termin: 'termin', nachricht: 'mail', sonstig: 'notiz' };
/**
 * Art der Aktivität beim Erledigen (4.6): „Sonstiges“ (Zusagen, Deal-Schritte) wurde als Notiz verbucht — auch mit dem Ergebnis
 * „Gespräch“ änderten sich letzter Kontakt und Kadenz nicht. Mit einem Ergebnis wird es der Kontakt, der stattfand: ein Anlauf ohne
 * Gespräch (nicht erreicht, Mailbox, Rückruf) ein Anruf, alles andere ein Gespräch. Andere Arten bleiben, wie sie sind.
 */
export function aktivitaetArtNachErledigen(art: FollowUpArt, ergebnis?: Ergebnis): AktivitaetArt {
  const basis = AKT_ART[art] ?? 'notiz';
  // 4.13 (08.10., Woche 2): ein „Anruf“ ohne Ergebnis wurde als Anruf verbucht, der vielleicht nie stattfand (Nachweis!) — ohne Ergebnis
  // steht nur eine Notiz am Kontakt; erst ein Ergebnis macht daraus den Anruf (bzw. das Gespräch).
  if (basis === 'anruf' && !ergebnis) return 'notiz';
  if (basis !== 'notiz' || !ergebnis) return basis;
  return ergebnis === 'nicht_erreicht' || ergebnis === 'mailbox' || ergebnis === 'rueckruf' ? 'anruf' : 'gespraech';
}
/**
 * Der Anlass, der an einer Anruf-Aktivität aus dem Follow-up steht (U2 #58: bei gelber Telefon-Ampel Pflicht) — NACH QUELLE (08.10.,
 * Woche 2 · 4.13): vorher hieß jede Erinnerung „Vereinbartes Follow-up: …“, auch die Kadenz, die niemand vereinbart hatte.
 */
export function anlassNachQuelle(quelle: FollowUp['quelle'] | VirtuelleQuelle | 'echt', text: string): string {
  const t = text.trim().slice(0, 200);
  const mit = (vorn: string) => `${vorn}${t ? `: ${t}` : ''}`;
  switch (quelle) {
    case 'kadenz': return mit('Beziehungspflege (Kadenz)');
    case 'wiedervorlage': return mit('Wiedervorlage aus der laufenden Beziehung');
    case 'nachfassen': case 'event': return mit('Nachfassen nach einer Begegnung');
    case 'review': return mit('Review im laufenden Mandat');
    case 'dealschritt': case 'dealwiedervorlage': case 'deal': return mit('Nächster Schritt im laufenden Deal');
    case 'kampagne': return mit('Kampagne');
    default: return mit('Vereinbartes Follow-up');
  }
}

/**
 * Was „Absagen“ mit einem Eintrag tut — der Text der Rückfrage NACH QUELLE (Woche 2 · 4.14): bei der Kadenz fällt nichts weg, es kommt der
 * nächste Anlauf nach dem Takt; beim Nachfassen ein bewusstes Auslassen; sonst fällt diese Zusage (bzw. Wiedervorlage) weg.
 */
export function absagenText(quelle: Faellig['quelle']): { titel: string; text: string; ja: string; gefahr?: boolean } {
  if (quelle === 'kadenz') return { titel: 'Diesen Anlauf überspringen?', text: 'Der nächste Anlauf kommt nach dem Takt des Kreises wieder — die Person bleibt in der Kadenz.', ja: 'Überspringen' };
  if (quelle === 'nachfassen') return { titel: 'Nachfassen bewusst auslassen?', text: 'Der Gast verschwindet aus der Liste, zählt aber nicht als nachgefasst.', ja: 'Auslassen' };
  if (quelle === 'wiedervorlage') return { titel: 'Wiedervorlage absagen?', text: 'Die Person bleibt, nur diese Wiedervorlage fällt weg.', ja: 'Absagen', gefahr: true };
  if (quelle === 'review') return { titel: 'Review absagen?', text: 'Das nächste Review wird in 90 Tagen eingetragen.', ja: 'Absagen' };
  return { titel: 'Follow-up absagen?', text: 'Die Person bleibt, nur diese Zusage fällt weg.', ja: 'Absagen', gefahr: true };
}

/**
 * Verschieben legt aus diesen virtuellen Einträgen ein ECHTES Follow-up an (Woche 2 · 4.17): erst dann zählt „verschoben“ (und die Warnung
 * „3× verschoben“ kommt auch bei Zusagen und Wiedervorlagen). Deal-Schritte, Deal-Wiedervorlagen und Reviews bleiben Felder am Deal/Mandat.
 */
export const VERSCHIEBEN_ALS_FOLLOWUP: readonly VirtuelleQuelle[] = ['kadenz', 'nachfassen', 'schritt', 'wiedervorlage'];

/**
 * Ist der nächste Schritt am Deal genau das, was mit diesem Follow-up erledigt wurde (4.4)? Dann darf er nicht stehen bleiben — er wäre
 * sofort wieder fällig (`v:dealschritt`). Derselbe Schritt heißt: schon fällig (Tag ≤ heute), am selben Tag wie das Follow-up, oder
 * derselbe Text. Ein späterer, anderer Schritt bleibt.
 */
export function dealSchrittErledigt(schritt: { text: string; datum: string } | undefined, f: { text: string; faellig: string }, heute: string): boolean {
  if (!schritt) return false;
  return schritt.datum <= heute || schritt.datum === f.faellig || schritt.text.trim().toLowerCase() === f.text.trim().toLowerCase();
}

/**
 * Ab wann die Kadenz zählt (08.10., Markttraktion Woche 1 · 7.1): der letzte Kontakt — aber nie vor dem Tag, an dem die Person in die Kartei
 * kam (`importiertAm` = Import bzw. Anlage). Vorher ergaben Kontakte mit altem „letzter Kontakt“ direkt nach dem Import sofort überfällige
 * Kadenz (der Index startete rot). Ohne letzten Kontakt keine Kadenz (wie bisher).
 */
export function kadenzBasis(k: Pick<Kontakt, 'letzterKontakt' | 'aktivitaeten' | 'importiertAm'>, heute: string): string | undefined {
  const letzter = letzterKontaktVon(k, heute);
  if (!letzter) return undefined;
  const seit = (k.importiertAm ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(seit) && seit > letzter && seit <= heute ? seit : letzter;
}
/**
 * Ab wann die Kadenz der Follow-up-Ebene zählt (08.10., Woche 2 · 4.14): wie `kadenzBasis` — und wer noch NIE Kontakt hatte, bekommt die Kadenz
 * ab der Anlage (`importiertAm`), statt nie aufzutauchen. `ohneKontakt` sagt, dass es die Anlage ist (für den Text).
 */
export function kadenzStart(k: Pick<Kontakt, 'letzterKontakt' | 'aktivitaeten' | 'importiertAm'>, heute: string): { tag: string; ohneKontakt: boolean } | undefined {
  const b = kadenzBasis(k, heute);
  if (b) return { tag: b, ohneKontakt: false };
  const an = (k.importiertAm ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(an) && an <= heute ? { tag: an, ohneKontakt: true } : undefined;
}
/** Wie lange eine Teilnahme „da“ ohne `followUpAm` höchstens als „Nachfassen“ zählt (Woche 2 · 4.18 — sonst stünden alte Importe ewig überfällig). */
export const NACHFASSEN_MAX_TAGE = 60;

const tage = (von: string, bis: string) => Math.round((Date.parse(`${bis.slice(0, 10)}T12:00:00Z`) - Date.parse(`${von.slice(0, 10)}T12:00:00Z`)) / 864e5);
export const tagPlus = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

export function gruppeVon(faellig: string, heute: string): Gruppe {
  const d = tage(heute, faellig);
  if (d < 0) return 'ueberfaellig';
  if (d === 0) return 'heute';
  if (d <= 7) return 'woche';
  return 'spaeter';
}

/** Takt einer Person: eigener Takt, sonst der Kreis, sonst nichts (keine Kadenz ohne Kreis). */
export function taktVon(k: Pick<Kontakt, 'kreis' | 'taktTage'>, wertelisten?: Wertelisten): number | null {
  if (k.taktTage && k.taktTage >= 1) return k.taktTage;
  if (!k.kreis) return null;
  return wertelisten?.kadenzTage?.[k.kreis] ?? KREIS_TAKT[k.kreis];
}

const RUHT = new Set(['ruht', 'verloren']);

/**
 * Werbliche Follow-up-Arten (28.09., Integritätsprüfung W8): Mail, LinkedIn, Anruf, Nachricht in der Akquise —
 * also nicht im laufenden Deal oder Mandat (Vertrag/eigene Anfrage) und nicht „Termin“/„Sonstiges“.
 * An Personen mit Werbesperre (Art. 21) stehen sie in keiner Fälligkeitsliste.
 */
export const WERBLICHE_ARTEN: readonly FollowUpArt[] = ['mail', 'linkedin', 'anruf', 'nachricht'];

/**
 * Antworten wir hier auf etwas? (02.11., Gegenprüfung R2-4 Fund 1 — EINE Regel für jede Werbesperre, Person oder Betrieb.) Eine Antwort auf eine
 * Kampagnen- oder Willkommens-Mail, eine Anfrage der Person, ein Vertrag, eine Rechnung, ein Termin ist NIE Werbung — auch nicht als „Mail“ oder „Anruf“.
 * Erkannt am Feld `anlass` (setzt nur der Server); Follow-ups von vorher ohne das Feld an ihren festen Kennungen bzw. dem festen Text der Anfrage.
 */
export const ANLASS_SEIT = '2026-11-03';
export function keineWerbung(f: Pick<FollowUp, 'art' | 'bezug'> & Partial<Pick<FollowUp, 'id' | 'anlass' | 'text' | 'angelegt'>>): boolean {
  if (f.anlass || f.art === 'termin') return true;
  if (f.bezug?.art === 'chance' || f.bezug?.art === 'mandat') return true;
  const id = f.id ?? '';
  // fu-kr-/fu-kb- Antwort/Rückläufer einer Kampagnen-Mail, fu-kw- Willkommens-Mail, fu-vtr- Vertrag (Unterschrift nachfassen), fu-bb- Beleg-Mail kam nicht an.
  if (/^fu-(kr|kb|kw|vtr|bb)-/.test(id)) return true;
  // Anfrage von vorher (lib/crm/anfragen.ts — `ANFRAGE_FOLLOWUP`/`ANFRAGE_PRUEFEN` in marketing.ts; hier als Text, marketing.ts zöge den halben CRM-Baum
  // nach). Nur für Follow-ups von VOR dem Feld (`ANLASS_SEIT`) — sonst machte ein frei geschriebener Text eine Ansprache zur „Antwort“.
  return !!f.text && (!f.angelegt || f.angelegt < ANLASS_SEIT) && (f.text.startsWith('Anfrage beantworten') || f.text.startsWith('Anfrage prüfen'));
}

/**
 * Ist das Follow-up etwas, das WIR werblich anstoßen? Nur das blendet eine Werbesperre aus (Person oder Betrieb) bzw. sagt sie ab: jeder Schritt einer
 * Kampagnen-Sequenz (`fu-ks-…` — auch der Besuch, der als „Sonstiges“ läuft), alles aus einer Kampagne, und die Ansprache über einen werblichen Kanal
 * (Mail, LinkedIn, Anruf, Nachricht). Nie, was antwortet (`keineWerbung`). EINE Stelle für Fälligkeitslisten, Power Hour, Absagen bei neuer Sperre.
 */
export const istWerblich = (f: Pick<FollowUp, 'art' | 'bezug'> & Partial<Pick<FollowUp, 'id' | 'anlass' | 'text' | 'quelle' | 'angelegt'>>): boolean =>
  !keineWerbung(f) && (WERBLICHE_ARTEN.includes(f.art) || !!f.id?.startsWith('fu-ks-') || f.quelle === 'kampagne');
/** Hinweis für die Oberfläche, wenn Follow-ups wegen Werbesperre ausgeblendet sind (wie `folgeAus` „sperre“ in heute.ts). */
export const werbesperreHinweis = (n: number) => `${n} ${n === 1 ? 'Follow-up an eine Person' : 'Follow-ups an Personen'} mit Werbesperre ausgeblendet — keine Werbung mehr; nur mit Vertrag oder ihrer Anfrage weiterverfolgen (Stammdaten › Datenqualität).`;

/**
 * Alle fälligen und bald fälligen Follow-ups einer Kartei: echte zuerst, dann
 * die virtuellen aus den alten Feldern — ohne Doppelung (hat eine Person am
 * selben Tag schon ein echtes Follow-up, fällt der virtuelle Eintrag weg).
 */
export function faellige(kontakte: Kontakt[], crm: CrmBestand, heute: string, opts: { horizont?: number; wertelisten?: Wertelisten; /** Wird je wegen Werbesperre ausgeblendetem Follow-up gerufen (für den Hinweis). */ beiSperre?: (f: FollowUp) => void;
  /**
   * Kennungen eingeschränkter Personen (08.10., Woche 1 · 4.8): wer mit der verarbeitbaren Kartei rechnet (`kontakteFuerVerarbeitung`),
   * findet die Person nicht — ihr echtes Follow-up erschien dann mit dem Follow-up-Text als Namen (Glocke, Heute). Diese Kennungen fallen ganz weg.
   */
  ausgeblendet?: ReadonlySet<string>;
  /** Steht der Betrieb auf der Sperrliste? (Server mit Pepper, lib/crm/betrieb-sperre.ts) — ohne: nur die Werbesperre an der Firma zählt. */
  firmaGesperrt?: (firmaId: string) => boolean } = {}): Faellig[] {
  const horizont = opts.horizont ?? HORIZONT_TAGE;
  const bis = tagPlus(heute, horizont);
  const nachId = new Map(kontakte.map(k => [k.id, k]));
  const firmen = new Map(crm.firmen.map(f => [f.id, f]));
  const raus: Faellig[] = [];
  const belegt = new Set<string>(); // `${kontaktId}|${faellig}` — echte Follow-ups schlagen virtuelle
  const nameVon = (id?: string) => { const k = id ? nachId.get(id) : undefined; return k ? anzeigename(k) : ''; };
  const firmaVon = (id?: string) => { const k = id ? nachId.get(id) : undefined; return k ? (k.firmaId ? firmen.get(k.firmaId)?.name : undefined) ?? k.firma : undefined; };
  const mach = (f: Omit<Faellig, 'tageUeber' | 'gruppe'>): Faellig => ({ ...f, tageUeber: tage(f.faellig, heute), gruppe: gruppeVon(f.faellig, heute) });

  // 1 · echte Follow-ups
  for (const f of crm.followups ?? []) {
    if (f.status !== 'offen' || f.faellig > bis) continue;
    if (f.kontaktId) belegt.add(`${f.kontaktId}|${f.faellig}`);
    const k = f.kontaktId ? nachId.get(f.kontaktId) : undefined;
    // Art. 18 (U2): eingeschränkte Personen stehen in keiner Fälligkeitsliste (Power Hour, „Für dich“) — auch nicht, wenn der Aufrufer
    // sie gar nicht kennt (4.8: verarbeitbare Kartei, Kennung in `ausgeblendet`).
    if (k?.eingeschraenkt || (f.kontaktId && opts.ausgeblendet?.has(f.kontaktId))) continue;
    // Werbesperre (Art. 21, W8 28.09.): werbliche Arten fallen heraus — mit Hinweis über `beiSperre`. Seit 02.11. (B-Prüfung, Fund 1) auch die
    // Werbesperre des BETRIEBS: am Follow-up einer Firma bzw. am Betrieb der Person (ein „Nein“ des Betriebs gilt für seine Leute mit), dazu eine
    // Sperrliste des Betriebs, wenn der Aufrufer sie prüfen kann (`firmaGesperrt`).
    const fid = f.bezug.art === 'firma' ? f.bezug.id : k?.firmaId;
    const betriebNein = !!fid && (!!firmen.get(fid)?.werbesperre || !!opts.firmaGesperrt?.(fid));
    if ((k?.werbesperre || betriebNein) && istWerblich(f)) { opts.beiSperre?.(f); continue; }
    const titel = f.bezug.art === 'chance' ? crm.chancen.find(c => c.id === f.bezug.id)?.titel : f.bezug.art === 'mandat' ? crm.mandate.find(m => m.id === f.bezug.id)?.kunde : f.bezug.art === 'event' ? crm.events.find(e => e.id === f.bezug.id)?.titel : f.bezug.art === 'firma' ? firmen.get(f.bezug.id)?.name : undefined;
    raus.push(mach({ id: f.id, virtuell: false, quelle: f.quelle, art: f.art, text: f.text, faellig: f.faellig, ...(f.uhrzeit ? { uhrzeit: f.uhrzeit } : {}), ...(f.kontaktId ? { kontaktId: f.kontaktId } : {}),
      name: k ? anzeigename(k) : titel ?? f.text, ...(firmaVon(f.kontaktId) ? { firma: firmaVon(f.kontaktId) } : {}), bezug: { ...f.bezug, ...(titel ? { titel } : {}) }, zustaendig: f.zustaendig, ...(f.verschoben ? { verschoben: f.verschoben } : {}), ...(f.terminUid ? { terminUid: f.terminUid } : {}) }));
  }
  const frei = (kontaktId: string, faellig: string) => !belegt.has(`${kontaktId}|${faellig}`);

  // 2 · nächster Schritt und Wiedervorlage am Kontakt
  for (const k of kontakte) {
    if (ausgenommen(k) || RUHT.has(k.stufe)) continue;
    const z = haeltBeziehung(k);
    if (k.naechsterSchritt && k.naechsterSchritt.datum <= bis && frei(k.id, k.naechsterSchritt.datum)) {
      raus.push(mach({ id: `v:schritt:${k.id}`, virtuell: true, quelle: 'schritt', art: 'sonstig', text: k.naechsterSchritt.text, faellig: k.naechsterSchritt.datum, kontaktId: k.id, name: anzeigename(k), ...(firmaVon(k.id) ? { firma: firmaVon(k.id) } : {}), bezug: { art: 'kontakt', id: k.id }, zustaendig: z }));
      belegt.add(`${k.id}|${k.naechsterSchritt.datum}`);
    }
    if (k.wiedervorlage && k.wiedervorlage <= bis && frei(k.id, k.wiedervorlage)) {
      raus.push(mach({ id: `v:wiedervorlage:${k.id}`, virtuell: true, quelle: 'wiedervorlage', art: 'anruf', text: 'Wiedervorlage', faellig: k.wiedervorlage, kontaktId: k.id, name: anzeigename(k), ...(firmaVon(k.id) ? { firma: firmaVon(k.id) } : {}), bezug: { art: 'kontakt', id: k.id }, zustaendig: z }));
      belegt.add(`${k.id}|${k.wiedervorlage}`);
    }
  }
  // 3 · nächster Schritt am offenen Deal
  for (const c of crm.chancen) {
    if (!OFFENE_STUFEN.includes(c.stufe) || !c.naechsterSchritt || c.naechsterSchritt.datum > bis) continue;
    const kid = c.kontaktIds[0];
    if (kid && !frei(kid, c.naechsterSchritt.datum)) continue;
    raus.push(mach({ id: `v:dealschritt:${c.id}`, virtuell: true, quelle: 'dealschritt', art: 'sonstig', text: c.naechsterSchritt.text, faellig: c.naechsterSchritt.datum, ...(kid ? { kontaktId: kid } : {}), name: kid ? nameVon(kid) : c.titel, firma: c.firma ?? (c.firmaId ? firmen.get(c.firmaId)?.name : undefined), bezug: { art: 'chance', id: c.id, titel: c.titel }, zustaendig: zustaendig(c.besitzer, 'sales') }));
    if (kid) belegt.add(`${kid}|${c.naechsterSchritt.datum}`);
  }
  // 3b · Wiedervorlage am geparkten Deal (K6a) — Pflicht beim Parken (pipeline.ts), kam aber nirgends mehr hoch.
  for (const c of dealWiedervorlagen(crm, bis)) {
    const kid = c.kontaktIds.find(id => nachId.has(id));
    if (kid && nachId.get(kid)?.eingeschraenkt) continue;
    raus.push(mach({ id: `v:dealwiedervorlage:${c.id}`, virtuell: true, quelle: 'dealwiedervorlage', art: 'sonstig', text: `Wiedervorlage: geparkter Deal „${c.titel}“${c.grund ? ` (${c.grund.slice(0, 80)})` : ''}`, faellig: c.wiedervorlage!, ...(kid ? { kontaktId: kid } : {}), name: kid ? nameVon(kid) : c.titel, firma: c.firma ?? (c.firmaId ? firmen.get(c.firmaId)?.name : undefined), bezug: { art: 'chance', id: c.id, titel: c.titel }, zustaendig: zustaendig(c.besitzer, 'sales') }));
  }
  // 4 · Nachfassen nach einem Event (binnen 48 h)
  for (const t of crm.teilnahmen.filter(t => t.status === 'da' && !t.followUpAm && !t.nachfassenVerzichtet)) {
    const ev = crm.events.find(e => e.id === t.eventId);
    if (!ev || ev.datum > heute || nachId.get(t.kontaktId)?.eingeschraenkt) continue;
    // 4.18: älter als NACHFASSEN_MAX_TAGE — kein „Nachfassen“ mehr (die Begegnung bleibt in der Event-Akte; die Kadenz übernimmt).
    if (tage(ev.datum, heute) > NACHFASSEN_MAX_TAGE) continue;
    const f = followUpBis(ev, crm.wertelisten);
    if (!frei(t.kontaktId, f)) continue;
    // Ein echtes Event-Follow-up zu diesem Gast (etwa nach „+3 Tage“) ersetzt den virtuellen Eintrag.
    if ((crm.followups ?? []).some(x => x.status === 'offen' && x.bezug.art === 'event' && x.bezug.id === ev.id && x.kontaktId === t.kontaktId)) continue;
    raus.push(mach({ id: `v:nachfassen:${t.id}`, virtuell: true, quelle: 'nachfassen', art: 'nachricht', text: nachfassText(ev), faellig: f, kontaktId: t.kontaktId, name: nameVon(t.kontaktId), ...(firmaVon(t.kontaktId) ? { firma: firmaVon(t.kontaktId) } : {}), bezug: { art: 'event', id: ev.id, titel: ev.titel }, zustaendig: t.einladenDurch ?? zustaendig(ev.zustaendig, 'event') }));
  }
  // 5 · Review am Mandat
  // Dieselbe Regel wie die Kalender-Frist (`reviewZaehlt`, F2 M1) — in Glocke/Heute führt DIESER Eintrag.
  for (const m of crm.mandate.filter(m => reviewZaehlt(m) && m.naechstesReview! <= bis)) {
    const kid = m.kontaktIds[0];
    raus.push(mach({ id: `v:review:${m.id}`, virtuell: true, quelle: 'review', art: 'termin', text: `Review „${m.kunde}“`, faellig: m.naechstesReview!, ...(kid ? { kontaktId: kid } : {}), name: kid ? nameVon(kid) : m.kunde, firma: m.kunde, bezug: { art: 'mandat', id: m.id, titel: m.kunde }, zustaendig: zustaendig(m.zustaendig, 'sales') }));
  }
  // 6 · Kadenz je Kreis: zu lange nichts gehört
  // Ein eingetragenes Meeting zählt ab seinem Tag (`wann`) — geplant setzt es „letzter Kontakt“ nicht (28.09., F1).
  for (const k of kontakte) {
    // 7.1 (08.10.): ab dem letzten Kontakt, aber nie vor Import/Anlage (`kadenzBasis`); ohne Kontakt ab der Anlage (4.14, `kadenzStart`).
    const start = kadenzStart(k, heute);
    if (ausgenommen(k) || RUHT.has(k.stufe) || !start) continue;
    const letzter = start.tag;
    const takt = taktVon(k, opts.wertelisten);
    if (!takt) continue;
    // Die Kadenz ist Ansprache, die WIR anstoßen — ein „Nein“ des Betriebs gilt für seine Leute mit (R2-4 Fund 1).
    if (k.firmaId && (firmen.get(k.firmaId)?.werbesperre || opts.firmaGesperrt?.(k.firmaId))) continue;
    const f = tagPlus(letzter, takt);
    if (f > bis || tage(f, heute) > 365) continue;
    // Hat die Person schon irgendein offenes Follow-up, braucht es keinen Kadenz-Eintrag.
    if (raus.some(x => x.kontaktId === k.id)) continue;
    raus.push(mach({ id: `v:kadenz:${k.id}`, virtuell: true, quelle: 'kadenz', art: 'anruf', text: start.ohneKontakt ? `Kreis ${k.kreis ?? '—'}: seit der Anlage vor ${tage(letzter, heute)} Tagen noch kein Kontakt (Takt ${takt} Tage)` : `Kreis ${k.kreis ?? '—'}: seit ${tage(letzter, heute)} Tagen kein Kontakt (Takt ${takt} Tage)`, faellig: f, kontaktId: k.id, name: anzeigename(k), ...(firmaVon(k.id) ? { firma: firmaVon(k.id) } : {}), bezug: { art: 'kontakt', id: k.id }, zustaendig: haeltBeziehung(k) }));
  }
  const rang: Record<Gruppe, number> = { ueberfaellig: 0, heute: 1, woche: 2, spaeter: 3 };
  return raus.sort((a, b) => rang[a.gruppe] - rang[b.gruppe] || a.faellig.localeCompare(b.faellig) || (a.uhrzeit ?? '99').localeCompare(b.uhrzeit ?? '99') || a.name.localeCompare(b.name));
}

/** Geparkte Deals mit Wiedervorlage bis `bis` (einschließlich) — die EINE Regel für Follow-ups und „Wer ist dran“ (K6a). */
export function dealWiedervorlagen(crm: Pick<CrmBestand, 'chancen'>, bis: string): CrmBestand['chancen'] {
  return crm.chancen.filter(c => c.stufe === 'geparkt' && !!c.wiedervorlage && /^\d{4}-\d{2}-\d{2}$/.test(c.wiedervorlage) && c.wiedervorlage <= bis);
}

/** Für den Filter „Alle · Meins · Malin“: gemeinsame („beide“) zählen bei jedem. */
export function fuerPerson(liste: Faellig[], person: string | null): Faellig[] {
  if (!person) return liste;
  return liste.filter(f => f.zustaendig === person || f.zustaendig === BEIDE);
}

export function zaehlen(liste: Faellig[]): Record<Gruppe, number> & { gesamt: number } {
  const z = { ueberfaellig: 0, heute: 0, woche: 0, spaeter: 0, gesamt: liste.length };
  for (const f of liste) z[f.gruppe]++;
  return z;
}

/** Pünktlichkeit: erledigte echte Follow-ups der letzten `tage` — wie viele am oder vor dem Termin? Erst ab 5 eine Quote. */
export function puenktlichkeit(followups: FollowUp[], heute: string, tageZurueck = 30): { erledigt: number; puenktlich: number; verpasst: number; quote: number | null } {
  const ab = tagPlus(heute, -tageZurueck);
  // 4.15 (08.10.): der BERLINER Tag der Erledigung (`tagVon`) — vorher der UTC-Tag (nachts bis 2 Uhr galt ein pünktliches als verspätet).
  const tagErl = (f: FollowUp) => (f.erledigtAm ? tagVon(f.erledigtAm) : '');
  const erl = followups.filter(f => f.status === 'erledigt' && tagErl(f) >= ab);
  const puenktlich = erl.filter(f => tagErl(f) <= f.faellig).length;
  const verpasst = followups.filter(f => f.status === 'verpasst' && f.faellig >= ab).length;
  const n = erl.length + verpasst;
  return { erledigt: erl.length, puenktlich, verpasst, quote: n >= 5 ? Math.round((puenktlich / n) * 100) : null };
}

/** Ein neues Follow-up aus einer Eingabe — Zuständig: Angabe, sonst wer die Beziehung hält, sonst die Person, die anlegt. */
export function neuesFollowUp(e: { id: string; bezug: { art: FollowUpBezugArt; id: string }; kontaktId?: string; art?: FollowUpArt; text: string; faellig: string; uhrzeit?: string; zustaendig?: string; quelle?: FollowUp['quelle']; anlass?: FollowUp['anlass']; notiz?: string; aufgabeId?: string; terminUid?: string }, kontakt: Kontakt | undefined, person: string, jetzt: string): FollowUp {
  return {
    id: e.id, bezug: e.bezug, ...(e.kontaktId ? { kontaktId: e.kontaktId } : {}), art: e.art ?? 'sonstig', text: e.text.trim().slice(0, 300), faellig: e.faellig,
    ...(e.uhrzeit ? { uhrzeit: e.uhrzeit } : {}), zustaendig: e.zustaendig ?? (kontakt ? haeltBeziehung(kontakt) : person), status: 'offen', quelle: e.quelle ?? 'hand', ...(e.anlass ? { anlass: e.anlass } : {}),
    ...(e.notiz ? { notiz: e.notiz.slice(0, 1000) } : {}), ...(e.aufgabeId ? { aufgabeId: e.aufgabeId } : {}), ...(e.terminUid ? { terminUid: e.terminUid } : {}), angelegt: jetzt, geaendert: jetzt,
  };
}

/** Kennung eines virtuellen Eintrags zerlegen. */
export function virtuell(id: string): { quelle: VirtuelleQuelle; ziel: string } | null {
  const m = /^v:(schritt|wiedervorlage|dealschritt|dealwiedervorlage|nachfassen|review|kadenz):(.+)$/.exec(id);
  return m ? { quelle: m[1] as VirtuelleQuelle, ziel: m[2] } : null;
}

/**
 * Der nächste Schritt einer Person zur ANZEIGE (Kopf von „Kontakt öffnen“, 08.10., Woche 2 · 4.17): das Feld am Kontakt oder — früher
 * fällig — das erste offene echte Follow-up. Eine verschobene Zusage ist seitdem ein echtes Follow-up; ohne das stünde dort „keiner“.
 */
export function naechsterSchrittVon(k: Pick<Kontakt, 'id' | 'naechsterSchritt'>, followups: readonly FollowUp[] | undefined): { text: string; datum: string } | undefined {
  const fu = (followups ?? []).filter(f => f.status === 'offen' && f.kontaktId === k.id).sort((a, b) => a.faellig.localeCompare(b.faellig))[0];
  const feld = k.naechsterSchritt;
  if (fu && (!feld || fu.faellig < feld.datum)) return { text: fu.text, datum: fu.faellig };
  return feld ? { text: feld.text, datum: feld.datum } : undefined;
}

/**
 * Die Woche der Follow-ups als KALENDERWOCHE (08.10., Woche 2 · 4.16 — vorher ein rollierendes Fenster): Montag bis Sonntag der laufenden
 * Woche (`kw`, `tage`), davor Liegengebliebenes, danach die nächste Kalenderwoche und der Rest. Rein; `montag` = Montag der Woche von `heute`.
 */
export function kalenderWoche<T extends { faellig: string }>(liste: readonly T[], heute: string): { tage: string[]; vorher: T[]; jeTag: Map<string, T[]>; naechste: T[]; spaeter: T[]; naechsteVon: string; naechsteBis: string } {
  const d = new Date(`${heute}T12:00:00Z`);
  const montag = tagPlus(heute, -((d.getUTCDay() + 6) % 7));
  const tage = Array.from({ length: 7 }, (_, i) => tagPlus(montag, i));
  const naechsteVon = tagPlus(montag, 7), naechsteBis = tagPlus(montag, 13);
  const jeTag = new Map(tage.map(t => [t, [] as T[]]));
  const vorher: T[] = [], naechste: T[] = [], spaeter: T[] = [];
  for (const f of liste) {
    if (f.faellig < montag) vorher.push(f);
    else if (f.faellig <= tage[6]) jeTag.get(f.faellig)!.push(f);
    else if (f.faellig <= naechsteBis) naechste.push(f);
    else spaeter.push(f);
  }
  return { tage, vorher, jeTag, naechste, spaeter, naechsteVon, naechsteBis };
}
