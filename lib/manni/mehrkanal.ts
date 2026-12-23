// ─── Manni — Mehrkanal-Ablauf je Leadgruppe (19.12. spät; rein, getestet) ───────────────────────────────────────────────────────────
// Wunsch des Inhabers (19.12.): „mehrere Leadgruppen über mehrere Kanäle angehen … z. B. LinkedIn vernetzen, dann anrufen, dann Mail schicken, dann
// LinkedIn-Nachricht — dass diese Abläufe da reinkommen und wir die Touchpoints reinbekommen.“
// Kein neuer Bestand, kein neuer Motor: aus einer Leadgruppe (= gespeichertes SEGMENT der Kartei) und einer Schrittfolge wird EINE Kampagne mit
// Sequenz des vorhandenen Kampagnen-Motors (Kanal „mix“). Der Motor macht daraus je Person und Schritt:
//   · Mail     → einen Entwurf im Mail-Stapel der Kampagne (gesendet erst nach Freigabe; rote Ampel → übersprungen, gelbe → nur einzeln),
//   · Anruf    → ein Follow-up „Anrufen“ (ohne Nummer bzw. bei roter Ampel übersprungen),
//   · LinkedIn → ein Follow-up „LinkedIn“ (rote Ampel: „vernetzen (ohne Werbebotschaft)“).
// LinkedIn und Instagram werden NIE automatisch bedient: der Follow-up-Schritt ist ein Touchpoint für den Menschen — Manni öffnet das Profil
// (`extern_oeffnen`), die Person klickt dort selbst und hakt in der Follow-up-Runde ab (Aktivität am Kontakt über /api/crm/followup).
// Instagram (19.12. spät): Schritt `instagram_nachricht` → Kanal „instagram“ des Motors = ein Follow-up „Instagram: Profil öffnen und selbst schreiben/folgen“
// (nie automatisch gesendet, wie LinkedIn). Die alte Eingabe `instagram` gilt als `instagram_nachricht`.
// Diese Datei rechnet nur: Eingabe → Sequenz, Leadgruppe → Zielliste mit Ausschlüssen und Erreichbarkeit je Schritt, Karte lesen/schreiben.

import type { Kontakt } from '@/lib/make-one/crm';
import type { CrmBestand, Segment, SequenzSchritt } from '@/lib/crm/typen';
import { kontextAus, imSegment } from '@/lib/crm/segmente';
import { kanalStatus } from '@/lib/crm/recht';
import { alleAdressen, emailsVon, hauptAdresse } from '@/lib/crm/emails';
import { istEnde, sequenzPruefen, sequenzSaeubern, SEQUENZ_GRENZEN } from '@/lib/crm/sequenz';
import { suchNorm } from '@/lib/text/such-norm';
import { POSTFACH_ID } from '@/lib/postfach/typen';
import { herkunftEtikett, istGeschaeftlich, KALT_RISIKO_TEXT, KALT_GRENZEN, KALT_MAILS_MAX } from '@/lib/crm/kampagnen-reihe';
import { widerrufen } from './kampagne-aus-gespraechen';

export const MK_WERKZEUG = 'mehrkanal_ablauf_vorbereiten';
export const MK_GRUPPE = 'markttraktion';
/** Grenzen der Karte — darüber wird abgelehnt (nie gekürzt). `ziele` = eine Freigabe des Kampagnen-Motors. */
export const MK = { name: 120, ziel: 300, schritte: 8, tag: 90, ziele: 200, text: 4000, betreff: 200, leitfaden: 1200, jeTag: SEQUENZ_GRENZEN.neuJeTag, jeTagVorgabe: 10 } as const;

export const MK_SCHRITT_ARTEN = ['linkedin_vernetzen', 'anruf', 'mail', 'linkedin_nachricht', 'instagram_nachricht'] as const;
export type MkSchrittArt = typeof MK_SCHRITT_ARTEN[number];
const ART_KURZ: Record<MkSchrittArt, string> = { linkedin_vernetzen: 'lv', linkedin_nachricht: 'ln', anruf: 'a', mail: 'm', instagram_nachricht: 'ig' };
export const MK_ART_NAME: Record<MkSchrittArt, string> = { linkedin_vernetzen: 'LinkedIn vernetzen', linkedin_nachricht: 'LinkedIn-Nachricht', anruf: 'Anruf', mail: 'Mail', instagram_nachricht: 'Instagram' };

/** Wie ein Instagram-Schritt wirkt — steht so in der Werkzeug-Beschreibung (Name aus der Zeit, als er noch abgelehnt wurde; nicht umbenannt). */
export const MK_INSTAGRAM_LUECKE = 'Instagram-Schritt (art instagram_nachricht) wird je Person ein Follow-up „Instagram: Profil öffnen und selbst schreiben/folgen“ — nie automatisch gesendet: Manni öffnet das Profil („öffne Instagram von …“), die Person schreibt bzw. folgt dort selbst und hakt ab.';

/** Fester Leitfaden der Touchpoint-Schritte — so steht es im Follow-up, das der Motor anlegt. */
const LEIT: Record<'linkedin_vernetzen' | 'linkedin_nachricht' | 'anruf' | 'instagram_nachricht', string> = {
  linkedin_vernetzen: 'LinkedIn vernetzen — nie automatisch: Manni öffnet das Profil („öffne LinkedIn …“), du fragst dort selbst an (ohne Werbebotschaft). Danach in der Follow-up-Runde „Erledigt“.',
  linkedin_nachricht: 'LinkedIn-Nachricht — nie automatisch: Manni öffnet LinkedIn, du schreibst dort selbst (ohne Einwilligung nur persönlich, keine Werbung). Danach „Erledigt“.',
  instagram_nachricht: 'Instagram — nie automatisch: Manni öffnet das Profil („öffne Instagram von …“), du schreibst bzw. folgst dort selbst (keine Werbung ohne Einwilligung). Danach „Erledigt“.',
  anruf: 'Anruf — Manni öffnet die Nummer („ruf … an“), Ergebnis danach in der Follow-up-Runde festhalten.',
};

export interface MkSchritt { tag: number; art: MkSchrittArt; id: string }
export interface MkReihe { sequenz: SequenzSchritt[]; plan: MkSchritt[] }
type Fehler = { ok: false; klasse: 'eingabe' | 'grenze'; fehler: string };

const einzeilig = (v: unknown): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '');
const absatz = (v: unknown): string => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim() : '');

/** Name und Ziel der Kampagne. Rein. */
export function mkKopf(i: Record<string, unknown>): { ok: true; name: string; ziel: string } | Fehler {
  const name = einzeilig(i.name), ziel = einzeilig(i.ziel);
  if (!name) return { ok: false, klasse: 'eingabe', fehler: 'name fehlt — ein kurzer eigener Name der Kampagne (ohne Namen Dritter).' };
  if (name.length > MK.name) return { ok: false, klasse: 'grenze', fehler: `name: höchstens ${MK.name} Zeichen.` };
  if (ziel.length > MK.ziel) return { ok: false, klasse: 'grenze', fehler: `ziel: höchstens ${MK.ziel} Zeichen.` };
  return { ok: true, name, ziel };
}

/**
 * Die Schrittfolge → Sequenz des Motors. `tag` = Tage ab dem Start (je Person ab ihrem Start), sortiert nach Tag, am selben Tag in der genannten
 * Reihenfolge. Mail: Betreff + Text Pflicht (Wortlaut, so wie er hinausgeht). LinkedIn/Anruf: fester Leitfaden + optional eigener (`leitfaden`,
 * bei LinkedIn-/Instagram-Nachricht auch `text` = Text zum Kopieren). Instagram → Kanal „instagram“ (nur Follow-up). Rein.
 */
export function mkReiheAus(i: Record<string, unknown>): { ok: true; r: MkReihe } | Fehler {
  const nein = (fehler: string, klasse: Fehler['klasse'] = 'eingabe'): Fehler => ({ ok: false, klasse, fehler });
  const roh = Array.isArray(i.schritte) ? i.schritte : [];
  if (!roh.length) return nein('schritte fehlt — z. B. [{ tag: 0, art: "linkedin_vernetzen" }, { tag: 3, art: "anruf" }, { tag: 5, art: "mail", betreff, text }, { tag: 10, art: "linkedin_nachricht" }].');
  if (roh.length > MK.schritte) return nein(`Höchstens ${MK.schritte} Schritte in einem Ablauf.`, 'grenze');
  const liste: { tag: number; art: MkSchrittArt; betreff?: string; text?: string; leitfaden?: string; nr: number }[] = [];
  for (const [n, x] of roh.entries()) {
    const o = x && typeof x === 'object' ? x as Record<string, unknown> : {};
    const wo = `Schritt ${n + 1}`;
    if (!(typeof o.tag === 'number' && Number.isInteger(o.tag) && o.tag >= 0 && o.tag <= MK.tag)) return nein(`${wo}: tag fehlt (ganze Zahl von 0 bis ${MK.tag}, Tage ab dem Start).`);
    const artRoh = o.art === 'instagram' ? 'instagram_nachricht' : o.art; // alte Eingabe „instagram“ gilt weiter
    if (!MK_SCHRITT_ARTEN.includes(artRoh as MkSchrittArt)) return nein(`${wo}: art ist eine von ${MK_SCHRITT_ARTEN.join(' · ')}.`);
    const art = artRoh as MkSchrittArt;
    const leit = absatz(o.leitfaden);
    if (leit.length > MK.leitfaden) return nein(`${wo}: leitfaden höchstens ${MK.leitfaden} Zeichen.`, 'grenze');
    if (art === 'mail') {
      const betreff = einzeilig(o.betreff), text = absatz(o.text);
      if (!betreff || !text) return nein(`${wo}: Mail braucht betreff und text — der Wortlaut, so wie er hinausgehen soll.`);
      if (betreff.length > MK.betreff || text.length > MK.text) return nein(`${wo}: Betreff höchstens ${MK.betreff}, Text höchstens ${MK.text} Zeichen.`, 'grenze');
      if (leit) return nein(`${wo}: eine Mail hat keinen Leitfaden — nur betreff und text.`);
      liste.push({ tag: o.tag, art, betreff, text, nr: n });
      continue;
    }
    if (o.betreff !== undefined) return nein(`${wo}: betreff gibt es nur bei einer Mail.`);
    const text = absatz(o.text);
    if (text && art !== 'linkedin_nachricht' && art !== 'instagram_nachricht') return nein(`${wo}: text gibt es nur bei Mail, LinkedIn- und Instagram-Nachricht (dort als Text zum Kopieren) — für Notizen leitfaden.`);
    if (text.length > MK.leitfaden) return nein(`${wo}: text höchstens ${MK.leitfaden} Zeichen.`, 'grenze');
    const leitfaden = [LEIT[art], leit ? `Notiz: ${leit}` : '', text ? `Text zum Kopieren (du sendest selbst):\n${text}` : ''].filter(Boolean).join('\n\n');
    liste.push({ tag: o.tag, art, leitfaden, nr: n });
  }
  liste.sort((a, b) => a.tag - b.tag || a.nr - b.nr);
  const zaehler: Record<string, number> = {};
  let vor = 0;
  const schritte: SequenzSchritt[] = [];
  const plan: MkSchritt[] = [];
  for (const x of liste) {
    const id = `${ART_KURZ[x.art]}${(zaehler[x.art] = (zaehler[x.art] ?? 0) + 1)}`;
    const kanal = x.art === 'mail' ? 'mail' : x.art === 'anruf' ? 'anruf' : x.art === 'instagram_nachricht' ? 'instagram' : 'linkedin';
    schritte.push({ id, tagAbstand: x.tag - vor, kanal, ...(x.betreff ? { betreff: x.betreff } : {}), ...(x.text && x.art === 'mail' ? { text: x.text } : {}), ...(x.leitfaden ? { leitfaden: x.leitfaden } : {}) });
    plan.push({ tag: x.tag, art: x.art, id });
    vor = x.tag;
  }
  const f = sequenzPruefen(schritte);
  if (f.length) return nein(f.map(x => x.text).join(' '), f.some(x => x.status === 413) ? 'grenze' : 'eingabe');
  const sequenz = sequenzSaeubern(schritte);
  // Die Säuberung darf nichts verändert haben — sonst stünde im Motor ein anderer Wortlaut als auf der Karte.
  const gleich = (a: SequenzSchritt, b: SequenzSchritt) => a.id === b.id && a.kanal === b.kanal && a.tagAbstand === b.tagAbstand && (a.betreff ?? '') === (b.betreff ?? '') && (a.text ?? '') === (b.text ?? '') && (a.leitfaden ?? '') === (b.leitfaden ?? '');
  if (!sequenz || sequenz.length !== schritte.length || sequenz.some((s, n) => !gleich(s, schritte[n]))) return nein('Die Schrittfolge ließ sich nicht unverändert übernehmen (Zeichen oder Länge eines Textes) — bitte die Texte prüfen.');
  return { ok: true, r: { sequenz, plan } };
}

/** Die Leadgruppe: ein gespeichertes Segment (Kennung oder eindeutiger Name, nicht archiviert/gelöscht). Rein. */
export function segmentFinden(segmente: readonly Segment[] | undefined, hinweis: unknown): { ok: true; s: Segment } | { ok: false; klasse: 'eingabe' | 'nicht_gefunden'; fehler: string } {
  const h = einzeilig(hinweis);
  const aktiv = (segmente ?? []).filter(s => !s.archiviertAm && !s.geloeschtAm);
  if (!h) return { ok: false, klasse: 'eingabe', fehler: `leadgruppe fehlt — ein Segment der Kartei (Kennung oder Name)${aktiv.length ? `: ${aktiv.slice(0, 12).map(s => `${s.id} „${s.name}“`).join(' · ')}` : '. Es gibt noch keins — anlegen unter Markttraktion › Marketing › Segmente.'}` };
  const genau = aktiv.find(s => s.id === h);
  if (genau) return { ok: true, s: genau };
  const n = suchNorm(h);
  const treffer = aktiv.filter(s => suchNorm(s.name) === n);
  const teil = treffer.length ? treffer : aktiv.filter(s => suchNorm(s.name).includes(n));
  if (teil.length === 1) return { ok: true, s: teil[0] };
  if (teil.length > 1) return { ok: false, klasse: 'eingabe', fehler: `leadgruppe ist nicht eindeutig: ${teil.map(s => s.id).join(', ')} — bitte mit Kennung.` };
  return { ok: false, klasse: 'nicht_gefunden', fehler: `Kein Segment „${h.slice(0, 80)}“ — vorhanden: ${aktiv.slice(0, 12).map(s => `${s.id} „${s.name}“`).join(' · ') || 'keins'}.` };
}

/** Warum eine Person der Leadgruppe nicht in den Ablauf kommt — in dieser Reihenfolge geprüft. */
export const MK_AUSSCHLUSS = {
  werbesperre: 'Werbesperre (Person oder Betrieb) — kein Schritt der Kampagne; „öffnen“ auf Zuruf geht, mit Hinweis',
  kennung: 'ältere Kennung (erst Kennungs-Umzug)',
  kreis: 'engster Kreis (A) — die Reihe enthält Mails, die gehen dort nie automatisch',
  laeuft: 'läuft schon in einer anderen Reihe',
} as const;
export type MkGrund = keyof typeof MK_AUSSCHLUSS;

export interface MkErreichbar { ja: number; einzeln: number; nein: number }
/** 23.12. (Kaltakquise): wie viele nur als Kalt-Mail dabei sind (nicht grüne Ampel, geschäftliche Adresse, kein Widerruf) — mit Herkunft. */
export interface MkKalt { anzahl: number; herkunft: Record<string, number> }
export interface MkZiele { ids: string[]; kandidaten: number; ausschluss: Partial<Record<MkGrund, number>>; je: Partial<Record<MkSchritt['art'], MkErreichbar>>; kalt?: MkKalt }

const KENNUNG_NEU = /^c-[a-z0-9-]{4,60}$/;

/** Der Grund, warum eine Person (schon in der Leadgruppe) nicht hinein darf — `null` = darf. Geprüft beim Vorbereiten UND beim Klick. Rein. */
export function mkGrund(k: Kontakt, crm: Pick<CrmBestand, 'firmen' | 'kampagnen'>, mitMail: boolean, ohneKampagne?: string): MkGrund | null {
  const firma = k.firmaId ? crm.firmen.find(f => f.id === k.firmaId) : undefined;
  if (k.werbesperre || firma?.werbesperre) return 'werbesperre';
  if (!KENNUNG_NEU.test(k.id)) return 'kennung';
  if (mitMail && k.kreis === 'A') return 'kreis';
  if (crm.kampagnen.some(c => c.id !== ohneKampagne && c.status === 'aktiv' && !c.geloeschtAm && !!c.sequenz?.length && (c.zielStaende ?? []).some(s => s.art === 'kontakt' && s.id === k.id && !istEnde(s)))) return 'laeuft';
  return null;
}

/**
 * Leadgruppe → Zielliste. Kandidaten = Personen im Segment (die Werbesperre wird dafür nur zum ZÄHLEN ausgeblendet — hinein kommt sie nie);
 * Art.-18-Personen trägt die Sicht gar nicht. Dazu je Schritt-Art, bei wie vielen der Schritt wirklich entsteht (Ampel und Daten wie der Motor):
 * Mail grün = ja, gelb = einzeln (nur Einzelfreigabe), rot/keine Adresse = übersprungen · Anruf mit Nummer und nicht rot · LinkedIn vernetzen immer ·
 * LinkedIn-Nachricht bei roter Ampel nur „vernetzen“ (zählt als einzeln). Rein.
 */
export function mkZiele(kontakte: readonly Kontakt[], crm: CrmBestand, seg: Pick<Segment, 'kriterien'>, heute: string, plan: readonly MkSchritt[], ohneKampagne?: string, opt: { kalt?: boolean } = {}): MkZiele {
  const ctx = kontextAus(crm, heute);
  // Zum ZÄHLEN der Werbesperre (Person UND Betrieb) prüft das Segment ohne Sperre — hinein kommt so jemand nie (`mkGrund` sperrt ihn danach).
  const ctxOhneSperre = { ...ctx, firmen: new Map(Array.from(ctx.firmen, ([id, f]) => [id, f.werbesperre ? { ...f, werbesperre: undefined } : f] as const)) };
  const mitMail = plan.some(p => p.art === 'mail');
  const arten = Array.from(new Set(plan.map(p => p.art)));
  const raus: Partial<Record<MkGrund, number>> = {};
  const je: Partial<Record<MkSchritt['art'], MkErreichbar>> = {};
  const ids: string[] = [];
  let kandidaten = 0;
  const kalt: MkKalt = { anzahl: 0, herkunft: {} };
  for (const k of kontakte) {
    const ohneSperre = k.werbesperre ? { ...k, werbesperre: undefined } : k;
    if (!imSegment(ohneSperre as Kontakt, seg.kriterien, ctxOhneSperre)) continue;
    kandidaten++;
    const g = mkGrund(k, crm, mitMail, ohneKampagne);
    if (g) { raus[g] = (raus[g] ?? 0) + 1; continue; }
    ids.push(k.id);
    const firma = k.firmaId ? ctx.firmen.get(k.firmaId) : undefined;
    const rk = { hatMandat: ctx.mitMandat.has(k.id), hatChance: ctx.mitChance.has(k.id), ...(firma ? { firma } : {}) };
    let kaltGezaehlt = false;
    for (const a of arten) {
      const z = (je[a] ??= { ja: 0, einzeln: 0, nein: 0 });
      if (a === 'linkedin_vernetzen' || a === 'instagram_nachricht') { z.ja++; continue; } // Follow-up entsteht immer (kein Versand, keine Ampel)
      if (a === 'anruf') { if ((k.telefon || k.sms) && kanalStatus(k, 'telefon', rk).farbe !== 'rot') z.ja++; else z.nein++; continue; }
      if (a === 'linkedin_nachricht') { if (kanalStatus(k, 'linkedin', rk).farbe === 'rot') z.einzeln++; else z.ja++; continue; }
      const adresse = (hauptAdresse(emailsVon(k))?.adresse ?? '').trim().toLowerCase();
      const ok = !!adresse && alleAdressen(k).includes(adresse) && !(k.mailUnzustellbar ?? []).some(u => (u.adresse ?? '').trim().toLowerCase() === adresse);
      const f = ok ? kanalStatus(k, 'mail', rk).farbe : 'rot';
      // Kalt-Mail auf eigenes Risiko: dieselbe Regel wie die Kampagne aus Gesprächen (geschäftliche Adresse, kein Widerruf; Werbesperre/Art. 18 sind schon draußen).
      if (f !== 'gruen' && ok && mkKaltDrin(k, adresse, opt.kalt)) {
        z.ja++;
        if (!kaltGezaehlt) { kaltGezaehlt = true; kalt.anzahl++; const h = herkunftEtikett(k.herkunft); kalt.herkunft[h] = (kalt.herkunft[h] ?? 0) + 1; }
        continue;
      }
      if (f === 'gruen') z.ja++; else if (f === 'gelb') z.einzeln++; else z.nein++;
    }
  }
  return { ids, kandidaten, ausschluss: raus, je, ...(opt.kalt ? { kalt } : {}) };
}

/** Bleibt die Person trotz nicht grüner Mail-Ampel als Kalt-Mail drin? Nur mit `kalt`, geschäftliche Adresse, nichts widerrufen. Rein. */
export const mkKaltDrin = (k: Kontakt, adresse: string, kalt: boolean | undefined): boolean => !!kalt && istGeschaeftlich(adresse) && !widerrufen(k);

/**
 * Grenzen einer Kalt-Reihe im Mehrkanal-Ablauf (23.12.): höchstens `KALT_MAILS_MAX` Mails, neu je Tag höchstens die Kalt-Grenze je Kampagne der Instanz
 * (Motor-Einstellungen, Vorgabe 30) — darüber abgelehnt, nie gekürzt. Rein; `null` = passt.
 */
export function mkKaltPruefen(mails: number, jeTag: number, grenzeJeKampagne: number): { klasse: 'eingabe' | 'grenze'; fehler: string } | null {
  if (!mails) return { klasse: 'eingabe', fehler: 'kalt gilt nur für Mails — der Ablauf hat keinen Mail-Schritt (LinkedIn/Anruf sind ohnehin Touchpoints für dich).' };
  if (mails > KALT_MAILS_MAX) return { klasse: 'grenze', fehler: `Eine Kalt-Reihe hat höchstens ${KALT_MAILS_MAX} Mails (erste Mail + drei Nachfass-Mails).` };
  if (jeTag > grenzeJeKampagne) return { klasse: 'grenze', fehler: `je_tag ${jeTag} liegt über der Kalt-Grenze je Kampagne (${grenzeJeKampagne} am Tag, höchstens ${KALT_GRENZEN.max}; ändern: Kampagnen-Einstellungen, Inhaber).` };
  return null;
}

/** Was an der Karte einer Kalt-Reihe steht — die Leitplanken des Inhabers wörtlich. Rein. */
export function mkKaltText(k: MkKalt, jeTag: number, grenzeGesamt: number): string {
  const her = Object.entries(k.herkunft).map(([h, n]) => `${h} (${n})`).join(', ');
  return `${KALT_RISIKO_TEXT.toUpperCase()}: ${k.anzahl} Empfänger ohne Einwilligung (nur geschäftliche Adressen)${her ? ` — Herkunft: ${her}` : ''} · Tageslimit ${jeTag} je Tag für diese Kampagne, ${grenzeGesamt} für alle Kalt-Mails · jede Mail mit Abmeldelink · Antwort, Widerspruch, Abmeldung, Werbesperre oder Art. 18 stoppen sofort · die Kampagne trägt den Vermerk „${KALT_RISIKO_TEXT}“`;
}

export function mkAusschlussText(a: Partial<Record<MkGrund, number>>, eingeschraenkt: number): string {
  const t = (Object.keys(MK_AUSSCHLUSS) as MkGrund[]).filter(g => a[g]).map(g => `${a[g]} × ${MK_AUSSCHLUSS[g]}`);
  if (eingeschraenkt) t.push(`${eingeschraenkt} eingeschränkte Kontakte (Art. 18) zählen nirgends mit`);
  return t.join(' · ') || 'niemand';
}

/** Je Schritt in eigenen Worten, bei wie vielen er entsteht. Rein. */
export function mkErreichbarText(plan: readonly MkSchritt[], je: MkZiele['je']): string {
  return plan.map(p => {
    const z = je[p.art] ?? { ja: 0, einzeln: 0, nein: 0 };
    const zusatz = p.art === 'mail' ? `${z.einzeln ? `, ${z.einzeln} nur einzeln (gelbe Ampel)` : ''}${z.nein ? `, ${z.nein} übersprungen (keine Rechtsgrundlage/Adresse)` : ''}`
      : p.art === 'anruf' ? (z.nein ? `, ${z.nein} übersprungen (keine Nummer/rote Ampel)` : '')
        : p.art === 'linkedin_nachricht' ? (z.einzeln ? `, ${z.einzeln} nur vernetzen (ohne Einwilligung keine Werbebotschaft)` : '') : '';
    return `Tag ${p.tag} ${MK_ART_NAME[p.art]}: ${z.ja}${zusatz}`;
  }).join(' → ');
}

// ── Die Karte ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface MkKarte {
  name: string; ziel: string; segment: string; segmentName: string; kontakte: string[]; ausschluss: string; erreichbar: string;
  sequenz: SequenzSchritt[]; plan: MkSchritt[]; jeTag: number; postfach?: string; postfachName?: string;
  /** 23.12.: Kalt-Reihe auf eigenes Risiko (nur mit Schalter) — Zahl + Herkunft + Grenze gesamt; die ganze Reihe wird mit dem Klick vorab freigegeben. */
  kalt?: MkKalt & { gesamt: number };
}

export const mehrkanalMarke = (karteId: string): string => `Mehrkanal-Ablauf vorbereitet · Karte ${karteId}`;
export const kampagneZurMkKarte = (kampagnen: readonly { id: string; notiz?: string; geloeschtAm?: string }[], karteId: string): string | null =>
  kampagnen.find(k => !k.geloeschtAm && (k.notiz ?? '').includes(mehrkanalMarke(karteId)))?.id ?? null;

const KLICK = 'Der Klick legt die Kampagne an und startet die Reihe; Mails des ersten Schritts werden mit freigegeben (nur grüne Ampel), spätere brauchen je Schritt einen Klick. LinkedIn und Anrufe werden Follow-ups in der Follow-up-Runde — Manni öffnet dort das Profil bzw. die Nummer, du klickst selbst und hakst ab. Nichts geht automatisch auf LinkedIn oder Instagram.';

const KLICK_KALT = 'Der Klick legt die Kampagne an und gibt die GANZE Mail-Reihe vorab frei (Wortlaut oben, so wie er hinausgeht) — spätere Mails gehen zum Zeitplan nur, solange Wortlaut, Empfänger und Postfach gleich bleiben, keine Antwort kam und der Schalter „Automatische Kampagnen-Reihen“ an ist. LinkedIn und Anrufe werden Follow-ups — nie automatisch.';

export function mkNachher(k: MkKarte): string {
  return [
    `Kampagne „${k.name}“ (mehrere Kanäle)${k.ziel ? ` — Ziel: ${k.ziel}` : ''}`,
    `Leadgruppe: Segment „${k.segmentName}“ (${k.segment}) · ${k.kontakte.length} ${k.kontakte.length === 1 ? 'Person' : 'Personen'}, neu je Tag höchstens ${k.jeTag}`,
    `Nicht dabei: ${k.ausschluss}`,
    `Schritte (je Person ab ihrem Start): ${k.erreichbar}`,
    ...k.sequenz.filter(s => s.kanal === 'mail').map(s => `Mail ${s.id} — Betreff: ${s.betreff} — Text: ${s.text}`),
    ...(k.postfachName ? [`Absender der Mails: ${k.postfachName}`] : []),
    ...(k.kalt ? [mkKaltText(k.kalt, k.jeTag, k.kalt.gesamt), KLICK_KALT] : [KLICK]),
  ].join(' · ');
}

export function mkEingabe(k: MkKarte): Record<string, unknown> {
  return {
    _art: 'mehrkanal', _name: k.name, _ziel: k.ziel, _segment: k.segment, _segmentName: k.segmentName, _kontakte: k.kontakte, _ausschluss: k.ausschluss, _erreichbar: k.erreichbar,
    _sequenz: k.sequenz, _plan: k.plan, _jeTag: k.jeTag, ...(k.postfach ? { _postfach: k.postfach, _postfachName: k.postfachName ?? '' } : {}),
    ...(k.kalt ? { _kalt: k.kalt } : {}),
  };
}

const txt = (v: unknown): string => (typeof v === 'string' ? v : '');
const SEG = /^[a-z0-9][a-z0-9-]{1,80}$/i;

/** Die Karte aus dem Stapel zurück — streng; fehlt etwas oder passt eine Kennung nicht, `null` (nichts wird ausgeführt). Rein. */
export function mkKarteLesen(v: { eingabe?: Record<string, unknown> | null }): MkKarte | null {
  const e = v.eingabe ?? {};
  if (e._art !== 'mehrkanal') return null;
  const kontakte = Array.isArray(e._kontakte) ? e._kontakte.filter((x): x is string => typeof x === 'string' && KENNUNG_NEU.test(x)) : [];
  if (!kontakte.length || kontakte.length !== (e._kontakte as unknown[]).length || kontakte.length > MK.ziele) return null;
  const sequenz = sequenzSaeubern(e._sequenz);
  const plan = Array.isArray(e._plan) ? e._plan as MkSchritt[] : [];
  if (!sequenz?.length || plan.length !== sequenz.length || plan.some((p, n) => !p || p.id !== sequenz[n].id)) return null;
  const jeTag = Number(e._jeTag);
  if (!Number.isInteger(jeTag) || jeTag < 1 || jeTag > MK.jeTag) return null;
  const mitMail = sequenz.some(s => s.kanal === 'mail');
  if (mitMail !== POSTFACH_ID.test(txt(e._postfach))) return null;
  if (!txt(e._name) || !SEG.test(txt(e._segment))) return null;
  const kalt = mkKaltLesen(e._kalt);
  if (e._kalt !== undefined && (!kalt || !mitMail)) return null;
  return {
    name: txt(e._name), ziel: txt(e._ziel), segment: txt(e._segment), segmentName: txt(e._segmentName), kontakte, ausschluss: txt(e._ausschluss), erreichbar: txt(e._erreichbar),
    sequenz, plan, jeTag, ...(mitMail ? { postfach: txt(e._postfach), postfachName: txt(e._postfachName) } : {}),
    ...(kalt ? { kalt } : {}),
  };
}

const mkKaltLesen = (v: unknown): (MkKalt & { gesamt: number }) | null => {
  const o = v && typeof v === 'object' ? v as Record<string, unknown> : null;
  if (!o || !Number.isInteger(o.anzahl) || (o.anzahl as number) < 0 || !Number.isInteger(o.gesamt) || (o.gesamt as number) < 1) return null;
  const h = o.herkunft && typeof o.herkunft === 'object' ? Object.fromEntries(Object.entries(o.herkunft as Record<string, unknown>).filter(([, n]) => Number.isInteger(n)).map(([x, n]) => [x.slice(0, 60), n as number])) : {};
  return { anzahl: o.anzahl as number, herkunft: h, gesamt: o.gesamt as number };
};
