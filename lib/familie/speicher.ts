// ─── Familie & Partnerschaft — Speicher je Haushalt ─────────────────────────
// familie--<haushalt>, Zugriff nur über haushaltVon (streng, ohne Rückfall).
// Neu angelegt mit Startinhalten aus dem Katalog: tägliche Rituale,
// Date-Ideen, Aufgabenkarten (ohne Inhaber — die verteilt ihr gemeinsam).

import { loadJson, updateJson } from '@/lib/store/local-db';
import { wendeAn, type ListenOp } from '@/lib/sync';
import { DATE_IDEEN, KARTEN, TAGES_RITUALE } from './katalog';
import { geburtstagSaeubern } from '@/lib/kalender/geburtstag';
import { localDay } from '@/lib/zeit';
import { tageDatumSpiegeln } from './logik';
import { LISTEN, type Familie, type Liste, type Einstellungen, type Profil, type Vision } from './typen';
import { visionSetzen, visionTeilSetzen, VisionVerboten, type VisionTeil } from './vision';
import { PaarFehler, PAAR_GRENZEN, setzePaarEinstellungen } from './paar-schreiben';
import { standFuer, eintragInSicht, ohneStand } from './listen-stand';

export const familieName = (haushalt: string) => `familie--${haushalt}`;

export const STANDARD_EINSTELLUNGEN: Einstellungen = { gespraech: { wochentag: 0, uhrzeit: '19:00', dauerMin: 45 }, businessFrei: [{ tage: [0], von: '00:00', bis: '23:59' }, { tage: [1, 2, 3, 4, 5], von: '20:00', bis: '23:59' }], kinder: false, ausnahmeBis: null };

export function startBestand(jetzt: string): Familie {
  const s = { von: 'system', am: jetzt };
  return {
    einstellungen: STANDARD_EINSTELLUNGEN,
    gespraeche: [], themen: [], vereinbarungen: [], wertschaetzungen: [],
    rituale: TAGES_RITUALE.map(r => ({ ...r, ...s })), ritualtage: [],
    ideen: DATE_IDEEN.map(d => ({ ...d, ...s })), dates: [],
    lovemap: [], wuensche: [], profile: [], reparaturen: [], visionen: [], tage: [],
    karten: KARTEN.map(k => ({ ...k, ...s, inhaber: null, geprueft: null, aktiv: true })), menschen: [],
  };
}

export async function ladeFamilie(haushalt: string): Promise<Familie> {
  const f = await loadJson<Familie>(familieName(haushalt));
  if (f) return { ...startBestand(new Date().toISOString()), ...f };
  const neu = startBestand(new Date().toISOString());
  return (await updateJson<Familie>(familieName(haushalt), cur => cur ?? neu));
}

const text = (v: unknown, n = 2000) => String(v ?? '').slice(0, n);
/**
 * Nie still kürzen (29.11., Go-live privat): ein Text über der Grenze → `PaarFehler` 413 (Route: nichts gespeichert). `name` steht im Satz.
 * Für Felder, die der Browser frei schreibt (Profil, Einstellungen); Kurzwerte wie Uhrzeiten prüfen ihre Form selbst.
 */
export function textGrenze(v: unknown, n: number, name: string): string {
  const t = String(v ?? '');
  if (t.length > n) throw new PaarFehler(`${name} ist zu lang (höchstens ${n} Zeichen) — nicht gespeichert.`, 413);
  return t;
}
/** Grenzen der freien Familien-Felder (Zeichen bzw. Anzahl) — darüber 413. */
export const FAMILIE_GRENZEN = { profil: 1000, kennung: 60, businessFrei: 10 } as const;
const tag = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null);

/**
 * Einzeländerungen anwenden. Wer anlegt, steht in „von“; fremde private Einträge sind tabu.
 * Stand (29.11., lib/familie/listen-stand.ts): eine Änderung MIT `stand` an einem vorhandenen Eintrag, der sich inzwischen geändert hat →
 * `PaarFehler` 409 mit `konflikte[]` (alles oder nichts); ein Upsert OHNE Stand auf einen vorhandenen Eintrag führt nur die mitgeschickten
 * Felder zusammen (Teil-Merge, nie ganzer Ersatz). `stand` selbst wird nie gespeichert.
 */
export function wendeFamilieAn(f: Familie, ops: ListenOp[], person: string, jetzt: string): { familie: Familie; angewandt: number; abgelehnt: number } {
  let angewandt = 0, abgelehnt = 0;
  const konflikte: { liste: string; id: string; aktuell: unknown }[] = [];
  const neu = { ...f } as Familie & Record<string, unknown>;
  for (const name of LISTEN) {
    const eigene = ops.filter(o => o.liste === name);
    if (!eigene.length) continue;
    const liste = (f[name] ?? []) as unknown as Record<string, unknown>[];
    const nachId = new Map(liste.map(x => [String(x.id), x]));
    // Private Einträge des anderen dürfen weder geändert noch gelöscht werden.
    const erlaubt = eigene.filter(o => {
      const alt = nachId.get(String(o.op === 'delete' ? o.id : o.eintrag?.id));
      const fremdPrivat = alt && alt.sichtbarkeit === 'nur-ich' && alt.von !== person;
      if (fremdPrivat) abgelehnt++;
      return !fremdPrivat;
    });
    // Stand prüfen und Upserts ohne Stand zu Teil-Merges machen (29.11.).
    const vorbereitet: ListenOp[] = [];
    for (const o of erlaubt) {
      const id = String((o.op === 'upsert' ? o.eintrag?.id : o.id) ?? '');
      const alt = nachId.get(id);
      if (alt && typeof o.stand === 'string' && o.stand && o.stand !== standFuer(name, alt, person)) {
        konflikte.push({ liste: name, id, aktuell: { ...eintragInSicht(name, alt, person), stand: standFuer(name, alt, person) } });
        continue;
      }
      if (o.op === 'upsert' && o.eintrag) {
        const e = ohneStand(o.eintrag);
        vorbereitet.push({ ...o, eintrag: alt && !o.stand ? { ...alt, ...e } : e });
      } else if (o.op === 'teil' && o.felder) vorbereitet.push({ ...o, felder: ohneStand(o.felder) });
      else vorbereitet.push(o);
    }
    const r = wendeAn(liste, vorbereitet, 'id', roh => {
      const id = String(roh.id ?? '');
      if (!id) return null;
      if (id.length > FAMILIE_GRENZEN.kennung) throw new PaarFehler(`Kennung zu lang (höchstens ${FAMILIE_GRENZEN.kennung} Zeichen) — nicht gespeichert.`, 400);
      const alt = nachId.get(id);
      const aus: Record<string, unknown> = { ...roh, id, von: alt?.von ?? person, am: alt?.am ?? jetzt, sichtbarkeit: roh.sichtbarkeit === 'nur-ich' ? 'nur-ich' : 'paar' };
      // Reparatur: jeder schreibt nur die eigene Reflexion. Die des anderen
      // (die man ungeteilt gar nicht sieht) bleibt aus dem Bestand erhalten.
      // Menschen (29.09., K2): Geburtstag in EINER Form (TT.MM. oder JJJJ-MM-TT, sonst null). `kontaktId` (alte
      // CRM-Verknüpfung) fällt weg (F2 N4) — auch aus dem Bestand, sobald der Mensch das nächste Mal geschrieben wird.
      if (name === 'menschen') {
        aus.geburtstag = geburtstagSaeubern(roh.geburtstag, localDay(new Date(jetzt))) ?? null;
        delete aus.kontaktId;
      }
      // Wichtige Tage (29.09., K2): bei einem Geburtstag mit Verweis auf einen Menschen führt der Mensch. `datum` ist nur die
      // Kopie für den Rückweg zum alten Stand (U1 B2) — gesetzt unten von `tageDatumSpiegeln`, nie aus dem Browser.
      if (name === 'tage') {
        if (roh.art === 'geburtstag' && typeof roh.menschId === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(roh.menschId)) { aus.menschId = roh.menschId; aus.datum = typeof alt?.datum === 'string' ? alt.datum : ''; }
        else delete aus.menschId;
      }
      // Termin im gemeinsamen Kalender (29.09., K5): die UID schreibt NUR der Server (lib/kalender/spiegel-server.ts) —
      // ein Browser mit älterem Stand kann sie weder setzen noch verlieren (sonst bliebe der Termin bei „Absagen“ stehen).
      if (name === 'dates') { if (typeof alt?.kalenderUid === 'string') aus.kalenderUid = alt.kalenderUid; else delete aus.kalenderUid; }
      // Wertschätzung (27.11., Paar-Funktionen): Text, Warum, Empfänger und Tag ändert nur, wer sie schrieb; „gesehen“ setzt nur die
      // Empfängerin bzw. der Empfänger — mit Serverzeit, einmal (danach bleibt der erste Zeitpunkt). Warum über der Grenze → 413.
      if (name === 'wertschaetzungen') {
        if (alt && alt.von !== person) { for (const k of ['text', 'warum', 'an', 'datum']) { if (k in alt) aus[k] = alt[k]; else delete aus[k]; } }
        if (typeof aus.warum === 'string' && aus.warum.length > PAAR_GRENZEN.warum) throw new PaarFehler(`Das „Warum“ ist zu lang (höchstens ${PAAR_GRENZEN.warum} Zeichen) — nicht gespeichert.`, 413);
        if (aus.warum !== undefined && typeof aus.warum !== 'string') delete aus.warum;
        const gesehen = typeof alt?.gesehenAm === 'string' ? alt.gesehenAm : (aus.an === person && alt && roh.gesehenAm ? jetzt : undefined);
        if (gesehen) aus.gesehenAm = gesehen; else delete aus.gesehenAm;
      }
      if (name === 'reparaturen') {
        type Refl = { person: string };
        const eigene = ((roh.reflexionen as Refl[]) ?? []).filter(x => x?.person === person);
        const fremde = ((alt?.reflexionen as Refl[]) ?? []).filter(x => x?.person !== person);
        aus.reflexionen = [...fremde, ...eigene];
        // paar-rhythmus (28.11.): Konflikt-Pause „wir reden um … weiter“ — unverändert bleibt sie, neu nur in der Zukunft und ≤ 24 h.
        if (aus.pauseBisAm !== undefined && aus.pauseBisAm !== alt?.pauseBisAm && !pauseBisGueltig(aus.pauseBisAm, jetzt)) {
          if (typeof alt?.pauseBisAm === 'string') aus.pauseBisAm = alt.pauseBisAm; else delete aus.pauseBisAm;
        }
      }
      return aus;
    });
    angewandt += r.angewandt;
    (neu as Record<string, unknown>)[name] = r.liste;
  }
  if (konflikte.length) throw new PaarFehler('Inzwischen hat jemand anderes etwas geändert — deine Fassung ist nicht gespeichert. Bitte ansehen und erneut speichern.', 409, konflikte);
  // Rückweg (U1 B2): nach allen Listen (ein Mensch kann im selben Aufruf seinen Geburtstag bekommen) spiegelt jeder
  // Geburtstag mit Verweis sein Datum vom Menschen — der alte Stand af4679a braucht `datum` (sonst RangeError).
  if (ops.some(o => o.liste === 'tage' || o.liste === 'menschen')) {
    const s = tageDatumSpiegeln(neu.tage, neu.menschen, new Set(f.tage.map(t => t.id)));
    neu.tage = s.tage;
    angewandt -= s.verworfen;
    abgelehnt += s.verworfen;
  }
  return { familie: neu, angewandt, abgelehnt };
}

/** `personen` = Speichernamen der Konten des Haushalts (Vision: eine Anlegerin ohne Konto sperrt nichts, 08.10.). */
export function setzeFelder(f: Familie, felder: Record<string, unknown>, person: string, jetzt: string, personen?: ReadonlySet<string>): Familie {
  const n = { ...f };
  if (felder.einstellungen && typeof felder.einstellungen === 'object') {
    const e = felder.einstellungen as Partial<Einstellungen>;
    n.einstellungen = {
      ...f.einstellungen,
      ...(e.gespraech ? { gespraech: { wochentag: Math.max(0, Math.min(6, Number(e.gespraech.wochentag) || 0)), uhrzeit: text(e.gespraech.uhrzeit, 5) || '19:00', dauerMin: Math.max(15, Math.min(120, Number(e.gespraech.dauerMin) || 45)) } } : {}),
      ...(Array.isArray(e.businessFrei) ? { businessFrei: businessFreiGrenze(e.businessFrei).map(b => ({ tage: (b.tage ?? []).map(Number).filter(x => x >= 0 && x <= 6), von: text(b.von, 5), bis: text(b.bis, 5) })) } : {}),
      ...(typeof e.kinder === 'boolean' ? { kinder: e.kinder } : {}),
      ...('ausnahmeBis' in e ? { ausnahmeBis: tag(e.ausnahmeBis) } : {}),
      // Kalender-Uids je Gesprächstag (`kalenderTermine`) schreibt seit 29.09. (K5) NUR der Server
      // (lib/kalender/spiegel-server.ts) — was der Browser hier mitschickt, bleibt unbeachtet (`...f.einstellungen` oben).
    };
  }
  // Paar-Funktionen (27.11.): Schalter, eigene Erinnerung, Date-Slot, handyfreies Fenster — Regeln in paar-schreiben.ts (Fehler → PaarFehler).
  if ('paar' in felder) n.einstellungen = setzePaarEinstellungen(n.einstellungen, felder.paar, person);
  // Profil: jeder pflegt nur sein eigenes.
  if (felder.profil && typeof felder.profil === 'object') {
    const p = felder.profil as Partial<Profil>;
    // Nie still kürzen (29.11.): zu lange Texte → 413, nichts gespeichert.
    const g = FAMILIE_GRENZEN.profil;
    const eigenes: Profil = { person, stress: textGrenze(p.stress, g, 'Stress'), traeume: textGrenze(p.traeume, g, 'Träume'), wasMirGuttut: textGrenze(p.wasMirGuttut, g, 'Was mir guttut'), stand: jetzt };
    n.profile = [...f.profile.filter(x => x.person !== person), eigenes];
  }
  // Vision (08.10., Kevin): Einträge (Ziele, Träume) ändert/löscht nur ihre Anlegerin — sonst wirft `VisionVerboten` (Route → 403,
  // nichts gespeichert). Regeln rein in lib/familie/vision.ts.
  if (felder.vision && typeof felder.vision === 'object') {
    const v = felder.vision as Partial<Vision>;
    const jahr = Number(v.jahr) || Number(jetzt.slice(0, 4));
    const r = visionSetzen(f.visionen.find(x => x.jahr === jahr), v, person, jahr, personen);
    if (!r.ok) throw new VisionVerboten(r.fehler, r.status ?? 403);
    n.visionen = [...f.visionen.filter(x => x.jahr !== jahr), r.vision];
  }
  // Vision feldweise (29.11.): EINE Änderung (Leitbild mit dem gesehenen Text, ein Ziel, ein Ziel weg) — gegen den Stand des Servers, nie die
  // ganze Vision aus dem Browser. Gleiche Regeln (nur die Anlegerin, Grenzen) über `visionTeilSetzen` → `visionSetzen`.
  if (felder.visionTeil && typeof felder.visionTeil === 'object') {
    const t = felder.visionTeil as VisionTeil;
    const jahr = Number(t.jahr) || Number(jetzt.slice(0, 4));
    const r = visionTeilSetzen(n.visionen.find(x => x.jahr === jahr), t, person, jahr, personen);
    if (!r.ok) throw new VisionVerboten(r.fehler, r.status ?? 403);
    n.visionen = [...n.visionen.filter(x => x.jahr !== jahr), r.vision];
  }
  // Ritual des Tages abhaken — gemeinsam, ohne Zähler je Person.
  if (felder.ritual && typeof felder.ritual === 'object') {
    const r = felder.ritual as { datum?: string; id?: string; an?: boolean };
    const datum = tag(r.datum), id = text(r.id, 60);
    if (datum && id) {
      const alt = f.ritualtage.find(x => x.datum === datum) ?? { datum, erledigt: [] };
      const erledigt = r.an ? Array.from(new Set([...alt.erledigt, id])) : alt.erledigt.filter(x => x !== id);
      n.ritualtage = [...f.ritualtage.filter(x => x.datum !== datum), { datum, erledigt }].sort((a, b) => a.datum.localeCompare(b.datum)).slice(-400);
    }
  }
  return n;
}

export type { Liste };

/** Business-freie Zeiten: höchstens `FAMILIE_GRENZEN.businessFrei` Zeilen — darüber 413 (nie gekürzt). */
function businessFreiGrenze<T>(l: T[]): T[] {
  if (l.length > FAMILIE_GRENZEN.businessFrei) throw new PaarFehler(`Höchstens ${FAMILIE_GRENZEN.businessFrei} business-freie Zeiten — nicht gespeichert.`, 413);
  return l;
}

/** Konflikt-Pause (28.11., paar-rhythmus): ISO-Zeitpunkt nach jetzt, höchstens 24 Stunden voraus. */
export function pauseBisGueltig(v: unknown, jetzt: string): boolean {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return false;
  const t = Date.parse(v), j = Date.parse(jetzt);
  return Number.isFinite(t) && t > j && t - j <= 24 * 3_600_000;
}
