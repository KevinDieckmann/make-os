// ─── Manni: Kanäle (19.12., MANNI_ABDECKUNG.md › Runde 2, Paket K) — nur Business ─────────────────────────────────────────────────────────────
// Lesen:
//   kanaele_stand                die KENNUNGEN für die Aktionen aus lib/manni/aktionen/kanaele.ts — je Aufruf EIN Teil (website · eingaenge · social ·
//                                brevo · whatsapp). Gelesen wie ein Klick der Person über die GET der Oberfläche (Kopf `x-make-user`, kein Dienstschlüssel:
//                                dieselben Tore, dieselbe Sicht, dasselbe Lese-Protokoll). Zurück gehen NUR Kennungen, Zahlen, Zustände und selbst vergebene
//                                Namen/Titel der Instanz — nie Namen, Adressen, Nummern oder Texte Dritter: das Gespräch bleibt „nicht fremd gelesen“.
// Nach außen — nur als Karte:
//   kanal_nachricht_vorbereiten  EINE Mail aus einer Brevo-Vorlage bzw. EINE WhatsApp-Nachricht an EINEN Kontakt der Kartei. Vertrag `vorschlag`: es legt
//                                nur eine Karte (Stapel-Art „mail“, verteilt in `MAIL_ARTEN` nach Werkzeugname) — es sendet nichts.
//     · Empfänger ist NUR eine Kontakt-Kennung (`istKontaktKennung`); Adresse bzw. Nummer liest der Server aus der Akte — nie vom Modell. WhatsApp geht
//       nur in ein BESTEHENDES Gespräch der Business-Nummer, das über die Telefonnummer der Akte eindeutig dieser Person gehört.
//     · Geprüft beim Vorbereiten UND beim Klick: Art. 18 (nie), Werbesperre (nie — strenger als die Route, die bei WhatsApp nur Werbe-Vorlagen sperrt),
//       Mail-Ampel rot (nie), 24-Stunden-Fenster bzw. genehmigte Vorlage, Werbe-Vorlage nur mit Einwilligung „WhatsApp“. Seit dem Vorbereiten andere
//       Adresse/anderes Gespräch → 409.
//     · Die Karte trägt `rechte: 'aussen'`: freigegeben nur per Klick aus der eigenen Sitzung (lib/manni/freigabe-schutz.ts; die Art prüft `opt.sitzung`
//       selbst noch einmal). Gesendet wird über DIESELBE Route wie der Knopf der Oberfläche (`POST /api/brevo/senden` bzw. `/api/whatsapp/senden`, im
//       Prozess mit `x-make-user` der Person, ohne Dienstschlüssel) — Rechte, `einmalig` je Karte, Protokoll, Aktivität/Verlauf an der Akte macht die
//       Route. Nie `trotzdem`, nie die Bestätigung „Anwalt“: verlangt die Route sie, bleibt die Karte offen.
// Das Ja ist bewusst KEIN Werkzeug. Antworten an das Modell tragen nur Kennungen. Kein Schema trägt ein Feld für Bereich/Modus.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { StapelArtFreigabe } from '@/lib/manni/stapel-arten';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { Fehlerklasse, WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { brauchtFreigabe, fehlschlag } from '@/lib/werkzeuge/vertrag';
import { istKontaktKennung } from '@/lib/kennung';

export const KANAELE_STAND = 'kanaele_stand';
export const KANAL_NACHRICHT = 'kanal_nachricht_vorbereiten';
export const KANAL_GRUPPE = 'kontakte';
export const KANAL_TEILE = ['website', 'eingaenge', 'social', 'brevo', 'whatsapp'] as const;
type KanalTeil = typeof KANAL_TEILE[number];
export const KANAL_NUR_BUSINESS = 'Website, Social, Brevo und WhatsApp gehören zum Business — im Modus Privat nicht verfügbar. Wechsle oben auf Business, dann geht es.';
export const KANAL_NUR_KONTAKT = 'Nicht vorbereitet: Empfänger ist immer ein Kontakt der Kartei — nenne seine Kennung (crm_suche), nie eine Mail-Adresse oder Telefonnummer. Adresse und Nummer liest das System aus der Akte.';
const KEINE_PERSON = 'Keine Person — das geht nur für eine angemeldete Person im Haushalt des Inhabers.';
const NUR_SITZUNG = 'Das geht nur auf den Klick der Person in ihrer eigenen Sitzung hinaus — nie über Telegram, WhatsApp oder den Dienstweg. Nichts gesendet.';
/** Bezug der Karte: Art „mail“, Kennung `neu:<Kontakt>` — derselbe Vorsatz wie die neue Mail (Bereich Business, Link „Zum Kontakt“). */
const BEZUG = 'neu:';

type Status = 400 | 403 | 404 | 409 | 413;
type Nein = { ok: false; klasse: Fehlerklasse; status: Status; fehler: string };
const nein = (klasse: Fehlerklasse, status: Status, fehler: string): Nein => ({ ok: false, klasse, status, fehler });
const klasseAus = (s: number): Fehlerklasse => (s === 403 || s === 401 ? 'rechte' : s === 404 ? 'nicht_gefunden' : s === 409 ? 'konflikt' : s === 413 ? 'grenze' : s >= 500 ? 'voruebergehend' : 'eingabe');
const statusAus = (s: number): Status => (s === 403 || s === 404 || s === 413 || s === 400 ? s : s === 401 ? 403 : 409);
const kurz = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const KENNUNG = /^[a-z0-9][a-z0-9:_.-]{0,79}$/i;

// ── Routen der Oberfläche im Prozess — wie ein Klick der Person ──────────────────────────────────────────────────────────────────────────

type RoutenHandler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ROUTEN: Record<string, () => Promise<Record<string, unknown>>> = {
  '/api/website/intern': () => import('@/app/api/website/intern/route'),
  '/api/website/eingang': () => import('@/app/api/website/eingang/route'),
  '/api/social': () => import('@/app/api/social/route'),
  '/api/brevo/vorlagen': () => import('@/app/api/brevo/vorlagen/route'),
  '/api/brevo/unzugeordnet': () => import('@/app/api/brevo/unzugeordnet/route'),
  '/api/brevo/senden': () => import('@/app/api/brevo/senden/route'),
  '/api/whatsapp/senden': () => import('@/app/api/whatsapp/senden/route'),
};
type Antwort = { status: number; json: Record<string, unknown> };
async function wieKlick(pfad: string, person: string, abfrage = '', body?: Record<string, unknown>): Promise<Antwort> {
  const h = (await ROUTEN[pfad]())[body ? 'POST' : 'GET'] as RoutenHandler | undefined;
  if (typeof h !== 'function') return { status: 405, json: { fehler: 'Nicht vorhanden.' } };
  const { BAU_KOPF, bauKennung } = await import('@/lib/bau/kennung');
  const bau = bauKennung();
  const res = await h(new Request(`http://intern${pfad}${abfrage ? `?${abfrage}` : ''}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-make-user': person, ...(bau ? { [BAU_KOPF]: bau } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }), { params: Promise.resolve({}) });
  return { status: res.status, json: await res.json().catch(() => ({})) as Record<string, unknown> };
}
const abgelehnt = (a: Antwort) => a.status >= 400 || a.json.ok === false;
const grundVon = (a: Antwort) => kurz(a.json.fehler ?? a.json.error ?? `Abgelehnt (${a.status}).`, 300);

async function zugang(person: string | undefined, k?: WerkzeugKontext): Promise<{ person: string } | { fehler: WerkzeugRueckgabe }> {
  if (k?.sicht === 'privat') return { fehler: fehlschlag('rechte', KANAL_NUR_BUSINESS) };
  if (!person) return { fehler: fehlschlag('rechte', KEINE_PERSON) };
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person))) return { fehler: fehlschlag('rechte', 'Nur im Haushalt des Inhabers.') };
  return { person };
}

// ── kanaele_stand ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const feld = (o: unknown, pfad: string): unknown => pfad.split('.').reduce<unknown>((k, t) => (k && typeof k === 'object' ? (k as Record<string, unknown>)[t] : undefined), o);
const zeilenAus = (o: unknown, pfad: string) => { const l = feld(o, pfad); return (Array.isArray(l) ? l : []).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object'); };
const block = (titel: string, zeilen: string[], leer: string) => `${titel} (${zeilen.length}):\n${zeilen.length ? zeilen.map(z => `- ${z}`).join('\n') : `- ${leer}`}`;
export const STAND_MAX = 60;
/** Höchstens `STAND_MAX` Zeilen — der Rest wird gezählt, nie still verschluckt. */
const deckel = (z: string[]) => (z.length > STAND_MAX ? [...z.slice(0, STAND_MAX), `… und ${z.length - STAND_MAX} weitere (in der Oberfläche)`] : z);
const KOPF = 'Nur Kennungen, Zahlen und Zustände — Inhalte sieht die Person in der Oberfläche. Ändern nur über aktion_vorbereiten (Karte zum Ja).';

async function stand(i: Record<string, unknown>, _o: string, p?: string, k?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const z = await zugang(p, k);
  if ('fehler' in z) return z.fehler;
  const person = z.person;
  const nur = KANAL_TEILE.includes(i.nur as KanalTeil) ? i.nur as KanalTeil : null;
  if (!nur) return fehlschlag('eingabe', `Fehlgeschlagen: nur fehlt (${KANAL_TEILE.join(', ')}).`);
  const kennung = typeof i.kennung === 'string' ? i.kennung.trim() : '';
  if (kennung && !KENNUNG.test(kennung)) return fehlschlag('eingabe', 'Fehlgeschlagen: kennung ist keine gültige Kennung.');
  const lesen = async (pfad: string, abfrage = '') => {
    const a = await wieKlick(pfad, person, abfrage);
    type Gelesen = { fehler: WerkzeugRueckgabe; json?: undefined } | { json: Record<string, unknown>; fehler?: undefined };
    const r: Gelesen = abgelehnt(a) ? { fehler: fehlschlag(klasseAus(a.status), `Nicht lesbar: ${grundVon(a)}`) } : { json: a.json as Record<string, unknown> };
    return r;
  };

  if (nur === 'website') {
    const g = await lesen('/api/website/intern');
    if (g.fehler !== undefined) return g.fehler;
    const an = (x: Record<string, unknown>) => `${x.sichtbar === true ? 'sichtbar' : 'verborgen'} · rang ${Number(x.rang) || 0}`;
    const faq = zeilenAus(g.json, 'inhalt.faq').map(x => `faq=${x.id} · ${an(x)}${x.bereich ? ` · bereich ${kurz(x.bereich, 40)}` : ''}${x.gruppe ? ` · gruppe „${kurz(x.gruppe, 60)}“` : ''} · „${kurz(x.frage, 100)}“`);
    const fakten = zeilenAus(g.json, 'inhalt.fakten').map(x => `fakt=${x.id} · ${an(x)} · „${kurz(x.titel ?? x.text, 80)}“`);
    const texte = zeilenAus(g.json, 'inhalt.texte').map(x => `text=${x.id} · ${String(x.text ?? '').length} Zeichen`);
    const bereiche = Array.isArray(g.json.bereiche) ? g.json.bereiche.map(b => kurz(b, 40)).join(', ') : '';
    return [`WEBSITE-INHALTE (eigene Texte der Instanz). ${KOPF} Sichtbare Einträge stehen öffentlich auf der Website.`, `Bereiche der Werteliste: ${bereiche || 'keine'}`,
      block('FAQ', deckel(faq), 'keine — website_faq_anlegen'), block('Fakten', deckel(fakten), 'keine — website_fakt_anlegen'), block('Text-Bausteine', deckel(texte), 'keine'),
      'Aktionen (alle nur per Klick der Person): website_faq_anlegen, website_faq_aendern (ersetzt ganz), website_fakt_anlegen, website_text_aendern, website_eintrag_entfernen (endgültig). Angebote, Bausteine, Bilder, Events: in der Oberfläche.'].join('\n\n');
  }
  if (nur === 'eingaenge') {
    const g = await lesen('/api/website/eingang');
    if (g.fehler !== undefined) return g.fehler;
    // Vorname, Adresse, Firma und der technische Grund sind Angaben Dritter — sie gehen nicht an das Modell.
    const e = zeilenAus(g.json, 'eingaenge').map(x => `eingang=${x.id} · ${kurz(x.art, 20)} · vom ${kurz(x.am, 10)} · Status ${kurz(x.status, 10)} · ${Number(x.versuche) || 0} Versuche${x.brauchtHand === true ? ' · braucht eine Entscheidung von Hand' : ''}`);
    return [`WEBSITE-EINGÄNGE, die nicht ankamen. ${KOPF} Wer es ist, sieht die Person unter Marketing › Anfragen.`, block('Offen bzw. gescheitert', deckel(e), 'keine — alles angekommen'),
      'Aktionen: website_eingang_erneut (kann die Mail auslösen — nur per Klick), website_eingang_uebernehmen (als Anfrage, ohne Mail), website_eingang_verwerfen (löscht die Daten endgültig — nur per Klick).'].join('\n\n');
  }
  if (nur === 'social') {
    const g = await lesen('/api/social', 'space=business');
    if (g.fehler !== undefined) return g.fehler;
    const kanaele = zeilenAus(g.json, 'datei.kanaele');
    if (kennung && !kanaele.some(x => x.id === kennung)) return fehlschlag('nicht_gefunden', 'Nicht gefunden: diesen Kanal gibt es nicht (mehr) bzw. er ist für dieses Konto nicht sichtbar.');
    const lp = (x: Record<string, unknown>) => (x.leitplanken ?? {}) as Record<string, unknown>;
    const kz = kanaele.filter(x => !kennung || x.id === kennung).map(x => `kanal=${x.id} · „${kurz(x.name, 60)}“ · ${kurz(x.art ?? 'faceless', 10)} · ${(Array.isArray(x.plattformen) ? x.plattformen : []).map(p => kurz(p, 12)).join('/') || 'ohne Plattform'} · Stufe ${Number(lp(x).autonomie) || 0}${lp(x).postenAus === true ? ' · NOT-AUS Veröffentlichen' : ''}${lp(x).antwortenAus === true ? ' · NOT-AUS Antworten' : ''}${x.archiviertAm ? ' · archiviert' : ''}`);
    const fz = zeilenAus(g.json, 'datei.formate').filter(x => !kennung || x.kanalId === kennung).map(x => `format=${x.id} · kanal=${kurz(x.kanalId, 67)} · „${kurz(x.name, 60)}“ · ${kurz(x.art ?? 'video', 10)} · ${x.freigegebenAm ? 'freigegeben' : 'nicht freigegeben'}`);
    const lage = (feld(g.json, 'folgen') ?? {}) as Record<string, { befunde?: { stufe?: unknown }[] } | undefined>;
    const pruefung = (id: unknown) => {
      const b = lage[String(id)]?.befunde ?? [];
      const n = (s: string) => b.filter(x => x.stufe === s).length;
      return b.length ? `Prüfung: ${n('stopp')} Stopp · ${n('mensch')} braucht einen Menschen · ${n('hinweis')} Hinweise` : 'Prüfung: ohne Befund';
    };
    // Ohne Kanal nur, was noch Arbeit braucht (Idee, Entwurf, freigegeben, geplant) — mit Kanal alle Folgen dieses Kanals.
    const folgen = zeilenAus(g.json, 'datei.folgen').filter(x => (kennung ? x.kanalId === kennung : x.status !== 'veroeffentlicht' && x.status !== 'verworfen'));
    const fo = folgen.map(x => `folge=${x.id} · kanal=${kurz(x.kanalId, 67)} · „${kurz(x.titel, 60)}“ · ${kurz(x.status, 16)}${x.geplantAm ? ` · ${kurz(x.geplantAm, 10)}${x.geplantUm ? ` ${kurz(x.geplantUm, 5)}` : ''}` : ''}${x.freigegebenAm ? ' · freigegeben' : ''} · ${pruefung(x.id)}`);
    return [`SOCIAL${kennung ? ` kanal=${kennung}` : ''}. ${KOPF} Veröffentlicht wird nur über die Automatik des Kanals (Leitplanken, Verbindung) — nie von hier.`,
      block('Kanäle', deckel(kz), 'keine — social_kanal_anlegen'), block('Formate', deckel(fz), 'keine — social_format_anlegen'), block(kennung ? 'Folgen' : 'Folgen in Arbeit', deckel(fo), 'keine — social_folge_anlegen'),
      'Aktionen: social_kanal_anlegen, social_kanal_aendern, social_kanal_archiv, social_notaus, social_kontostand, social_format_anlegen, social_folge_anlegen, social_folge_aendern, social_veroeffentlicht (Vermerk). Nur per Klick der Person: social_format_freigeben, social_folge_freigeben, social_folge_umplanen, social_notaus_loesen. Mit kennung=<Kanal> kommen alle Folgen dieses Kanals.'].join('\n\n');
  }
  if (nur === 'brevo') {
    const [v, u] = await Promise.all([lesen('/api/brevo/vorlagen'), lesen('/api/brevo/unzugeordnet')]);
    if (v.fehler !== undefined && u.fehler !== undefined) return v.fehler;
    const vorlagen = v.json ? zeilenAus(v.json, 'vorlagen').map(x => `vorlage=${x.id} · „${kurz(x.name, 80)}“${x.kuerzel ? ` · ${kurz(x.kuerzel, 20)}` : ''} · ${x.aktiv === false ? 'inaktiv' : 'aktiv'} · Platzhalter: ${(Array.isArray(x.platzhalter) ? x.platzhalter : []).filter(p => typeof p === 'string' && p.startsWith('params.')).map(p => kurz(String(p).slice(7), 40)).join(', ') || 'keine eigenen'}`) : [];
    // Die Adresse einer Rückmeldung (auch maskiert) geht nicht an das Modell — nur der Eintrag, Arten und Tage.
    const rm = u.json ? zeilenAus(u.json, 'zeilen').map(x => `eintrag h=${kurz(x.h, 32)} · ${Object.entries((x.arten ?? {}) as Record<string, unknown>).map(([a, n]) => `${kurz(a, 20)} ${Number(n) || 0}×`).join(', ') || 'ohne Art'} · ${kurz(x.erstes, 10)} bis ${kurz(x.letztes, 10)}${x.mehrdeutig === true ? ' · mehrdeutig' : ''}`) : [];
    const senden = v.json ? `Brevo eingerichtet: ${v.json.eingerichtet === true ? 'ja' : 'nein'} · Senden an: ${v.json.sendenAn === true ? 'ja' : 'nein'}` : 'Vorlagen nicht lesbar (nur volle Mitglieder).';
    return [`BREVO. ${KOPF} Den Text einer Vorlage sieht die Person unter Markttraktion › Mail-Vorlagen.`, senden, block('Mail-Vorlagen', deckel(vorlagen), 'keine — die Person holt sie mit „Aus Brevo holen“'),
      block('Rückmeldungen ohne Kontakt', deckel(rm), u.fehler !== undefined ? 'nicht lesbar' : 'keine'),
      'Einzelmail aus einer Vorlage: kanal_nachricht_vorbereiten mit kanal=brevo, kontakt (Kennung) und vorlage (Nummer) — Karte, gesendet nur per Klick. Rückmeldungen: rueckmeldung_zuordnen, rueckmeldung_anlegen, rueckmeldung_ignorieren.'].join('\n\n');
  }
  // whatsapp
  if (!kennung) return fehlschlag('eingabe', 'Fehlgeschlagen: kennung fehlt (der Kontakt c-… aus crm_suche).');
  if (!istKontaktKennung(kennung)) return fehlschlag('eingabe', KANAL_NUR_KONTAKT);
  const w = await whatsappZiel(person, kennung);
  if (!w.ok) return fehlschlag(w.klasse, w.fehler);
  const { ladeWaZustand } = await import('@/lib/whatsapp/spiegel');
  const vl = ((await ladeWaZustand().catch(() => null))?.vorlagen?.liste ?? []).filter(x => x.status === 'APPROVED')
    .map(x => `vorlage=${kurz(x.name, 80)} · sprache=${kurz(x.sprache, 10)} · ${kurz(x.kategorie, 16)} · ${x.parameter.length} Platzhalter`);
  return [`WHATSAPP kontakt=${kennung}. Nur Zustände — die Nummer und den Verlauf sieht die Person in der Inbox.`,
    `Bestehendes Gespräch: ja · 24-Stunden-Fenster: ${w.z.fensterOffen ? 'offen (freier Text möglich)' : 'zu (nur eine genehmigte Vorlage)'}`,
    block('Genehmigte Vorlagen (zuletzt geladen)', deckel(vl), 'keine geladen — die Person öffnet in der Inbox einmal die Vorlagen'),
    'Senden: kanal_nachricht_vorbereiten mit kanal=whatsapp und kontakt — Karte, gesendet nur per Klick der Person.'].join('\n\n');
}

// ── WhatsApp: Kontakt → das EINE bestehende Gespräch ─────────────────────────────────────────────────────────────────────────────────────

export interface WhatsappZiel { kontakt: string; name: string; gespraech: string; endung: string; fensterOffen: boolean; marketingFrei: boolean }

/**
 * Das bestehende WhatsApp-Gespräch eines Kontakts auf dem FRISCHEN Stand (beim Vorbereiten und noch einmal beim Klick). Die Nummer kommt aus der Akte
 * (Telefon/Mobil → `telefonIndex`), nie vom Modell; mehrdeutig oder kein Gespräch → abgelehnt. Art. 18 und Werbesperre → nie. Fehlersätze ohne Namen/Nummer.
 */
export async function whatsappZiel(person: string, kontaktId: string, jetzt = Date.now()): Promise<{ ok: true; z: WhatsappZiel } | Nein> {
  const [{ whatsappFuer }, { kontakteFuerVerarbeitung }, { ladeWaSpiegel }, { telefonIndex }, { gespraechIdFuer }, { fensterBerechnen }, { kanalStatus }, { anzeigename }] = await Promise.all([
    import('@/lib/whatsapp/server'), import('@/lib/crm/verarbeitung'), import('@/lib/whatsapp/spiegel'), import('@/lib/whatsapp/zuordnung'), import('@/lib/whatsapp/strom'),
    import('@/lib/whatsapp/typen'), import('@/lib/crm/recht'), import('@/lib/make-one/crm'),
  ]);
  const k = await whatsappFuer(person);
  if (!k) return nein('rechte', 403, 'WhatsApp ist für dieses Konto nicht freigeschaltet (Inbox › Postfächer).');
  const kontakte = await kontakteFuerVerarbeitung({ mitEingeschraenkten: true });
  const c = kontakte.find(x => x.id === kontaktId);
  if (!c) return nein('nicht_gefunden', 404, 'Diesen Kontakt gibt es in der Kartei nicht (mehr) — nichts vorbereitet bzw. gesendet.');
  if (c.eingeschraenkt) return nein('sperre', 409, 'Die Verarbeitung dieser Person ist eingeschränkt (Art. 18 DSGVO) — keine WhatsApp aus MAKE OS.');
  if (c.werbesperre) return nein('sperre', 409, `Diese Person hat eine Werbesperre (seit ${c.werbesperre.seit}, Art. 21) — keine Ansprache über Manni. Eine Antwort auf ihre eigene Nachricht schreibt die Person selbst in der Inbox.`);
  const index = telefonIndex(kontakte);
  const s = await ladeWaSpiegel();
  const mitNachricht = new Set(Object.values(s.nachrichten).map(n => n.nummer));
  const nummern = Object.keys(s.kontakte).filter(n => index.get(n)?.id === kontaktId && mitNachricht.has(n));
  if (!nummern.length) return nein('nicht_gefunden', 404, 'Mit diesem Kontakt gibt es kein bestehendes WhatsApp-Gespräch, das über die Telefonnummer der Akte eindeutig zugeordnet ist — WhatsApp geht nur in bestehende Gespräche. Die erste Nachricht bzw. das Zuordnen macht die Person in der Inbox.');
  if (nummern.length > 1) return nein('konflikt', 409, 'Zu diesem Kontakt gibt es mehrere WhatsApp-Gespräche (Telefon und Mobil) — bitte in der Inbox selbst das richtige wählen und dort schreiben.');
  const nummer = nummern[0];
  const st = kanalStatus(c, 'whatsapp');
  return { ok: true, z: { kontakt: c.id, name: kurz(anzeigename(c), 120), gespraech: gespraechIdFuer(k.postfachId, nummer), endung: nummer.slice(-3), fensterOffen: fensterBerechnen(s.kontakte[nummer]?.zuletztEingehend, jetzt).offen, marketingFrei: st.farbe === 'gruen' } };
}

interface WaInhalt { art: 'frei' | 'vorlage'; text?: string; vorlage?: { name: string; sprache: string; parameter: string[] } }

/** Inhalt einer WhatsApp prüfen (frisch, ohne Netz: Vorlagen nur aus dem zuletzt geladenen Stand — beim Senden lädt die Route selbst nach). */
async function whatsappInhalt(z: WhatsappZiel, roh: { text?: unknown; vorlage?: unknown; sprache?: unknown; parameter?: unknown }): Promise<{ ok: true; i: WaInhalt; zeige: string } | Nein> {
  const { WA_GRENZEN, vorlageFuellen } = await import('@/lib/whatsapp/typen');
  if (typeof roh.vorlage === 'string' && roh.vorlage.trim()) {
    if (roh.text !== undefined) return nein('eingabe', 400, 'Entweder text (freie Nachricht) oder vorlage — nicht beides.');
    const name = roh.vorlage.trim();
    const sprache = typeof roh.sprache === 'string' ? roh.sprache.trim() : '';
    if (!/^[a-z0-9_]{1,512}$/.test(name) || !/^[a-z]{2,3}(_[A-Za-z]{2,4})?$/.test(sprache)) return nein('eingabe', 400, 'vorlage und sprache: Name und Sprache einer genehmigten Vorlage (kanaele_stand mit nur=whatsapp).');
    const p = Array.isArray(roh.parameter) ? roh.parameter : [];
    if (p.some(x => typeof x !== 'string' || !x.trim())) return nein('eingabe', 400, 'parameter: je Platzhalter ein Text, keiner leer.');
    const parameter = (p as string[]).map(x => x.replace(/[\r\n\t]+/g, ' ').trim());
    if (parameter.length > WA_GRENZEN.parameter) return nein('grenze', 413, `Höchstens ${WA_GRENZEN.parameter} Platzhalter.`);
    if (parameter.some(x => x.length > WA_GRENZEN.parameterLaenge)) return nein('grenze', 413, `Ein Platzhalter ist zu lang (höchstens ${WA_GRENZEN.parameterLaenge} Zeichen).`);
    const [{ ladeWaZustand }, { sendbareVorlage }] = await Promise.all([import('@/lib/whatsapp/spiegel'), import('@/lib/whatsapp/vorlagen')]);
    const v = sendbareVorlage((await ladeWaZustand()).vorlagen?.liste ?? [], name, sprache);
    if (!v) return nein('nicht_gefunden', 404, 'Diese Vorlage ist (in dieser Sprache) nicht unter den zuletzt geladenen genehmigten Vorlagen — die Person öffnet in der Inbox einmal die Vorlagen bzw. prüft sie im WhatsApp Manager.');
    if (parameter.length !== v.parameter.length) return nein('eingabe', 400, `Die Vorlage braucht ${v.parameter.length} Platzhalter — ${parameter.length} genannt.`);
    if (v.kategorie === 'MARKETING' && !z.marketingFrei) return nein('sperre', 409, 'Werbe-Vorlage (Kategorie MARKETING) nur mit nachgewiesener Einwilligung „WhatsApp“ am Kontakt — nichts vorbereitet bzw. gesendet.');
    return { ok: true, i: { art: 'vorlage', vorlage: { name, sprache, parameter } }, zeige: `Vorlage „${name}“ (${sprache}): ${vorlageFuellen(v.text, parameter) || 'ohne Text'}` };
  }
  if (typeof roh.text !== 'string' || !roh.text.trim()) return nein('eingabe', 400, 'text fehlt — die Nachricht, so wie sie hinausgehen soll (oder vorlage + sprache).');
  const text = roh.text.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim();
  if (text.length > WA_GRENZEN.text) return nein('grenze', 413, `Der Text ist zu lang (höchstens ${WA_GRENZEN.text} Zeichen).`);
  if (!z.fensterOffen) return nein('konflikt', 409, 'Das 24-Stunden-Fenster dieses Gesprächs ist zu — ein freier Text geht nicht mehr, nur eine genehmigte Vorlage (kanaele_stand mit nur=whatsapp).');
  return { ok: true, i: { art: 'frei', text }, zeige: `Text: ${text}` };
}

// ── Brevo: EINE Mail aus einer Vorlage ───────────────────────────────────────────────────────────────────────────────────────────────────

interface BrevoZiel { kontakt: string; name: string; adresse: string; vorlage: number; vorlageName: string; betreff: string; params: Record<string, string> }

/** Die Prüfung der Oberfläche vor dem Senden (`sendenPruefen`: Art. 18, Werbesperre, Ampel, Sperrliste, Vorlage aktiv, Platzhalter) — ohne „Anwalt“-Bestätigung. */
async function brevoZiel(person: string, kontaktId: string, vorlage: unknown, params: unknown): Promise<{ ok: true; z: BrevoZiel } | Nein> {
  const { kontoSichtLaden } = await import('@/lib/zugang/konto-sicht-server');
  if (!(await kontoSichtLaden(person).then(k => k.vollesMitglied, () => false))) return nein('rechte', 403, 'Mails aus Brevo-Vorlagen bereitet Manni nur für volle Mitglieder des Haushalts vor.');
  const id = Number(vorlage);
  if (!Number.isInteger(id) || id <= 0) return nein('eingabe', 400, 'vorlage: die Nummer einer Mail-Vorlage (kanaele_stand mit nur=brevo).');
  if (params !== undefined && (!params || typeof params !== 'object' || Array.isArray(params) || Object.values(params).some(v => typeof v !== 'string'))) return nein('eingabe', 400, 'werte: Platzhalter als Name → Text.');
  const { sendenPruefen } = await import('@/lib/brevo/senden-server');
  const g = await sendenPruefen({ kontaktId, vorlageId: id, params });
  if (!g.ok) return nein(klasseAus(g.status), statusAus(g.status), `${kurz(g.fehler, 300)}${(g as { anwalt?: unknown }).anwalt ? ' Solche Vorlagen sendet die Person selbst in der Oberfläche.' : ''}`);
  const { anzeigename } = await import('@/lib/make-one/crm');
  return { ok: true, z: { kontakt: g.kontakt.id, name: kurz(anzeigename(g.kontakt), 120), adresse: String(g.kontakt.email ?? '').trim().toLowerCase(), vorlage: g.vorlage.id, vorlageName: kurz(g.vorlage.name, 120), betreff: kurz(g.vorlage.betreff, 200), params: g.params } };
}

// ── Das Werkzeug ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const WIE = 'gesendet wird NUR auf den Klick der Person an der Karte (nicht per Wort, nicht über Telegram/WhatsApp). Sag knapp, was du vorbereitet hast — behaupte NICHT, es sei gesendet.';
const FREMDE_FELDER = ['an', 'cc', 'bcc', 'email', 'adresse', 'empfaenger', 'nummer', 'telefon', 'mobil', 'gespraech', 'trotzdem', 'anwaltBestaetigt'];

async function vorbereiten(input: Record<string, unknown>, _origin: string, p?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const z = await zugang(p, kontext);
  if ('fehler' in z) return z.fehler;
  const person = z.person;
  for (const f of FREMDE_FELDER) if (input[f] !== undefined) return fehlschlag('eingabe', KANAL_NUR_KONTAKT);
  const kanal = input.kanal === 'brevo' || input.kanal === 'whatsapp' ? input.kanal : null;
  if (!kanal) return fehlschlag('eingabe', 'kanal fehlt: brevo (Mail aus einer Vorlage) oder whatsapp.');
  const kontakt = typeof input.kontakt === 'string' ? input.kontakt.trim() : '';
  if (!kontakt || !istKontaktKennung(kontakt)) return fehlschlag('eingabe', KANAL_NUR_KONTAKT);
  const fremd = kontext?.zoe?.fremdGelesen === true;
  const { lege } = await import('@/lib/manni/stapel');
  const karte = (titel: string, nachher: string, eingabe: Record<string, unknown>) => lege({
    werkzeug: KANAL_NACHRICHT, gruppe: KANAL_GRUPPE, titel: fremd ? `Prüfen · ${titel}` : titel, nachher, eingabe,
    person, quelle: 'gespraech', bezug: { art: 'mail', id: `${BEZUG}${kontakt}` },
    // Außenwirkung: nur der Klick aus der eigenen Sitzung gibt frei (lib/manni/freigabe-schutz.ts) — nach fremdem Text sagt es auch die Karte.
    rechte: 'aussen', ...(fremd ? { fremdGelesen: true as const } : {}),
  }, { gespraech: 'business' });

  if (kanal === 'brevo') {
    if (input.text !== undefined) return fehlschlag('eingabe', 'Über Brevo geht nur der Text der Vorlage hinaus — kein eigener text. Eine frei geschriebene Mail bereitet mail_neu_vorbereiten vor.');
    const b = await brevoZiel(person, kontakt, input.vorlage, input.werte);
    if (!b.ok) return fehlschlag(b.klasse, b.fehler);
    const werte = Object.entries(b.z.params).map(([k, v]) => `${kurz(k, 40)} = ${kurz(v, 120)}`).join(' · ');
    const v = await karte('Mail aus Brevo-Vorlage senden', `An: ${b.z.name} <${b.z.adresse}> · Vorlage „${b.z.vorlageName}“ · Betreff: ${b.z.betreff}${werte ? ` · Platzhalter: ${werte}` : ''} · Text = der Text der Vorlage in Brevo`,
      { _kanal: 'brevo', _kontakt: b.z.kontakt, _adresse: b.z.adresse, _vorlage: b.z.vorlage, _params: b.z.params });
    return brauchtFreigabe(`VORBEREITET, NICHT GESENDET — Mail aus Brevo-Vorlage ${b.z.vorlage} an Kontakt ${b.z.kontakt}. Karte ${v.id} wartet im Freigabe-Stapel; ${WIE}`, v.id);
  }
  const w = await whatsappZiel(person, kontakt);
  if (!w.ok) return fehlschlag(w.klasse, w.fehler);
  const i = await whatsappInhalt(w.z, { text: input.text, vorlage: input.vorlage, sprache: input.sprache, parameter: input.parameter });
  if (!i.ok) return fehlschlag(i.klasse, i.fehler);
  const v = await karte('WhatsApp senden', `WhatsApp an: ${w.z.name} (Nummer endet auf ${w.z.endung}) · ${i.zeige}`, {
    // `nachricht` ist das änderbare Feld einer freien Nachricht („Ändern & freigeben“); alles mit „_“ bleibt, wie vorbereitet.
    ...(i.i.art === 'frei' ? { nachricht: i.i.text } : {}), _kanal: 'whatsapp', _kontakt: w.z.kontakt, _gespraech: w.z.gespraech, _art: i.i.art,
    ...(i.i.vorlage ? { _vorlage: i.i.vorlage.name, _sprache: i.i.vorlage.sprache, _parameter: i.i.vorlage.parameter } : {}),
  });
  return brauchtFreigabe(`VORBEREITET, NICHT GESENDET — WhatsApp (${i.i.art === 'frei' ? 'freier Text' : 'Vorlage'}) an Kontakt ${w.z.kontakt}, ins bestehende Gespräch. Karte ${v.id} wartet im Freigabe-Stapel; ${WIE}`, v.id);
}

// ── Die Freigabe: nur der Klick aus der eigenen Sitzung sendet ───────────────────────────────────────────────────────────────────────────

type ArtNein = { ok: false; status: Status; fehler: string };
const artNein = (status: Status, fehler: string): ArtNein => ({ ok: false, status, fehler });
const NEU = ' Nichts gesendet — bitte ablehnen und neu vorbereiten.';

export const KANAL_NACHRICHT_STAPEL_ART: StapelArtFreigabe = {
  freigeben: async (vIn, person, opt) => {
    const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
    if (!person || !(await personImHaushaltDesInhabers(person))) return artNein(403, 'Nur im Haushalt des Inhabers.');
    // Nie über den Dienstweg oder einen Kanal — auch wenn ein Aufrufer die Prüfung der Route ausließe.
    if (opt?.sitzung !== true) return artNein(403, NUR_SITZUNG);
    const { beanspruche, entscheide, loslassen } = await import('@/lib/manni/stapel');
    const anspruch = await beanspruche(vIn.id, person, v => {
      if (v.bezug?.art !== 'mail' || v.werkzeug !== KANAL_NACHRICHT) return { status: 404, fehler: 'Karte nicht gefunden.' };
      // Die Post einer Person: nur sie selbst — nie eine andere Person des Haushalts, nie ein personloser Vorschlag.
      if (v.person !== person) return { status: 403, fehler: 'Nur die Person, für die Manni die Nachricht vorbereitet hat, sendet sie.' };
      return null;
    });
    if (!anspruch.ok) return artNein(anspruch.status, anspruch.fehler);
    const v = anspruch.v;
    const los = async (r: ArtNein): Promise<ArtNein> => { await loslassen(v.id); return r; };
    const e = v.eingabe ?? {};
    const kontakt = typeof e._kontakt === 'string' && istKontaktKennung(e._kontakt) ? e._kontakt : '';
    if (!kontakt || (e._kanal !== 'brevo' && e._kanal !== 'whatsapp')) return los(artNein(400, `Die Karte ist unvollständig.${NEU}`));
    let a: Antwort;
    let geaendert = false;
    let nachricht: string | undefined;
    try {
      if (e._kanal === 'brevo') {
        // Der Stand JETZT gegen den der Karte: Kontakt, Sperren, Ampel, Vorlage — und die Adresse, die die Karte zeigt.
        const b = await brevoZiel(person, kontakt, e._vorlage, e._params);
        if (!b.ok) return await los(artNein(b.status, `${b.fehler} Nichts gesendet.`));
        if (b.z.adresse !== e._adresse) return await los(artNein(409, `Die Mail-Adresse dieses Kontakts hat sich seit dem Vorbereiten geändert.${NEU}`));
        a = await wieKlick('/api/brevo/senden', person, '', { kontaktId: kontakt, vorlageId: b.z.vorlage, params: b.z.params, anfrageId: v.id });
      } else {
        const w = await whatsappZiel(person, kontakt);
        if (!w.ok) return await los(artNein(w.status, `${w.fehler} Nichts gesendet.`));
        if (w.z.gespraech !== e._gespraech) return await los(artNein(409, `Das WhatsApp-Gespräch dieses Kontakts hat sich seit dem Vorbereiten geändert.${NEU}`));
        // „Ändern & freigeben“: nur der Text einer freien Nachricht — Empfänger, Gespräch und Vorlage bleiben, wie die Karte sie zeigt.
        const neu = e._art === 'frei' && opt.eingabe && typeof opt.eingabe.nachricht === 'string' ? opt.eingabe.nachricht : undefined;
        const i = await whatsappInhalt(w.z, e._art === 'vorlage' ? { vorlage: e._vorlage, sprache: e._sprache, parameter: e._parameter } : { text: neu ?? e.nachricht });
        if (!i.ok) return await los(artNein(i.status, `${i.fehler} Nichts gesendet.`));
        geaendert = neu !== undefined && i.i.text !== e.nachricht;
        nachricht = i.i.text;
        a = await wieKlick('/api/whatsapp/senden', person, '', { gespraech: w.z.gespraech, art: i.i.art, ...(i.i.art === 'frei' ? { text: i.i.text } : { vorlage: i.i.vorlage }), anfrageId: v.id });
      }
    } catch (err) {
      await loslassen(v.id);
      // Fehler der Leitung (Brevo, Meta) → ein Satz, die Karte bleibt offen; nie der Text der Nachricht im Fehler.
      return artNein(409, `Nicht gesendet (${err instanceof Error ? err.name : 'Fehler'}). Die Karte bleibt offen.`);
    }
    if (abgelehnt(a)) return los(artNein(statusAus(a.status >= 400 ? a.status : 409), `${grundVon(a)} Die Karte bleibt offen.`));
    const ergebnis = e._kanal === 'brevo' ? 'Mail aus der Brevo-Vorlage gesendet — die Aktivität steht am Kontakt.' : 'WhatsApp gesendet — sie steht im Verlauf des Gesprächs.';
    await entscheide(v.id, 'freigegeben', { ergebnis, von: person, ausArbeit: true, ...(geaendert ? { eingabe: { ...e, nachricht } } : {}) });
    // Protokoll: nur Kennung der Karte und Feldnamen — nie Adresse, Nummer oder Text.
    const { notiere } = await import('@/lib/manni/protokoll');
    await notiere({ werkzeug: KANAL_NACHRICHT, gruppe: KANAL_GRUPPE, risiko: 'freigabe', eingabe: { vorschlagId: v.id }, felder: [String(e._kanal), ...(geaendert ? ['geaendert'] : [])], ergebnis, ok: true, quelle: 'stapel', person, ruecknahme: null });
    return { ok: true, text: ergebnis };
  },
};

export const KANAELE_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof vorbereiten }> = {
  [KANAELE_STAND]: { gruppe: 'markttraktion', lauf: stand },
  [KANAL_NACHRICHT]: { gruppe: KANAL_GRUPPE, lauf: vorbereiten },
};

export const KANAELE_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  [KANAELE_STAND]: { gruppe: 'markttraktion', risiko: 'frei', vorschau: async i => ({ titel: 'Kennungen für Website, Social, Brevo, WhatsApp lesen', nachher: kurz(i.nur, 20) }) },
  // Frei, weil es NUR eine Karte in den Stapel legt (wie mail_neu_vorbereiten) — gesendet wird erst auf den Klick an der Karte.
  [KANAL_NACHRICHT]: { gruppe: KANAL_GRUPPE, risiko: 'frei', vorschau: async i => ({ titel: 'Nachricht vorbereiten', nachher: `${kurz(i.kanal, 10)} als Karte zum Freigeben — gesendet wird erst per Klick` }) },
};

export const KANAELE_WERKZEUG_DEFS = [
  {
    name: KANAELE_STAND,
    description: 'Liest die KENNUNGEN, die du für Aktionen an Website, Social, Brevo und WhatsApp brauchst (nur lesen, nur Business) — je Aufruf EIN Teil: website (FAQ wq-…, Fakten wf-…, Text-Bausteine mit sichtbar/rang), eingaenge (Website-Eingänge we-…, die nicht ankamen), social (Kanäle sk-…, Formate sf-…, Folgen sv-… mit Zustand, Freigabe und dem Ergebnis der Prüfung; mit kennung=<Kanal> alle Folgen dieses Kanals), brevo (Mail-Vorlagen mit Nummer und Platzhaltern, Rückmeldungen ohne Kontakt), whatsapp (kennung=<Kontakt c-…>: gibt es ein bestehendes Gespräch, ist das 24-Stunden-Fenster offen, welche Vorlagen sind genehmigt). Liefert nur Kennungen, Zahlen, Zustände und eigene Titel — nie Adressen, Nummern oder Texte Dritter. Geändert wird danach über aktion_vorbereiten, gesendet über kanal_nachricht_vorbereiten (beides Karte zum Ja).',
    input_schema: {
      type: 'object',
      properties: {
        nur: { type: 'string', enum: [...KANAL_TEILE], description: 'Welcher Teil' },
        kennung: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9:_.-]{0,79}$', description: 'Bei whatsapp: der Kontakt (c-…) · bei social (optional): der Kanal (sk-…)' },
      },
      required: ['nur'],
      additionalProperties: false,
    },
  },
  {
    name: KANAL_NACHRICHT,
    description: 'Bereitet EINE Nachricht an EINEN Kontakt der Kartei über einen Kanal vor und legt sie als Karte in den Freigabe-Stapel — es sendet NICHTS; gesendet wird erst, wenn die Person die Karte selbst anklickt. kanal=brevo: eine Mail aus einer Brevo-Vorlage (vorlage = Nummer aus kanaele_stand mit nur=brevo; werte = eigene Platzhalter als Name → Text; der Text ist der der Vorlage). kanal=whatsapp: eine Nachricht ins BESTEHENDE WhatsApp-Gespräch des Kontakts — text (nur bei offenem 24-Stunden-Fenster) oder vorlage + sprache + parameter (genehmigte Vorlage; erst kanaele_stand mit nur=whatsapp). Empfänger ist immer die Kennung eines Kontakts (aus crm_suche bzw. kontakt_akte) — nie eine Mail-Adresse oder Telefonnummer; Adresse und Nummer liest das System aus der Akte. Personen mit Werbesperre, eingeschränkter Verarbeitung oder roter Mail-Ampel werden abgelehnt. Schreib einen WhatsApp-Text fertig in den Worten der Person, ohne Platzhalter. Eine frei geschriebene Mail bereitet mail_neu_vorbereiten vor. Nur Business.',
    input_schema: {
      type: 'object',
      properties: {
        kanal: { type: 'string', enum: ['brevo', 'whatsapp'], description: 'Über welchen Kanal' },
        kontakt: { type: 'string', maxLength: 80, description: 'Kennung des Kontakts aus der Kartei (c-…) — nie eine Adresse, Nummer oder ein Name' },
        text: { type: 'string', maxLength: 4096, description: 'Nur whatsapp, freie Nachricht: der ganze Text, so wie er hinausgehen soll' },
        vorlage: { type: 'string', maxLength: 512, description: 'brevo: Nummer der Mail-Vorlage · whatsapp: Name der genehmigten Vorlage' },
        sprache: { type: 'string', maxLength: 10, description: 'Nur whatsapp mit vorlage: Sprache der Vorlage (z. B. de)' },
        parameter: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 1024 }, description: 'Nur whatsapp mit vorlage: die Platzhalter in Reihenfolge' },
        werte: { type: 'object', additionalProperties: { type: 'string', maxLength: 500 }, description: 'Nur brevo: eigene Platzhalter der Vorlage als Name → Text (fehlende belegt das System aus der Akte vor)' },
      },
      required: ['kanal', 'kontakt'],
    },
  },
];
