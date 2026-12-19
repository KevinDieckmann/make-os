// ─── Manni liest die Lage (18.12., Schwächen-Prüfung vor dem Upload) — drei Lese-Werkzeuge, nur Business, nur Server ─────────────────────
//   · `rechnungen_lage` — einzelne Rechnungen MIT Kennung (die Aktionen rechnung_stellen/_mahnen/_bezahlt brauchen sie; vorher sah Manni nur Summen).
//     Gelesen über DIESELBE Route wie die Oberfläche (`GET /api/rechnung?bereich=business`, wie ein Klick mit `x-make-user`): Zugang, Sicht
//     „nur Business“, Lese-Protokoll prüft die Route. `storniert` ist weder offen noch Umsatz; eine Stornorechnung (art `storno`) ist nie offen.
//   · `was_haengt` — die Runde „Was hängt“ (`rundeLesen`, lib/manni/runde-server.ts — dieselbe Stelle wie /api/manni/runde und der Morgenlauf).
//   · `vertrieb_woche` — der jüngste Wochenbericht des Akquise-Systems (`vertriebsBerichtLesen`) — Text eines anderen Systems, selbst gekapselt.
// Alle drei nur lesen, nur für Personen im Haushalt des Inhabers. Keine Namen, Firmen oder Beträge im Code.
import { erfolg, fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { fremd } from '@/lib/anthropic';
import { localDay } from '@/lib/zeit';
import { WEG } from '@/lib/wege';

const KEINE_PERSON = 'Keine Person — das liest Manni nur für eine angemeldete Person.';
const NUR_HAUSHALT = 'Nur im Haushalt des Inhabers.';

async function imHaushalt(person?: string): Promise<string | null> {
  if (!person) return KEINE_PERSON;
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  return (await personImHaushaltDesInhabers(person).catch(() => false)) ? null : NUR_HAUSHALT;
}

// ── rechnungen_lage ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const RECHNUNG_FILTER = ['offen', 'ueberfaellig', 'entwurf', 'alle'] as const;
export type RechnungFilter = (typeof RECHNUNG_FILTER)[number];
/** Höchstens so viele Zeilen — der Rest wird gezählt und genannt, nie still weggelassen. */
export const RECHNUNG_ZEILEN = 40;

export interface RechnungKurz {
  id: string; nummer?: string; kunde?: string; titel?: string; betrag?: number; status?: string; faellig?: string; art?: string;
  kundeFirmaId?: string; mandatId?: string; kontaktId?: string; mahnungen?: { stufe: number }[];
}

const tageZwischen = (von: string, bis: string) => Math.round((Date.UTC(+bis.slice(0, 4), +bis.slice(5, 7) - 1, +bis.slice(8, 10)) - Date.UTC(+von.slice(0, 4), +von.slice(5, 7) - 1, +von.slice(8, 10))) / 864e5);
const eur = (n: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.round((n || 0) * 100) / 100);
/** Offen = gestellt, keine Stornorechnung. `storniert` und `bezahlt` sind nie offen (CLAUDE.md „Rechnungen ab gestellt“). */
export const rechnungOffen = (r: RechnungKurz) => r.status === 'gestellt' && r.art !== 'storno';
export const tageUeberfaellig = (r: RechnungKurz, heute: string) => (rechnungOffen(r) && r.faellig && /^\d{4}-\d{2}-\d{2}$/.test(r.faellig) && r.faellig < heute ? tageZwischen(r.faellig, heute) : 0);

/** Rein: die Textform für Manni (getestet). Überfällige zuerst (älteste Fälligkeit), dann nach Fälligkeit. */
export function rechnungenText(liste: readonly RechnungKurz[], namen: Readonly<Record<string, string>>, heute: string, filter: RechnungFilter = 'offen'): string {
  const passt = (r: RechnungKurz) => filter === 'alle' ? true : filter === 'entwurf' ? r.status === 'geplant' : filter === 'ueberfaellig' ? tageUeberfaellig(r, heute) > 0 : rechnungOffen(r);
  const treffer = liste.filter(passt).sort((a, b) => tageUeberfaellig(b, heute) - tageUeberfaellig(a, heute) || String(a.faellig ?? '9999').localeCompare(String(b.faellig ?? '9999')));
  const offen = liste.filter(rechnungOffen);
  const ueber = offen.filter(r => tageUeberfaellig(r, heute) > 0);
  const summe = (l: readonly RechnungKurz[]) => eur(l.reduce((s, r) => s + (typeof r.betrag === 'number' ? r.betrag : 0), 0));
  const zeile = (r: RechnungKurz) => {
    const firma = (r.kundeFirmaId && namen[r.kundeFirmaId]) || (r.mandatId && namen[r.mandatId]) || (r.kontaktId && namen[r.kontaktId]) || r.kunde || '—';
    const n = tageUeberfaellig(r, heute);
    const stufe = (r.mahnungen ?? []).reduce((m, x) => Math.max(m, x.stufe), 0);
    const status = r.status === 'geplant' ? 'Entwurf' : r.status === 'storniert' ? 'storniert (zählt nicht)' : r.art === 'storno' ? 'Stornorechnung' : r.status ?? '—';
    return `- [${r.id}] ${r.nummer ? `Nr. ${r.nummer}` : 'ohne Nummer'} · ${String(firma).slice(0, 80)}${r.titel ? ` · ${r.titel.slice(0, 80)}` : ''} · ${eur(r.betrag ?? 0)} brutto · ${status}`
      + `${r.faellig ? ` · fällig ${r.faellig}` : ''}${n > 0 ? ` · ${n} Tage überfällig` : ''}${stufe ? ` · Mahnstufe ${stufe}` : ''}`;
  };
  const mehr = treffer.length > RECHNUNG_ZEILEN ? `\n… und ${treffer.length - RECHNUNG_ZEILEN} weitere (Ansicht: ${WEG.rechnungen()}).` : '';
  // Sicherheitsprüfung 19.12. (M2): Kunden-/Firmennamen und Titel können von Dritten stammen (Website-Formular, Abgleich) — die Zeilen stehen im
  // `fremd()`-Block, die Kopfzeile davor trägt nur Zahlen und Summen. Danach wirkt im Gespräch Schreibendes nur noch als Karte.
  const kopf = `RECHNUNGEN (Business, Filter ${filter}): ${treffer.length} Treffer · offen ${offen.length} (${summe(offen)}) · überfällig ${ueber.length} (${summe(ueber)}).`;
  const zeilen = (treffer.slice(0, RECHNUNG_ZEILEN).map(zeile).join('\n') || '— keine.') + mehr;
  return `${kopf}\n${fremd('markttraktion', zeilen)}\nDie Kennung in [ ] brauchst du für rechnung_stellen, rechnung_mahnen und rechnung_bezahlt (aktion_vorbereiten). Ansicht: ${WEG.rechnungen()}`;
}

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

export async function rechnungenLage(input: Record<string, unknown>, _origin: string, person?: string): Promise<WerkzeugRueckgabe> {
  const nein = await imHaushalt(person);
  if (nein) return fehlschlag('rechte', nein);
  const filter = (RECHNUNG_FILTER as readonly string[]).includes(String(input.filter)) ? input.filter as RechnungFilter : 'offen';
  try {
    // Wie ein Klick der Person: dieselbe Route, dieselben Rechte (Sicht „nur Business“, privater Finanzzugang), Lese-Protokoll.
    const { GET } = await import('@/app/api/rechnung/route') as unknown as { GET: Handler };
    const res = await GET(new Request('http://intern/api/rechnung?bereich=business', { headers: { 'x-make-user': person! } }), { params: Promise.resolve({}) });
    const json = await res.json().catch(() => ({})) as { rechnungen?: unknown; namen?: unknown };
    if (res.status === 401 || res.status === 403) return fehlschlag('rechte', 'Rechnungen sind für dieses Konto nicht freigegeben.');
    if (res.status >= 400) return fehlschlag('voruebergehend', `Rechnungen gerade nicht lesbar (${res.status}).`);
    const liste = (Array.isArray(json.rechnungen) ? json.rechnungen : []).filter((r): r is RechnungKurz => !!r && typeof (r as RechnungKurz).id === 'string');
    const namen = json.namen && typeof json.namen === 'object' ? json.namen as Record<string, string> : {};
    return erfolg(rechnungenText(liste, namen, localDay(), filter));
  } catch (e) {
    return fehlschlag('voruebergehend', `Rechnungen gerade nicht lesbar: ${e instanceof Error ? e.message.slice(0, 120) : 'Fehler'}`);
  }
}

// ── was_haengt ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function wasHaengt(_input: Record<string, unknown>, _origin: string, person?: string): Promise<WerkzeugRueckgabe> {
  const nein = await imHaushalt(person);
  if (nein) return fehlschlag('rechte', nein);
  try {
    const [{ rundeLesen }, { wasHaengtText }] = await Promise.all([import('@/lib/manni/runde-server'), import('@/lib/manni/runde')]);
    const r = await rundeLesen(person!, localDay());
    // 19.12. (offene Fäden): je Art vollständig gezählt, die ältesten fünf mit Kennung und Link — an das Modell nur Arten, Zahlen, Kennungen, Links.
    return erfolg(wasHaengtText(r.arten ?? [], 'business'));
  } catch (e) {
    return fehlschlag('voruebergehend', `Die Runde ist gerade nicht lesbar: ${e instanceof Error ? e.message.slice(0, 120) : 'Fehler'}`);
  }
}

// ── vertrieb_woche ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function vertriebWoche(_input: Record<string, unknown>, _origin: string, person?: string): Promise<WerkzeugRueckgabe> {
  const nein = await imHaushalt(person);
  if (nein) return fehlschlag('rechte', nein);
  const { vertriebsBerichtLesen } = await import('@/lib/manni/vertrieb-woche-server');
  const v = await vertriebsBerichtLesen(localDay()).catch(() => null);
  if (!v) return erfolg('VERTRIEB (Wochenbericht des Akquise-Systems): keiner im Vault gefunden — als Lücke nennen, keine Zahlen schätzen.');
  const alter = v.wochenAlt === 0 ? 'diese Woche' : v.wochenAlt === 1 ? 'Vorwoche' : `vor ${v.wochenAlt} Wochen`;
  // Kopfzeile nur Woche/Alter/Anzahl (geht ins Protokoll); der Bericht selbst ist Text eines anderen Systems.
  return erfolg(`VERTRIEB: Wochenbericht ${v.woche} (${alter}), ${v.texte.length} Notiz(en) — nur diese Zahlen verwenden, nichts schätzen.\n${fremd('akquise-bericht', v.texte.join('\n\n'))}`);
}

// ── brevo_lage (18.12., Bank-Härtung) ─────────────────────────────────────────────────────────────────────────────────────────────────
// Der Zustand der Brevo-Anbindung (Versand, CRM bleibt MAKE OS) — dieselbe Lage wie der Head of IT (`brevoLage`, lib/brevo/lage.ts): NUR Zahlen und
// Zustände, nie Adressen, nie Inhalte, nie der Schlüssel; kein Aufruf bei Brevo. Nur Business, nur Haushalt des Inhabers.

type BrevoLageSicht = import('@/lib/hoi/lage').BrevoLage;
const minuten = (m: number | null | undefined) => (m === null || m === undefined ? 'noch nie' : m < 120 ? `vor ${m} min` : m < 2880 ? `vor ${Math.round(m / 60)} h` : `vor ${Math.round(m / 1440)} Tagen`);

/** Rein: die Textform für Manni (getestet) — nur Zahlen. */
export function brevoText(l: BrevoLageSicht | null): string {
  if (!l) return 'BREVO: nicht eingerichtet und nicht als Quelle gewählt — die Markttraktion läuft ohne Brevo (Einrichtung: Einstellungen › Verbindungen).';
  if (!l.eingerichtet) return 'BREVO: als Quelle gewählt, aber am Server nicht eingerichtet (kein Schlüssel) — bis dahin läuft die Markttraktion wie ohne Brevo. Das richtet ein Inhaber am Server ein.';
  const zustand = { nie: 'noch nie abgeglichen', ok: 'in Ordnung', fehler: 'letzter Abgleich mit Fehler', abgelehnt: 'Schlüssel abgelehnt', pause: 'pausiert' }[l.zustand] ?? l.zustand;
  const z = [
    `BREVO (nur Zahlen): Abgleich ${zustand} · letzter Erfolg ${minuten(l.erfolgVorMin)}${l.anfragen !== null ? ` · ${l.anfragen} Anfragen im letzten Lauf` : ''}.`,
  ];
  if (l.ausgang) z.push(`Ausgang MAKE OS → Brevo: ${l.ausgang.an ? 'an' : 'aus'} · offen ${l.ausgang.offen} · gescheitert ${l.ausgang.gescheitert}${l.ausgang.aeltesterOffenMin !== null ? ` · ältester offener ${minuten(l.ausgang.aeltesterOffenMin)}` : ''}.`);
  if (l.gewonnen) z.push(`„Deal gewonnen“ aus Brevo: ${l.gewonnen.an ? 'an' : 'aus'} · offene Karten ${l.gewonnen.offen} · übergangen ${l.gewonnen.uebergangen} · Fehlversuche ${l.gewonnen.fehlversuche}.`);
  if (l.rueckmeldung) z.push(`Rückmeldungen (Öffnungen, Abmeldungen …): ${l.rueckmeldung.eingerichtet ? 'eingerichtet' : 'nicht eingerichtet'} · letzte ${minuten(l.rueckmeldung.letzteVorMin)} · wartend ${l.rueckmeldung.wartend} · abgelehnt ${l.rueckmeldung.abgelehnt}${l.rueckmeldung.nacharbeit ? ` · Nacharbeit offen ${l.rueckmeldung.nacharbeit.offen}` : ''}.`);
  if (l.schreibBudget) z.push(`Schreib-Budget je Stunde: ${l.schreibBudget.genutzt} von ${l.schreibBudget.grenze} genutzt · abgewiesen ${l.schreibBudget.abgewiesen}.`);
  z.push('Versendet wird über Brevo nur nach Freigabe in MAKE OS; Kennzahlen der Markttraktion: kennzahlen bzw. marketing_lage.');
  return z.join('\n');
}

export async function brevoLageWerkzeug(_input: Record<string, unknown>, _origin: string, person?: string): Promise<WerkzeugRueckgabe> {
  const nein = await imHaushalt(person);
  if (nein) return fehlschlag('rechte', nein);
  try {
    const { brevoLage } = await import('@/lib/brevo/lage');
    return erfolg(brevoText(await brevoLage()));
  } catch (e) {
    return fehlschlag('voruebergehend', `Brevo-Lage gerade nicht lesbar: ${e instanceof Error ? e.message.slice(0, 120) : 'Fehler'}`);
  }
}
