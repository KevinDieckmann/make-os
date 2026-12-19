// ─── Manni: Produkt anlegen und Preis bzw. Preis-Teile ändern — nur als Karte (19.12., Funktions-Check „Was kann Manni“) ───────────────
// Bis dahin konnte Manni Produkte nur lesen (`stammdaten_lage`, Bühne `produkt`) und den Leistungstext vorschlagen. Hier die reinen Regeln der zwei
// neuen Arten von `crm_vorschlag` (lib/manni/crm-vorschlag.ts): `produkt_anlegen` und `produkt_preis`. Rein und getestet (tests/manni-luecken-1912.test.ts)
// — gelesen und geschrieben wird NICHT hier: die Karte legt `crm_vorschlag`, übernommen wird erst auf den Klick über `PATCH /api/crm/bestand`
// (Stand/409, Säuberer, Spiegeln des alten Preisfelds, Regeln „aktiv erst mit Leistungstext“, Rolle „nur Business“).
// Regeln der Produkt-Karte (lib/crm/CLAUDE.md, lib/crm/produkt-karte.ts): EINE Karte je Produkt, Preis-Teile kombinierbar (einmalig + je Einheit,
// monatlich + Erfolgsanteil …), Beträge netto in Cent. Geprüft wird mit DERSELBEN Prüfung wie der Server (`preisteilPruefen`/`produktPruefen`) —
// zu lang, zu viele, Unsinn → ein Fehlersatz, nie still gekürzt. Keine Namen, Preise oder Firmen im Code: alles kommt aus der Eingabe der Person.

import type { Leistung, PreisTeil, PreisTeilArt } from '@/lib/crm/typen';
import {
  PREIS_TEIL_ARTEN, PRODUKT_GRENZEN, hatPreisteile, hauptpreisAus, preisAusTeil, preiseText, preisText, preisteilPruefen, preisteileVon, produktPruefen,
} from '@/lib/crm/produkt-karte';
import { NAME_MAX } from '@/lib/crm/produkt-katalog';
import { ANGEBOT_GRENZEN, centAusEingabe } from '@/lib/crm/angebote';
import { bereichVonGesellschaft } from '@/lib/einheiten';
import { suchNorm } from '@/lib/text/such-norm';

export const PRODUKT_ARTEN = ['produkt_anlegen', 'produkt_preis'] as const;
export const istProduktArt = (v: unknown): v is typeof PRODUKT_ARTEN[number] => (PRODUKT_ARTEN as readonly unknown[]).includes(v);

/** Antwort im Modus Privat: Produkte und Preise gehören zum Business — es wird nichts abgelegt. */
export const PRODUKT_NUR_BUSINESS = 'Nicht vorgeschlagen: Produkte und Preise gehören zum Business — im Modus Privat bereite ich das nicht vor. Oben auf Business umschalten, dann geht es.';
/** Antwort, wenn das Produkt bzw. die Gesellschaft einer Privat-Einheit gehört. */
export const PRODUKT_PRIVAT_EINHEIT = 'Nicht vorgeschlagen: Das gehört zu einer Privat-Einheit — Produkte und Preise bereite ich nur für Business-Gesellschaften vor.';
/** Steht an jeder Preis-Karte: was die Änderung NICHT anfasst. */
export const PREIS_GILT = 'gilt für neue Angebote und Mandate — gestellte Angebote und laufende Mandate bleiben, wie sie sind';

export type ProduktFehler = { ok: false; klasse: 'eingabe' | 'grenze' | 'konflikt' | 'rechte' | 'nicht_gefunden'; fehler: string };
const nein = (klasse: ProduktFehler['klasse'], fehler: string): ProduktFehler => ({ ok: false, klasse, fehler });

const ARTEN = PREIS_TEIL_ARTEN.map(a => a.id);
const istObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Euro netto (Zahl oder deutsche Schreibweise „2.500,50“) → Cent; null = keine Zahl bzw. negativ. */
export function euroInCent(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;
  return typeof v === 'string' ? centAusEingabe(v) : null;
}

/** Die nächste freie Kennung `pt-<n>` (klein, zählend — wie die Karte der Oberfläche). */
function freieTeilId(vergeben: Set<string>): string {
  for (let n = 1; ; n += 1) { const id = `pt-${n}`; if (!vergeben.has(id)) { vergeben.add(id); return id; } }
}

/**
 * Preis-Teile aus der Eingabe des Werkzeugs: je Teil `art` (Preis-Form), `betrag`/`bis` in EURO netto, `rolle` (grund = gilt immer · option = nur wenn
 * gewählt), `einheit` (nur „je Einheit“), `text`, `kontingent`. Kennungen vergibt diese Stelle (`pt-<n>`, frei gegenüber `vergeben`). Geprüft je Teil
 * mit der Prüfung des Servers — der erste Fund kommt als Satz zurück.
 */
export function teileAusEingabe(roh: unknown, vergeben: Set<string>, startNr = 1): { ok: true; teile: PreisTeil[] } | ProduktFehler {
  if (!Array.isArray(roh) || !roh.length) return nein('eingabe', `Fehlgeschlagen: preise fehlt — eine Liste von Preis-Teilen, je Teil art (${ARTEN.join(', ')}) und betrag in Euro netto.`);
  if (roh.length > PRODUKT_GRENZEN.preise) return nein('grenze', `Fehlgeschlagen: höchstens ${PRODUKT_GRENZEN.preise} Preis-Teile je Produkt — nichts vorbereitet.`);
  const teile: PreisTeil[] = [];
  for (const [i, x] of roh.entries()) {
    const nr = startNr + i;
    if (!istObj(x)) return nein('eingabe', `Fehlgeschlagen: Preis-Teil ${nr} ist kein Objekt mit art und betrag.`);
    if (!ARTEN.includes(x.art as PreisTeilArt)) return nein('eingabe', `Fehlgeschlagen: Preis-Teil ${nr}: art ist ${ARTEN.join(', ')}.`);
    const art = x.art as PreisTeilArt;
    const betrag = x.betrag === undefined || x.betrag === null || x.betrag === '' ? undefined : euroInCent(x.betrag);
    if (betrag === null) return nein('eingabe', `Fehlgeschlagen: Preis-Teil ${nr}: betrag ist keine Zahl (Euro netto, z. B. 2500 oder „2.500,50“).`);
    const bis = x.bis === undefined || x.bis === null || x.bis === '' ? undefined : euroInCent(x.bis);
    if (bis === null) return nein('eingabe', `Fehlgeschlagen: Preis-Teil ${nr}: bis ist keine Zahl (Euro netto).`);
    if (x.rolle !== undefined && x.rolle !== 'grund' && x.rolle !== 'option') return nein('eingabe', `Fehlgeschlagen: Preis-Teil ${nr}: rolle ist grund (gilt immer) oder option (nur wenn gewählt).`);
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
    const teil = {
      id: freieTeilId(vergeben), art, rolle: x.rolle === 'option' ? 'option' as const : 'grund' as const,
      ...(betrag !== undefined ? { betragCent: betrag } : {}), ...(bis !== undefined ? { bisCent: bis } : {}),
      ...(text(x.einheit) ? { einheit: text(x.einheit) } : {}), ...(text(x.text) ? { text: text(x.text) } : {}), ...(text(x.kontingent) ? { kontingent: text(x.kontingent) } : {}),
    };
    const funde = preisteilPruefen(teil, nr);
    if (funde.length) return nein(funde.some(f => f.status === 413) ? 'grenze' : 'eingabe', `Fehlgeschlagen: ${funde.map(f => f.text).join(' · ')}`);
    teile.push(teil);
  }
  return { ok: true, teile };
}

/** Die ganze Liste gegen die Karten-Regeln des Servers (Anzahl, eindeutige Kennungen, mindestens ein Teil, der immer gilt). */
function listePruefen(teile: readonly PreisTeil[]): ProduktFehler | null {
  if (!teile.length) return nein('eingabe', 'Fehlgeschlagen: Ein Produkt braucht mindestens einen Preis-Teil — den letzten entferne ich nicht („kostenlos“ ist auch ein Preis-Teil).');
  const funde = produktPruefen({ preise: teile });
  return funde.length ? nein(funde.some(f => f.status === 413) ? 'grenze' : 'eingabe', `Fehlgeschlagen: ${funde.map(f => f.text).join(' · ')}`) : null;
}

const TYP_JE_ART: Record<PreisTeilArt, Leistung['typ']> = {
  monatlich: 'retainer', jaehrlich: 'retainer', kostenlos: 'diagnose', fest: 'sprint', je_einheit: 'sprint', tagessatz: 'sprint', stundensatz: 'sprint', erfolg: 'sprint',
};

/** Das neue Produkt, wie die Karte es zeigt und der Schreibweg es bekommt — ohne Kennung (die kommt beim Übernehmen aus der Karten-Kennung). */
export type ProduktEntwurf = Omit<Leistung, 'id' | 'geaendert'>;

/**
 * `produkt_anlegen`: Name, Preis-Teile, optional Gesellschaft (nur Business) und Leistungstext → ein Produkt als ENTWURF (aktiv geht es erst mit
 * Leistungstext und per Klick in der Karte — Regel des Servers). Gleicher Name im Katalog → Konflikt (dann `produkt_preis`).
 */
export function produktNeuPlanen(i: Record<string, unknown>, katalog: readonly Pick<Leistung, 'id' | 'name'>[]):
  { ok: true; produkt: ProduktEntwurf; vorher: string; nachher: string } | ProduktFehler {
  const name = typeof i.name === 'string' ? i.name.replace(/\s+/g, ' ').trim() : '';
  if (!name) return nein('eingabe', 'Fehlgeschlagen: name fehlt (wie das Produkt heißt).');
  if (name.length > NAME_MAX) return nein('grenze', `Fehlgeschlagen: Der Name ist zu lang (höchstens ${NAME_MAX} Zeichen) — nichts vorbereitet.`);
  const gleich = katalog.find(l => suchNorm(l.name) === suchNorm(name));
  if (gleich) return nein('konflikt', `Nicht vorgeschlagen: „${gleich.name}“ [${gleich.id}] gibt es schon im Katalog — den Preis ändert art produkt_preis.`);
  const gesellschaft = typeof i.gesellschaft === 'string' && i.gesellschaft ? i.gesellschaft : 'offen';
  if (gesellschaft !== 'offen' && bereichVonGesellschaft(gesellschaft) === 'privat') return nein('rechte', PRODUKT_PRIVAT_EINHEIT);
  const t = teileAusEingabe(i.preise, new Set());
  if (!t.ok) return t;
  const liste = listePruefen(t.teile);
  if (liste) return liste;
  const leistungstext = typeof i.text === 'string' ? i.text.trim() : '';
  if (leistungstext.length > ANGEBOT_GRENZEN.text) return nein('grenze', `Fehlgeschlagen: Der Leistungstext ist zu lang (höchstens ${ANGEBOT_GRENZEN.text} Zeichen) — nichts vorbereitet.`);
  const haupt = hauptpreisAus(t.teile)!;
  const produkt: ProduktEntwurf = {
    name, typ: TYP_JE_ART[haupt.art], stufe: 'kern', preis: preisAusTeil(haupt), preise: t.teile, lieferumfang: [],
    gesellschaft: gesellschaft as Leistung['gesellschaft'], status: 'entwurf', ...(leistungstext ? { angebot: { leistungstext } } : {}),
  };
  return {
    ok: true, produkt, vorher: 'noch nicht im Katalog',
    nachher: `„${name}“ als Entwurf · ${preiseText(produkt)} · Gesellschaft ${gesellschaft}${leistungstext ? ' · mit Leistungstext' : ' · ohne Leistungstext (aktiv geht es erst mit Text, in der Karte)'}`,
  };
}

const teileZeile = (teile: readonly PreisTeil[]) => teile.map(t => `${t.id} = ${preisText(t)}${t.rolle === 'option' ? ' (Option)' : ''}`).join(' · ');

/**
 * `produkt_preis`: am bestehenden Produkt (a) den Betrag EINES Preis-Teils setzen (`betrag` in Euro netto, bei mehreren Teilen mit `preis_teil` = pt-…),
 * (b) Preis-Teile dazunehmen (`preise`), (c) einen entfernen (`teil_weg`) — auch zusammen. Zurück kommen genau die Felder für den Schreibweg
 * (`preise` der Karte bzw. das alte Preisfeld, solange das Produkt keine Preis-Teile führt) und Vorher/Nachher für die Karte.
 */
export function preisAendernPlanen(l: Pick<Leistung, 'id' | 'name' | 'preis' | 'preise' | 'gesellschaft'>, i: Record<string, unknown>):
  { ok: true; felder: Partial<Pick<Leistung, 'preis' | 'preise'>>; vorher: string; nachher: string } | ProduktFehler {
  if (bereichVonGesellschaft(l.gesellschaft) === 'privat') return nein('rechte', PRODUKT_PRIVAT_EINHEIT);
  const karte = hatPreisteile(l);
  const jetzt = preisteileVon(l);
  const hatBetrag = i.betrag !== undefined && i.betrag !== null && i.betrag !== '';
  const weg = typeof i.teil_weg === 'string' ? i.teil_weg.trim() : '';
  const dazu = i.preise !== undefined && i.preise !== null;
  if (!hatBetrag && !weg && !dazu) {
    return nein('eingabe', `Fehlgeschlagen: nichts zu ändern — betrag (Euro netto${jetzt.length > 1 ? ', mit preis_teil' : ''}), preise (Preis-Teile dazu) oder teil_weg. „${l.name}“ heute: ${teileZeile(jetzt)}.`);
  }
  let teile: PreisTeil[] = jetzt.map(t => ({ ...t }));
  let nurBetragAlt: number | null = null;
  if (hatBetrag) {
    const cent = euroInCent(i.betrag);
    if (cent === null) return nein('eingabe', 'Fehlgeschlagen: betrag ist keine Zahl (Euro netto, z. B. 2500 oder „2.500,50“).');
    if (cent > PRODUKT_GRENZEN.betragCent) return nein('grenze', 'Fehlgeschlagen: Der Betrag ist zu hoch — nichts vorbereitet.');
    const wahl = typeof i.preis_teil === 'string' ? i.preis_teil.trim() : '';
    const ziel = wahl ? teile.find(t => t.id === wahl) : teile.length === 1 ? teile[0] : undefined;
    if (!ziel) return nein('eingabe', wahl ? `Fehlgeschlagen: Preis-Teil ${wahl.slice(0, 40)} gibt es an „${l.name}“ nicht. Vorhanden: ${teileZeile(jetzt)}.` : `Fehlgeschlagen: „${l.name}“ hat mehrere Preis-Teile — welcher? preis_teil angeben: ${teileZeile(jetzt)}.`);
    if (ziel.art === 'kostenlos') return nein('eingabe', `Fehlgeschlagen: Der Preis-Teil ist „kostenlos“ und hat keinen Betrag — über preise einen neuen Preis-Teil anlegen und den kostenlosen mit teil_weg (${karte ? ziel.id : 'pt-1'}) entfernen.`);
    if (typeof ziel.bisCent === 'number' && ziel.bisCent <= cent) return nein('eingabe', `Fehlgeschlagen: ${ziel.id} ist eine Spanne (${preisText(ziel)}) — der neue Betrag muss unter dem „bis“ liegen; die Spanne selbst ändert die Karte.`);
    if (ziel.betragCent === cent && !weg && !dazu) return nein('eingabe', `Nicht vorgeschlagen: ${ziel.id} steht schon bei ${preisText(ziel)} — nichts zu ändern.`);
    ziel.betragCent = cent;
    if (!karte) nurBetragAlt = cent;
  }
  if (dazu) {
    // Ein Produkt ohne Preis-Teile bekommt mit dem ersten zusätzlichen Teil seine Karte: der bisherige Preis wird der erste Teil (eigene Kennung).
    if (!karte) teile = teile.map(t => ({ ...t, id: 'pt-1' }));
    const t = teileAusEingabe(i.preise, new Set(teile.map(x => x.id)), teile.length + 1);
    if (!t.ok) return t;
    teile = [...teile, ...t.teile];
  }
  if (weg) {
    // Entfernen NACH dem Dazunehmen: so lässt sich ein Teil in EINEM Schritt ersetzen (z. B. „kostenlos“ → Festpreis).
    if (!karte && !dazu) return nein('eingabe', `Fehlgeschlagen: „${l.name}“ führt noch keine einzelnen Preis-Teile — es gibt nichts zu entfernen (Betrag ändern: betrag; Preis-Teile dazu: preise).`);
    if (!teile.some(t => t.id === weg)) return nein('eingabe', `Fehlgeschlagen: Preis-Teil ${weg.slice(0, 40)} gibt es an „${l.name}“ nicht. Vorhanden: ${teileZeile(teile)}.`);
    teile = teile.filter(t => t.id !== weg);
  }
  const vorher = preiseText(l);
  // Nur der Betrag am alten Preisfeld (Produkt ohne Preis-Teile): genau dieses Feld ändern — die Karte entsteht nicht nebenbei.
  if (!karte && !dazu) {
    const preis = { ...l.preis, betrag: (nurBetragAlt ?? 0) / 100 };
    return { ok: true, felder: { preis }, vorher, nachher: `${preiseText({ preis })} · ${PREIS_GILT}` };
  }
  const liste = listePruefen(teile);
  if (liste) return liste;
  return { ok: true, felder: { preise: teile }, vorher, nachher: `${preiseText({ preis: l.preis, preise: teile })} · ${PREIS_GILT}` };
}
