// ─── Privat-Umzug (Etappe 2): Teilregeln je Bestand und das Teilen eines ganzen Datenordners (rein) ─────────────────────────
// Eingabe: alle Bestände des Altbestands (Name → Inhalt, schon entschlüsselt). Ausgabe: je Bestand Privat-Teil, Business-Teil, Weggefallenes,
// Zähler. Werte und Namen erscheinen nie im Bericht — nur Bestandsnamen, Zähler und Kennungen von Kalender-Terminen.

import { bestandEinteilen } from './klassen';
import { kontextBauen, type Quelle } from './kontext';
import { aufgaben, aufgabenDateien, meilensteinRaum, meilensteine, routinen, zeit, ziele } from './regeln-planung';
import { abschluesse, buchungen, finanzchefEinstellung, finanzplanDatei, finanzplanDokument, liquiplan, steuern } from './regeln-finanzen';
import { crm, crmDateien, gesellschaften, kontakte, sperrliste } from './regeln-crm';
import { agentenEinstellung, flaeche, kalenderBezug, kalenderEinstellungen, kalenderNachGoogle, konten, meldungen, oauthTokens, postfach, postfachTeilen } from './regeln-sonstige';
import type { Einteilung, Kontext, Regel, Teilung } from './typen';

export const REGELN: Record<string, Regel> = Object.fromEntries([
  konten, aufgaben, aufgabenDateien, ziele, meilensteine, meilensteinRaum, routinen, zeit,
  finanzplanDokument, finanzplanDatei, liquiplan, buchungen, abschluesse, steuern, finanzchefEinstellung,
  crm, kontakte, gesellschaften, crmDateien, sperrliste,
  kalenderBezug, kalenderEinstellungen, oauthTokens, postfach, meldungen, flaeche, agentenEinstellung,
].map(r => [r.id, r]));

export interface BestandErgebnis {
  name: string;
  einteilung: Einteilung;
  teilung: Teilung;
  /** Einträge vorher / privat / business / weg (Zähler) und der Wächter: fehlt etwas auf beiden Seiten? */
  zahl: { vorher: number; privat: number; business: number; weg: number; verloren: number };
}

const zaehlen = (r: Regel | undefined, w: unknown) => (w === undefined ? 0 : r ? r.eintraege(w).length : 1);

/** Ein Bestand → Teilung (ganz privat, ganz Business, System, weg oder über die Teilregel). */
export function bestandTeilen(name: string, roh: unknown, ctx: Kontext, alle: ReadonlyMap<string, unknown>): BestandErgebnis {
  const e = bestandEinteilen(name);
  let t: Teilung;
  switch (e.klasse) {
    case 'privat': t = { privat: roh }; break;
    case 'gemischt': {
      const r = REGELN[e.regel ?? ''];
      if (!r) throw new Error(`Teilregel fehlt: ${e.regel}`);
      if (r.id === 'postfach') {
        const person = name.slice(name.indexOf('--') + 2);
        t = postfachTeilen(roh, name, alle.get(`postfaecher--${person}`));
      } else t = r.teilen(roh, ctx, name);
      break;
    }
    case 'weg': t = { weg: ['*'] }; break;
    default: t = { business: roh }; // business, system, unbekannt: bleiben; kommen nie in die private Instanz
  }
  const r = e.klasse === 'gemischt' ? REGELN[e.regel ?? ''] : undefined;
  const vorher = r ? r.eintraege(roh) : roh === undefined ? [] : ['*'];
  const p = new Set(r ? (t.privat === undefined ? [] : r.eintraege(t.privat)) : t.privat === undefined ? [] : ['*']);
  const b = new Set(r ? (t.business === undefined ? [] : r.eintraege(t.business)) : t.business === undefined ? [] : ['*']);
  const w = new Set(t.weg ?? []);
  const verloren = vorher.filter(k => !p.has(k) && !b.has(k) && !w.has(k) && !w.has('*')).length;
  return { name, einteilung: e, teilung: t, zahl: { vorher: vorher.length, privat: zaehlen(r, t.privat), business: zaehlen(r, t.business), weg: w.has('*') ? vorher.length : w.size, verloren } };
}

export interface Teilergebnis {
  bestaende: BestandErgebnis[];
  /** Kennungen (`kalender|uid`) der iCloud-Termine mit Business-Bezug — vor dem Umzug nach Google ziehen. */
  kalenderNachGoogle: string[];
  kontext: { kdcMandate: number; firmenNurKdc: number; firmenBeide: number; kontakteNurKdc: number; kontakteBeide: number; aufgabenPrivat: number; aufgabenBusiness: number };
}

/** Den ganzen Altbestand teilen. Peppers/Format nur für die Sperrliste. */
export function allesTeilen(alle: ReadonlyMap<string, unknown>, o: Pick<Kontext, 'zielPepper' | 'quellPepper' | 'zielFormat'>): Teilergebnis {
  const zieleDateien = [...alle.entries()].filter(([n]) => /^ziele(-eigen)?(--.*)?$/.test(n)).map(([, v]) => v);
  const q: Quelle = { crm: alle.get('crm'), kontakte: alle.get('kontakte'), tasks: alle.get('tasks'), finanzplan: alle.get('finanzplan'), meilensteine: alle.get('meilensteine'), ziele: zieleDateien };
  const ctx = kontextBauen(q, o);
  const bestaende = [...alle.keys()].sort().map(n => bestandTeilen(n, alle.get(n), ctx, alle));
  const seiten = [...ctx.aufgabeSeite.values()];
  return {
    bestaende,
    kalenderNachGoogle: alle.has('kalender-bezug') ? kalenderNachGoogle(alle.get('kalender-bezug'), ctx) : [],
    kontext: {
      kdcMandate: ctx.kdcMandate.size, firmenNurKdc: ctx.firmenNurKdc.size, firmenBeide: ctx.firmenBeide.size,
      kontakteNurKdc: ctx.kontakteNurKdc.size, kontakteBeide: ctx.kontakteBeide.size,
      aufgabenPrivat: seiten.filter(s => s === 'privat').length, aufgabenBusiness: seiten.filter(s => s === 'business').length,
    },
  };
}
