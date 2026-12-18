// ─── Manni von selbst — die Runde „Was hängt“ (14.12., MANNI_PLAN.md › Von selbst) ─────────────
// Beim Öffnen von Vision Control sagt Manni ungefragt, was hängt — höchstens `RUNDE_MAX` Punkte, die dringendsten zuerst. Rein, ohne KI, ohne
// Kosten: die Regeln lesen nur, was die Quellen ohnehin wissen (Aufgaben inkl. Mahn- und Rechnungs-Aufgaben des Kreislaufs, Deals, Follow-ups,
// Fristen). Jeder Punkt trägt eine FRAGE an Manni — ein Tipp schickt sie, Manni holt die Lage und bereitet die passende Ja-Karte vor. So
// handelt nichts von allein; „Vollgas“ heißt: die Arbeit liegt fertig da, das Ja bleibt bei der Person.
// Zwei Modi (18.12., ./modus.ts): `rundePunkte` ist die Runde des Business, `rundePunktePrivat` die des Privat-Modus — die Route liest je Modus
// nur dessen Quellen. Keine Namen in Regeln — Titel kommen aus den Beständen.

export const RUNDE_MAX = 5;

export type RundeArt = 'aufgabe' | 'deal' | 'followup' | 'frist' | 'routine' | 'vereinbarung';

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
}

export interface RundeAufgabe { id: string; titel: string; faellig?: string; prioritaet?: string; href: string }
export interface RundeDeal { id: string; titel: string; schrittDatum?: string; schritt?: string; href: string }
export interface RundeFollowup { id: string; text: string; name: string; tageUeber: number; href: string }
export interface RundeFrist { id: string; titel: string; inTagen: number; href: string }

const tageZwischen = (von: string, bis: string) => Math.round((Date.parse(`${bis}T12:00:00Z`) - Date.parse(`${von}T12:00:00Z`)) / 86_400_000);
const kurz = (t: string, n = 90) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const ueber = (n: number) => (n === 0 ? 'heute fällig' : n === 1 ? 'seit gestern überfällig' : `${n} Tage überfällig`);
const PRIO: Record<string, number> = { critical: 3, high: 2, medium: 1, low: 0 };

/** Die Punkte der Runde: überfällige/heute fällige Aufgaben, Deals ohne aktuellen nächsten Schritt, fällige Follow-ups, nahe Fristen. */
export function rundePunkte(q: { heute: string; aufgaben: readonly RundeAufgabe[]; deals: readonly RundeDeal[]; followups: readonly RundeFollowup[]; fristen: readonly RundeFrist[] }, max = RUNDE_MAX): RundePunkt[] {
  const p: RundePunkt[] = [];
  for (const a of q.aufgaben) {
    if (!a.faellig || a.faellig > q.heute) continue;
    const n = tageZwischen(a.faellig, q.heute);
    p.push({ id: `a:${a.id}`, art: 'aufgabe', titel: kurz(a.titel), warum: ueber(n), href: a.href,
      frage: `Die Aufgabe „${kurz(a.titel, 120)}“ ist ${ueber(n)}. Was ist der schnellste Weg, sie zu erledigen? Wenn sie warten kann: schlag mir ein neues Datum vor.`,
      gewicht: 50 + Math.min(n, 30) + (PRIO[a.prioritaet ?? ''] ?? 1) * 5, ton: n > 0 ? 'achtung' : 'ruhig' });
  }
  for (const d of q.deals) {
    const ohne = !d.schrittDatum;
    if (!ohne && d.schrittDatum! >= q.heute) continue;
    const n = ohne ? 0 : tageZwischen(d.schrittDatum!, q.heute);
    p.push({ id: `d:${d.id}`, art: 'deal', titel: kurz(d.titel), warum: ohne ? 'kein nächster Schritt' : `nächster Schritt ${ueber(n)}`, href: d.href,
      frage: `Der Deal „${kurz(d.titel, 120)}“ hat ${ohne ? 'keinen nächsten Schritt' : `einen überfälligen nächsten Schritt${d.schritt ? ` („${kurz(d.schritt, 80)}“)` : ''}`}. Schau in die Akte und bereite mir den nächsten Schritt vor.`,
      gewicht: 45 + Math.min(n, 30) + (ohne ? 10 : 0), ton: !ohne && n > 0 ? 'achtung' : 'ruhig' });
  }
  for (const f of q.followups) {
    p.push({ id: `f:${f.id}`, art: 'followup', titel: kurz(`${f.name}: ${f.text}`), warum: ueber(Math.max(0, f.tageUeber)), href: f.href,
      frage: `Das Follow-up bei ${kurz(f.name, 60)} („${kurz(f.text, 100)}“) ist ${ueber(Math.max(0, f.tageUeber))}. Bereite mir die Nachricht als Entwurf vor.`,
      gewicht: 40 + Math.min(Math.max(0, f.tageUeber), 30), ton: f.tageUeber > 0 ? 'achtung' : 'ruhig' });
  }
  for (const f of q.fristen) {
    if (f.inTagen > 3) continue;
    p.push({ id: `r:${f.id}`, art: 'frist', titel: kurz(f.titel), warum: f.inTagen <= 0 ? 'Frist heute' : f.inTagen === 1 ? 'Frist morgen' : `Frist in ${f.inTagen} Tagen`, href: f.href,
      frage: `Die Frist „${kurz(f.titel, 120)}“ läuft ${f.inTagen <= 0 ? 'heute' : f.inTagen === 1 ? 'morgen' : `in ${f.inTagen} Tagen`} ab. Was muss ich jetzt tun?`,
      gewicht: 60 - f.inTagen * 5, ton: f.inTagen <= 0 ? 'achtung' : 'ruhig' });
  }
  return p.sort((a, b) => b.gewicht - a.gewicht || a.id.localeCompare(b.id)).slice(0, max);
}

// ─── Modus Privat (18.12.) ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// Private Aufgaben, Routinen heute, private Fristen/Rechnungen des Haushalts, Vereinbarungen der Familie — je mit der Frage an den Assistenten.
// Die FRAGE trägt bei Routinen und Vereinbarungen bewusst KEINEN Titel und keinen Text: Routinen können Gesundheit benennen (Art. 9), eine
// Vereinbarung ist Familien-Inhalt — der Assistent liest beides über seine Werkzeuge mit den dortigen Schranken (Einwilligung, KI-Schalter).
// Nie Gesundheitswerte im Text.

export interface RundeRoutinen { faellig: number; erledigt: number; href: string }
export interface RundeVereinbarung { id: string; titel: string; faellig?: string | null; href: string }

export function rundePunktePrivat(q: { heute: string; aufgaben: readonly RundeAufgabe[]; routinen?: RundeRoutinen | null; fristen: readonly RundeFrist[]; vereinbarungen: readonly RundeVereinbarung[] }, max = RUNDE_MAX): RundePunkt[] {
  // Aufgaben und Fristen: dieselben Regeln, Gewichte und Sätze wie im Business — nur aus den privaten Quellen.
  const p: RundePunkt[] = rundePunkte({ heute: q.heute, aufgaben: q.aufgaben, deals: [], followups: [], fristen: q.fristen }, Number.POSITIVE_INFINITY);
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
      gewicht: 42 + Math.min(n, 30), ton: n > 0 ? 'achtung' : 'ruhig' });
  }
  return p.sort((a, b) => b.gewicht - a.gewicht || a.id.localeCompare(b.id)).slice(0, max);
}

/** Der eine Satz über der Liste. */
export function rundeSatz(punkte: readonly RundePunkt[], gesamt: number): string {
  if (!punkte.length) return 'Gerade hängt nichts — sag mir, woran wir arbeiten.';
  const mehr = gesamt > punkte.length ? ` (insgesamt ${gesamt})` : '';
  return punkte.length === 1 ? `Eine Sache hängt${mehr}:` : `${punkte.length} Dinge hängen${mehr} — die dringendsten zuerst:`;
}
