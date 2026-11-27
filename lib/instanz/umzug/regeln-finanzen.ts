// ─── Privat-Umzug: Finanzen (rein) ─────────────────────────────────────────────────────────────────────────────────────────
// Die Selbstständigkeit (kdc) und Privat gehen in die private Instanz; MAKE Innovation GmbH (ug), KD Ventures (kdv) und weitere bleiben.
// Finanzplan-Dokument: ohne die Business-Achsen. Was die Business-Achsen bisher nach Privat lieferten (Gehalt netto, Ausschüttung, Darlehen),
// wird Handwert — mit dem bisher gerechneten Wert als Startwert. „Gesamt“ (Gruppe) fällt weg.

import { HAND_FELDER } from '@/lib/finanzen/handwerte';
import { arbeitsplanFuer, rechneMit } from '@/lib/finanzen/szenarien';
import type { FinanzDaten } from '@/lib/finanzen/rechenkern';
import { einheitBusiness, einheitPrivat } from './kontext';
import { listeTeilen, objektEintraege, objektTeilen, recordEintraege, recordTeilen, type Ziel } from './hilfen';
import { istObj, liste, text, type Kontext, type Regel, type Teilung } from './typen';

const ortZiel = (o: unknown, sonst: Ziel = 'business'): Ziel => (einheitPrivat(o) ? 'privat' : einheitBusiness(o) ? 'business' : sonst);

// ── finanzplan (Firmen-Konten, Rechnungen, Zahlungen, Merkposten) ──
export const finanzplanDatei: Regel = {
  id: 'finanzplan-datei',
  teilen: roh => objektTeilen(roh, {
    firmen: e => ortZiel(e.id),
    rechnungen: e => ortZiel(e.firmaId),
    zahlungen: e => ortZiel(e.firmaId),
    merkposten: e => ortZiel(e.firmaId),
  }, { uebrige: () => 'business' }),
  eintraege: objektEintraege,
};

/** Liquiplan: jede Liste nach `firmaId` (ohne Firma = Business, wie `bereichVonFirma`). */
export const liquiplan: Regel = {
  id: 'liquiplan',
  teilen(roh) {
    if (!istObj(roh)) return { business: roh };
    const listen: Record<string, (e: Record<string, unknown>) => Ziel> = {};
    for (const [k, v] of Object.entries(roh)) if (Array.isArray(v)) listen[k] = e => ortZiel(e.firmaId ?? e.einheit ?? e.ort);
    return objektTeilen(roh, listen);
  },
  eintraege: objektEintraege,
};

/** Buchungen: Gegenbuchungen einer Rechnung folgen der Rechnung, sonst der Ort (fehlt = Business). */
export function buchungZiel(e: Record<string, unknown>, ctx: Kontext): Ziel {
  const r = text(e.rechnungId) ?? (text(e.id)?.match(/^bu-(?:re|st)-(.+)$/)?.[1]);
  if (r && ctx.kdcRechnungen.has(r)) return 'privat';
  return ortZiel(e.ort);
}
export const buchungen: Regel = {
  id: 'buchungen',
  teilen: (roh, ctx) => objektTeilen(roh, { buchungen: e => buchungZiel(e, ctx) }),
  eintraege: objektEintraege,
};

export const abschluesse: Regel = {
  id: 'abschluesse',
  teilen: roh => objektTeilen(roh, { eintraege: e => ortZiel(e.firma) }),
  eintraege: objektEintraege,
};

/** Steuern: Einstellungen je Ort; Vorauszahlung/Rücklage je Ort; Häkchen je Frist (Kennung trägt den Ort, sonst beide). */
export const steuern: Regel = {
  id: 'steuern',
  teilen(roh) {
    if (!istObj(roh)) return { privat: roh, business: roh };
    const nachOrt = (r: unknown) => recordTeilen(r, (_w, k) => ortZiel(k, 'beide'));
    const e = istObj(roh.einstellungen) ? roh.einstellungen : {};
    const ep: Record<string, unknown> = {}, eb: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(e)) {
      if (k === 'vorauszahlung' || k === 'ruecklageIst') { const t = nachOrt(v); ep[k] = t.privat; eb[k] = t.business; continue; }
      const z = ortZiel(k, 'beide');
      if (z !== 'business') ep[k] = v;
      if (z !== 'privat') eb[k] = v;
    }
    const ab = recordTeilen(roh.abgehakt, (_w, k) => (/(^|[-:])(kdc|privat|haushalt)([-:]|$)/.test(k) ? 'privat' : /(^|[-:])(ug|kdv)([-:]|$)/.test(k) ? 'business' : 'beide'));
    return { privat: { ...roh, einstellungen: ep, abgehakt: ab.privat }, business: { ...roh, einstellungen: eb, abgehakt: ab.business } };
  },
  eintraege(w) {
    if (!istObj(w)) return w === undefined ? [] : ['*'];
    const l: string[] = [];
    for (const [k, v] of Object.entries(istObj(w.einstellungen) ? w.einstellungen : {})) {
      if ((k === 'vorauszahlung' || k === 'ruecklageIst') && istObj(v)) for (const o of Object.keys(v)) l.push(`einstellungen.${k}:${o}`);
      else l.push(`einstellungen:${k}`);
    }
    for (const k of Object.keys(istObj(w.abgehakt) ? w.abgehakt : {})) l.push(`abgehakt:${k}`);
    return l;
  },
};

/** Head-of-Finance-Einstellung: Angaben je Ort (`rechtsform.kdc`, `steuer.kdc` …) teilen, Rest auf beide Seiten. */
export const finanzchefEinstellung: Regel = {
  id: 'finanzchef-einstellung',
  teilen(roh) {
    if (!istObj(roh)) return { privat: roh, business: roh };
    const p: Record<string, unknown> = {}, b: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(roh)) {
      if (istObj(v) && Object.keys(v).some(x => einheitPrivat(x) || einheitBusiness(x) && ['ug', 'kdv'].includes(x))) {
        const t = recordTeilen(v, (_w, o) => ortZiel(o, 'beide')); p[k] = t.privat; b[k] = t.business;
      } else { p[k] = v; b[k] = v; }
    }
    return { privat: p, business: b };
  },
  eintraege: w => (istObj(w) ? Object.entries(w).flatMap(([k, v]) => (istObj(v) ? Object.keys(v).map(o => `${k}:${o}`) : [k])) : w === undefined ? [] : ['*']),
};

// ── Finanzplan-Dokument (finanzen-plan--<haushalt>) ──

/** Kennungen der Zeilen je Seite (Sachkosten nach Einheit; Privat-Listen privat). */
function zeilenSeiten(d: Record<string, unknown>): Map<string, Ziel> {
  const m = new Map<string, Ziel>();
  for (const z of liste(d.sachkosten)) if (text(z.id)) m.set(z.id as string, ortZiel(z.einheit));
  for (const k of ['privatEinnahmen', 'privatBudget', 'privatSchulden']) for (const z of liste(d[k])) if (text(z.id)) m.set(z.id as string, 'privat');
  return m;
}
/** Planzelle `<kennung>(@<szenario>):<monat>` → Seite. Gesamt (`g.`, Ort gruppe) fällt weg. */
export function planSchluesselZiel(k: string, zeilen: Map<string, Ziel>): Ziel {
  const id = k.split(':')[0].split('@')[0];
  const h = HAND_FELDER[id];
  if (h) return h.ort === 'gruppe' ? 'weg' : h.ort === 'ug' || h.ort === 'kdv' ? 'business' : 'privat';
  if (id.startsWith('g.')) return 'weg';
  if (zeilen.has(id)) return zeilen.get(id)!;
  if (/^(ug|kdv)\./.test(id)) return 'business';
  if (/^(p|kdc|ab|selbst)\./.test(id)) return 'privat';
  return 'beide';
}
const ZIEL_QUELLE: Record<string, Ziel> = { 'privat.angespart': 'privat', 'ug.frei': 'business', 'kdv.bjoern': 'business', gruppe: 'weg' };
const darlehenZiel = (l: Record<string, unknown>): Ziel => {
  const seiten = [l.geber, l.nehmer].filter(x => x !== 'extern');
  if (seiten.every(einheitPrivat)) return 'privat';
  if (seiten.every(x => !einheitPrivat(x))) return 'business';
  return 'business'; // gemischt: im Business bleibt es (privat als „außerhalb des Plans“), im Privat wird es Handwert
};
/** Felder, die nur beim Lesen gesetzt und nie gespeichert werden. */
const NIE_GESPEICHERT = ['eroeffnung', 'kontenIst', 'haushaltQuelle'];
const PLAN_RECORDS = ['plan', 'ist', 'meta', 'notizen', 'handAlt'];

/** Was die Business-Achsen nach Privat bzw. in die Selbstständigkeit liefern — wird im Privat Handwert (bisheriger Wert als Startwert). */
export const UEBERGANG_HANDWERTE: { id: string; seite: 'pr' | 'kdc'; feld: string }[] = [
  { id: 'p.kevinNetto', seite: 'pr', feld: 'kevinNetto' },
  { id: 'p.malinNetto', seite: 'pr', feld: 'malinNetto' },
  { id: 'p.ausschuettung', seite: 'pr', feld: 'ausschuettung' },
  { id: 'p.ausschuettungSteuer', seite: 'pr', feld: 'ausschuettungSteuer' },
  { id: 'p.darlehenEin', seite: 'pr', feld: 'darlehenEin' },
  { id: 'p.darlehenAus', seite: 'pr', feld: 'darlehenAus' },
  { id: 'kdc.darlehenEin', seite: 'kdc', feld: 'darlehenEin' },
  { id: 'kdc.darlehenAus', seite: 'kdc', feld: 'darlehenAus' },
];

const nullSzenario = (s: Record<string, unknown>): Record<string, unknown> => ({
  ...s,
  ob: { ...(istObj(s.ob) ? s.ob : {}), betrag: 0 }, retainer: [],
  astarna: { betrag: 0, ab: 0 }, events: { betrag: 0, ab: 0 }, erhoehung: { betrag: 0, ab: 0 }, unterstuetzung: { betrag: 0, ab: 0 },
  exit1: { betrag: 0, monat: 0 }, exit2: { betrag: 0, monat: 0 }, bjoernAbloesen: false,
  ...(Array.isArray(s.ereignisse) ? { ereignisse: liste(s.ereignisse).filter(e => e.einheit === 'privat') } : {}),
});

function dokumentPrivat(d: Record<string, unknown>, zeilen: Map<string, Ziel>): { doc: Record<string, unknown>; weg: string[] } {
  const p: Record<string, unknown> = { ...d };
  const weg: string[] = [];
  for (const k of NIE_GESPEICHERT) delete p[k];
  for (const k of PLAN_RECORDS) if (istObj(d[k])) {
    const t = recordTeilen(d[k], (_w, s) => planSchluesselZiel(s, zeilen));
    p[k] = t.privat; weg.push(...t.weg.map(s => `${k}:${s}`));
  }
  p.protokoll = []; // die private Instanz beginnt ihr eigenes Protokoll; der Verlauf bleibt im Business als Nachweis
  p.sachkosten = liste(d.sachkosten).filter(z => einheitPrivat(z.einheit));
  p.buchungen = liste(d.buchungen).filter(b => (b.e === undefined ? planSchluesselZiel(String(b.z ?? ''), zeilen) !== 'business' : einheitPrivat(b.e)));
  p.schulden = liste(d.schulden).filter(s => einheitPrivat(s.einheit));
  p.posten = liste(d.posten).filter(s => einheitPrivat(s.einheit));
  const zieleT = listeTeilen<Record<string, unknown>>(d.ziele, z => ZIEL_QUELLE[String(z.quelle)] ?? 'beide');
  p.ziele = zieleT.privat; weg.push(...zieleT.weg.map(i => `ziele:${i}`));
  p.darlehen = liste(d.darlehen).filter(l => darlehenZiel(l) === 'privat');
  if (istObj(d.steuern)) p.steuern = recordTeilen(d.steuern, (_w, o) => ortZiel(o, 'beide')).privat;
  if (istObj(d.regeln)) p.regeln = recordTeilen(d.regeln, z => (typeof z === 'string' ? planSchluesselZiel(z, zeilen) : 'beide')).privat;
  if (istObj(d.annahmen)) p.annahmen = {
    ...d.annahmen, darlehenKevin: 0, darlehenRueckMonat: 0, stammkapital: 0, gruendungskosten: 0, holdingKosten: 0, kdvStart: 0,
    bjoernBetrag: 0, bjoernRate: 0, bjoernSchluss: 0, bjoernZinsDeckel: 0,
  };
  p.szenarien = liste(d.szenarien).map(nullSzenario);
  p.planszenarien = liste(d.planszenarien).map(ps => {
    const a = istObj(ps.annahmen) ? { ...ps.annahmen } : {};
    delete a.ausschuettung; delete a.ausschuettungSteuer; delete a.exitSteuer;
    return { ...ps, bausteine: liste(ps.bausteine).filter(b => einheitPrivat(b.einheit)), annahmen: a };
  });
  if (istObj(d.bereiche)) p.bereiche = istObj(d.bereiche.privat) ? { privat: d.bereiche.privat } : {};
  return { doc: p, weg };
}

function dokumentBusiness(d: Record<string, unknown>, zeilen: Map<string, Ziel>): Record<string, unknown> {
  const b: Record<string, unknown> = { ...d };
  for (const k of NIE_GESPEICHERT) delete b[k];
  for (const k of PLAN_RECORDS) if (istObj(d[k])) b[k] = recordTeilen(d[k], (_w, s) => planSchluesselZiel(s, zeilen)).business;
  b.sachkosten = liste(d.sachkosten).filter(z => !einheitPrivat(z.einheit));
  b.privatEinnahmen = []; b.privatBudget = []; b.privatSchulden = [];
  b.buchungen = liste(d.buchungen).filter(x => (x.e === undefined ? planSchluesselZiel(String(x.z ?? ''), zeilen) !== 'privat' : !einheitPrivat(x.e)));
  b.schulden = liste(d.schulden).filter(s => !einheitPrivat(s.einheit));
  b.posten = liste(d.posten).filter(s => !einheitPrivat(s.einheit));
  b.ziele = listeTeilen<Record<string, unknown>>(d.ziele, z => ZIEL_QUELLE[String(z.quelle)] ?? 'beide').business;
  b.darlehen = liste(d.darlehen).filter(l => darlehenZiel(l) === 'business').map(l => ({ ...l, geber: einheitPrivat(l.geber) ? 'extern' : l.geber, nehmer: einheitPrivat(l.nehmer) ? 'extern' : l.nehmer }));
  if (istObj(d.steuern)) b.steuern = recordTeilen(d.steuern, (_w, o) => ortZiel(o, 'beide')).business;
  if (istObj(d.regeln)) b.regeln = recordTeilen(d.regeln, z => (typeof z === 'string' ? planSchluesselZiel(z, zeilen) : 'beide')).business;
  if (istObj(d.selbst)) b.selbst = { posten: [], vorsorge: 0, sonderausgaben: 0, sicherheit: 0, darlehenAnUG: 0, consorsAbloesung: 0, kontoStart: 0 };
  b.szenarien = liste(d.szenarien).map(s => (Array.isArray(s.ereignisse) ? { ...s, ereignisse: liste(s.ereignisse).filter(e => e.einheit !== 'privat') } : s));
  b.planszenarien = liste(d.planszenarien).map(ps => ({ ...ps, bausteine: liste(ps.bausteine).filter(x => !einheitPrivat(x.einheit)) }));
  if (istObj(d.bereiche)) b.bereiche = istObj(d.bereiche.business) ? { business: d.bereiche.business } : {};
  delete b.haushaltBruecke;
  return b;
}

/** Werte, an denen der Privat-Plan nach dem Umzug gleich rechnen soll (Vergleich vorher/nachher, nur Zähler im Bericht). */
const VERGLEICH: { seite: 'pr' | 'kdc'; feld: string }[] = [
  { seite: 'pr', feld: 'luft' }, { seite: 'pr', feld: 'angespart' }, { seite: 'kdc', feld: 'konto' }, { seite: 'kdc', feld: 'frei' },
];
const cent = (x: number) => Math.round(x * 100) / 100;

/** Handwerte für die Übergänge setzen (nur wo der Wert sich durch das Entfernen der Business-Achsen ändern würde). */
export function uebergangSetzen(vorher: FinanzDaten, privat: FinanzDaten): { gesetzt: number; abweichendeMonate: number; fehler?: string } {
  try {
    const a = rechneMit(vorher, arbeitsplanFuer(vorher, 'privat'));
    const ohne = rechneMit(privat, arbeitsplanFuer(privat, 'privat'));
    const plan = { ...privat.plan };
    let gesetzt = 0;
    for (const u of UEBERGANG_HANDWERTE) {
      const va = a[u.seite] as unknown as Record<string, number>[], vb = ohne[u.seite] as unknown as Record<string, number>[];
      va.forEach((mv, i) => {
        const k = `${u.id}:${mv.m ?? i + 1}`;
        if (k in plan) return;
        const x = cent(Number(mv[u.feld]) || 0), y = cent(Number(vb[i]?.[u.feld]) || 0);
        if (x !== y) { plan[k] = x; gesetzt++; }
      });
    }
    privat.plan = plan;
    const n = rechneMit(privat, arbeitsplanFuer(privat, 'privat'));
    let abweichendeMonate = 0;
    const len = Math.max(a.pr.length, a.kdc.length);
    for (let i = 0; i < len; i++) {
      if (VERGLEICH.some(v => cent(Number((a[v.seite][i] as unknown as Record<string, number>)?.[v.feld]) || 0) !== cent(Number((n[v.seite][i] as unknown as Record<string, number>)?.[v.feld]) || 0))) abweichendeMonate++;
    }
    return { gesetzt, abweichendeMonate };
  } catch (e) {
    return { gesetzt: 0, abweichendeMonate: -1, fehler: e instanceof Error ? e.name : 'Fehler' };
  }
}

export const finanzplanDokument: Regel = {
  id: 'finanzplan-dokument',
  teilen(roh): Teilung {
    if (!istObj(roh)) return { privat: roh };
    const zeilen = zeilenSeiten(roh);
    const { doc, weg } = dokumentPrivat(roh, zeilen);
    const u = uebergangSetzen(roh as unknown as FinanzDaten, doc as unknown as FinanzDaten);
    const hinweise: string[] = [];
    if (u.fehler) hinweise.push('Handwerte für Gehalt/Darlehen konnten nicht gerechnet werden — bitte in Privat › Planung prüfen');
    if (u.abweichendeMonate > 0) hinweise.push('Privat-Plan rechnet nach dem Umzug in einigen Monaten anders (Zähler) — Einkommensteuer der Selbstständigkeit prüfen');
    return {
      privat: doc, business: dokumentBusiness(roh, zeilen), weg,
      zahlen: { handwerteGesetzt: u.gesetzt, abweichendeMonate: u.abweichendeMonate, gesamtWeg: weg.length },
      hinweise,
    };
  },
  eintraege(w) {
    if (!istObj(w)) return w === undefined ? [] : ['*'];
    const l = recordEintraege(Object.fromEntries(Object.entries(w).filter(([k]) => !NIE_GESPEICHERT.includes(k) && !['szenarien', 'planszenarien', 'annahmen', 'selbst', 'steuern', 'bereiche', 'regeln', 'haushaltBruecke', 'privatEinnahmen', 'privatBudget', 'privatSchulden', 'protokoll'].includes(k))), PLAN_RECORDS);
    for (const k of ['privatEinnahmen', 'privatBudget', 'privatSchulden']) for (const [i, z] of liste(w[k]).entries()) l.push(`${k}:${text(z.id) ?? i}`);
    for (const ps of liste(w.planszenarien)) for (const b of liste(ps.bausteine)) l.push(`baustein:${text(b.id)}`);
    for (const k of Object.keys(istObj(w.steuern) ? w.steuern : {})) l.push(`steuern:${k}`);
    return l;
  },
};
