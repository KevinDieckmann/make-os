// ─── Manni: die Inbox führen (18.12., Vision Control, Paket A5b „Heute, Aufgaben und Projekte, Inbox“) ─────────────────────────────────────
// Zwei Werkzeuge in BEIDEN Modi — der Bereich kommt allein vom Server (`kontext.sicht`), kein Schema trägt ein Feld dafür; gelesen wird NUR über die
// eine Filterstelle der Inbox (`stromFuer(person, { space })` → `imBereich`): „Sicht X bekommt nichts aus Y“.
//   inbox_lage    LESEN, ohne Text Dritter: Zähler je Fach und je Gespräch in Arbeit nur eine neutrale Kennung (`ig-…`), Fach, Quelle, Bereich, Alter,
//                 ungelesen, „wartet seit … auf uns“, Anhänge, Wiedervorlage — NIE Betreff, Absender, Adresse, Nummer oder Ausschnitt. Inhalte liest
//                 Manni über das vorhandene `lies_postfach` (gekapselt; danach wird jede Wirkung nur Karte — Rule of Two in der Hülle).
//   inbox_aktion  INTERN, im eigenen Gespräch: erledigt (= im Postfach archivieren) · gelesen · ungelesen · spaeter (bis) · zurueck · aufgabe (in eine
//                 Aufgabe umwandeln — über `/api/tasks/create`, Art. 18 geprüft). Wirkt über `aktionAusfuehren` — denselben Weg wie der Knopf der Inbox —,
//                 aber nur für ein Gespräch, das in DIESER Sicht der Person liegt. Antworten nie hier: das macht `mail_antwort_vorbereiten` (nur Karte).
// Die neutrale Kennung: HMAC (Pepper) über die Gesprächs-Kennung — WhatsApp-Kennungen tragen die Nummer der Gegenseite, die geht nie ans Modell und
// nie in `daten` eines Ablaufs. Aufgelöst wird sie nur hier auf dem Server, in der Sicht der Person.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { erfolg, fehlschlag } from '@/lib/werkzeuge/vertrag';
import { hmacHex, shaHex } from '@/lib/datenschutz/pepper';
import { localDay } from '@/lib/zeit';
import type { Gespraech } from '@/lib/inbox/strom';

export const INBOX_LAGE = 'inbox_lage';
export const INBOX_AKTION = 'inbox_aktion';
export const INBOX_WERKZEUG_NAMEN: readonly string[] = [INBOX_LAGE, INBOX_AKTION];
export const INBOX_GRENZEN = { zeilenJeTeil: 30, suche: 60, notiz: 1000 } as const;
export const INBOX_AKTIONEN = ['erledigt', 'gelesen', 'ungelesen', 'spaeter', 'zurueck', 'aufgabe'] as const;
export type InboxManniAktion = typeof INBOX_AKTIONEN[number];
/**
 * 19.12. (Abdeckung P4): Handgriffe, die über das eigene Postfach hinaus wirken — IMMER als Karte zum Ja (`risikoFuer` im Register):
 *   zuordnen    das Gespräch einer Person der Kartei zuordnen (Verlauf der Akte) — nur Modus Business; `loesen` nimmt es zurück
 *   uebergeben  eine Kopie des Gesprächs an eine Person des Haushalts (mit Notiz) — sie bekommt die Glocke
 *   ablegen     die jüngste Nachricht als Textdatei in ein Projekt (optional an eine Aufgabe) des Bereichs
 * Ausgeführt über DIESELBEN Routen wie die Knöpfe der Inbox (`/api/inbox`, `/api/inbox/uebergaben`, `/api/inbox/ablegen`), im Prozess wie ein Klick
 * der Person — Art. 18, Werbesperre, Bereichs-Prüfung, „nur an Personen mit Zugang zum Bereich“, Grenzen (413) und Protokoll kommen von dort.
 */
export const INBOX_KARTEN_AKTIONEN = ['zuordnen', 'loesen', 'uebergeben', 'ablegen'] as const;
export type InboxKartenAktion = typeof INBOX_KARTEN_AKTIONEN[number];
export const istInboxKartenAktion = (v: unknown): v is InboxKartenAktion => (INBOX_KARTEN_AKTIONEN as readonly unknown[]).includes(v);
const KONTAKT = /^c-[a-z0-9-]{4,60}$/;
const PERSON = /^[a-z0-9-]{1,40}$/;

const KEINE_PERSON = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';
const KEINE_SICHT = 'Nicht ausgeführt: Die Inbox gibt es nur innerhalb eines Bereichs (Privat oder Business) — hier ist keiner gesetzt.';
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const FACH_NAME: Readonly<Record<string, string>> = { antworten: 'Antworten', warten: 'Warten auf', termine: 'Termine', geld: 'Geld & Papier', neu: 'Neue Absender', info: 'Info & Rundschreiben', geblockt: 'geblockt' };
const QUELLE_NAME: Readonly<Record<string, string>> = { gmail: 'Mail', imap: 'Mail', whatsapp: 'WhatsApp' };

// ── Neutrale Kennung ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const HANDLE = /^ig-[0-9a-f]{16}$/;
export const istGespraechHandle = (v: unknown): v is string => typeof v === 'string' && HANDLE.test(v);
/** Die Kennung, die Manni, Abläufe und die Bühne für ein Gespräch sehen — nie die Gesprächs-Kennung selbst (sie kann eine Nummer tragen). */
export function gespraechHandle(id: string): string {
  return `ig-${(hmacHex('manni-inbox-gespraech', id) ?? shaHex(`manni-inbox-gespraech|${id}`)).slice(0, 16)}`;
}

/** Bereich NUR vom Server: Sicht des Laufs, sonst Bereich des Gesprächs bzw. (bei der Freigabe) des Vorschlags — nie aus der Eingabe. */
export const sichtVon = (k?: Pick<WerkzeugKontext, 'sicht' | 'bereich'>): 'privat' | 'business' | null => { const b = k?.sicht ?? k?.bereich ?? null; return b === 'privat' || b === 'business' ? b : null; };

/** Die Gespräche der Person in DIESER Sicht (die eine Filterstelle der Inbox). */
export async function gespraecheDerSicht(person: string, sicht: 'privat' | 'business'): Promise<{ ok: true; liste: Gespraech[]; postfaecher: number; namen: Record<string, string> } | { ok: false; fehler: string }> {
  try {
    const { stromFuer } = await import('@/lib/inbox/strom-server');
    const s = await stromFuer(person, { space: sicht });
    return { ok: true, liste: s.gespraeche, postfaecher: s.postfaecher.length, namen: Object.fromEntries(s.bereiche.map(b => [b.id, b.name])) };
  } catch (e) {
    return { ok: false, fehler: `Inbox nicht lesbar: ${e instanceof Error ? e.message.replace(/\s+/g, ' ').slice(0, 160) : 'Fehler'}` };
  }
}

/** Rein: ein Gespräch zu einer Kennung (neutral) in einer Liste. */
export const gespraechZuHandle = (liste: readonly Gespraech[], handle: string): Gespraech | undefined => liste.find(g => gespraechHandle(g.id) === handle);

/** Rein: Treffer zu einem Suchwort der Person (Betreff, Absender, zugeordnete Person) — jüngste zuerst. Geblockte nie. */
export function inboxTreffer(liste: readonly Gespraech[], suche: string): Gespraech[] {
  const q = suche.trim().toLowerCase();
  if (!q) return [];
  return liste.filter(g => g.fach !== 'geblockt' && `${g.betreff} ${g.gegenueber.email} ${g.gegenueber.name ?? ''} ${g.zuordnung?.name ?? ''} ${g.whatsapp?.profilname ?? ''}`.toLowerCase().includes(q))
    .sort((a, b) => b.am.localeCompare(a.am));
}

/** Rein: Tage zwischen einem Zeitstempel und heute (Berliner Tag). */
const tageSeit = (iso: string, heute: string): number => {
  const t = /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : heute;
  return Math.max(0, Math.round((Date.parse(`${heute}T12:00:00Z`) - Date.parse(`${t}T12:00:00Z`)) / 86_400_000));
};

/** Rein (getestet): EINE Zeile je Gespräch — nur eigene Angaben, kein Betreff, kein Name, keine Adresse, keine Nummer, kein Ausschnitt. */
export function inboxZeile(g: Gespraech, heute: string, namen: Readonly<Record<string, string>> = {}): string {
  const teile = [
    gespraechHandle(g.id),
    `Fach ${FACH_NAME[g.fach] ?? g.fach}`,
    QUELLE_NAME[g.quelle] ?? 'Nachricht',
    g.bereich && namen[g.bereich] ? `Bereich ${namen[g.bereich]}` : '',
    `${tageSeit(g.am, heute)} Tage alt`,
    g.anzahl > 1 ? `${g.anzahl} Nachrichten` : '',
    g.ungelesen ? 'ungelesen' : '',
    typeof g.wartetAufUns === 'number' ? `wartet seit ${g.wartetAufUns} Tagen auf uns` : '',
    g.nachfassen ? 'nachfassen' : '',
    g.anhaenge ? `${g.anhaenge} Anhang${g.anhaenge === 1 ? '' : 'e'}` : '',
    g.wiedervorlage === 'faellig' ? 'Wiedervorlage fällig' : g.wiedervorlage ? `ruht bis ${g.wiedervorlage}` : '',
    g.frist?.datum ? `Frist ${g.frist.datum}` : '',
    g.zuordnung?.kontaktId ? 'Kontakt in der Kartei' : '',
    g.team ? 'Team-Postfach' : '',
  ];
  return teile.filter(Boolean).join(' · ');
}

/** Rein: Reihenfolge der Arbeitsliste — Antworten zuerst, dann wer am längsten auf uns wartet, dann die jüngsten. */
const FACH_RANG: Readonly<Record<string, number>> = { antworten: 0, termine: 1, geld: 2, neu: 3, warten: 4, info: 5, geblockt: 9 };
export function arbeitsliste(liste: readonly Gespraech[], fach?: string): Gespraech[] {
  return liste.filter(g => g.inArbeit && g.fach !== 'geblockt' && (!fach || g.fach === fach))
    .sort((a, b) => (FACH_RANG[a.fach] ?? 8) - (FACH_RANG[b.fach] ?? 8) || (b.wartetAufUns ?? -1) - (a.wartetAufUns ?? -1) || b.am.localeCompare(a.am));
}

// ── inbox_lage ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function inboxLageLauf(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const sicht = sichtVon(kontext);
  if (!sicht) return fehlschlag('sperre', KEINE_SICHT);
  const r = await gespraecheDerSicht(person, sicht);
  if (!r.ok) return fehlschlag('voruebergehend', r.fehler);
  const bereich = sicht === 'privat' ? 'Privat' : 'Business';
  if (!r.postfaecher) return erfolg(`Inbox ${bereich}: in diesem Bereich ist kein Postfach verbunden (Inbox › Postfächer).`);
  const fach = typeof input.fach === 'string' && FACH_NAME[input.fach] ? input.fach : undefined;
  const arbeit = arbeitsliste(r.liste, fach);
  const zaehler = Object.entries(FACH_NAME).filter(([f]) => f !== 'geblockt').map(([f, n]) => [n, r.liste.filter(g => g.inArbeit && g.fach === f).length] as const).filter(([, n]) => n > 0);
  const heute = localDay();
  const teil = typeof input.teil === 'number' && input.teil >= 1 ? Math.floor(input.teil) : 1;
  const von = (teil - 1) * INBOX_GRENZEN.zeilenJeTeil;
  const zeilen = arbeit.slice(von, von + INBOX_GRENZEN.zeilenJeTeil).map(g => inboxZeile(g, heute, r.namen));
  const weiter = arbeit.length - von - zeilen.length;
  const ungelesen = r.liste.filter(g => g.inArbeit && g.ungelesen).length;
  return erfolg([
    `Inbox ${bereich}: ${arbeit.length} ${fach ? `in „${FACH_NAME[fach]}“` : 'in Arbeit'} · ${ungelesen} ungelesen${zaehler.length ? ` · ${zaehler.map(([n, z]) => `${n} ${z}`).join(' · ')}` : ''}.`,
    zeilen.length ? zeilen.join('\n') : (teil > 1 ? `Teil ${teil} ist leer.` : 'Nichts in Arbeit — die Inbox ist leer.'),
    weiter > 0 ? `… ${weiter} weitere — Teil ${teil + 1} mit teil: ${teil + 1}.` : '',
    'Betreff und Absender stehen hier bewusst nicht — die Person sieht sie in der Inbox (Bühne: ansicht_zeigen art „gespraech“ mit der Kennung). Inhalte nur mit lies_postfach. Handgriffe: inbox_aktion mit gespraech (Kennung ig-…).',
  ].filter(Boolean).join('\n'), { anzahl: arbeit.length });
}

// ── inbox_aktion ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Das gemeinte Gespräch: neutrale Kennung oder ein Suchwort der Person (genau ein Treffer). Nie ein Gespräch einer anderen Sicht. */
export async function gespraechWaehlen(person: string, sicht: 'privat' | 'business', input: { gespraech?: unknown; suche?: unknown }): Promise<{ ok: true; g: Gespraech } | { ok: false; e: WerkzeugRueckgabe }> {
  const handle = typeof input.gespraech === 'string' ? input.gespraech.trim() : '';
  const suche = typeof input.suche === 'string' ? input.suche.trim().slice(0, INBOX_GRENZEN.suche) : '';
  if (!handle && !suche) return { ok: false, e: fehlschlag('eingabe', 'Nenne gespraech (Kennung ig-… aus inbox_lage) oder suche (ein Wort der Person: Name, Adresse oder Betreff).') };
  if (handle && !istGespraechHandle(handle)) return { ok: false, e: fehlschlag('eingabe', 'gespraech ist keine Kennung der Form ig-… — lies sie mit inbox_lage oder nimm suche.') };
  const r = await gespraecheDerSicht(person, sicht);
  if (!r.ok) return { ok: false, e: fehlschlag('voruebergehend', r.fehler) };
  if (handle) {
    const g = gespraechZuHandle(r.liste, handle);
    return g ? { ok: true, g } : { ok: false, e: fehlschlag('nicht_gefunden', 'Dieses Gespräch gibt es in den Postfächern dieser Sicht nicht (mehr).') };
  }
  const t = inboxTreffer(r.liste, suche);
  if (!t.length) return { ok: false, e: fehlschlag('nicht_gefunden', 'Kein Gespräch zu diesem Suchwort in den Postfächern dieser Sicht.') };
  if (t.length > 1) {
    const heute = localDay();
    return { ok: false, e: fehlschlag('eingabe', `NICHTS GETAN — ${t.length} Gespräche passen. Frag die Person, welches gemeint ist (sie sieht Betreff und Absender in der Inbox), und ruf dann mit gespraech auf:\n${t.slice(0, 8).map(g => inboxZeile(g, heute, r.namen)).join('\n')}`) };
  }
  return { ok: true, g: t[0] };
}

/** In eine Aufgabe umwandeln — derselbe Baustein wie der Knopf der Inbox, über `/api/tasks/create`; Art. 18 vor dem Anlegen. */
export async function gespraechAlsAufgabe(person: string, g: Gespraech, faellig?: string): Promise<{ ok: true; text: string; id?: string } | { ok: false; status: number; fehler: string }> {
  const { aufgabeAusGespraech } = await import('@/lib/inbox/aus-gespraech');
  const aufgabe = aufgabeAusGespraech(g, faellig);
  if (aufgabe.bezug?.kontaktId) {
    const { kontakteFuerVerarbeitung } = await import('@/lib/crm/verarbeitung');
    const k = (await kontakteFuerVerarbeitung({ mitEingeschraenkten: true })).find(x => x.id === aufgabe.bezug!.kontaktId);
    if (k?.eingeschraenkt) return { ok: false, status: 409, fehler: 'Die Verarbeitung der Person dieses Gesprächs ist eingeschränkt (Art. 18) — keine Aufgabe angelegt.' };
    if (!k) { const { kontaktId: _k, ...rest } = aufgabe.bezug; if (Object.keys(rest).length) aufgabe.bezug = rest; else delete aufgabe.bezug; }
  }
  const { innen } = await import('@/lib/manni/innen');
  const r = await innen('/api/tasks/create', 'POST', aufgabe, person);
  if (r.status >= 400 || r.json.ok === false) return { ok: false, status: r.status >= 400 ? r.status : 409, fehler: String(r.json.fehler ?? r.json.error ?? `Abgelehnt (${r.status}).`).slice(0, 200) };
  const id = typeof r.json.id === 'string' ? r.json.id : undefined;
  return { ok: true, text: r.json.duplikat ? 'gab es schon als offene Aufgabe — nichts doppelt angelegt' : `Aufgabe angelegt${aufgabe.dueDate ? ` (fällig ${aufgabe.dueDate})` : ''}, mit Link zurück ins Gespräch`, ...(id ? { id } : {}) };
}

/** EIN Handgriff an einem Gespräch der Sicht — der Weg der Inbox-Knöpfe. Antworten nur mit festen Sätzen (kein Text Dritter). */
export async function inboxHandgriff(person: string, g: Gespraech, aktion: InboxManniAktion, o: { bis?: string; faellig?: string } = {}): Promise<{ ok: true; text: string; aufgabe?: string } | { ok: false; status: number; fehler: string }> {
  if (aktion === 'aufgabe') {
    if (o.faellig !== undefined && (!TAG.test(o.faellig) || o.faellig < localDay())) return { ok: false, status: 400, fehler: 'faellig ist ein Tag JJJJ-MM-TT ab heute.' };
    const r = await gespraechAlsAufgabe(person, g, o.faellig);
    return r.ok ? { ok: true, text: r.text, ...(r.id ? { aufgabe: r.id } : {}) } : r;
  }
  if (aktion === 'spaeter' && (!o.bis || !TAG.test(o.bis) || o.bis <= localDay())) return { ok: false, status: 400, fehler: 'spaeter braucht bis — einen Tag JJJJ-MM-TT ab morgen.' };
  try {
    const { aktionAusfuehren } = await import('@/lib/inbox/aktionen');
    const r = await aktionAusfuehren(person, g.id, aktion, aktion === 'spaeter' ? { bis: o.bis } : {}, g);
    return { ok: true, text: r.text };
  } catch (e) {
    const status = typeof (e as { status?: unknown }).status === 'number' ? (e as { status: number }).status : 503;
    return { ok: false, status, fehler: e instanceof Error ? e.message.replace(/\s+/g, ' ').slice(0, 200) : 'Nicht ausgeführt.' };
  }
}

async function inboxAktionLauf(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const sicht = sichtVon(kontext);
  if (!sicht) return fehlschlag('sperre', KEINE_SICHT);
  const aktion = input.aktion as InboxManniAktion;
  if (istInboxKartenAktion(input.aktion)) return inboxKarteLauf(input.aktion, input, person, sicht, kontext);
  if (!(INBOX_AKTIONEN as readonly string[]).includes(aktion)) return fehlschlag('eingabe', `aktion ist eins von: ${[...INBOX_AKTIONEN, ...INBOX_KARTEN_AKTIONEN].join(' · ')}.`);
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Nicht ausgeführt: Die Inbox gehört zum Haushalt des Inhabers — für dieses Konto nicht verfügbar.');
  const w = await gespraechWaehlen(person, sicht, input);
  if (!w.ok) return w.e;
  const handle = gespraechHandle(w.g.id);
  const r = await inboxHandgriff(person, w.g, aktion, { bis: typeof input.bis === 'string' ? input.bis : undefined, faellig: typeof input.faellig === 'string' ? input.faellig : undefined });
  if (!r.ok) return fehlschlag(r.status === 400 || r.status === 413 ? 'eingabe' : r.status === 403 ? 'rechte' : r.status === 404 ? 'nicht_gefunden' : r.status === 409 ? 'konflikt' : 'voruebergehend', `Nicht ausgeführt (${handle}): ${r.fehler}`);
  return erfolg(`Gespräch ${handle}: ${r.text}${r.aufgabe ? ` Aufgabe ${r.aufgabe}.` : ''}`, { gespraech: handle, ...(r.aufgabe ? { aufgabe: r.aufgabe } : {}) });
}

// ── zuordnen · loesen · uebergeben · ablegen (19.12.) — laufen erst nach dem Ja an der Karte ────────────────────────────────────────────

type RouteHandler = (req: Request) => Promise<Response>;
/** Eine Inbox-Route im Prozess, wie ein Klick der Person (kein Dienstschlüssel — die Routen lehnen den Dienstweg ab; Bau-Kennung dieses Baus). */
async function inboxRoute(pfad: '/api/inbox' | '/api/inbox/uebergaben' | '/api/inbox/ablegen', person: string, body: Record<string, unknown>): Promise<{ status: number; json: Record<string, unknown> }> {
  const mod = (pfad === '/api/inbox' ? await import('@/app/api/inbox/route') : pfad === '/api/inbox/uebergaben' ? await import('@/app/api/inbox/uebergaben/route') : await import('@/app/api/inbox/ablegen/route')) as unknown as Record<string, RouteHandler>;
  const { BAU_KOPF, bauKennung } = await import('@/lib/bau/kennung');
  const bau = bauKennung();
  const res = await mod.POST(new Request(`http://intern${pfad}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': person, ...(bau ? { [BAU_KOPF]: bau } : {}) }, body: JSON.stringify(body) }));
  return { status: res.status, json: await res.json().catch(() => ({})) as Record<string, unknown> };
}

async function inboxKarteLauf(aktion: InboxKartenAktion, input: Record<string, unknown>, person: string, sicht: 'privat' | 'business', kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Nicht ausgeführt: Die Inbox gehört zum Haushalt des Inhabers — für dieses Konto nicht verfügbar.');
  // Eingabe zuerst prüfen (ohne das Postfach zu lesen).
  const kontakt = typeof input.kontakt === 'string' ? input.kontakt.trim() : '';
  const an = typeof input.an === 'string' ? input.an.trim() : '';
  const notiz = typeof input.notiz === 'string' ? input.notiz.trim() : '';
  if ((aktion === 'zuordnen' || aktion === 'loesen') && sicht !== 'business') return fehlschlag('rechte', 'Nicht ausgeführt: Zuordnen zur Kartei gibt es nur im Modus Business — die Kontakte der Markttraktion gehören nicht in den Privat-Bereich.');
  if (aktion === 'zuordnen' && kontakt && !KONTAKT.test(kontakt)) return fehlschlag('eingabe', 'kontakt ist eine Kontakt-Kennung der Kartei (c-…, z. B. aus crm_suche) — oder weglassen: dann gilt die Person, die die Inbox zu diesem Gespräch vorschlägt.');
  if (aktion === 'uebergeben' && (!PERSON.test(an) || an === person)) return fehlschlag('eingabe', 'uebergeben braucht an — den Speichernamen einer ANDEREN Person des Haushalts.');
  if (notiz.length > INBOX_GRENZEN.notiz) return fehlschlag('grenze', `Nicht ausgeführt: die Notiz ist länger als ${INBOX_GRENZEN.notiz} Zeichen — nichts gekürzt, nichts übergeben.`);
  if (aktion === 'ablegen' && !(typeof input.projekt === 'string' && input.projekt.trim())) return fehlschlag('eingabe', 'ablegen braucht projekt (Kennung oder Titel aus projekt_struktur), optional aufgabe.');
  const w = await gespraechWaehlen(person, sicht, input);
  if (!w.ok) return w.e;
  const g = w.g, handle = gespraechHandle(g.id);
  let a: { status: number; json: Record<string, unknown> };
  if (aktion === 'zuordnen' || aktion === 'loesen') {
    a = await inboxRoute('/api/inbox', person, { aktion, id: g.id, ...(aktion === 'zuordnen' && kontakt ? { kontaktId: kontakt } : {}) });
  } else if (aktion === 'uebergeben') {
    a = await inboxRoute('/api/inbox/uebergaben', person, { aktion: 'uebergeben', gespraech: g.id, an, ...(notiz ? { notiz } : {}) });
  } else {
    // Ziel nur im Bereich der Sicht: Projekt (und Aufgabe) über dieselbe Suche wie projekt_struktur.
    const [{ ladeAufgabenSicht }, { standImBereich, projektFinden }, { aufgabeFinden }] = await Promise.all([import('@/lib/aufgaben/speicher'), import('./projekt-werkzeuge'), import('@/lib/manni/aufgaben')]);
    const im = await standImBereich(await ladeAufgabenSicht(person), sicht);
    const p = projektFinden(im, String(input.projekt).slice(0, 120));
    if ('fehler' in p) return fehlschlag('nicht_gefunden', `Nicht abgelegt: ${p.fehler}`);
    let aufgabeId: string | undefined;
    if (typeof input.aufgabe === 'string' && input.aufgabe.trim()) {
      const f = aufgabeFinden(im.tasks.filter(t => t.projectId === p.p.id), input.aufgabe.slice(0, 300));
      if ('fehler' in f) return fehlschlag(f.art, `Nicht abgelegt: ${f.fehler}`);
      aufgabeId = f.task.id;
    }
    a = await inboxRoute('/api/inbox/ablegen', person, {
      gespraech: g.id, nachricht: g.juengste, teil: 'mail', ziel: { art: 'projekt', projektId: p.p.id, ...(aufgabeId ? { aufgabeId } : {}) },
      // Ein wiederholtes Ja derselben Karte legt nichts doppelt ab (`einmalig` der Route).
      ...(kontext?.vorschlagId ? { anfrageId: `inbox-ablegen-${kontext.vorschlagId}`.slice(0, 80) } : {}),
    });
  }
  if (a.status >= 400 || a.json.ok === false) {
    const s = a.status;
    return fehlschlag(s === 400 || s === 413 || s === 415 ? 'eingabe' : s === 401 || s === 403 ? 'rechte' : s === 404 ? 'nicht_gefunden' : s === 409 ? 'konflikt' : 'voruebergehend', `Nicht ausgeführt (${handle}): ${kurz(a.json.fehler ?? a.json.error ?? `abgelehnt (${s})`, 220)}`);
  }
  // Feste Sätze — nie Betreff, Absender oder Dateiname (Text Dritter).
  const text = aktion === 'zuordnen' ? 'der Person der Kartei zugeordnet — die Nachrichten stehen im Verlauf der Akte'
    : aktion === 'loesen' ? 'Zuordnung gelöst — bestehende Zeilen bleiben in der Akte'
      : aktion === 'uebergeben' ? `Kopie an ${an} übergeben${notiz ? ' (mit Notiz)' : ''} — sie liegt jetzt in ihrer Inbox`
        : 'die jüngste Nachricht liegt als Textdatei in den Projekt-Dateien';
  return erfolg(`Gespräch ${handle}: ${text}.`, { gespraech: handle });
}

/** Die Zeile der Karte für einen dieser Handgriffe (rein) — nur Kennungen und die Worte der Person, nie Text aus der Post. */
export function inboxKartenSatz(i: Record<string, unknown>): string {
  const wer = i.gespraech ? `Gespräch ${kurz(i.gespraech, 24)}` : i.suche ? `Gespräch zu „${kurz(i.suche, 40)}“` : 'Gespräch';
  switch (i.aktion) {
    case 'zuordnen': return `${wer} → ${i.kontakt ? `Kontakt ${kurz(i.kontakt, 70)}` : 'der vorgeschlagenen Person der Kartei'} zuordnen (Nachrichten kommen in den Verlauf der Akte; lässt sich wieder lösen)`;
    case 'loesen': return `${wer}: Zuordnung zur Kartei lösen (bestehende Zeilen bleiben in der Akte)`;
    case 'uebergeben': return `${wer}: Kopie an ${kurz(i.an, 40)} übergeben${typeof i.notiz === 'string' && i.notiz.trim() ? ` · Notiz: „${kurz(i.notiz, 160)}“` : ''} (lässt sich zurückziehen)`;
    default: return `${wer}: jüngste Nachricht als Textdatei ablegen → Projekt ${kurz(i.projekt, 80)}${i.aufgabe ? ` › Aufgabe ${kurz(i.aufgabe, 80)}` : ''}`;
  }
}

// ── Verdrahtung (Spread in werkzeuge.ts · register.ts · werkzeug-defs.ts) ───────────────────────────────────────────────

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;
export const INBOX_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  [INBOX_LAGE]: { gruppe: 'inbox', lauf: inboxLageLauf },
  [INBOX_AKTION]: { gruppe: 'inbox', lauf: inboxAktionLauf },
};

const kurz = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const AKTION_TITEL: Readonly<Record<string, string>> = { erledigt: 'Mail erledigen (archivieren)', gelesen: 'Als gelesen markieren', ungelesen: 'Als ungelesen markieren', spaeter: 'Wiedervorlage setzen', zurueck: 'Zurück in die Inbox', aufgabe: 'Aufgabe aus Gespräch', zuordnen: 'Gespräch der Kartei zuordnen', loesen: 'Zuordnung zur Kartei lösen', uebergeben: 'Gespräch übergeben', ablegen: 'Mail im Projekt ablegen' };
export const INBOX_REGISTER: Record<string, { gruppe: string; risiko: Risiko; risikoFuer?: (i: Record<string, unknown>, person?: string) => Risiko; vorschau: (i: Record<string, unknown>, person?: string) => Promise<Vorschau> }> = {
  [INBOX_LAGE]: { gruppe: 'inbox', risiko: 'frei', vorschau: async i => ({ titel: 'Inbox ansehen', nachher: i.fach ? `Fach ${kurz(i.fach, 20)}` : 'Arbeitsliste' }) },
  // Frei: ein Handgriff in den EIGENEN Postfächern (wie der Knopf). Nach fremdem Text im Gespräch legt die Hülle ihn als Karte ab.
  // 19.12. (P4): zuordnen · loesen · uebergeben · ablegen wirken über das eigene Postfach hinaus → immer Karte (`risikoFuer` verschärft nur).
  [INBOX_AKTION]: { gruppe: 'inbox', risiko: 'frei', risikoFuer: i => (istInboxKartenAktion(i.aktion) ? 'freigabe' : 'frei'), vorschau: async i => (istInboxKartenAktion(i.aktion) ? { titel: AKTION_TITEL[String(i.aktion)], nachher: inboxKartenSatz(i) } : { titel: AKTION_TITEL[String(i.aktion)] ?? 'Inbox-Handgriff', nachher: [i.gespraech ? `Gespräch ${kurz(i.gespraech, 24)}` : i.suche ? `„${kurz(i.suche, 40)}“` : '', i.bis ? `bis ${kurz(i.bis, 10)}` : '', i.faellig ? `fällig ${kurz(i.faellig, 10)}` : ''].filter(Boolean).join(' · ') }) },
};

export const INBOX_WERKZEUG_DEFS = [
  {
    name: INBOX_LAGE,
    description: 'Liest die INBOX der Person im aktuellen Bereich (Privat oder Business — der des Gesprächs): Zähler je Fach und die Gespräche in Arbeit, Antworten zuerst — je Gespräch NUR eine Kennung (ig-…), Fach, Mail/WhatsApp, Bereich, Alter, ungelesen, wie lange es auf uns wartet, Anhänge, Wiedervorlage. Betreff, Absender und Inhalt stehen NICHT darin — die sieht die Person selbst (zeig ihr das Gespräch mit ansicht_zeigen art „gespraech“); Inhalte liest du nur mit lies_postfach. Nutze das für „Was liegt in der Inbox?“ oder vor einem Inbox-Durchgang.',
    input_schema: {
      type: 'object',
      properties: {
        fach: { type: 'string', enum: ['antworten', 'warten', 'termine', 'geld', 'neu', 'info'], description: 'Nur dieses Fach (Vorgabe: alle in Arbeit)' },
        teil: { type: 'integer', minimum: 1, maximum: 40, description: `Teil der Liste (je ${INBOX_GRENZEN.zeilenJeTeil} Gespräche), Vorgabe 1` },
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    name: INBOX_AKTION,
    description: 'Ein Handgriff an EINEM Gespräch der Inbox der Person, wie ihr Knopf in der Inbox: „erledigt“ (im Postfach archivieren — kommt eine Antwort, ist es wieder da), „gelesen“, „ungelesen“, „spaeter“ (Wiedervorlage, bis = Tag ab morgen), „zurueck“ (wieder in die Inbox), „aufgabe“ (daraus eine Aufgabe machen, optional faellig; Titel = Betreff, Link zurück ins Gespräch). Als Karte zum Ja: „zuordnen“ (das Gespräch einer Person der Kartei zuordnen — kontakt = c-…, nur Business; „loesen“ nimmt es zurück), „uebergeben“ (Kopie an eine Person des Haushalts: an = Speichername, optional notiz) und „ablegen“ (die jüngste Nachricht als Textdatei in ein Projekt: projekt, optional aufgabe). Das Gespräch über gespraech (Kennung ig-… aus inbox_lage) oder suche (ein Wort, das die Person nennt — passen mehrere, frag nach). Nur Gespräche des aktuellen Bereichs. Antworten schreibst du NICHT hiermit, sondern mit mail_antwort_vorbereiten (nur Karte). Löschen gibt es nicht. Sag nur, was die Antwort meldet.',
    input_schema: {
      type: 'object',
      properties: {
        aktion: { type: 'string', enum: [...INBOX_AKTIONEN, ...INBOX_KARTEN_AKTIONEN], description: 'Was mit dem Gespräch geschieht' },
        gespraech: { type: 'string', pattern: '^ig-[0-9a-f]{16}$', description: 'Kennung des Gesprächs (ig-…) aus inbox_lage' },
        suche: { type: 'string', maxLength: INBOX_GRENZEN.suche, description: 'Statt der Kennung: Name, Adresse oder Betreff in den Worten der Person' },
        bis: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Nur spaeter: Tag der Wiedervorlage (ab morgen)' },
        faellig: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Nur aufgabe: Fälligkeit der neuen Aufgabe (ab heute)' },
        kontakt: { type: 'string', maxLength: 70, description: 'Nur zuordnen: Kontakt-Kennung der Kartei (c-…); ohne gilt die Person, die die Inbox vorschlägt' },
        an: { type: 'string', maxLength: 40, description: 'Nur uebergeben: Speichername der Person des Haushalts, die die Kopie bekommt' },
        notiz: { type: 'string', maxLength: 1000, description: 'Nur uebergeben: Notiz der Person dazu (optional)' },
        projekt: { type: 'string', maxLength: 120, description: 'Nur ablegen: Projekt (Kennung oder Titel aus projekt_struktur)' },
        aufgabe: { type: 'string', maxLength: 300, description: 'Nur ablegen: Aufgabe in diesem Projekt (optional)' },
      },
      required: ['aktion'],
      additionalProperties: false,
    },
  },
];
