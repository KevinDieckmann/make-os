// ─── Privat-Umzug: Konten, Kalender, Verbindungen, Postfächer, Meldungen, Flächen (rein) ──────────────────────────────────
import { BEZUG_FELDER } from '@/lib/kalender/bezug';
import { objektEintraege, objektTeilen, recordEintraege, recordTeilen, type Ziel } from './hilfen';
import { istObj, liste, text, type Kontext, type Regel, type Teilung } from './typen';

// ── Konten: nur Inhaber und volle Haushaltsmitglieder (Hash, Salz, zweiter Faktor unverändert). Team-Konten und Einladungen nie. ──
export function kontoPrivat(k: Record<string, unknown>, haushaltInhaber: string | undefined): boolean {
  if (k.rolle === 'inhaber') return true;
  if (k.finanzRecht === 'business' || k.operativ) return false;
  return !!text(k.haushalt) && k.haushalt === haushaltInhaber;
}
export const konten: Regel = {
  id: 'konten',
  teilen(roh): Teilung {
    if (!istObj(roh)) return { business: roh };
    const inhaber = liste(roh.konten).find(k => k.rolle === 'inhaber');
    const h = text(inhaber?.haushalt);
    const t = objektTeilen(roh, { konten: k => (kontoPrivat(k, h) ? 'beide' : 'business'), einladungen: () => 'business' }, { uebrige: () => 'beide' });
    return { ...t, zahlen: { ...t.zahlen, ohneHaushaltDesInhabers: h ? 0 : 1 } };
  },
  eintraege: objektEintraege,
};

// ── Kalender-Bezüge: iCloud-Seite privat (CRM-Bezüge nur, wenn sie mitziehen), Google-Seite Business ──
function bezugPrivat(feld: string, id: string, ctx: Kontext): boolean {
  switch (feld) {
    case 'kontaktId': return ctx.kontakteNurKdc.has(id) || ctx.kontakteBeide.has(id);
    case 'firmaId': return ctx.firmenNurKdc.has(id) || ctx.firmenBeide.has(id);
    case 'mandatId': return ctx.kdcMandate.has(id);
    case 'dealId': return ctx.kdcChancen.has(id);
    case 'aufgabeId': return ctx.aufgabeSeite.get(id) === 'privat';
    default: return false; // eventId: Events bleiben im Business
  }
}
export const kalenderBezug: Regel = {
  id: 'kalender-bezug',
  teilen(roh, ctx): Teilung {
    if (!istObj(roh) || !istObj(roh.bezuege)) return { business: roh };
    const privat: Record<string, unknown> = {}, business: Record<string, unknown> = {};
    let nachGoogle = 0;
    for (const [k, b] of Object.entries(roh.bezuege)) {
      if (k.startsWith('google-') || !istObj(b)) { business[k] = b; continue; }
      const p: Record<string, unknown> = { ...b };
      let entfernt = false;
      for (const f of BEZUG_FELDER) if (text(b[f]) && !bezugPrivat(f, b[f] as string, ctx)) { delete p[f]; entfernt = true; }
      if (Array.isArray(b.gastKontakte)) {
        const g = b.gastKontakte.filter(x => typeof x === 'string' && bezugPrivat('kontaktId', x, ctx));
        if (g.length !== b.gastKontakte.length) entfernt = true;
        if (g.length) p.gastKontakte = g; else delete p.gastKontakte;
      }
      privat[k] = p;
      // CRM-Bezug an einem iCloud-Termin: bleibt zusätzlich im Business — Liste „vor dem Umzug nach Google ziehen“.
      if (entfernt) { business[k] = b; nachGoogle++; }
    }
    return {
      privat: { ...roh, bezuege: privat }, business: { ...roh, bezuege: business },
      zahlen: { 'bezuege.privat': Object.keys(privat).length, 'bezuege.business': Object.keys(business).length, kalenderNachGoogle: nachGoogle },
      ...(nachGoogle ? { hinweise: ['iCloud-Termine mit Business-Bezug: vor dem Umzug nach Google ziehen (Liste mit Termin-Kennungen im Bericht)'] } : {}),
    };
  },
  eintraege: w => recordEintraege(w, ['bezuege']),
};
/** Termin-Schlüssel (`kalender|uid`) der iCloud-Termine mit Business-Bezug — für den Bericht (nur Kennungen, nie Titel). */
export function kalenderNachGoogle(roh: unknown, ctx: Kontext): string[] {
  const t = kalenderBezug.teilen(roh, ctx, 'kalender-bezug');
  const p = istObj(t.privat) && istObj(t.privat.bezuege) ? t.privat.bezuege : {};
  const b = istObj(t.business) && istObj(t.business.bezuege) ? t.business.bezuege : {};
  return Object.keys(b).filter(k => k in p);
}

/** Kalender-Einstellungen: auf beide Seiten, die Zuordnung `space` je Kalender getrennt. */
export const kalenderEinstellungen: Regel = {
  id: 'kalender-einstellungen',
  teilen(roh): Teilung {
    if (!istObj(roh)) return { privat: roh, business: roh };
    const s = recordTeilen(roh.space, w => (w === 'business' ? 'business' : 'privat'));
    return { privat: { ...roh, space: s.privat }, business: { ...roh, space: s.business } };
  },
  eintraege: w => recordEintraege(w, ['space']),
};

/** OAuth-Schlüssel: WHOOP (Altweg) privat, alles andere Business. */
export const oauthTokens: Regel = {
  id: 'oauth-tokens',
  teilen(roh): Teilung {
    const t = recordTeilen(roh, (_w, k) => (k === 'whoop' ? 'privat' : 'business'));
    return { privat: t.privat, business: t.business };
  },
  eintraege: w => (istObj(w) ? Object.keys(w) : w === undefined ? [] : ['*']),
};

// ── Postfächer: private Postfächer (iCloud-Mail u. a.) fallen weg, Business bleibt. Zugang, Spiegel, Texte je Postfach-Kennung. ──
function privatePostfaecher(register: unknown): Set<string> {
  return new Set(liste(istObj(register) ? register.postfaecher : []).filter(p => p.bereich === 'privat').map(p => text(p.id) ?? '').filter(Boolean));
}
const pfVon = (k: string) => k.split(':')[0];

/** Teilen eines Postfach-Bestands (Register, Zugang, IMAP-Spiegel/-Texte). `register` = das Register derselben Person. */
export function postfachTeilen(roh: unknown, name: string, register: unknown): Teilung {
  const privat = privatePostfaecher(register);
  if (!istObj(roh)) return { business: roh };
  const zu = (pf: string): Ziel => (privat.has(pf) ? 'weg' : 'business');
  if (name.startsWith('postfaecher--')) {
    const t = objektTeilen(roh, { postfaecher: p => zu(text(p.id) ?? '') }, { uebrige: () => 'business' });
    return { business: t.business, weg: t.weg, zahlen: { privateWeg: t.weg?.length ?? 0 } };
  }
  const felder = name.startsWith('postfach-zugang--') ? ['zugang'] : name.startsWith('imap-stand--') ? ['postfaecher', 'koepfe'] : ['texte'];
  const b: Record<string, unknown> = { ...roh };
  const weg: string[] = [];
  for (const f of felder) {
    const t = recordTeilen(roh[f], (_w, k) => zu(f === 'postfaecher' || f === 'zugang' ? k : pfVon(k)));
    b[f] = t.business; weg.push(...t.weg.map(k => `${f}:${k}`));
  }
  return { business: b, weg, zahlen: { privateWeg: weg.length } };
}
export const postfach: Regel = {
  id: 'postfach',
  // Ohne Register bleibt alles im Business; der Lauf ruft `postfachTeilen` mit dem Register der Person.
  teilen: (roh, _ctx, name) => postfachTeilen(roh, name, undefined),
  eintraege: w => recordEintraege(w, ['zugang', 'postfaecher', 'koepfe', 'texte']),
};

// ── Meldungen der Glocke: Links in private Bereiche oder an private Aufgaben → privat, sonst Business ──
const PRIVAT_LINK = /^\/os\/(gesundheit|familie|sport|journal|kompass|privat|ernaehrung|menschen)(\/|\?|$)/;
function meldungZiel(m: Record<string, unknown>, ctx: Kontext): Ziel {
  const link = text(m.link) ?? '';
  if (PRIVAT_LINK.test(link) || /[?&]space=privat\b/.test(link)) return 'privat';
  const b = istObj(m.bezug) ? m.bezug : {};
  const id = text(b.id) ?? '';
  if (b.art === 'aufgabe' && ctx.aufgabeSeite.get(id) === 'privat') return 'privat';
  const a = link.match(/[?&](?:a|offen)=([^&#]+)/)?.[1];
  if (a && ctx.aufgabeSeite.get(decodeURIComponent(a)) === 'privat') return 'privat';
  return 'business';
}
export const meldungen: Regel = {
  id: 'meldungen',
  teilen: (roh, ctx) => objektTeilen(roh, { eintraege: e => meldungZiel(e, ctx) }),
  eintraege: objektEintraege,
};

// ── Flächen (Layouts je Seite) ──
const FLAECHE_PRIVAT = /^(home|uebersicht-privat|gesundheit-|ernaehrung|familie-|journal|fokus|konto|wachstum)/;
const FLAECHE_BUSINESS = /^(business|markttraktion-|finanzchef|uebersicht-business|loops)/;
export const flaeche: Regel = {
  id: 'flaeche',
  teilen(roh): Teilung {
    if (!istObj(roh)) return { privat: roh, business: roh };
    const t = recordTeilen(roh.seiten, (_w, k) => (FLAECHE_PRIVAT.test(k) ? 'privat' : FLAECHE_BUSINESS.test(k) ? 'business' : 'beide'));
    return { privat: { ...roh, seiten: t.privat }, business: { ...roh, seiten: t.business } };
  },
  eintraege: w => recordEintraege(w, ['seiten']),
};

// ── Head-Einstellungen (Fund Update-Probe 27.11.): Abschnitte der Privat-Heads je Person (`personen`, kann Gesundheitsangaben tragen — Art. 9)
//    ziehen in die private Instanz; Business-Heads (`heads`, Not-Aus) bleiben. ──
export const agentenEinstellung: Regel = {
  id: 'agenten-einstellung',
  teilen(roh): Teilung {
    if (!istObj(roh)) return { business: roh };
    const { personen, ...rest } = roh as Record<string, unknown>;
    const hatPrivat = istObj(personen) && Object.keys(personen).length > 0;
    return {
      business: rest,
      ...(hatPrivat ? { privat: { heads: {}, personen } } : {}),
      zahlen: { privatePersonen: hatPrivat ? Object.keys(personen as object).length : 0 },
    };
  },
  eintraege: w => (istObj(w) ? [...Object.keys(istObj(w.heads) ? w.heads : {}).map(k => `head:${k}`), ...Object.keys(istObj(w.personen) ? w.personen : {}).map(k => `person:${k}`)] : w === undefined ? [] : ['*']),
};
