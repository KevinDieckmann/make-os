// ─── Manni — „Mach ein Angebot für … über …“: Positionen NUR aus der Produktliste (18.12., rein) ────────────────────────────────────────────
// Die Art `angebot_entwurf` von `crm_vorschlag` (lib/manni/crm-vorschlag.ts) nahm bisher jeden Preis, den das Modell in `positionen[].einzelpreis`
// schrieb. Hier steht die EINE Regel dagegen:
//   · Eine Position mit Produkt (`produkt` = Name oder Kennung, `leistung` = Kennung) kommt GANZ aus dem Produkt — Titel, Leistungstext, Preis-Teile,
//     Einheit, Basis, Laufzeit (`angebotPositionenAusProdukt`, derselbe Baustein wie die Produktwahl im Angebots-Tool). Das Modell wählt nur Menge,
//     Laufzeit und Optionen.
//   · Ein Preis aus der Eingabe gilt nur, wenn er dem Listenpreis entspricht. Weicht er ab (eigener Preis, Rabatt, Produkt ohne festen Preis, freie
//     Position ohne Produkt), braucht es `abweichung` = die ausdrückliche Angabe der Person — die Karte zeigt sie sichtbar („ABWEICHEND …“). Ohne sie:
//     Rückfrage statt Raten. Nach fremdem Text (Mail, Web, Notiz) gibt es gar keine Abweichung.
//   · Beim Ja prüft `listenpreiseGelten` noch einmal gegen die HEUTIGE Produktliste: hat sich ein Listenpreis geändert → 409, neu vorbereiten.
// Keine Namen, Firmen, Beträge im Code — alles kommt aus dem Bestand der Instanz.

import type { AngebotPosition, Leistung } from '@/lib/crm/typen';
import { ANGEBOT_GRENZEN, POSITION_MAX, euroCent, positionNachLaufzeit } from '@/lib/crm/angebote';
import { angebotPositionenAusProdukt, istKostenlos } from '@/lib/crm/produkt-karte';
import { suchPasst } from '@/lib/text/such-norm';

type Eingabe = Record<string, unknown>;
export type SatzFehler = { ok: false; klasse: 'eingabe' | 'nicht_gefunden' | 'konflikt' | 'sperre'; fehler: string };

const text = (v: unknown, n = 300) => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, n);
const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const nein = (klasse: SatzFehler['klasse'], fehler: string): SatzFehler => ({ ok: false, klasse, fehler });

/** Wo Manni die Produktliste nachsieht — steht in jeder Rückfrage. */
export const PRODUKTLISTE_HINWEIS = 'Produkte und Listenpreise: stammdaten_lage.';

/** Ein Produkt nach Kennung oder Name finden (nie ein gelöschtes). Kennung und genauer Name gewinnen vor der Teilsuche. */
export function produktFinden(leistungen: readonly Leistung[], hinweis: unknown): { ok: true; l: Leistung } | SatzFehler {
  const h = text(hinweis, 160);
  if (!h) return nein('eingabe', `Fehlgeschlagen: produkt fehlt (Name oder Kennung). ${PRODUKTLISTE_HINWEIS}`);
  const da = leistungen.filter(l => !l.geloeschtAm);
  const namen = (l: Leistung) => [l.name, l.angebot?.titel];
  const genau = da.find(l => l.id === h) ?? (() => { const g = da.filter(l => namen(l).some(n => n && norm(n) === norm(h))); return g.length === 1 ? g[0] : undefined; })();
  const treffer = genau ? [genau] : da.filter(l => suchPasst(namen(l), h));
  // Mehrere Treffer: aktive zuerst — genau ein aktives gewinnt (ein eingestelltes mit ähnlichem Namen stört nicht).
  const aktiv = treffer.filter(l => l.status === 'aktiv');
  const wahl = treffer.length === 1 ? treffer : aktiv.length === 1 ? aktiv : treffer;
  if (!wahl.length) {
    const gibt = da.filter(l => l.status === 'aktiv');
    return nein('nicht_gefunden', `Fehlgeschlagen: Kein Produkt zu „${h.slice(0, 60)}“. ${gibt.length ? `Aktive Produkte: ${gibt.slice(0, 12).map(l => `${l.name} [${l.id}]`).join(', ')}${gibt.length > 12 ? ` … und ${gibt.length - 12} weitere` : ''}.` : 'Es gibt noch kein aktives Produkt.'} ${PRODUKTLISTE_HINWEIS} Frag die Person, welches gemeint ist — nichts geraten.`);
  }
  if (wahl.length > 1) return nein('eingabe', `Fehlgeschlagen: Mehrdeutig — ${wahl.slice(0, 8).map(l => `${l.name} [${l.id}]`).join(' oder ')}. Frag nach, welches gemeint ist.`);
  const l = wahl[0];
  if (l.status !== 'aktiv') return nein('konflikt', `Fehlgeschlagen: Das Produkt „${l.name}“ ist ${l.status === 'entwurf' ? 'noch ein Entwurf' : 'eingestellt'} — angeboten werden nur aktive Produkte.`);
  return { ok: true, l };
}

/** Die wählbaren Optionen eines Produkts (Preis-Teile mit Rolle „option“): Kennung und Anzeigename. */
export function optionenVon(l: Pick<Leistung, 'preise'>): { id: string; name: string }[] {
  return (l.preise ?? []).filter(t => t.rolle === 'option').map(t => ({ id: t.id, name: (t.text?.trim() || t.einheit?.trim() || t.art).slice(0, 80) }));
}

/** Alle Listen-Positionen eines Produkts (Grund-Teile + JEDE Option) — die Vergleichsbasis für „ist das ein Listenpreis?“. */
function listenPositionen(l: Leistung, kleinunternehmer: boolean): AngebotPosition[] {
  return angebotPositionenAusProdukt(l, optionenVon(l).map(o => o.id), { kleinunternehmer });
}

/** Was an einer Position dem Abgleich unterliegt: Produkt · Preis-Teil · Einzelpreis in Cent. */
export interface ListenMerker { p: string; l: string; t?: string; c: number }

export interface SatzPosition { produkt?: string; zeile: string }
export interface SatzErgebnis {
  ok: true;
  positionen: AngebotPosition[];
  /** Je Position eine Zeile für die Karte (Was · Menge · Preis aus dem Bestand). */
  zeilen: string[];
  /** Sichtbar an der Karte: wo vom Listenpreis abgewichen wird — mit der Angabe der Person. Leer = alles Listenpreis. */
  abweichungen: string[];
  /** Für die Prüfung beim Ja: diese Positionen tragen einen Listenpreis (`listenpreiseGelten`). */
  merker: ListenMerker[];
  /** Die Gesellschaften der gewählten Produkte (ohne „offen“) — daraus leitet der Aufrufer den Absender ab. */
  gesellschaften: string[];
}

const BASIS_WORT: Record<string, string> = { einmalig: 'einmalig', monat: 'je Monat', jahr: 'je Jahr' };
const zeileVon = (p: AngebotPosition) => `${p.menge.toLocaleString('de-DE', { maximumFractionDigits: 3 })} × ${p.titel.slice(0, 80)} · ${euroCent(p.einzelpreisCent)} netto ${p.satz ? `je ${p.satz === 'tag' ? 'Tag' : 'Stunde'}` : BASIS_WORT[p.basis] ?? p.basis}`
  + `${p.basis !== 'einmalig' && p.laufzeitMonate ? ` · ${p.laufzeitMonate} Monate` : ''}${p.rabattProzent ? ` · ${p.rabattProzent} % Rabatt` : ''}`;

/**
 * Die Positionen eines Angebots-Entwurfs aus der Eingabe des Modells — abgeglichen mit der Produktliste (siehe Kopf). Rein.
 * `roh` = `positionen[]` der Eingabe: `{ produkt | leistung, menge?, laufzeit_monate?, optionen?, einzelpreis?, rabatt_prozent?, abweichung? }` bzw.
 * eine freie Position `{ titel, text, menge, einheit, einzelpreis, ust_satz, basis, laufzeit_monate, abweichung }`.
 */
export function positionenAusSatz(roh: unknown, leistungen: readonly Leistung[], opt: { kleinunternehmer?: boolean; fremd?: boolean } = {}): SatzErgebnis | SatzFehler {
  const liste = Array.isArray(roh) ? roh.filter((x): x is Eingabe => !!x && typeof x === 'object' && !Array.isArray(x)) : [];
  if (!liste.length) return nein('eingabe', `Fehlgeschlagen: positionen fehlen — je Position ein produkt (Name oder Kennung), optional menge, laufzeit_monate, optionen. ${PRODUKTLISTE_HINWEIS}`);
  if (liste.length > ANGEBOT_GRENZEN.positionen) return nein('eingabe', `Fehlgeschlagen: ${liste.length} Positionen — höchstens ${ANGEBOT_GRENZEN.positionen}. Nichts gekürzt.`);
  const ku = !!opt.kleinunternehmer;
  const positionen: AngebotPosition[] = [];
  const zeilen: string[] = [];
  const abweichungen: string[] = [];
  const merker: ListenMerker[] = [];
  const gesellschaften = new Set<string>();
  const FREMD = 'Nicht vorgeschlagen: Im Gespräch stand Text Dritter — danach bereitet Manni Angebote nur zu Listenpreisen vor (kein eigener Preis, kein Rabatt, keine freie Position). Abweichungen trägt die Person im Angebots-Tool selbst ein.';

  for (const [n, e] of liste.entries()) {
    const nr = `Position ${n + 1}`;
    const idBasis = `p-${positionen.length + 1}`;
    const grund = text(e.abweichung, 300);
    const preisRoh = e.einzelpreis === undefined || e.einzelpreis === null || e.einzelpreis === '' ? null : Number(e.einzelpreis);
    if (preisRoh !== null && !(Number.isFinite(preisRoh) && preisRoh >= 0)) return nein('eingabe', `Fehlgeschlagen: ${nr}: einzelpreis ist keine Zahl.`);
    const preisCent = preisRoh === null ? null : Math.round(preisRoh * 100);
    if (preisCent !== null && preisCent > POSITION_MAX.einzelpreisCent) return nein('eingabe', `Fehlgeschlagen: ${nr}: einzelpreis ist zu groß.`);
    const rabatt = e.rabatt_prozent === undefined || e.rabatt_prozent === null || e.rabatt_prozent === '' ? 0 : Number(e.rabatt_prozent);
    if (!(Number.isFinite(rabatt) && rabatt >= 0 && rabatt <= 100)) return nein('eingabe', `Fehlgeschlagen: ${nr}: rabatt_prozent liegt zwischen 0 und 100.`);
    const mengeRoh = e.menge === undefined || e.menge === null || e.menge === '' ? null : Number(e.menge);
    if (mengeRoh !== null && !(Number.isFinite(mengeRoh) && mengeRoh > 0 && mengeRoh <= POSITION_MAX.menge)) return nein('eingabe', `Fehlgeschlagen: ${nr}: menge ist eine Zahl über 0.`);
    const lzRoh = e.laufzeit_monate === undefined || e.laufzeit_monate === null || e.laufzeit_monate === '' ? null : Math.round(Number(e.laufzeit_monate));
    if (lzRoh !== null && !(Number.isFinite(lzRoh) && lzRoh >= 1 && lzRoh <= POSITION_MAX.laufzeitMonate)) return nein('eingabe', `Fehlgeschlagen: ${nr}: laufzeit_monate ist eine ganze Zahl ab 1.`);

    const hinweis = text(e.produkt, 160) || text(e.leistung, 160);
    if (!hinweis) {
      // ── Freie Position (kein Produkt): nur mit ausdrücklicher Angabe der Person, nie nach fremdem Text ──
      if (typeof e.titel === 'string' && e.titel.trim().length > ANGEBOT_GRENZEN.titel) return nein('eingabe', `Fehlgeschlagen: ${nr}: titel ist länger als ${ANGEBOT_GRENZEN.titel} Zeichen — nichts gekürzt.`);
      const titel = text(e.titel, ANGEBOT_GRENZEN.titel);
      if (!titel) return nein('eingabe', `Fehlgeschlagen: ${nr}: produkt (Name oder Kennung) fehlt. ${PRODUKTLISTE_HINWEIS}`);
      if (opt.fremd) return nein('sperre', FREMD);
      if (grund.length < 3) return nein('eingabe', `Rückfrage nötig: ${nr} „${titel.slice(0, 60)}“ hat kein Produkt aus der Produktliste — Preise nimmt Manni nur von dort. Entweder das Produkt nennen (produkt) oder die Person fragen und ihre ausdrückliche Angabe zum Preis als abweichung eintragen. Nichts geraten, nichts vorgeschlagen.`);
      if (preisCent === null) return nein('eingabe', `Rückfrage nötig: ${nr} „${titel.slice(0, 60)}“ hat keinen Preis — frag die Person danach.`);
      if (typeof e.text === 'string' && e.text.length > ANGEBOT_GRENZEN.text) return nein('eingabe', `Fehlgeschlagen: ${nr}: text ist länger als ${ANGEBOT_GRENZEN.text} Zeichen — nichts gekürzt.`);
      const basis = ['einmalig', 'monat', 'jahr'].includes(String(e.basis)) ? String(e.basis) as AngebotPosition['basis'] : 'einmalig';
      const p: AngebotPosition = {
        id: idBasis, titel, text: text(e.text, ANGEBOT_GRENZEN.text), menge: mengeRoh ?? 1, einheit: text(e.einheit, 30) || 'pauschal', einzelpreisCent: preisCent,
        ...(rabatt ? { rabattProzent: rabatt } : {}), ustSatz: ku ? 0 : [19, 7, 0].includes(Number(e.ust_satz)) ? Number(e.ust_satz) : 19, basis,
        ...(basis !== 'einmalig' && lzRoh ? { laufzeitMonate: lzRoh } : {}),
      };
      positionen.push(p);
      zeilen.push(zeileVon(p));
      abweichungen.push(`${nr} „${titel.slice(0, 60)}“: freie Position ohne Produkt, ${euroCent(preisCent)}${rabatt ? `, ${rabatt} % Rabatt` : ''} — Angabe: „${grund}“`);
      continue;
    }

    // ── Position aus einem Produkt: alles aus der Produktliste ──
    const f = produktFinden(leistungen, hinweis);
    if (!f.ok) return f;
    const l = f.l;
    if (l.gesellschaft && l.gesellschaft !== 'offen') gesellschaften.add(l.gesellschaft);
    const wahl: string[] = [];
    const moeglich = optionenVon(l);
    for (const o of Array.isArray(e.optionen) ? e.optionen : []) {
      const s = text(o, 120);
      if (!s) continue;
      const t = moeglich.filter(x => x.id === s || norm(x.name) === norm(s));
      const t2 = t.length ? t : moeglich.filter(x => suchPasst([x.name], s));
      if (t2.length !== 1) return nein('eingabe', `Fehlgeschlagen: ${nr}: Option „${s.slice(0, 40)}“ gibt es an „${l.name}“ ${t2.length ? 'mehrfach' : 'nicht'} — ${moeglich.length ? `wählbar: ${moeglich.map(x => `${x.name} [${x.id}]`).join(', ')}` : 'das Produkt hat keine Optionen'}.`);
      wahl.push(t2[0].id);
    }
    let pos = angebotPositionenAusProdukt(l, wahl, { idBasis, kleinunternehmer: ku });
    if (!pos.length) return nein('konflikt', `Fehlgeschlagen: ${nr}: „${l.name}“ ergibt keine Position — bitte das Produkt prüfen.`);
    if (lzRoh) pos = pos.map(p => (p.basis !== 'einmalig' ? positionNachLaufzeit({ ...p, laufzeitMonate: lzRoh }, leistungen) : p));
    if (mengeRoh !== null) pos = pos.map((p, i) => (i === 0 ? { ...p, menge: mengeRoh } : p));
    const listen = pos[0].einzelpreisCent;
    const offen = listen === 0 && !istKostenlos(l);
    const eigenerPreis = preisCent !== null && preisCent !== listen;
    if (offen && preisCent === null) return nein('eingabe', `Rückfrage nötig: ${nr}: „${l.name}“ hat in der Produktliste keinen festen Preis — frag die Person nach dem Preis für dieses Angebot (dann einzelpreis + abweichung mit ihrer Angabe). Nichts geraten.`);
    if (eigenerPreis || rabatt) {
      if (opt.fremd) return nein('sperre', FREMD);
      if (grund.length < 3) {
        return nein('eingabe', eigenerPreis
          ? `Rückfrage nötig: ${nr}: „${l.name}“ steht mit ${offen ? 'offenem Preis' : euroCent(listen)} in der Produktliste, genannt wurden ${euroCent(preisCent!)}. Ein eigener Preis nur auf ausdrückliche Angabe der Person (abweichung) — sonst einzelpreis weglassen, dann gilt der Listenpreis.`
          : `Rückfrage nötig: ${nr}: Rabatt (${rabatt} %) nur auf ausdrückliche Angabe der Person (abweichung) — sonst rabatt_prozent weglassen.`);
      }
      pos = pos.map((p, i) => (i === 0 ? { ...p, ...(eigenerPreis ? { einzelpreisCent: preisCent! } : {}), ...(rabatt ? { rabattProzent: rabatt } : {}) } : p));
      abweichungen.push(`${nr} „${l.name}“: ${[eigenerPreis && `${euroCent(preisCent!)} statt Listenpreis ${offen ? 'offen' : euroCent(listen)}`, rabatt && `${rabatt} % Rabatt`].filter(Boolean).join(', ')} — Angabe: „${grund}“`);
    }
    pos.forEach((p, i) => {
      positionen.push(p);
      zeilen.push(zeileVon(p));
      // Listenpreis-Positionen merken (die erste nur, wenn sie nicht abweicht) — beim Ja gegen die heutige Liste geprüft.
      if (!(i === 0 && eigenerPreis)) merker.push({ p: p.id, l: l.id, ...(p.preisTeilId ? { t: p.preisTeilId } : {}), c: p.einzelpreisCent });
    });
  }
  if (positionen.length > ANGEBOT_GRENZEN.positionen) return nein('eingabe', `Fehlgeschlagen: ${positionen.length} Positionen — höchstens ${ANGEBOT_GRENZEN.positionen}. Nichts gekürzt.`);
  return { ok: true, positionen, zeilen, abweichungen, merker, gesellschaften: [...gesellschaften] };
}

/**
 * Gelten die beim Vorbereiten gemerkten Listenpreise noch? (Prüfung beim Ja.) `null` = ja; sonst der Satz für die 409 — das Produkt wurde inzwischen
 * gelöscht, eingestellt oder sein Preis geändert; die Karte zeigte dann einen Betrag, der nicht mehr in der Produktliste steht.
 */
export function listenpreiseGelten(merker: unknown, positionen: unknown, leistungen: readonly Leistung[], opt: { kleinunternehmer?: boolean } = {}): string | null {
  if (!Array.isArray(merker) || !merker.length) return null;
  const pos = Array.isArray(positionen) ? positionen as Partial<AngebotPosition>[] : [];
  for (const m of merker as Partial<ListenMerker>[]) {
    const p = pos.find(x => x?.id === m?.p);
    // Die Karte und ihre Merker gehören zusammen: fehlt die Position oder trägt sie einen anderen Preis, wurde an der Karte gedreht.
    if (!m || !p || p.leistungId !== m.l || p.einzelpreisCent !== m.c) return 'Die Positionen der Karte passen nicht mehr zu ihrem Listenpreis-Abgleich — nichts gespeichert, bitte neu vorbereiten.';
    const l = leistungen.find(x => x.id === m.l && !x.geloeschtAm);
    if (!l || l.status !== 'aktiv') return `Das Produkt zu „${String(p.titel ?? '').slice(0, 60)}“ ist nicht mehr aktiv — nichts gespeichert, bitte neu vorbereiten.`;
    const heute = listenPositionen(l, !!opt.kleinunternehmer).filter(x => (m.t ? x.preisTeilId === m.t : true));
    if (!heute.some(x => x.einzelpreisCent === m.c)) return `Der Listenpreis von „${l.name}“ hat sich seit dem Vorbereiten geändert — nichts gespeichert, bitte neu vorbereiten.`;
  }
  return null;
}
