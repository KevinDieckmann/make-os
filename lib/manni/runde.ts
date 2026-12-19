// ─── Manni von selbst — die Runde „Was hängt“ (14.12., MANNI_PLAN.md › Von selbst) ─────────────
// Beim Öffnen von Vision Control sagt Manni ungefragt, was hängt — höchstens `RUNDE_MAX` Punkte, die dringendsten zuerst. Rein, ohne KI, ohne
// Kosten: die Regeln lesen nur, was die Quellen ohnehin wissen (Aufgaben inkl. Mahn- und Rechnungs-Aufgaben des Kreislaufs, Deals, Follow-ups,
// Fristen). Jeder Punkt trägt eine FRAGE an Manni — ein Tipp schickt sie, Manni holt die Lage und bereitet die passende Ja-Karte vor. So
// handelt nichts von allein; „Vollgas“ heißt: die Arbeit liegt fertig da, das Ja bleibt bei der Person.
// Zwei Modi (18.12., ./modus.ts): `rundePunkte` ist die Runde des Business, `rundePunktePrivat` die des Privat-Modus — die Route liest je Modus
// nur dessen Quellen. Keine Namen in Regeln — Titel kommen aus den Beständen.
// Offene Fäden (19.12.): dazu `antwort` (eine Antwort eines Kontakts ohne eigene Reaktion), `versprechen` (Zusage an einen Kontakt offen —
// Kategorie „Versprechen“ der Power Hour: nächster Schritt, Wiedervorlage, Event-Nachfassen), `nachbereitung` (Termin ohne Nachbereitung),
// `deal_still` (Deal mit Schritt, aber ≥ DEAL_STILL_TAGE ohne Bewegung) und `freigabe` (wartende Karten im Stapel). Je Art wird IMMER vollständig
// gezählt (`offeneFaeden`: `anzahl`), gezeigt werden die ältesten `FADEN_BEISPIELE` mit Link. An das Modell (`wasHaengtText`) gehen nur
// Arten, Zahlen, Kennungen und Links — nie Titel, Namen oder Texte aus den Beständen.
import { tagVon } from '@/lib/zeit';

export const RUNDE_MAX = 5;

export type RundeArt = 'aufgabe' | 'deal' | 'followup' | 'frist' | 'routine' | 'vereinbarung' | 'versprechen' | 'antwort' | 'freigabe' | 'deal_still' | 'nachbereitung';

/** So viele Beispiele je Art (die ältesten zuerst) — die Zahl je Art ist immer vollständig. */
export const FADEN_BEISPIELE = 5;
/** Ein Deal mit aktuellem nächsten Schritt gilt ab so vielen Tagen ohne Bewegung als „still“ (wie die Deal-Ampel gelb, lib/crm/pipeline.ts). */
export const DEAL_STILL_TAGE = 14;
/**
 * Eine Antwort eines Kontakts hängt ab dem Tag nach dem Eingang ohne eigene Reaktion — und höchstens so lange zurück wie „Jemand wartet auf dich“
 * (`unbeantwortet`, lib/crm/heute.ts: 14 Tage; ältere sind kein offener Faden mehr, sondern Pflege).
 */
export const ANTWORT_AB_TAGEN = 1;
export const ANTWORT_FENSTER_TAGE = 14;
/** Fällige Einträge aus `faellige` (lib/crm/followup.ts), die eine Zusage an einen Kontakt sind (Kategorie „Versprechen“ in lib/crm/heute.ts). */
export const VERSPRECHEN_QUELLEN: readonly string[] = ['schritt', 'wiedervorlage', 'nachfassen'];
/** Fällige Einträge am nächsten Schritt eines Deals — zählen nur dann nicht, wenn derselbe Deal schon als Deal-Punkt (Deal/Deal still) steht (nie doppelt). */
const DEAL_QUELLEN: readonly string[] = ['dealschritt'];
/** Kennung des Deals hinter `v:dealschritt:<deal>`. */
const dealHinter = (id: string) => /^v:dealschritt:(.+)$/.exec(id)?.[1];

export interface RundePunkt {
  id: string;
  art: RundeArt;
  /** Kurz: was hängt (Titel aus dem Bestand). */
  titel: string;
  /** Warum jetzt — in Worten („3 Tage überfällig“). */
  warum: string;
  /** Was ein Tipp an Manni schickt. */
  frage: string;
  href: string;
  /** Höher = dringender. */
  gewicht: number;
  /** Farbe der Zeile aus den Daten (Audit 18.12.): `achtung` = überfällig bzw. Frist heute — nie aus dem Text erraten. */
  ton: 'achtung' | 'ruhig';
  /** Wie lange der Faden schon hängt (Tage; eine nahe Frist zählt negativ) — „die ältesten zuerst“ je Art (19.12.). */
  alter?: number;
}

export interface RundeAufgabe { id: string; titel: string; faellig?: string; prioritaet?: string; href: string }
/** `stillTage` (19.12.): Tage ohne Bewegung (`alterTage`, lib/crm/pipeline.ts) — nur damit zählt ein Deal mit aktuellem Schritt als „still“. */
export interface RundeDeal { id: string; titel: string; schrittDatum?: string; schritt?: string; href: string; stillTage?: number }
/** `quelle` (19.12.): Quelle aus `faellige` — Zusagen an Kontakte werden `versprechen`, Deal-Schritte zählen nur einmal (als Deal). */
export interface RundeFollowup { id: string; text: string; name: string; tageUeber: number; href: string; quelle?: string }
export interface RundeFrist { id: string; titel: string; inTagen: number; href: string }
/** Eine Antwort ohne eigene Reaktion: `id` = Kontakt-Kennung (Kartei) bzw. neutrale Gesprächs-Kennung `ig-…` (Postfach); `titel` nur für die Oberfläche. */
export interface RundeAntwort { id: string; titel: string; tage: number; href: string }
/** Eine wartende Karte im Freigabe-Stapel (nur die eigene Person, nur der Bereich der Sicht). */
export interface RundeFreigabe { id: string; titel: string; tage: number; href: string }
/** Ein Termin mit einem Kontakt ohne Nachbereitung (`nachbereitung`, lib/crm/erfassen.ts). `titel` nur für die Oberfläche. */
export interface RundeNachbereitung { kontaktId: string; titel: string; tag: string; href: string }

/** Tage zwischen zwei Kalendertagen (bis − von), mittags gerechnet — unabhängig von Sommerzeit. */
export const tageZwischen = (von: string, bis: string): number => Math.round((Date.parse(`${bis}T12:00:00Z`) - Date.parse(`${von}T12:00:00Z`)) / 86_400_000);
const kurz = (t: string, n = 90) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const ueber = (n: number) => (n === 0 ? 'heute fällig' : n === 1 ? 'seit gestern überfällig' : `${n} Tage überfällig`);
const PRIO: Record<string, number> = { critical: 3, high: 2, medium: 1, low: 0 };

const seitWort = (n: number) => (n <= 0 ? 'seit heute' : n === 1 ? 'seit gestern' : `seit ${n} Tagen`);
const sortiert = (p: RundePunkt[]) => p.sort((a, b) => b.gewicht - a.gewicht || a.id.localeCompare(b.id));

/**
 * Die Punkte der Runde: überfällige/heute fällige Aufgaben, Deals ohne aktuellen nächsten Schritt, fällige Follow-ups, nahe Fristen — seit 19.12.
 * dazu die offenen Fäden (Antworten ohne Reaktion, Zusagen, Termine ohne Nachbereitung, stille Deals, wartende Freigaben; alle optional).
 * Je Eintrag EIN Punkt (auch je Freigabe-Karte) — `rundeAuswahl` fasst für die Liste oben zusammen, `offeneFaeden` zählt je Art.
 */
export function rundePunkte(q: {
  heute: string; aufgaben: readonly RundeAufgabe[]; deals: readonly RundeDeal[]; followups: readonly RundeFollowup[]; fristen: readonly RundeFrist[];
  antworten?: readonly RundeAntwort[]; freigaben?: readonly RundeFreigabe[]; nachbereiten?: readonly RundeNachbereitung[];
}, max = RUNDE_MAX): RundePunkt[] {
  const p: RundePunkt[] = [];
  for (const a of q.aufgaben) {
    if (!a.faellig || a.faellig > q.heute) continue;
    const n = tageZwischen(a.faellig, q.heute);
    p.push({ id: `a:${a.id}`, art: 'aufgabe', titel: kurz(a.titel), warum: ueber(n), href: a.href,
      frage: `Die Aufgabe „${kurz(a.titel, 120)}“ ist ${ueber(n)}. Was ist der schnellste Weg, sie zu erledigen? Wenn sie warten kann: schlag mir ein neues Datum vor.`,
      gewicht: 50 + Math.min(n, 30) + (PRIO[a.prioritaet ?? ''] ?? 1) * 5, ton: n > 0 ? 'achtung' : 'ruhig', alter: n });
  }
  for (const d of q.deals) {
    const ohne = !d.schrittDatum;
    if (!ohne && d.schrittDatum! >= q.heute) {
      // Deal mit aktuellem Schritt, aber lange ohne Bewegung (19.12.) — ein Deal zählt nie in zwei Arten.
      const still = d.stillTage ?? 0;
      if (still < DEAL_STILL_TAGE) continue;
      p.push({ id: `ds:${d.id}`, art: 'deal_still', titel: kurz(d.titel), warum: `${still} Tage ohne Bewegung`, href: d.href,
        frage: `Der Deal ${d.id} bewegt sich seit ${still} Tagen nicht, obwohl ein nächster Schritt geplant ist. Schau in die Akte und schlag mir vor, wie er wieder in Bewegung kommt.`,
        gewicht: 30 + Math.min(still - DEAL_STILL_TAGE, 30), ton: 'ruhig', alter: still });
      continue;
    }
    const n = ohne ? 0 : tageZwischen(d.schrittDatum!, q.heute);
    p.push({ id: `d:${d.id}`, art: 'deal', titel: kurz(d.titel), warum: ohne ? 'kein nächster Schritt' : `nächster Schritt ${ueber(n)}`, href: d.href,
      frage: `Der Deal „${kurz(d.titel, 120)}“ hat ${ohne ? 'keinen nächsten Schritt' : `einen überfälligen nächsten Schritt${d.schritt ? ` („${kurz(d.schritt, 80)}“)` : ''}`}. Schau in die Akte und bereite mir den nächsten Schritt vor.`,
      gewicht: 45 + Math.min(n, 30) + (ohne ? 10 : 0), ton: !ohne && n > 0 ? 'achtung' : 'ruhig', alter: ohne ? Math.max(n, d.stillTage ?? 0) : n });
  }
  const dealPunkte = new Set(p.filter(x => x.art === 'deal' || x.art === 'deal_still').map(x => x.id.slice(x.id.indexOf(':') + 1)));
  for (const f of q.followups) {
    if (f.quelle && DEAL_QUELLEN.includes(f.quelle) && dealPunkte.has(dealHinter(f.id) ?? '')) continue;
    const n = Math.max(0, f.tageUeber);
    if (f.quelle && VERSPRECHEN_QUELLEN.includes(f.quelle)) {
      // Zusage an einen Kontakt (19.12.): die Frage trägt nur die Kennung — Namen und Text liest Manni selbst über die Akte.
      p.push({ id: `z:${f.id}`, art: 'versprechen', titel: kurz(`${f.name}: ${f.text}`), warum: `Zusage ${ueber(n)}`, href: f.href,
        frage: `Eine Zusage an einen Kontakt ist ${ueber(n)} (Kennung ${f.id}). Schau in die Akte und bereite mir den nächsten Schritt als Entwurf vor.`,
        gewicht: 44 + Math.min(n, 30), ton: f.tageUeber > 0 ? 'achtung' : 'ruhig', alter: n });
      continue;
    }
    p.push({ id: `f:${f.id}`, art: 'followup', titel: kurz(`${f.name}: ${f.text}`), warum: ueber(n), href: f.href,
      frage: `Das Follow-up bei ${kurz(f.name, 60)} („${kurz(f.text, 100)}“) ist ${ueber(n)}. Bereite mir die Nachricht als Entwurf vor.`,
      gewicht: 40 + Math.min(n, 30), ton: f.tageUeber > 0 ? 'achtung' : 'ruhig', alter: n });
  }
  for (const f of q.fristen) {
    if (f.inTagen > 3) continue;
    p.push({ id: `r:${f.id}`, art: 'frist', titel: kurz(f.titel), warum: f.inTagen <= 0 ? 'Frist heute' : f.inTagen === 1 ? 'Frist morgen' : `Frist in ${f.inTagen} Tagen`, href: f.href,
      frage: `Die Frist „${kurz(f.titel, 120)}“ läuft ${f.inTagen <= 0 ? 'heute' : f.inTagen === 1 ? 'morgen' : `in ${f.inTagen} Tagen`} ab. Was muss ich jetzt tun?`,
      gewicht: 60 - f.inTagen * 5, ton: f.inTagen <= 0 ? 'achtung' : 'ruhig', alter: -f.inTagen });
  }
  for (const a of q.antworten ?? []) {
    if (a.tage < ANTWORT_AB_TAGEN || a.tage > ANTWORT_FENSTER_TAGE) continue;
    p.push({ id: `w:${a.id}`, art: 'antwort', titel: kurz(a.titel), warum: `wartet ${seitWort(a.tage)} auf eine Reaktion`, href: a.href,
      frage: `Eine Antwort wartet ${seitWort(a.tage)} auf unsere Reaktion (Kennung ${a.id}). Lies die Lage nach und bereite mir die Antwort als Entwurf vor.`,
      gewicht: 48 + Math.min(a.tage, 30), ton: 'achtung', alter: a.tage });
  }
  for (const t of q.nachbereiten ?? []) {
    const n = Math.max(0, tageZwischen(t.tag, q.heute));
    p.push({ id: `n:${t.kontaktId}:${t.tag}`, art: 'nachbereitung', titel: kurz(t.titel), warum: `Termin ${n === 0 ? 'von heute' : n === 1 ? 'von gestern' : `vor ${n} Tagen`} ohne Nachbereitung`, href: t.href,
      frage: `Ein Termin vom ${t.tag} mit dem Kontakt ${t.kontaktId} ist noch nicht nachbereitet. Hilf mir, das Ergebnis festzuhalten und den nächsten Schritt zu planen.`,
      gewicht: 38 + Math.min(n, 14), ton: n > 1 ? 'achtung' : 'ruhig', alter: n });
  }
  for (const v of q.freigaben ?? []) {
    const n = Math.max(0, v.tage);
    p.push({ id: `fg:${v.id}`, art: 'freigabe', titel: kurz(v.titel), warum: `wartet ${seitWort(n)} auf dein Ja`, href: v.href,
      frage: 'Im Freigabe-Stapel warten Karten auf mein Ja. Geh sie mit mir durch — die älteste zuerst.',
      gewicht: 32 + Math.min(n, 20), ton: n >= 3 ? 'achtung' : 'ruhig', alter: n });
  }
  return sortiert(p).slice(0, max);
}

/**
 * Tage seit der letzten Antwort eines Kontakts, auf die noch nichts von uns kam — oder null (rein). Dieselbe Regel wie `unbeantwortet`
 * (lib/crm/heute.ts): Notiz/Stufe/System zählen nicht als Reaktion, sortiert nach dem Zeitpunkt des Eintrags.
 */
export function antwortOffenSeit(aktivitaeten: readonly { art: string; am: string }[] | undefined, heute: string): number | null {
  const l = (aktivitaeten ?? []).filter(a => a.art !== 'notiz' && a.art !== 'stufe' && a.art !== 'system' && typeof a.am === 'string' && a.am.length >= 10)
    .sort((a, b) => a.am.localeCompare(b.am));
  const letzte = l[l.length - 1];
  if (!letzte || letzte.art !== 'antwort') return null;
  return Math.max(0, tageZwischen(tagVon(letzte.am), heute));
}

/**
 * Die Liste oben (Dock, Glocke): die dringendsten `max` — wartende Freigaben als EIN Punkt („n Freigaben warten“), damit ein voller Stapel die
 * übrigen Fäden nicht verdrängt. `alle` = Ergebnis von `rundePunkte(…, Infinity)`.
 */
export function rundeAuswahl(alle: readonly RundePunkt[], max = RUNDE_MAX, freigabenHref?: string): RundePunkt[] {
  const fg = alle.filter(p => p.art === 'freigabe');
  const rest = alle.filter(p => p.art !== 'freigabe');
  if (fg.length) {
    const aeltest = Math.max(...fg.map(p => p.alter ?? 0));
    rest.push({ id: 'fg:offen', art: 'freigabe', titel: fg.length === 1 ? 'Eine Freigabe wartet' : `${fg.length} Freigaben warten`,
      warum: `die älteste ${seitWort(aeltest)}`, href: freigabenHref ?? fg[0].href, frage: fg[0].frage,
      gewicht: Math.max(...fg.map(p => p.gewicht)), ton: aeltest >= 3 ? 'achtung' : 'ruhig', alter: aeltest });
  }
  return sortiert(rest).slice(0, max);
}

/** Eine Art offener Fäden: die VOLLSTÄNDIGE Zahl und die ältesten `FADEN_BEISPIELE` mit Link. */
export interface RundeFaden { art: RundeArt; name: string; anzahl: number; punkte: RundePunkt[]; href?: string }

/** Reihenfolge (Vorbild: wer auf uns wartet zuerst, dann Zusagen, dann eigene Ordnung). */
export const FADEN_ARTEN: readonly RundeArt[] = ['antwort', 'nachbereitung', 'versprechen', 'followup', 'aufgabe', 'frist', 'deal', 'deal_still', 'freigabe', 'routine', 'vereinbarung'];
export const FADEN_NAME: Readonly<Record<RundeArt, string>> = {
  antwort: 'Antwort ohne Reaktion', nachbereitung: 'Termin ohne Nachbereitung', versprechen: 'Zusage offen', followup: 'Follow-up fällig',
  aufgabe: 'Aufgabe fällig', frist: 'Frist nah', deal: 'Deal ohne aktuellen Schritt', deal_still: 'Deal still', freigabe: 'Freigabe wartet',
  routine: 'Routine offen', vereinbarung: 'Vereinbarung fällig',
};

/** Je Art (feste Reihenfolge, leere weg): Anzahl vollständig, Beispiele die ältesten zuerst. `wege` = Link der ganzen Art (optional). */
export function offeneFaeden(alle: readonly RundePunkt[], wege: Partial<Record<RundeArt, string>> = {}): RundeFaden[] {
  return FADEN_ARTEN.flatMap(art => {
    const l = alle.filter(p => p.art === art);
    if (!l.length) return [];
    const punkte = [...l].sort((a, b) => (b.alter ?? 0) - (a.alter ?? 0) || a.id.localeCompare(b.id)).slice(0, FADEN_BEISPIELE);
    return [{ art, name: FADEN_NAME[art], anzahl: l.length, punkte, ...(wege[art] ? { href: wege[art] } : {}) }];
  });
}

/** Kennung eines Punkts ohne Vorsilbe der Art (`a:t1` → `t1`, `n:c-1:2026-12-18` → `c-1:2026-12-18`). */
export const punktKennung = (p: Pick<RundePunkt, 'id'>): string => p.id.slice(p.id.indexOf(':') + 1);

/**
 * Was Manni (`was_haengt`) bekommt: NUR Arten, Zahlen, Kennungen, Tage und Links — nie Titel, Namen oder Texte (19.12.). Die Zahl je Art ist
 * vollständig; gezeigt sind die ältesten `FADEN_BEISPIELE`, der Rest steht als „und n weitere“ mit dem Link der Art da.
 */
export function wasHaengtText(faeden: readonly RundeFaden[], modus: 'business' | 'privat' = 'business'): string {
  const gesamt = faeden.reduce((s, f) => s + f.anzahl, 0);
  const kopf = `WAS HÄNGT (${modus === 'privat' ? 'Privat' : 'Business'}): ${gesamt === 0 ? 'nichts.' : `${gesamt} offene Fäden in ${faeden.length} ${faeden.length === 1 ? 'Art' : 'Arten'}`}`;
  if (!gesamt) return kopf;
  const zeilen = faeden.map(f => {
    const bsp = f.punkte.map(p => `${punktKennung(p)} · ${p.art === 'frist' ? `Frist in ${Math.max(0, -(p.alter ?? 0))} Tagen` : `${Math.max(0, p.alter ?? 0)} Tage`}${p.href ? ` (${p.href})` : ''}`);
    const mehr = f.anzahl > f.punkte.length ? `; und ${f.anzahl - f.punkte.length} weitere${f.href ? ` (${f.href})` : ''}` : '';
    return `- ${f.art} (${f.name}): ${f.anzahl} — ${bsp.join('; ')}${mehr}`;
  });
  return `${kopf} — je Art vollständig gezählt, gezeigt die ältesten ${FADEN_BEISPIELE} (Kennung · seit · Link):\n${zeilen.join('\n')}\nInhalte (Namen, Titel, Texte) liest du über die Fach-Werkzeuge mit der Kennung nach.`;
}

// ─── Modus Privat (18.12.) ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// Private Aufgaben, Routinen heute, private Fristen/Rechnungen des Haushalts, Vereinbarungen der Familie — je mit der Frage an den Assistenten.
// Die FRAGE trägt bei Routinen und Vereinbarungen bewusst KEINEN Titel und keinen Text: Routinen können Gesundheit benennen (Art. 9), eine
// Vereinbarung ist Familien-Inhalt — der Assistent liest beides über seine Werkzeuge mit den dortigen Schranken (Einwilligung, KI-Schalter).
// Nie Gesundheitswerte im Text.

export interface RundeRoutinen { faellig: number; erledigt: number; href: string }
export interface RundeVereinbarung { id: string; titel: string; faellig?: string | null; href: string }

export function rundePunktePrivat(q: { heute: string; aufgaben: readonly RundeAufgabe[]; routinen?: RundeRoutinen | null; fristen: readonly RundeFrist[]; vereinbarungen: readonly RundeVereinbarung[]; freigaben?: readonly RundeFreigabe[] }, max = RUNDE_MAX): RundePunkt[] {
  // Aufgaben, Fristen und (19.12.) wartende Freigaben des Privat-Fachs: dieselben Regeln, Gewichte und Sätze wie im Business — nur aus den privaten Quellen.
  const p: RundePunkt[] = rundePunkte({ heute: q.heute, aufgaben: q.aufgaben, deals: [], followups: [], fristen: q.fristen, freigaben: q.freigaben ?? [] }, Number.POSITIVE_INFINITY);
  const offen = q.routinen ? Math.max(0, q.routinen.faellig - q.routinen.erledigt) : 0;
  if (q.routinen && offen > 0) {
    p.push({ id: 'ro:heute', art: 'routine', titel: offen === 1 ? 'Eine Routine ist heute noch offen' : `${offen} Routinen sind heute noch offen`,
      warum: `${q.routinen.erledigt} von ${q.routinen.faellig} erledigt`, href: q.routinen.href,
      frage: 'Welche meiner Routinen stehen heute noch aus? Zeig sie mir und hilf mir, sie in den Rest des Tages zu legen.',
      gewicht: 35, ton: 'ruhig' });
  }
  for (const v of q.vereinbarungen) {
    if (!v.faellig || v.faellig > q.heute) continue;
    const n = tageZwischen(v.faellig, q.heute);
    p.push({ id: `v:${v.id}`, art: 'vereinbarung', titel: kurz(v.titel), warum: ueber(n), href: v.href,
      frage: `Eine Vereinbarung aus der Familie ist ${ueber(n)}. Zeig mir die offenen Vereinbarungen und schlag mir vor, wie ich sie heute erledige oder neu abspreche.`,
      gewicht: 42 + Math.min(n, 30), ton: n > 0 ? 'achtung' : 'ruhig', alter: n });
  }
  return sortiert(p).slice(0, max);
}

/** Der eine Satz über der Liste. */
export function rundeSatz(punkte: readonly RundePunkt[], gesamt: number): string {
  if (!punkte.length) return 'Gerade hängt nichts — sag mir, woran wir arbeiten.';
  const mehr = gesamt > punkte.length ? ` (insgesamt ${gesamt})` : '';
  return punkte.length === 1 ? `Eine Sache hängt${mehr}:` : `${punkte.length} Dinge hängen${mehr} — die dringendsten zuerst:`;
}
