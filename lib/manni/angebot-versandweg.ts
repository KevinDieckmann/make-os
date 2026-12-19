// ─── Manni: der EINE Entscheid über den Versandweg eines gestellten Angebots (19.12., Paket „Versand über das Postfach der Gesellschaft“) ───────────
// Regel des Inhabers: Angebote einer Gesellschaft gehen aus dem Postfach DIESER Gesellschaft. Reihenfolge:
//   1. Postfach der Gesellschaft   eigenes Mail-Postfach der Person, dessen Bereich die Gesellschaft des Angebots ist (Inbox › Postfächer)
//   2. Brevo                        der bisherige Weg (Aktion `angebot_senden`, fester Brevo-Absender)
//   3. Gmail-Entwurf                Entwurf mit PDF im eigenen Gmail (gesendet wird dort von Hand)
//   4. keiner                       nichts davon eingerichtet — der Satz nennt den Weg zum Einrichten
//
// SIGNATUR (für andere Aufrufer, z. B. die Folgekarte nach dem Stellen):
//
//   angebotVersandweg(e: VersandwegEingabe): Versandweg                      REIN — rechnet nur, liest nichts
//     e.gesellschaft       Kennung der Gesellschaft des Angebots (kdc · kdv · ug · g-…)
//     e.gesellschaftName?  ihr Name für den Satz (sonst „diese Gesellschaft“)
//     e.postfaecher        die EIGENEN Mail-Postfächer der Person mit Business-Bereich einer Gesellschaft: { id, name, bereich }
//     e.brevoBereit        Brevo eingerichtet UND Schreiben an
//     e.gmailBereit        Gmail der Person verbunden
//
//   angebotVersandwegFuer(person, gesellschaft): Promise<Versandweg>         SERVER — lädt Postfächer, Brevo- und Gmail-Stand der Person und rechnet
//
// RÜCKGABE `Versandweg` (immer mit `satz` = ein fertiger deutscher Satz ohne Namen Dritter, und `werkzeug` = womit Manni den Weg geht):
//   { weg: 'postfach',      postfach: { id, name }, werkzeug: 'beleg_mail_vorbereiten', satz }   genau EIN Postfach der Gesellschaft
//   { weg: 'postfach-wahl', postfaecher: [{ id, name }…], werkzeug: 'beleg_mail_vorbereiten', satz }   mehrere — die Person wählt (Kennung als `postfach`)
//   { weg: 'brevo',         werkzeug: 'aktion_vorbereiten', aktion: 'angebot_senden', satz }      kein Postfach der Gesellschaft, Brevo steht
//   { weg: 'gmail-entwurf', satz }                                                                 nur Gmail (kein Manni-Werkzeug — Knopf am Angebot)
//   { weg: 'keiner',        satz }
//
// Die Karte selbst legt `belegMailVorbereiten(person, { art: 'angebot', id }, { postfach? })` aus lib/manni/mail-neu.ts (Rückgabe
// `{ ok: true, karte, kontakt, adresse, postfach, postfachName, nummer }` bzw. `{ ok: false, klasse, status, fehler }`) — sie wählt den Absender
// nach derselben Regel und sendet erst auf den Klick. Diese Datei sendet nichts und legt nichts an.

export interface VersandwegPostfach { id: string; name: string; bereich: string | null }

export interface VersandwegEingabe {
  gesellschaft: string;
  gesellschaftName?: string;
  postfaecher: readonly VersandwegPostfach[];
  brevoBereit: boolean;
  gmailBereit: boolean;
}

export const BELEG_MAIL_WERKZEUG = 'beleg_mail_vorbereiten';
/** Wo ein weiteres Postfach angebunden wird — steht in jedem Hinweis „kein Postfach“. */
export const POSTFACH_ANBINDEN = 'Inbox › Postfächer';

export type Versandweg =
  | { weg: 'postfach'; postfach: { id: string; name: string }; werkzeug: typeof BELEG_MAIL_WERKZEUG; satz: string }
  | { weg: 'postfach-wahl'; postfaecher: { id: string; name: string }[]; werkzeug: typeof BELEG_MAIL_WERKZEUG; satz: string }
  | { weg: 'brevo'; werkzeug: 'aktion_vorbereiten'; aktion: 'angebot_senden'; satz: string }
  | { weg: 'gmail-entwurf'; satz: string }
  | { weg: 'keiner'; satz: string };

const kurz = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/** „Für <Gesellschaft> ist kein Postfach angebunden — Inbox › Postfächer.“ Rein. */
export function keinPostfachSatz(gesellschaftName?: string): string {
  return `Für ${kurz(gesellschaftName, 80) || 'diese Gesellschaft'} ist kein Postfach angebunden — ${POSTFACH_ANBINDEN}.`;
}

/** Postfach der Gesellschaft, sonst Brevo, sonst Gmail-Entwurf. Rein. */
export function angebotVersandweg(e: VersandwegEingabe): Versandweg {
  const passend = e.postfaecher.filter(p => !!p.bereich && p.bereich === e.gesellschaft).map(p => ({ id: p.id, name: kurz(p.name, 60) || 'Postfach' }));
  const name = kurz(e.gesellschaftName, 80) || 'diese Gesellschaft';
  if (passend.length === 1) return { weg: 'postfach', postfach: passend[0], werkzeug: BELEG_MAIL_WERKZEUG, satz: `Das Angebot geht mit PDF aus dem Postfach „${passend[0].name}“ (${name}).` };
  if (passend.length > 1) return { weg: 'postfach-wahl', postfaecher: passend, werkzeug: BELEG_MAIL_WERKZEUG, satz: `Für ${name} sind mehrere Postfächer angebunden: ${passend.map(p => `„${p.name}“`).join(' · ')} — aus welchem soll das Angebot gehen?` };
  const fehlt = keinPostfachSatz(e.gesellschaftName);
  if (e.brevoBereit) return { weg: 'brevo', werkzeug: 'aktion_vorbereiten', aktion: 'angebot_senden', satz: `${fehlt} Solange geht das Angebot über Brevo (fester Absender).` };
  if (e.gmailBereit) return { weg: 'gmail-entwurf', satz: `${fehlt} Solange lässt sich am Angebot ein Gmail-Entwurf mit PDF anlegen — gesendet wird dann in Gmail.` };
  return { weg: 'keiner', satz: `${fehlt} Brevo und Gmail sind ebenfalls nicht eingerichtet — bis dahin das PDF am Angebot laden und selbst verschicken.` };
}

/**
 * Die eigenen Mail-Postfächer der Person, die als Absender für eine Gesellschaft infrage kommen: Mail (Gmail/IMAP), Bereich einer Gesellschaft,
 * Raum Business. Nie ein Privat-Postfach, nie eins ohne Bereich, nie ein Kundenpostfach, nie das einer anderen Person (gelesen wird nur das eigene Register).
 */
export async function eigeneGesellschaftsPostfaecher(person: string): Promise<VersandwegPostfach[]> {
  const [{ ladePostfaecher }, { bereichArt, postfachRaum }] = await Promise.all([import('@/lib/postfach/register'), import('@/lib/postfach/bereich')]);
  return (await ladePostfaecher(person))
    .filter(p => (p.quelle === 'gmail' || p.quelle === 'imap') && bereichArt(p.bereich) === 'gesellschaft' && postfachRaum(p.bereich) === 'business')
    .map(p => ({ id: p.id, name: p.anzeigename, bereich: p.bereich }));
}

/** Name einer Gesellschaft aus den Beständen der Instanz (nie aus dem Code) — leer, wenn unbekannt. */
export async function gesellschaftName(gesellschaft: string): Promise<string> {
  try { return kurz((await (await import('@/lib/postfach/register')).bereichNamen())[gesellschaft], 80); } catch { return ''; }
}

/** Lädt, was die Regel braucht (eigene Postfächer, Brevo, Gmail), und rechnet. Sendet nichts. */
export async function angebotVersandwegFuer(person: string, gesellschaft: string): Promise<Versandweg> {
  const [postfaecher, name, brevoBereit, gmail] = await Promise.all([
    eigeneGesellschaftsPostfaecher(person),
    gesellschaftName(gesellschaft),
    import('@/lib/brevo/beleg-senden').then(m => m.belegVersandBereit()).catch(() => false),
    import('@/lib/gmail/abgleich').then(m => m.gmailBereit(person)).catch(() => false),
  ]);
  return angebotVersandweg({ gesellschaft, ...(name ? { gesellschaftName: name } : {}), postfaecher, brevoBereit, gmailBereit: gmail });
}
