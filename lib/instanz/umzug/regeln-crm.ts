// ─── Privat-Umzug: Kartei, CRM, Gesellschaften, Unterlagen, Sperrliste (rein) ─────────────────────────────────────────────
// Kunden NUR der Selbstständigkeit ziehen ganz um. Kunden mit Mandaten auf beiden Seiten: privat nur die Rechnungsdaten (Name, Anschrift,
// Ansprechpartner, Mandat der Selbstständigkeit) — Verlauf, Deals und Notizen bleiben im Business.

import { createHash, createHmac } from 'node:crypto';
import { identitaetsMerkmale } from '@/lib/make-one/crm';
import { einheitPrivat } from './kontext';
import { objektEintraege, objektTeilen, type Ziel } from './hilfen';
import { istObj, liste, text, type Kontext, type Regel, type Seite, type Teilung } from './typen';

const nimm = (o: Record<string, unknown>, felder: readonly string[]) => Object.fromEntries(felder.filter(f => o[f] !== undefined).map(f => [f, o[f]]));

/** Rechnungsdaten einer Firma, die auf beiden Seiten Kunde ist. */
export const FIRMA_RECHNUNGSDATEN = ['id', 'name', 'rechtsform', 'rolle', 'adresse', 'stadt', 'email', 'telefon', 'zahlung', 'kundennummer'] as const;
/** Ansprechpartner (Rechnungsdaten) einer Person, die mit beiden Seiten verbunden ist — Pflichtfelder der Kartei ohne Verlauf. */
export const KONTAKT_RECHNUNGSDATEN = ['id', 'anrede', 'titel', 'vorname', 'nachname', 'email', 'emails', 'telefon', 'mobil', 'position', 'firma', 'firmaId',
  'werbesperre', 'eingeschraenkt', 'eignung', 'prio', 'stufe', 'importiertAm', 'geaendertAm'] as const;

export function firmaSchlank(f: Record<string, unknown>): Record<string, unknown> {
  return { rolle: 'kunde', ...nimm(f, FIRMA_RECHNUNGSDATEN) };
}
export function kontaktSchlank(k: Record<string, unknown>, ctx: Kontext): Record<string, unknown> {
  const s = nimm(k, KONTAKT_RECHNUNGSDATEN);
  // Nur die Stationen bei Firmen, die in die private Instanz kommen.
  const st = liste(k.stationen).filter(x => ctx.firmenNurKdc.has(text(x.firmaId) ?? '') || ctx.firmenBeide.has(text(x.firmaId) ?? ''));
  return { eignung: 'offen', prio: 'mittel', stufe: 'kontakt', ...s, aktivitaeten: [], ...(st.length ? { stationen: st } : {}) };
}

const firmaZiel = (f: Record<string, unknown>, ctx: Kontext): Ziel => {
  const id = text(f.id) ?? '';
  return ctx.firmenNurKdc.has(id) ? 'privat' : ctx.firmenBeide.has(id) ? 'beide' : 'business';
};
const kontaktZiel = (id: string | undefined, ctx: Kontext): Ziel =>
  !id ? 'business' : ctx.kontakteNurKdc.has(id) ? 'privat' : ctx.kontakteBeide.has(id) ? 'beide' : 'business';

/** Follow-up: Bezug der Selbstständigkeit → privat; ohne Bezug nach der Person (nur ganz privat umgezogene). */
function followupZiel(f: Record<string, unknown>, ctx: Kontext): Ziel {
  const b = istObj(f.bezug) ? f.bezug : {};
  const id = text(b.id) ?? '';
  if (ctx.kdcMandate.has(id) || ctx.kdcChancen.has(id) || ctx.kdcAngebote.has(id)) return 'privat';
  if (!text(b.art) || b.art === 'kontakt') return kontaktZiel(text(f.kontaktId) ?? (b.art === 'kontakt' ? id : undefined), ctx) === 'privat' ? 'privat' : 'business';
  return 'business';
}

const AUF_BEIDE = new Set(['wertelisten', 'lauf', 'kundennummern']);
const gesellschaftZiel = (e: Record<string, unknown>): Ziel => (einheitPrivat(e.gesellschaft) ? 'privat' : 'business');

export const crm: Regel = {
  id: 'crm',
  teilen(roh, ctx) {
    const t = objektTeilen(roh, {
      mandate: gesellschaftZiel, chancen: gesellschaftZiel, angebote: gesellschaftZiel, leistungen: gesellschaftZiel,
      firmen: e => firmaZiel(e, ctx),
      followups: e => followupZiel(e, ctx),
    }, {
      uebrige: k => (AUF_BEIDE.has(k) ? 'beide' : 'business'),
      umformen: { firmen: (e, s) => (s === 'privat' && ctx.firmenBeide.has(text(e.id) ?? '') ? firmaSchlank(e) : e) },
    });
    // Alle übrigen Listen (Events, Kampagnen, Segmente …) bleiben im Business — im Privat als leere Liste, damit der Bestand die Form behält.
    if (istObj(roh) && istObj(t.privat)) for (const [k, v] of Object.entries(roh)) if (Array.isArray(v) && !(k in t.privat)) (t.privat as Record<string, unknown>)[k] = [];
    return t;
  },
  eintraege: objektEintraege,
};

export const kontakte: Regel = {
  id: 'kontakte',
  teilen: (roh, ctx) => objektTeilen(roh, { kontakte: e => kontaktZiel(text(e.id), ctx) }, {
    umformen: { kontakte: (e, s) => (s === 'privat' && ctx.kontakteBeide.has(text(e.id) ?? '') ? kontaktSchlank(e, ctx) : e) },
  }),
  eintraege: objektEintraege,
};

export const gesellschaften: Regel = {
  id: 'gesellschaften',
  teilen: roh => objektTeilen(roh, { gesellschaften: e => (einheitPrivat(e.id) ? 'privat' : 'business') }),
  eintraege: objektEintraege,
};

/** CRM-Unterlagen folgen ihrem Bezug (Mandat, Deal, Angebot, Rechnung der Selbstständigkeit; Person/Firma ganz umgezogen). */
export function crmDateiZiel(e: Record<string, unknown>, ctx: Kontext): Ziel {
  const ja = (s: Set<string>, k: string) => !!text(e[k]) && s.has(e[k] as string);
  if (einheitPrivat(e.gesellschaft)) return 'privat';
  if (ja(ctx.kdcMandate, 'mandatId') || ja(ctx.kdcChancen, 'dealId') || ja(ctx.kdcAngebote, 'angebotId') || ja(ctx.kdcRechnungen, 'rechnungId')) return 'privat';
  if (text(e.mandatId) || text(e.dealId) || text(e.angebotId) || text(e.rechnungId) || text(e.vertragId)) return 'business';
  if (ja(ctx.kontakteNurKdc, 'kontaktId') || ja(ctx.firmenNurKdc, 'firmaId')) return 'privat';
  return 'business';
}
export const crmDateien: Regel = {
  id: 'crm-dateien',
  teilen: (roh, ctx) => objektTeilen(roh, { eintraege: e => crmDateiZiel(e, ctx) }),
  eintraege: objektEintraege,
};

// ── Sperrliste: bleibt im Business; für umgezogene Personen mit Treffer zusätzlich privat, mit dem Pepper der privaten Instanz neu gerechnet ──
const v1 = (m: string) => createHash('sha256').update(`make-os-sperre-v1|${m}`).digest('hex');
const v2 = (pepper: string, m: string) => createHmac('sha256', pepper).update(`make-os-sperre-v2|${m}`).digest('hex');

export const sperrliste: Regel = {
  id: 'sperrliste',
  teilen(roh, ctx): Teilung {
    if (!istObj(roh)) return { business: roh };
    const eintraege = liste(roh.eintraege);
    const umgezogen = ctx.kartei.filter(k => ctx.kontakteNurKdc.has(text(k.id) ?? '') || ctx.kontakteBeide.has(text(k.id) ?? ''));
    const privat: Record<string, unknown>[] = [];
    let ohnePepper = 0;
    for (const k of umgezogen) {
      const m = identitaetsMerkmale(k as Parameters<typeof identitaetsMerkmale>[0]);
      const alt = new Set(m.flatMap(x => [v1(x), ...(ctx.quellPepper ? [v2(ctx.quellPepper, x)] : [])]));
      const treffer = eintraege.find(e => Array.isArray(e.h) && e.h.some(h => alt.has(h as string)));
      if (!treffer) continue;
      const h = ctx.zielPepper ? m.flatMap(x => [v2(ctx.zielPepper!, x), ...(ctx.zielFormat === 'kompatibel' ? [v1(x)] : [])]) : m.map(v1);
      if (!ctx.zielPepper) ohnePepper++;
      privat.push({ h, grund: treffer.grund, am: treffer.am });
    }
    return {
      privat: { eintraege: privat }, business: roh,
      zahlen: { 'eintraege.business': eintraege.length, 'eintraege.privat': privat.length, ohneZielPepper: ohnePepper },
      ...(ohnePepper ? { hinweise: ['Ohne Pepper der privaten Instanz — Sperren dort nur als v1 (bitte MAKE_OS_ZIEL_PEPPER setzen)'] } : {}),
    };
  },
  // Die Fingerabdrücke selbst sind keine Einträge mit Kennung: der Wächter zählt den Bestand als Ganzes (bleibt im Business).
  eintraege: w => (w === undefined ? [] : ['*']),
};

export type { Seite };
