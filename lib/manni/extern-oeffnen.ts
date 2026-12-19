// ─── Manni: LinkedIn, WhatsApp, Anruf, Mail eines Kontakts öffnen (19.12.; Wächter `tests/manni-extern-oeffnen.test.ts`) ────────────────────
// Wunsch des Inhabers: „öffne WhatsApp von …“, „öffne das LinkedIn“ — damit die Strategie in MAKE OS läuft und die Person mit einem Klick dort ist.
//
//   extern_oeffnen  Vertrag `lesen` (Gruppe markttraktion → nur Business): liest EINEN Kontakt der Kartei über die EINE Sicht (`crmSicht`: Haushalt des
//                   Inhabers, Art. 18 ausgeblendet) und baut daraus EINEN Knopf — LinkedIn-Profil (gespeichert, sonst Personensuche mit Name + Firma),
//                   LinkedIn-Personensuche, WhatsApp (wa.me mit der Mobilnummer der Akte, optional vorausgefüllter Text), Anruf (tel:), Mail (mailto: mit
//                   Adresse der Akte, optional Betreff/Text). Es wird NICHTS gesendet und nichts gespeichert — die Person öffnet selbst per Klick.
// Regeln:
//   · Die Adresse kommt NUR aus der Kartei (gespeichertes Profil, Nummer, Adresse) und geht durch die Allowlist (lib/manni/extern-adresse.ts). Der Kontakt ist
//     eine Kennung oder ein eindeutiger Name — eine Nummer, URL oder Adresse in der Eingabe wird nie zum Ziel. Text Dritter bestimmt nie eine Adresse.
//   · Art. 18 → nichts. Werbesperre → Hinweis im Satz und am Knopf; öffnen bleibt erlaubt (die Person handelt selbst).
//   · Ohne `kontakt`: der Kontakt des aktuellen Schritts im laufenden Ablauf (Power Hour …) — nur gelesen über `ablaufBezugFuer` (lib/manni/ablauf-bezug.ts).
//   · Ans Modell geht nur die Kennung und der Kanal (kein Name, keine Nummer) — das Gespräch wird davon nicht „fremd gelesen“. Der Knopf (mit Name) geht
//     als `daten.extern` an /api/kimmi und von dort als `extern` an die Oberfläche (Dock).
//   · Privat: das private Kontaktbuch (/os/menschen) trägt keine Nummern — deshalb nur Business.
//   · Instagram (19.12. spät, Mehrkanal): `instagram` = Profil des Kontakts (Feld `instagram` an der Akte, sonst das Instagram-Profil seiner Firma —
//     `Firma.instagram`), `instagram-eigen` = das EIGENE Profil der Personenmarke: Handle aus dem Social-Kanal der Instanz (Art „person“, Person = die
//     fragende Person, Plattform Instagram, nicht archiviert — lib/social), nie aus dem Code. Instagram wird NIE automatisch bedient: Manni öffnet, die
//     Person klickt dort selbst und hakt danach ab.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import type { WerkzeugRueckgabe, Fehlerklasse } from '@/lib/werkzeuge/vertrag';
import { erfolg, fehlschlag } from '@/lib/werkzeuge/vertrag';
import { EXTERN_KANAELE, EXTERN_TEXT_MAX, externArt, instagramHandle, instagramProfil, istExternKanal, mailAdresseLinkfaehig, type ExternKanal, type ExternKnopf } from './extern-adresse';

export const EXTERN_OEFFNEN = 'extern_oeffnen';
export const EXTERN_GRUPPE = 'markttraktion';
export const EXTERN_NUR_BUSINESS = 'LinkedIn, Instagram, WhatsApp, Anruf und Mail öffne ich für Kontakte der Markttraktion — das ist Business. Im Modus Privat nicht verfügbar (das private Kontaktbuch trägt keine Nummern).';

/** Was das Werkzeug aus der Akte braucht — nur diese Felder. */
export interface ExternKontakt {
  id: string;
  vorname?: string;
  nachname?: string;
  firma?: string;
  linkedin?: string;
  /** Instagram-Profil (URL, @handle oder Handle) — aus der Akte, sonst von der Firma des Kontakts. */
  instagram?: string;
  telefon?: string;
  sms?: string;
  /** Haupt-Mail-Adresse der Akte (schon ausgewählt). */
  mail?: string;
  werbesperre?: { seit: string };
}

export type ExternZiel =
  | { ok: true; knopf: ExternKnopf; satz: string }
  | { ok: false; klasse: Fehlerklasse; satz: string };

const zeile = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
/** Vorausgefüllter Text: Steuerzeichen raus, Zeilenumbrüche bleiben. */
const textSauber = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').trim();

/** Telefonnummer → `+<Ziffern>` (deutsch: 0… → +49…, 00… → +…) — oder ''. Dieselbe Regel wie die Kartei (`normTelefon`), hier ohne Import (rein). */
export function nummerIntl(t?: string | null): string {
  const roh = String(t ?? '').normalize('NFC').replace(/\(0\)/g, '').trim();
  const plus = roh.startsWith('+');
  let z = roh.replace(/[^0-9]/g, '');
  if (z.length < 6) return '';
  if (plus) z = z.startsWith('490') ? `+49${z.slice(3)}` : `+${z}`;
  else if (z.startsWith('00')) z = `+${z.slice(2)}`;
  else if (z.startsWith('0')) z = `+49${z.slice(1)}`;
  else if (z.startsWith('49') && z.length >= 11) z = `+${z}`;
  else z = `+49${z}`;
  return /^\+[1-9]\d{5,14}$/.test(z) ? z : '';
}

/** Eine deutsche Nummer ist nur mit 015x/016x/017x ein Handy; eine ausländische kann es sein (nicht erkennbar) — gilt als möglich. */
export const istMobil = (intl: string): boolean => !!intl && (intl.startsWith('+49') ? /^\+491[5-7]\d{7,10}$/.test(intl) : true);

/** Die Mobilnummer der Akte (erst `sms` = Handy, dann `telefon`, wenn es ein Handy ist) — oder ''. */
export function mobilnummer(k: Pick<ExternKontakt, 'sms' | 'telefon'>): string {
  for (const t of [k.sms, k.telefon]) { const n = nummerIntl(t); if (istMobil(n)) return n; }
  return '';
}

/** Gespeichertes LinkedIn-PERSONENprofil → saubere Adresse (Profilname kodiert) — oder ''. Firmenseiten zählen nicht. */
export function linkedinProfil(url?: string | null): string {
  const roh = String(url ?? '').trim();
  if (!roh || /\s/.test(roh)) return '';
  let u: URL;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(roh) ? roh : `https://${roh}`); } catch { return ''; }
  // Nur der Rechner linkedin.com selbst — „linkedin.com/in/…“ in der Abfrage einer fremden Adresse zählt nicht.
  const host = u.hostname.toLowerCase();
  if (!/^https?:$/.test(u.protocol) || (host !== 'linkedin.com' && !host.endsWith('.linkedin.com'))) return '';
  const m = u.pathname.match(/^\/(in|pub)\/([^/]+)\/?/i);
  if (!m) return '';
  let slug = m[2];
  try { slug = decodeURIComponent(slug); } catch { /* bleibt roh */ }
  if (!slug || slug === '.' || slug === '..' || slug.length > 120) return '';
  return `https://www.linkedin.com/${m[1].toLowerCase()}/${encodeURIComponent(slug.toLowerCase())}`;
}

const RECHTSFORM = /\b(gmbh|mbh|ag|ug|kg|ohg|gbr|se|ltd|inc|llc|co\.?|haftungsbeschränkt|&)\b/gi;
/** LinkedIn-Personensuche mit Vor-/Nachname und Firma ohne Rechtsform (wie `suchLink` der Netzwerk-Liste). '' ohne Namen. */
export function linkedinSuche(k: Pick<ExternKontakt, 'vorname' | 'nachname' | 'firma'>): string {
  const firma = zeile(k.firma, 160).replace(/\(.*?\)/g, ' ').replace(RECHTSFORM, ' ').replace(/\s+/g, ' ').trim();
  const name = [k.vorname, k.nachname].map(x => zeile(x, 80)).filter(Boolean).join(' ');
  if (!name) return '';
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent([name, firma].filter(Boolean).join(' '))}`;
}

const NAME = (k: ExternKontakt) => zeile([k.vorname, k.nachname].filter(Boolean).join(' ') || k.firma || k.id, 80);

/**
 * Rein: Kontakt + Kanal → EIN geprüfter Knopf (oder ein Satz, warum nicht). `text` nur bei whatsapp/mail, `betreff` nur bei mail.
 * Eingaben über der Grenze werden abgelehnt, nie gekürzt.
 */
export function externZiel(k: ExternKontakt, kanal: ExternKanal, opt: { text?: string; betreff?: string } = {}): ExternZiel {
  const name = NAME(k);
  const text = opt.text !== undefined ? textSauber(String(opt.text)) : '';
  const betreff = opt.betreff !== undefined ? zeile(opt.betreff, 400) : '';
  if (kanal === 'instagram-eigen') return { ok: false, klasse: 'eingabe', satz: 'instagram-eigen öffnet das eigene Profil — ohne kontakt.' };
  if (text && kanal !== 'whatsapp' && kanal !== 'mail') return { ok: false, klasse: 'eingabe', satz: 'text gibt es nur bei whatsapp und mail (vorausgefüllt) — für LinkedIn, Instagram und Anruf ohne text.' };
  if (betreff && kanal !== 'mail') return { ok: false, klasse: 'eingabe', satz: 'betreff gibt es nur bei mail.' };
  if (text.length > EXTERN_TEXT_MAX) return { ok: false, klasse: 'grenze', satz: `Der vorausgefüllte Text ist zu lang (höchstens ${EXTERN_TEXT_MAX} Zeichen) — bitte kürzer fassen.` };
  if (betreff.length > 200) return { ok: false, klasse: 'grenze', satz: 'Der Betreff ist zu lang (höchstens 200 Zeichen).' };
  const sperre = k.werbesperre ? `Werbesperre seit ${zeile(k.werbesperre.seit, 20)} — keine werbliche Ansprache` : '';
  let href = '', titel = '', satz = '';
  if (kanal === 'linkedin') {
    href = linkedinProfil(k.linkedin);
    if (href) { titel = 'LinkedIn öffnen'; satz = 'gespeichertes LinkedIn-Profil'; }
    else {
      href = linkedinSuche(k);
      if (!href) return { ok: false, klasse: 'nicht_gefunden', satz: `Kontakt ${k.id}: kein LinkedIn-Profil gespeichert und kein Name für die Suche.` };
      titel = 'LinkedIn-Suche öffnen'; satz = 'kein Profil gespeichert — LinkedIn-Personensuche mit Name und Firma';
    }
  } else if (kanal === 'linkedin-suche') {
    href = linkedinSuche(k);
    if (!href) return { ok: false, klasse: 'nicht_gefunden', satz: `Kontakt ${k.id}: kein Name für die LinkedIn-Suche.` };
    titel = 'LinkedIn-Suche öffnen'; satz = 'LinkedIn-Personensuche mit Name und Firma';
  } else if (kanal === 'instagram') {
    href = instagramProfil(k.instagram);
    if (!href) return { ok: false, klasse: 'nicht_gefunden', satz: `Kontakt ${k.id}: kein Instagram-Profil in der Akte (auch nicht an der Firma) — erst ergänzen.` };
    titel = 'Instagram öffnen'; satz = 'Instagram-Profil (die Person schreibt bzw. folgt dort selbst — nie automatisch)';
  } else if (kanal === 'whatsapp') {
    const n = mobilnummer(k);
    if (!n) return { ok: false, klasse: 'nicht_gefunden', satz: `Kontakt ${k.id}: keine Mobilnummer in der Akte (nur Festnetz oder keine Nummer) — WhatsApp geht nur an eine Handynummer. Erst in der Akte ergänzen.` };
    href = `https://wa.me/${n.slice(1)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
    titel = 'WhatsApp öffnen'; satz = text ? 'WhatsApp mit vorausgefülltem Text (die Person sendet selbst)' : 'WhatsApp-Chat';
  } else if (kanal === 'telefon') {
    const n = nummerIntl(k.telefon) || nummerIntl(k.sms);
    if (!n) return { ok: false, klasse: 'nicht_gefunden', satz: `Kontakt ${k.id}: keine Telefonnummer in der Akte — erst ergänzen.` };
    href = `tel:${n}`; titel = 'Anrufen'; satz = 'Anruf über das Telefon des Geräts';
  } else {
    const a = String(k.mail ?? '').trim().toLowerCase();
    if (!a) return { ok: false, klasse: 'nicht_gefunden', satz: `Kontakt ${k.id}: keine Mail-Adresse in der Akte — erst ergänzen.` };
    if (!mailAdresseLinkfaehig(a)) return { ok: false, klasse: 'eingabe', satz: `Kontakt ${k.id}: diese Mail-Adresse lässt sich nicht als Link öffnen — nimm mail_neu_vorbereiten (Karte) oder schreib aus der Inbox.` };
    const q = [betreff ? `subject=${encodeURIComponent(betreff)}` : '', text ? `body=${encodeURIComponent(text)}` : ''].filter(Boolean).join('&');
    href = `mailto:${a}${q ? `?${q}` : ''}`;
    titel = 'Mail öffnen'; satz = 'eigenes Mail-Programm mit Adresse aus der Akte (gesendet wird nichts)';
  }
  // Allowlist zum Schluss — was hier nicht durchgeht, wird kein Knopf (nie ein freier Link).
  const art = externArt(href);
  if (!art || art !== (kanal === 'linkedin-suche' ? 'linkedin' : kanal)) return { ok: false, klasse: 'eingabe', satz: `Kontakt ${k.id}: daraus lässt sich keine erlaubte Adresse bauen.` };
  return { ok: true, knopf: { kanal, titel: `${titel} · ${name}`, href, ...(sperre ? { hinweis: sperre } : {}) }, satz: `${satz}${sperre ? ` · Achtung: ${sperre} (Öffnen bleibt erlaubt, die Person entscheidet selbst)` : ''}` };
}

/** Ein Social-Kanal, so weit er für „eigenes Instagram“ zählt (Auszug aus lib/social/typen.ts `SocialKanal`). */
export interface EigenerKanal { id: string; name?: string; art?: string; person?: string; handle?: string; plattformen?: readonly string[]; archiviertAm?: string }

/**
 * Rein: die eigenen Instagram-Profile der Person — Kanäle der Personenmarke (Art „person“) DIESER Person mit Plattform Instagram und gültigem Handle,
 * nicht archiviert. Der Aufrufer filtert vorher mit der Sicht-Regel des Social-Bereichs (`socialFuerPerson`).
 */
export function eigeneInstagramProfile(kanaele: readonly EigenerKanal[], person: string): { id: string; handle: string }[] {
  return kanaele
    .filter(k => k.art === 'person' && k.person === person && !k.archiviertAm && (k.plattformen ?? []).includes('instagram'))
    .map(k => ({ id: k.id, handle: instagramHandle(k.handle) }))
    .filter(k => !!k.handle);
}

/** Rein: Knopf für das eigene Profil (oder Satz, warum nicht). `wahl` = Kennung des Kanals, wenn es mehrere gibt. */
export function eigenesInstagramZiel(profile: readonly { id: string; handle: string }[], wahl?: string): ExternZiel {
  if (!profile.length) return { ok: false, klasse: 'nicht_gefunden', satz: 'Für dich ist kein eigenes Instagram-Profil hinterlegt — lege es in Markttraktion › Social als Kanal deiner Personenmarke an (Art „Person“, Plattform Instagram, Handle).' };
  const p = wahl ? profile.find(x => x.id === wahl) : profile.length === 1 ? profile[0] : undefined;
  if (!p) return { ok: false, klasse: 'eingabe', satz: `Mehrere eigene Instagram-Kanäle (${profile.map(x => x.id).join(', ')}) — bitte mit kontakt = Kennung des Kanals erneut.` };
  const href = `https://www.instagram.com/${p.handle}/`;
  if (externArt(href) !== 'instagram') return { ok: false, klasse: 'eingabe', satz: 'Aus dem hinterlegten Handle lässt sich keine erlaubte Adresse bauen.' };
  return { ok: true, knopf: { kanal: 'instagram-eigen', titel: `Eigenes Instagram öffnen · @${p.handle}`, href }, satz: 'eigenes Instagram-Profil der Personenmarke (posten, antworten, folgen tut die Person dort selbst — nie automatisch)' };
}

// ── Das Werkzeug (Server) ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const KENNUNG = /^[a-z0-9][a-z0-9:_.-]{0,79}$/i;

async function lauf(input: Record<string, unknown>, _origin: string, person?: string, k?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (k?.sicht === 'privat') return fehlschlag('rechte', EXTERN_NUR_BUSINESS);
  if (!person) return fehlschlag('rechte', 'Keine Person — das geht nur für eine angemeldete Person im Haushalt des Inhabers.');
  const kanal = input.kanal;
  if (!istExternKanal(kanal)) return fehlschlag('eingabe', `kanal fehlt: ${EXTERN_KANAELE.join(' · ')}.`);
  const { crmSicht, eindeutig } = await import('./crm-sicht');
  const s = await crmSicht(person);
  if (!s) return fehlschlag('rechte', 'Nur im Haushalt des Inhabers — die Kartei liest Manni nur im Gespräch.');
  if (kanal === 'instagram-eigen') {
    // Eigenes Profil: Handle aus dem Social-Bestand der Instanz, gesehen mit der Sicht-Regel des Social-Bereichs (fremde „nur ich“-Kanäle fehlen).
    const [{ ladeSocial }, { socialFuerPerson }] = await Promise.all([import('@/lib/social/server'), import('@/lib/social/daten')]);
    const d = socialFuerPerson(await ladeSocial(), person);
    const wahl = zeile(input.kontakt, 120);
    const z = eigenesInstagramZiel(eigeneInstagramProfile(d.kanaele, person), wahl || undefined);
    if (!z.ok) return fehlschlag(z.klasse, z.satz);
    return erfolg(`Knopf „Eigenes Instagram öffnen“ liegt unter deiner Antwort bereit — ${z.satz}. Sag das in einem Satz, ohne die Adresse zu nennen.`, { extern: z.knopf });
  }
  let hinweis = zeile(input.kontakt, 120);
  let ausAblauf = false;
  if (!hinweis) {
    // Power Hour & Co.: der Kontakt des AKTUELLEN Schritts (nur gelesen, nur Business, nur sichtbare Kontakte).
    const b = await (await import('./ablauf-bezug')).ablaufBezugFuer(person, 'business').catch(() => null);
    if (b?.bezug.art === 'kontakt' && b.bezug.id) { hinweis = b.bezug.id; ausAblauf = true; }
    else return fehlschlag('eingabe', 'kontakt fehlt: Kennung (c-…) oder Name — oder starte es aus einem Ablauf-Schritt mit Kontakt.');
  }
  if (s.eingeschraenkt.has(hinweis)) return fehlschlag('sperre', `Kontakt ${hinweis}: Verarbeitung eingeschränkt (Art. 18) — nichts geöffnet.`);
  // Nie eine Nummer, URL oder Adresse als Ziel: der Hinweis sucht nur in Name, Firma und Kennung der Kartei.
  const [{ anzeigename }, { suchPasst }, { emailsVon, hauptAdresse }] = await Promise.all([import('@/lib/make-one/crm'), import('@/lib/text/such-norm'), import('@/lib/crm/emails')]);
  const r = KENNUNG.test(hinweis) && s.kontakt(hinweis) ? s.kontakt(hinweis)! : eindeutig(s.kontakte, hinweis, x => [anzeigename(x), x.firma], suchPasst);
  if (!r) return fehlschlag('nicht_gefunden', `Kein Kontakt zu dieser Angabe in der Kartei — nenne Kennung (crm_suche) oder vollen Namen.`);
  if (Array.isArray(r)) return fehlschlag('eingabe', `Nicht eindeutig (${r.length} Kontakte: ${r.map(x => x.id).join(', ')}) — bitte mit Kennung erneut.`);
  const kontakt: ExternKontakt = {
    id: r.id, vorname: r.vorname, nachname: r.nachname, firma: r.firma, linkedin: r.linkedin, telefon: r.telefon, sms: r.sms,
    instagram: instagramHandle((r as { instagram?: unknown }).instagram) || (r.firmaId ? s.crm?.firmen?.find(f => f.id === r.firmaId)?.instagram : undefined) || undefined,
    mail: hauptAdresse(emailsVon(r))?.adresse ?? r.email, ...(r.werbesperre ? { werbesperre: { seit: r.werbesperre.seit } } : {}),
  };
  const z = externZiel(kontakt, kanal, { ...(typeof input.text === 'string' ? { text: input.text } : {}), ...(typeof input.betreff === 'string' ? { betreff: input.betreff } : {}) });
  if (!z.ok) return fehlschlag(z.klasse, z.satz);
  return erfolg(
    `Knopf „${z.knopf.titel.split(' · ')[0]}“ für Kontakt ${r.id}${ausAblauf ? ' (aktueller Ablauf-Schritt)' : ''} liegt unter deiner Antwort bereit — ${z.satz}. Die Person öffnet selbst per Klick; gesendet wird nichts. Sag das in einem Satz, ohne die Adresse zu nennen.`,
    { extern: z.knopf },
  );
}

export const EXTERN_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof lauf }> = {
  [EXTERN_OEFFNEN]: { gruppe: EXTERN_GRUPPE, lauf },
};

export const EXTERN_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  // Frei: es baut nur einen Knopf — öffnen und senden tut die Person selbst.
  [EXTERN_OEFFNEN]: { gruppe: EXTERN_GRUPPE, risiko: 'frei', vorschau: async i => ({ titel: 'Kontakt extern öffnen', nachher: `${zeile(i.kanal, 20)} als Knopf — nichts gesendet` }) },
};

export const EXTERN_WERKZEUG_DEFS = [
  {
    name: EXTERN_OEFFNEN,
    description: 'Legt unter deine Antwort EINEN Knopf, mit dem die Person einen Kontakt der Kartei extern öffnet (nur Business, nur lesen — es wird NICHTS gesendet): kanal=linkedin (gespeichertes Profil, sonst LinkedIn-Personensuche mit Name und Firma), linkedin-suche (immer die Suche), instagram (Profil des Kontakts bzw. seiner Firma), instagram-eigen (das EIGENE Profil der Personenmarke — ohne kontakt), whatsapp (Chat mit der Mobilnummer der Akte; optional text vorausgefüllt), telefon (Anruf), mail (eigenes Mail-Programm mit der Adresse der Akte; optional betreff und text). kontakt = Kennung (c-…) oder eindeutiger Name — ohne kontakt nimmt es den Kontakt des aktuellen Schritts im laufenden Ablauf (Power Hour). Nummer, Profil und Adresse liest das System aus der Akte; nenne sie nie selbst. LinkedIn und Instagram werden nie automatisch bedient — die Person klickt dort selbst. Nutze das bei „öffne LinkedIn von …“, „öffne Instagram von …“, „öffne mein Instagram“, „öffne WhatsApp mit …“, „ruf … an“, „öffne sein Profil“. Eingeschränkte Kontakte (Art. 18) gehen nicht; bei Werbesperre steht ein Hinweis dabei. Eine Nachricht, die das System selbst senden soll, ist kanal_nachricht_vorbereiten bzw. mail_neu_vorbereiten (Karte).',
    input_schema: {
      type: 'object',
      properties: {
        kanal: { type: 'string', enum: [...EXTERN_KANAELE], description: 'Wohin' },
        kontakt: { type: 'string', maxLength: 120, description: 'Kennung (c-…) oder Name des Kontakts — leer = Kontakt des aktuellen Ablauf-Schritts' },
        text: { type: 'string', maxLength: EXTERN_TEXT_MAX, description: 'Nur whatsapp/mail: vorausgefüllter Text, so wie die Person ihn senden würde' },
        betreff: { type: 'string', maxLength: 200, description: 'Nur mail: Betreff' },
      },
      required: ['kanal'],
      additionalProperties: false,
    },
  },
];
