// ─── Vision Control › Bühne mit Kennung — die Prüfer (Server; 18.12., VISION_CONTROL_BAU.md › 1.2, Paket F2) ─────────────────────────────
// EINE Stelle, die entscheidet, ob ein Datensatz auf die Bühne darf: je Art ein Leser, der mit dem VORHANDENEN Leser des Bereichs (mit dessen
// Sicht-Regeln) die Datensätze liefert, die DIESE Person in DIESER Sicht sehen darf. Ein Ziel gibt es nur für einen Datensatz aus dieser Liste —
// unbekannte Kennung, fremder Haushalt, anderer Bereich, „nur ich“ einer anderen Person, Art.-18-Kontakt: immer dasselbe `null` (kein Hinweis,
// ob es den Datensatz gibt). Liest nur, schreibt nie, kein Modell, kein Netz.
//
//   vorab        Konto im Haushalt der Inhaber, nicht „operativ“ (Team-Konto), Sicht Privat nur mit Privat-Zugang (`kontoSicht`)
//   Markttraktion  `crmSicht` (lib/manni/crm-sicht.ts: Art.-18-Kontakte fehlen ganz) + `crmFuerNurBusiness` für Konten „nur Business“
//   Aufgabe · Ziel · Meilenstein · Termin · Notiz · Gesellschaft   die Lader der Brain-Kugel (`rohPunkteAus` + `darfPunktSehen`: „nur ich“, eigene
//                Ziele, private Notizen, maskierte Termine, Firmen-Akte, nie Gesundheit — Art. 9)
//   Projekt      `ladeAufgabenSicht(person)` (Konto-Sicht, Firmen-Akte, Papierkorb weg)
//   Rechnung     `planZugangFuer` + Haushalt des Inhabers + `rechnungsStand` im Bereich der Sicht (Selbstständigkeit = Privat)
//   Planposten · Zahlung   `privatFinanzZugangFuer` + `nurBusiness` (nur Business, ohne Privat-Einheiten; 24.12.)
//   Lead · Besuch  `crmSicht` (`leads()` bzw. Events mit Netzwerken-Marke; 24.12.)
//   Thread       eigener Index + `fadenSichtbar`, Bereich genau die Sicht (24.12.)
//   Prozess      `landkarteLesen` (nur Business)
//   Rezept       der Ernährungs-Bestand des Haushalts (nur Privat)
//   Routine      `routinenSichtbarFuer` + `spaceVonRoutine` (nur Privat, eigene + gemeinsame; Gegenprüfung 18.12.)
// Titel: fremder Text — er geht nur an die Oberfläche (Kopfzeile des Fensters), nie an das Modell (`neutral`). Steht darin der Name eines
// Art.-18-Kontakts (oder hängt der Datensatz an einem), bleibt nur die Art („Deal“).

import { merken } from '@/lib/store/memo';
import { localDay } from '@/lib/zeit';
import { suchNorm, suchWoerter } from '@/lib/text/such-norm';
import { kontoSicht, type KontoSicht } from '@/lib/zugang/konto-sicht-server';
import { darfPunktSehen, type Betrachter, type KugelArt, type RohPunkt } from '@/lib/brain/kugel';
import type { RohQuelle } from '@/lib/brain/kugel-server';
import { buehnenZiel, type BuehnenZiel } from './buehne';
import { BUEHNEN_DATENSATZ, artInSicht, artName, buehnenWunschArt, datensatzZiel, istBuehnenArt, istBuehnenKennung, type BuehnenArt, type BuehnenFund, type BuehnenSicht } from './buehne-datensatz';
import { OEFFNEN_MAX, oeffnenWunsch, seitenZielZu } from './oeffnen';

interface Kontext { person: string; sicht: BuehnenSicht; konto: KontoSicht; heute: string }
/** Ein Fund mit dem, was nur der Server wissen muss: hängt der Datensatz an einem Art.-18-Kontakt? */
type Roh = BuehnenFund & { gesperrt?: boolean };
type Leser = (k: Kontext) => Promise<Roh[]>;

const sicher = async <T>(f: () => Promise<T>, sonst: T): Promise<T> => { try { return await f(); } catch { return sonst; } };
const da = (x: object) => !(x as { geloeschtAm?: string }).geloeschtAm;

/** Wer fragt, in welcher Sicht — oder null: kein Konto im Haushalt, Team-Konto, Sicht, die das Konto nicht hat. */
async function kontextFuer(person: string | null | undefined, sicht: BuehnenSicht | null | undefined): Promise<Kontext | null> {
  if (!person || (sicht !== 'privat' && sicht !== 'business')) return null;
  const konto = await sicher(() => kontoSicht(person), null);
  if (!konto || !konto.imHaushalt || konto.operativ) return null;
  if (sicht === 'privat' ? !konto.privat : !konto.business) return null;
  return { person, sicht, konto, heute: localDay() };
}

// ── Markttraktion: die eine Sicht von Manni ───────────────────────────────────────────────────────────────────────────────────────────
async function crm(k: Kontext) {
  const [{ crmSicht }, { crmFuerNurBusiness }] = await Promise.all([import('./crm-sicht'), import('@/lib/crm/nur-business')]);
  const s = await crmSicht(k.person);
  if (!s) return null;
  return { s, crm: k.konto.nurBusiness ? crmFuerNurBusiness(s.crm) : s.crm };
}
const anGesperrtem = (ids: readonly (string | undefined)[], gesperrt: ReadonlySet<string>) => ids.some(i => !!i && gesperrt.has(i));

// ── Lader der Brain-Kugel: Aufgaben, Ziele, Meilensteine, Termine, Notizen, Gesellschaften ───────────────────────────────────────────────
const QUELLE: Partial<Record<BuehnenArt, { quelle: RohQuelle; art: KugelArt }>> = {
  aufgabe: { quelle: 'planung', art: 'aufgabe' }, ziel: { quelle: 'planung', art: 'ziel' }, meilenstein: { quelle: 'planung', art: 'meilenstein' },
  termin: { quelle: 'termine', art: 'termin' }, notiz: { quelle: 'notizen', art: 'notiz' }, gesellschaft: { quelle: 'gesellschaften', art: 'gesellschaft' },
};
/** Der Betrachter der Kugel-Regel: Business sieht nie Privates, Privat NUR Privates; was einer Person allein gehört, sieht nur sie. */
const betrachter = (k: Kontext): Betrachter => (k.sicht === 'privat' ? { person: k.person, privat: true, nurPrivat: true } : { person: k.person, privat: false });
const tagAus = (v: unknown): string | undefined => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined);

function ausKugel(art: BuehnenArt): Leser {
  return async k => {
    const q = QUELLE[art];
    if (!q) return [];
    const { rohPunkteAus } = await import('@/lib/brain/kugel-server');
    const roh: RohPunkt[] = await merken(`buehne-roh:${k.person}:${q.quelle}:${k.heute}`, 15_000, () => rohPunkteAus(q.quelle, k.person, k.heute));
    const b = betrachter(k);
    return roh.filter(r => r.art === q.art && darfPunktSehen(r, b)).map(r => ({
      kennung: r.kennung, titel: r.titel, bereich: r.privat ? 'privat' as const : 'business' as const,
      ...(art === 'termin' && tagAus(r.datum) ? { tag: tagAus(r.datum) } : {}),
    }));
  };
}

// ── Unternehmen (A6): die Firmen-Akte — dieselbe Zugangsregel wie Schild und Head of Recht ──────────────────────────────────────────────
async function firmenAkte(k: Kontext) {
  if (k.sicht !== 'business' || k.konto.nurBusiness) return null;
  const { rechtZugangFuer } = await import('@/lib/recht/server');
  const z = await rechtZugangFuer(k.person);
  if (!z) return null;
  const [{ ladeRegister }, { alleGesellschaften, anzeigeName }, { schildGesellschaften }] = await Promise.all([
    import('@/lib/gesellschaften/server'), import('@/lib/gesellschaften/modell'), import('@/lib/gesellschaften/schild/ampel'),
  ]);
  const reg = await ladeRegister(z.haushalt);
  return {
    register: alleGesellschaften(reg).filter(g => !g.geloeschtAm),
    schild: schildGesellschaften(reg).map(g => ({ id: g.id, name: anzeigeName(g) })),
  };
}

// ── Finanzen (24.12.): Planposten, Zahlungen — die gemeinsamen Finanz-Bestände nur mit privatem Finanzzugang (wie GET /api/state/liquiplan|finanzplan) ──
async function finanzBestand<T>(k: Kontext, name: 'liquiplan' | 'finanzplan'): Promise<T | null> {
  const [{ privatFinanzZugangFuer }, { loadJson }] = await Promise.all([import('@/lib/finanzen/haushalt/zugriff'), import('@/lib/store/local-db')]);
  if (!(await privatFinanzZugangFuer(k.person))) return null;
  return loadJson<T>(name);
}

const LESER: Record<BuehnenArt, Leser> = {
  kontakt: async k => {
    const c = await crm(k); if (!c) return [];
    const { anzeigename } = await import('@/lib/make-one/crm');
    return c.s.kontakte.filter(da).map(x => ({ kennung: x.id, titel: anzeigename(x) }));
  },
  firma: async k => ((await crm(k))?.crm.firmen ?? []).filter(da).map(f => ({ kennung: f.id, titel: f.name })),
  deal: async k => {
    const c = await crm(k); if (!c) return [];
    return c.crm.chancen.filter(da).map(d => ({ kennung: d.id, titel: d.titel, gesperrt: anGesperrtem(d.kontaktIds ?? [], c.s.eingeschraenkt) }));
  },
  mandat: async k => {
    const c = await crm(k); if (!c) return [];
    return c.crm.mandate.filter(da).map(m => ({ kennung: m.id, titel: m.titel || m.kunde, gesperrt: anGesperrtem(m.kontaktIds ?? [], c.s.eingeschraenkt) }));
  },
  angebot: async k => {
    const c = await crm(k); if (!c) return [];
    return (c.crm.angebote ?? []).filter(da).map(a => ({ kennung: a.id, titel: [a.nummer || 'Entwurf', a.titel].filter(Boolean).join(' · '), gesperrt: anGesperrtem([a.kontaktId], c.s.eingeschraenkt) }));
  },
  produkt: async k => ((await crm(k))?.crm.leistungen ?? []).filter(da).map(l => ({ kennung: l.id, titel: l.name })),
  // 18.12. (A4): die Lieferung = Business-Mandate mit Fulfillment (dieselbe Regel wie die Fulfillment-Routen: `istBusinessMandat`; die Privat-Arbeits-Einheit nie).
  fall: async k => {
    const c = await crm(k); if (!c) return [];
    const { istBusinessMandat } = await import('@/lib/fulfillment/regeln');
    return c.crm.mandate.filter(m => da(m) && istBusinessMandat(m.gesellschaft)).map(m => ({ kennung: m.id, titel: m.titel || m.kunde, gesperrt: anGesperrtem(m.kontaktIds ?? [], c.s.eingeschraenkt) }));
  },
  kampagne: async k => ((await crm(k))?.crm.kampagnen ?? []).filter(da).map(x => ({ kennung: x.id, titel: x.name })),
  event: async k => ((await crm(k))?.crm.events ?? []).filter(da).map(e => ({ kennung: e.id, titel: e.titel, ...(e.marke ? { marke: e.marke } : {}) })),
  // 24.12.: Leads der Qualifizierung — `leads()` über die Manni-Sicht (Art.-18-Personen fehlen dort ganz, wie in `qualifizierung_lage`); Titel = Name des Leads.
  lead: async k => {
    const c = await crm(k); if (!c) return [];
    const { leads } = await import('@/lib/crm/leads');
    return leads(c.s.kontakte, c.crm, k.heute).map(z => ({ kennung: z.id, titel: z.name, gesperrt: anGesperrtem([z.hauptKontaktId], c.s.eingeschraenkt) }));
  },
  // 24.12.: besuchte Events (Netzwerken) — dieselbe Sicht wie `event`, nur die mit Netzwerken-Marke (`istNetzwerkenEvent`, die Regel von `eventLink`).
  besuch: async k => {
    const c = await crm(k); if (!c) return [];
    const { istNetzwerkenEvent } = await import('@/lib/crm/marke');
    return (c.crm.events ?? []).filter(e => da(e) && istNetzwerkenEvent(e)).map(e => ({ kennung: e.id, titel: e.titel }));
  },
  // 18.12. (A3): Beiträge des Redaktionsplans — dieselbe Sicht wie Kampagne/Event.
  beitrag: async k => ((await crm(k))?.crm.beitraege ?? []).filter(da).map(b => ({ kennung: b.id, titel: b.titel })),
  prozess: async k => {
    const { landkarteLesen } = await import('@/lib/prozesse/server');
    return (await landkarteLesen(k.heute, { privat: k.konto.privat })).prozesse.map(p => ({ kennung: p.id, titel: p.titel }));
  },
  rechnung: async k => {
    const [{ planZugangFuer }, { haushaltDesInhabers }, { rechnungsStand }] = await Promise.all([
      import('@/lib/finanzen/haushalt/zugriff'), import('@/lib/zugang/haushalt-inhaber'), import('@/lib/finanzen/rechnung/server'),
    ]);
    const z = await planZugangFuer(k.person);
    if (!z || z.haushalt !== (await haushaltDesInhabers())) return [];
    const stand = await rechnungsStand({ haushalt: z.haushalt, sicht: z.sicht, bereich: k.sicht }, k.heute);
    // Titel nur die Nummer — der Kunde (ein Name) steht nie im Titel.
    return stand.rechnungen.map(r => ({ kennung: r.id, titel: r.nummer || 'Entwurf', bereich: k.sicht }));
  },
  // 24.12.: Planposten und Zahlungen — dieselbe Schranke wie die Routen (`privatFinanzZugangFuer`: Haushalt des Inhabers, nie „nur Business“) und derselbe
  // Business-Filter wie Finanzen › Business (`nurBusiness` in lib/make-one/liquiditaet.ts: ohne Privat und ohne Privat-Einheiten). Titel = eigene Bezeichnung,
  // nie der Empfänger einer Zahlung. Eröffnungs-Zahlungen (`er-…`) haben keine Adresse mit Kennung.
  planposten: async k => {
    if (k.sicht !== 'business') return [];
    const f = await finanzBestand<{ posten?: unknown }>(k, 'liquiplan');
    if (!f) return [];
    const { nurBusiness } = await import('@/lib/make-one/liquiditaet');
    const posten = (Array.isArray(f.posten) ? f.posten : []) as { id?: unknown; titel?: unknown; firmaId?: string; kategorie?: string }[];
    return nurBusiness(posten.filter(p => typeof p?.id === 'string' && da(p))).map(p => ({ kennung: String(p.id), titel: String(p.titel ?? ''), bereich: 'business' as const }));
  },
  zahlung: async k => {
    if (k.sicht !== 'business') return [];
    const f = await finanzBestand<{ zahlungen?: unknown }>(k, 'finanzplan');
    if (!f) return [];
    const { nurBusiness } = await import('@/lib/make-one/liquiditaet');
    const zahlungen = (Array.isArray(f.zahlungen) ? f.zahlungen : []) as { id?: unknown; titel?: unknown; firmaId?: string; kategorie?: string }[];
    return nurBusiness(zahlungen.filter(z => typeof z?.id === 'string' && !String(z.id).startsWith('er-') && da(z))).map(z => ({ kennung: String(z.id), titel: String(z.titel ?? ''), bereich: 'business' as const }));
  },
  // 24.12.: eigene Agenten-Threads — Index der Person (`indexLesen`), sichtbar nach `fadenSichtbar` (Konto-Sicht heute), Bereich des Threads (sonst seines
  // Heads) GENAU die Sicht; ein Thread ohne erkennbaren Bereich gehört in keine (strenger als die Liste der Agenten-Seite). Titel nur an die Kopfzeile;
  // ein Thread mit vertraulichem Inhalt trägt nur die Art.
  thread: async k => {
    const [{ sichtLaden }, { indexLesen }, { fadenSichtbar, headBereichVon, headVon }] = await Promise.all([
      import('@/lib/agenten/faeden-server'), import('@/lib/agenten/faeden-ablage'), import('@/lib/agenten/sicht'),
    ]);
    const sicht = await sichtLaden(k.person);
    if (!sicht.imHaushalt) return [];
    const index = await indexLesen(k.person);
    return index.faeden.filter(f => {
      const b = f.bereich === 'privat' || f.bereich === 'business' ? f.bereich : headBereichVon(headVon(f.agent));
      return f.besitzer === k.person && b === k.sicht && fadenSichtbar(f, sicht);
    }).map(f => ({ kennung: f.id, titel: f.vertraulich ? '' : f.titel, bereich: k.sicht }));
  },
  projekt: async k => {
    const [{ ladeAufgabenSicht }, { bereichVonSpace }] = await Promise.all([import('@/lib/aufgaben/sicht'), import('@/lib/aufgaben/struktur')]);
    const s = await ladeAufgabenSicht(k.person);
    return s.projects.filter(p => !p.archived && da(p) && !!p.spaceId).map(p => ({
      kennung: p.id, titel: p.title, space: p.spaceId, bereich: bereichVonSpace(p.spaceId) === 'privat' ? 'privat' as const : 'business' as const,
    }));
  },
  rezept: async () => {
    const [{ loadJson }, { sauberDatei }] = await Promise.all([import('@/lib/store/local-db'), import('@/lib/ernaehrung/modell')]);
    return sauberDatei(await loadJson('ernaehrung')).gerichte.map(g => ({ kennung: g.id, titel: g.name }));
  },
  // Gegenprüfung 18.12. (Punkt 5): Routinen der Person — eigene + gemeinsame im Umfang (`routinenSichtbarFuer`, dieselbe Stelle wie Abhaken und
  // routinen_lage), NUR Bereich Privat (`spaceVonRoutine`), aktiv; die einer anderen Person „nur ich“ fehlen. Der Name geht nur an die Kopfzeile.
  routine: async k => {
    if (k.sicht !== 'privat') return [];
    const [{ loadJson }, { routinenSichtbarFuer }, { spaceVonRoutine }] = await Promise.all([
      import('@/lib/store/local-db'), import('@/lib/planung/bereich-sicht-server'), import('@/lib/planung/routinen'),
    ]);
    const f = await loadJson<{ routinen?: unknown }>('routinen');
    const alle = (Array.isArray(f?.routinen) ? f!.routinen : []) as { id: string; label: string; aktiv?: boolean; owner?: string; space?: string; einheit?: string }[];
    const sichtbar = await routinenSichtbarFuer(alle, k.person);
    return sichtbar.filter(r => r.aktiv !== false && spaceVonRoutine(r as Parameters<typeof spaceVonRoutine>[0]) === 'privat')
      .map(r => ({ kennung: r.id, titel: String(r.label ?? 'Routine'), bereich: 'privat' as const }));
  },
  aufgabe: ausKugel('aufgabe'), ziel: ausKugel('ziel'), meilenstein: ausKugel('meilenstein'),
  termin: ausKugel('termin'), notiz: ausKugel('notiz'), gesellschaft: ausKugel('gesellschaft'),
  // A6 (18.12.): Pflichten, Beschluss, Vertrag — nur mit Zugang zur Firmen-Akte (`rechtZugangFuer`, wie Head of Recht und Schild: nie „nur Business“),
  // nur Business-Gesellschaften des Schilds (Pflichten) bzw. des Registers ohne Papierkorb.
  pflichten: async k => ((await firmenAkte(k))?.schild ?? []).map(g => ({ kennung: g.id, titel: g.name, bereich: 'business' as const })),
  // 19.12. (Abdeckung P5): Risiken, Pflichtdokumente, Schutz — dieselbe Regel wie die Pflichten (Zugang zur Firmen-Akte, nur Business-Gesellschaften des Schilds).
  risiken: async k => ((await firmenAkte(k))?.schild ?? []).map(g => ({ kennung: g.id, titel: g.name, bereich: 'business' as const })),
  pflichtdokumente: async k => ((await firmenAkte(k))?.schild ?? []).map(g => ({ kennung: g.id, titel: g.name, bereich: 'business' as const })),
  schutz: async k => ((await firmenAkte(k))?.schild ?? []).map(g => ({ kennung: g.id, titel: g.name, bereich: 'business' as const })),
  beschluss: async k => ((await firmenAkte(k))?.register ?? []).flatMap(g => (g.beschluesse ?? []).filter(da).map(b => ({ kennung: b.id, titel: b.titel, gesellschaft: g.id, bereich: 'business' as const }))),
  vertrag: async k => ((await firmenAkte(k))?.register ?? []).flatMap(g => (g.vertraege ?? []).filter(da).map(v => ({ kennung: v.id, titel: v.titel, gesellschaft: g.id, bereich: 'business' as const }))),
  // A5a (18.12.): Tage bzw. Montage von 60 Tagen zurück bis ein Jahr voraus — eine Kennung außerhalb (oder kein Tag) gibt es nicht.
  'kalender-tag': async k => tageFenster(k.heute).map(t => ({ kennung: t, titel: t })),
  woche: async k => tageFenster(k.heute).filter(t => new Date(`${t}T12:00:00Z`).getUTCDay() === 1).map(t => ({ kennung: t, titel: `Woche ab ${t}` })),
  // Personen der Kapazität in DIESER Sicht (`kapaStandFuer` mit Sicht — dieselbe Stelle wie GET /api/kapazitaet; Team-Konten haben keinen Kontext).
  kapazitaet: async k => (await (await import('@/lib/kapazitaet/server')).kapaStandFuer(k.person, k.heute, k.sicht)).stand.personen.map(p => ({ kennung: p.id, titel: p.name })),
  // A5b (18.12.): Gespräche der Inbox DIESER Sicht (`stromFuer` mit `space` — die eine Filterstelle der Inbox), Kennung neutral (`ig-…`); geblockte nie;
  // die Gesprächs-Kennung nur bei Mail für die Adresse (WhatsApp-Kennungen tragen die Nummer). Kein Team-Konto (kontextFuer).
  gespraech: async k => {
    const w = await import('./inbox-werkzeuge');
    const r = await w.gespraecheDerSicht(k.person, k.sicht);
    if (!r.ok) return [];
    return r.liste.filter(g => g.fach !== 'geblockt').map(g => ({ kennung: w.gespraechHandle(g.id), titel: (g.zuordnung?.sperre === 'eingeschraenkt' ? '' : g.betreff) || 'Gespräch', bereich: k.sicht, ...(g.quelle !== 'whatsapp' ? { offen: g.id } : {}) }));
  },
};

/** Rein: die Tage des Fensters, das die Bühne für Kalender und Woche öffnet. */
export function tageFenster(heute: string): string[] {
  const aus: string[] = [];
  const d = new Date(`${heute}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 60);
  for (let i = 0; i <= 60 + 366; i++) { aus.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return aus;
}

// ── Titel ohne Namen eines Art.-18-Kontakts ─────────────────────────────────────────────────────────────────────────────────────────────
/** Die Namen der eingeschränkten Kontakte in Suchform — nur zum Vergleichen, sie verlassen diese Datei nie. */
async function gesperrteNamen(): Promise<{ voll: string; nach: string }[]> {
  return merken('buehne-gesperrte-namen', 30_000, async () => {
    const { karteiFuerPruefung } = await import('./crm-sicht');
    return (await karteiFuerPruefung()).filter(x => x.eingeschraenkt).map(x => ({
      voll: suchNorm(`${x.vorname ?? ''} ${x.nachname ?? ''}`).replace(/\s+/g, ' ').trim(), nach: suchNorm(x.nachname ?? '').trim(),
    })).filter(n => n.voll || n.nach);
  });
}
/** Rein: der Titel — oder leer, wenn darin der Name (ganz, oder der Nachname als ganzes Wort ab drei Zeichen) eines eingeschränkten Kontakts steht. */
export function titelOhneGesperrte(titel: string, namen: readonly { voll: string; nach: string }[]): string {
  const t = suchNorm(titel).replace(/\s+/g, ' ');
  const worte = new Set(t.split(/[^a-z0-9]+/).filter(Boolean));
  for (const n of namen) {
    if (n.voll.length >= 3 && t.includes(n.voll)) return '';
    if (n.nach.length >= 3 && n.nach.split(/[^a-z0-9]+/).filter(Boolean).every(w => worte.has(w))) return '';
  }
  return titel;
}

/** Alle Datensätze der Art, die die Person in dieser Sicht sehen darf (Titel schon ohne Art.-18-Namen). Fehler eines Lesers = leer. */
async function fundeFuer(art: BuehnenArt, k: Kontext): Promise<BuehnenFund[]> {
  if (!artInSicht(art, k.sicht)) return [];
  return merken(`buehne-funde:${k.person}:${k.sicht}:${art}:${k.heute}`, 15_000, async () => {
    const [roh, namen] = await Promise.all([sicher(() => LESER[art](k), [] as Roh[]), sicher(gesperrteNamen, null)]);
    return roh.filter(r => istBuehnenKennung(r.kennung) && (!r.bereich || r.bereich === k.sicht)).map(({ gesperrt, ...f }) => ({
      // Ohne lesbare Sperrliste lieber gar kein Titel (fail-closed) als ein Name, der nicht gezeigt werden darf.
      ...f, titel: gesperrt || !namen ? '' : titelOhneGesperrte(f.titel, namen),
    }));
  });
}

/** Der geprüfte Datensatz — oder null (ein Ergebnis für „gibt es nicht“ und „darfst du nicht sehen“). */
export async function datensatzFund(art: unknown, kennung: unknown, wer: { person: string | null | undefined; sicht: BuehnenSicht | null | undefined }): Promise<BuehnenFund | null> {
  if (!istBuehnenArt(art) || !istBuehnenKennung(kennung)) return null;
  const k = await kontextFuer(wer.person, wer.sicht);
  if (!k) return null;
  return (await fundeFuer(art, k)).find(f => f.kennung === kennung) ?? null;
}

/**
 * ALLE Datensätze der Art, die die Person in dieser Sicht sehen darf (dieselben Leser und Schranken wie `ansicht_zeigen`), oder null ohne Kontext
 * (kein Konto im Haushalt, Team-Konto, Sicht, die das Konto nicht hat). Für die Zusammenhänge (22.12., lib/manni/zusammenhang-server.ts). Liest nur.
 */
export async function sichtbareDatensaetze(art: BuehnenArt, wer: { person: string | null | undefined; sicht: BuehnenSicht | null | undefined }): Promise<BuehnenFund[] | null> {
  const k = await kontextFuer(wer.person, wer.sicht);
  return k ? fundeFuer(art, k) : null;
}

/** Ein Ziel mit dem, was das Modell und der gespeicherte Verlauf darüber erfahren dürfen (`neutral`: nie der Titel eines Datensatzes). */
export interface GeprueftesZiel { ziel: BuehnenZiel; neutral: string }

/**
 * Die Eingabe von `ansicht_zeigen` → geprüftes Ziel: `art` + `kennung` = ein Datensatz, sonst `seite` = eine feste Seite (wie bisher).
 * Beides zusammen gibt es nicht — mit `art` zählt nur der Datensatz. `nurBusiness` wie bei `buehnenZiel` (unbekannt → null).
 */
export async function buehnenZielAusEingabe(
  eingabe: { seite?: unknown; art?: unknown; kennung?: unknown; warum?: unknown } | null | undefined,
  wer: { person: string | null | undefined; sicht: BuehnenSicht | null; nurBusiness: boolean | null },
): Promise<GeprueftesZiel | null> {
  const e = eingabe ?? {};
  if (e.art !== undefined || e.kennung !== undefined) {
    if (!istBuehnenArt(e.art)) return null;
    const ziel = datensatzZiel(e.art, await datensatzFund(e.art, e.kennung, wer), e.warum, { sicht: wer.sicht });
    return ziel ? { ziel, neutral: artName(e.art) } : null;
  }
  const ziel = buehnenZiel(e.seite, e.warum, { sicht: wer.sicht, nurBusiness: wer.nurBusiness });
  return ziel ? { ziel, neutral: ziel.titel } : null;
}

/**
 * Das Ziel eines Ablauf-Schritts (`{ seite, kennung? }`, lib/ablauf) → geprüfte Adresse: ohne `kennung` eine feste Seite, mit `kennung` der Datensatz
 * der Art `seite`. Dieselben Prüfungen wie `ansicht_zeigen`; die Konto-Art („nur Business“) liest der Server aus dem Konto der Person.
 */
export async function buehnenAdresseFuer(ziel: unknown, wer: { person: string | null | undefined; sicht: BuehnenSicht | null | undefined }): Promise<BuehnenZiel | null> {
  const w = buehnenWunschArt(ziel);
  const sicht = wer.sicht === 'privat' || wer.sicht === 'business' ? wer.sicht : null;
  if (!w || !wer.person) return null;
  if (w.art === 'datensatz') return datensatzZiel(w.datensatz, await datensatzFund(w.datensatz, w.kennung, { person: wer.person, sicht }), '', { sicht });
  const konto = await sicher(() => kontoSicht(wer.person), null);
  if (!konto || !konto.imHaushalt || konto.operativ) return null;
  if (sicht === 'privat' && !konto.privat) return null;
  return buehnenZiel(w.seite, '', { sicht, nurBusiness: konto.nurBusiness });
}

// ── „öffne <Art> <Name>“ ohne Modell — nur über dieselben Prüfer ───────────────────────────────────────────────────────────────────────────
/**
 * ALLE sichtbaren Datensätze der Art, die zu diesem Namen (oder dieser Kennung) passen — auf der ERSTEN Stufe, die überhaupt etwas findet (genauer
 * Titel vor „alle Wörter kommen vor“). Leer: keiner, nicht sichtbar, kein Konto in dieser Sicht. Für Aufrufer, die „keiner“ von „mehrere“ unterscheiden
 * müssen (19.12., lib/manni/befehle-gegenstand-server.ts) — wer nur das Eindeutige will, nimmt `datensatzSuchen`.
 */
export async function datensaetzeSuchen(art: BuehnenArt, name: string, wer: { person: string | null | undefined; sicht: BuehnenSicht | null | undefined }): Promise<BuehnenFund[]> {
  const k = await kontextFuer(wer.person, wer.sicht);
  const frage = suchWoerter(name);
  if (!k || !frage.length) return [];
  const funde = await fundeFuer(art, k);
  const genau = funde.find(f => f.kennung === name.trim());
  if (genau) return [genau];
  const q = frage.join(' ');
  const form = (f: BuehnenFund) => suchWoerter(f.titel).join(' ');
  const stufen: ((f: BuehnenFund) => boolean)[] = [
    f => form(f) === q,
    f => { const w = new Set(form(f).split(/[^a-z0-9]+/).filter(Boolean)); return q.length >= 3 && frage.every(x => x.split(/[^a-z0-9]+/).filter(Boolean).every(y => w.has(y))); },
  ];
  for (const passt of stufen) {
    const treffer = funde.filter(f => f.titel && passt(f));
    if (treffer.length) return treffer;
  }
  return [];
}

// ── Mandat/Lieferung über den KUNDEN finden (19.12., Assists) ─────────────────────────────────────────────────────────────────────────────
/** Rein: die Einträge, deren Text zum Namen passt — erst genau, sonst „alle Wörter kommen vor“ (dieselben zwei Stufen wie `datensaetzeSuchen`). */
export function nachNamen<T>(liste: readonly T[], text: (x: T) => string, name: string): T[] {
  const frage = suchWoerter(name);
  if (!frage.length) return [];
  const q = frage.join(' ');
  const form = (x: T) => suchWoerter(text(x)).join(' ');
  const stufen: ((x: T) => boolean)[] = [
    x => form(x) === q,
    x => { const w = new Set(form(x).split(/[^a-z0-9]+/).filter(Boolean)); return q.length >= 3 && frage.every(y => y.split(/[^a-z0-9]+/).filter(Boolean).every(z => w.has(z))); },
  ];
  for (const passt of stufen) {
    const treffer = liste.filter(x => !!text(x) && passt(x));
    if (treffer.length) return treffer;
  }
  return [];
}

/**
 * Mandate bzw. Lieferungen, die zu einem KUNDEN gehören — für „Starte das Onboarding für <Kunde>“ und „öffne Mandat <Kunde>“, wenn das Mandat einen
 * eigenen Titel trägt und die Suche über den Titel NICHTS fand. Drei Stufen, die erste mit Treffern gilt: Kundenname am Mandat → die EINE Firma
 * dieses Namens (`firmaId`) → der EINE Kontakt dieses Namens (`kontaktIds`). Mehrere Firmen bzw. Menschen dieses Namens → leer (nie raten).
 * Geliefert werden nur Datensätze, die `fundeFuer` der Person in dieser Sicht ohnehin zeigt — ein Mandat an einem Art.-18-Kontakt (Titel leer)
 * oder ein Kundenname, der der Name eines eingeschränkten Kontakts ist, findet sich so nie. Liest nur.
 */
export async function mandateZuKunde(art: 'mandat' | 'fall', name: string, wer: { person: string | null | undefined; sicht: BuehnenSicht | null | undefined }): Promise<BuehnenFund[]> {
  const k = await kontextFuer(wer.person, wer.sicht);
  if (!k || !suchWoerter(name).length) return [];
  const sichtbar = new Map((await fundeFuer(art, k)).filter(f => !!f.titel).map(f => [f.kennung, f]));
  if (!sichtbar.size) return [];
  const [c, namen] = await Promise.all([sicher(() => crm(k), null), sicher(gesperrteNamen, null)]);
  if (!c || !namen) return [];
  const mandate = c.crm.mandate.filter(m => da(m) && sichtbar.has(m.id));
  const funde = (l: readonly { id: string }[]) => l.map(m => sichtbar.get(m.id)!).filter(Boolean);
  const ueberKunde = nachNamen(mandate, m => titelOhneGesperrte(m.kunde ?? '', namen), name);
  if (ueberKunde.length) return funde(ueberKunde);
  const firmen = await datensaetzeSuchen('firma', name, wer);
  if (firmen.length > 1) return [];
  if (firmen.length === 1) { const t = mandate.filter(m => m.firmaId === firmen[0].kennung); if (t.length) return funde(t); }
  const menschen = await datensaetzeSuchen('kontakt', name, wer);
  if (menschen.length !== 1) return [];
  return funde(mandate.filter(m => (m.kontaktIds ?? []).includes(menschen[0].kennung)));
}

/**
 * Genau EIN Datensatz — über den Titel, bei Mandat/Lieferung sonst über den Kunden. Mehrere Treffer über den Titel → null (es wird dann NICHT
 * über den Kunden weitergesucht).
 */
export async function datensatzSuchenMitKunde(art: BuehnenArt, name: string, wer: { person: string | null | undefined; sicht: BuehnenSicht | null | undefined }): Promise<BuehnenFund | null> {
  const treffer = await datensaetzeSuchen(art, name, wer);
  if (treffer.length === 1) return treffer[0];
  if (treffer.length > 1 || (art !== 'mandat' && art !== 'fall')) return null;
  const k = await mandateZuKunde(art, name, wer);
  return k.length === 1 ? k[0] : null;
}

/** Genau EIN sichtbarer Datensatz der Art zu diesem Namen (oder dieser Kennung) — sonst null (keiner, mehrere, nicht sichtbar). */
export async function datensatzSuchen(art: BuehnenArt, name: string, wer: { person: string | null | undefined; sicht: BuehnenSicht | null | undefined }): Promise<BuehnenFund | null> {
  const treffer = await datensaetzeSuchen(art, name, wer);
  return treffer.length === 1 ? treffer[0] : null;
}

/**
 * „öffne Kontakt … und Deal …“ → geprüfte Ziele, oder null: kein reiner Öffnen-Befehl, kein Datensatz dabei (reine Seiten löst die Oberfläche
 * selbst auf — `oeffnenBefehl`), ein Ziel nicht eindeutig oder nicht sichtbar. Dann antwortet Manni wie bisher.
 */
export async function oeffnenAufloesen(text: string, wer: { person: string | null | undefined; sicht: BuehnenSicht | null; nurBusiness: boolean | null }): Promise<GeprueftesZiel[] | null> {
  const teile = oeffnenWunsch(text);
  if (!teile || !teile.some(t => t.art) || teile.length > OEFFNEN_MAX || !wer.sicht) return null;
  const aus: GeprueftesZiel[] = [];
  for (const t of teile) {
    let g: GeprueftesZiel | null = null;
    if (t.art) {
      // 19.12.: Mandat/Lieferung auch über den Kunden (nur eindeutig) — `datensatzSuchenMitKunde`.
      const ziel = datensatzZiel(t.art, await datensatzSuchenMitKunde(t.art, t.name, wer), '', { sicht: wer.sicht });
      g = ziel ? { ziel, neutral: artName(t.art) } : null;
    } else {
      const ziel = seitenZielZu(t.name, wer.sicht, wer.nurBusiness);
      g = ziel ? { ziel, neutral: ziel.titel } : null;
    }
    if (!g) return null;
    if (!aus.some(x => x.ziel.href === g!.ziel.href)) aus.push(g);
  }
  return aus;
}

/** Für Wächter: jede Art des Katalogs hat einen Leser. */
export const BUEHNEN_LESER_ARTEN = Object.keys(LESER).filter(a => a in BUEHNEN_DATENSATZ) as BuehnenArt[];
