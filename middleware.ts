// ─── MAKE OS — Zugangsschutz ────────────────────────────────────────────────
// Seit 23.09.: echte Konten. Wer eine gültige Sitzung hat, kommt hinein — und
// die Middleware sagt jeder Route, wer das ist (Kopf x-make-user). Wer keine
// hat, landet auf /anmelden. Der Zugangsschlüssel MAKE_OS_KEY gilt seit 05.10. nur
// noch für den internen Dienstweg (Arbeiter, Bote, Takt — nur von innen, lib/zugang/intern.ts);
// das allererste Konto entsteht mit einem Einmal-Code (lib/zugang/einrichtung.mjs).
//
// Gelernt aus dem Audit (weiter gültig): dem Host-Header nicht trauen, dem
// Origin bei Schreibzugriffen schon. Und: Köpfe, mit denen sich ein Client
// als jemand ausgeben könnte (x-make-user, x-make-person), werden hier
// gelöscht, bevor die Anfrage weitergeht — nur die Middleware setzt sie.

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SITZUNG_COOKIE, WER_COOKIE, sitzungPruefen, sitzungsGeheimnis, gleich } from '@/lib/zugang/sitzung';
import { standPruefen, zweiterFaktorOffen, nurBusinessSitzung, operativeModule } from '@/lib/zugang/stand-pruefung';
import { operativApiErlaubt, operativSeiteErlaubt, operativZiel, NICHT_FREIGEGEBEN } from '@/lib/zugang/freigabe';
import { privatSeite, NUR_BUSINESS_START } from '@/lib/zugang/privat-seite';
import { crossSiteVerboten } from '@/lib/zugang/cross-site';
import { sitzungsGeheimnisFehlt } from '@/lib/zugang/start-riegel';
import { anfrageIntern, zuliefererSchluessel, zuliefererUmgebung, ZULIEFERUNG, ZULIEFERER_AUS_ANTWORT, EINGESCHRAENKT_MIN } from '@/lib/zugang/intern';
import { BRUECKE_PFAD, BRUECKE_KOPF, BRUECKE_MARKE, brueckeSchluessel, brueckeKopfGueltig } from '@/lib/zugang/bruecke';
import { KANAL_KOPF, KANAL_ART_KOPF, KANAL_MARKE, kanalKopfGueltig, kanalWegErlaubt, kanalArtAus, kanalPersonGueltig } from '@/lib/zugang/kanal';
import { sichtAus, sichtFremd, sichtFremdText } from '@/lib/zugang/sicht-bereich';
import { instanzArt } from '@/lib/instanz/art';
import { landingAn, landingOffen, LANDING_PFAD } from '@/lib/instanz/landing';
import { apiInArt } from '@/lib/zugang/routen-register';
import { seiteInArt } from '@/lib/instanz/routen-arten';

/** Ohne Sitzung erreichbar: die Anmeldung selbst und ihre Schnittstellen. */
const OFFEN = [/^\/anmelden$/, /^\/api\/konto\/(status|anmelden|einrichten|beitreten)$/];
// Der Browser meldet CSP-Verstöße ohne Sitzung und ohne verlässlichen Origin-Kopf (27.09.) — die Route
// nimmt nur Zähler an (Richtlinie, blockierte Quelle, Seite ohne Parameter) und begrenzt die Rate selbst.
const CSP_MELDEWEG = /^\/api\/hoi\/csp$/;
// Google (03.10.): Push-Meldungen des Kalenders (events.watch) kommen von Googles Servern — ohne Sitzung, ohne Origin. Die Route
// prüft Kanal-Kennung + Token + Ressourcen-ID selbst und liefert nie Daten (lib/kalender/google/kanal.ts). Nur POST.
// Gmail (03.10.): die Pub/Sub-Push-Subscription ruft `POST /api/google/gmail/meldung` — ebenfalls ohne Sitzung und ohne Origin; die Route prüft
// das OIDC-Token von Google (Signatur, Aussteller, Audience, Dienstkonto) selbst und liefert nie Daten (lib/gmail/meldung.ts).
const GOOGLE_MELDEWEG = /^\/api\/(kalender\/google|google\/gmail)\/meldung$/;
// WhatsApp (07.10.): der Webhook der Cloud API (lib/whatsapp/webhook.ts) — Meta ruft ohne Sitzung und ohne Origin: GET zur
// Verifizierung (prüft das Verify-Token selbst), POST mit Meldungen (prüft X-Hub-Signature-256 über den Rohkörper selbst). Liefert nie Daten.
const WHATSAPP_WEBHOOK = /^\/api\/whatsapp\/webhook$/;
// Manni auf WhatsApp (08.10.): der Webhook der Manni-Nummer (lib/manni-whatsapp/webhook.ts) — eigene Konfiguration, sonst wie oben: GET prüft das
// Verify-Token, POST die Signatur über den Rohkörper selbst; Nachrichten fremder Nummern werden nur gezählt. Liefert nie Daten.
// 14.12. (ZOE → Manni): die alte Adresse /api/zoe/… bleibt gültig (bei Meta eingetragen; next.config.mjs leitet sie intern auf /api/manni/… um).
const ZOE_WHATSAPP_WEBHOOK = /^\/api\/(zoe|manni)\/whatsapp\/webhook$/;
// WHOOP (08.10.): der Webhook (lib/whoop/webhook.ts) — WHOOP ruft ohne Sitzung und ohne Origin, NUR POST; die Route prüft die Signatur
// `X-WHOOP-Signature` (HMAC-SHA256 über Zeitstempel + Rohkörper, Client Secret) selbst, ordnet nur bekannte WHOOP-Kennungen zu, liefert nie Daten.
const WHOOP_WEBHOOK = /^\/api\/whoop\/webhook$/;
// Brevo „Deal gewonnen“ (13.11., Paket C): ohne Sitzung, nur POST — die Route prüft den Bearer-Token selbst und handelt für niemanden.
const BREVO_WEBHOOK = /^\/api\/brevo\/webhook$/;
// Brevo-Rückmeldungen (13.11.: zugestellt, geöffnet, Rückläufer, Abmeldung …): ohne Sitzung, nur POST — die Route prüft das Token selbst und handelt für niemanden.
const BREVO_RUECKMELDUNG = /^\/api\/brevo\/rueckmeldung$/;
// Prozesse (21.10., B1 — Entscheidung: Webhook „Ja, abgesichert“): je Prozess eine Adresse `pw-<24 hex>` (96 Bit), NUR POST, ohne Sitzung und ohne Origin (Fremdsysteme
// rufen sie). Die Route prüft den eigenen Schlüssel der Adresse selbst (nur Fingerabdruck gespeichert, zeitkonstant), nimmt erst nach Klick „scharf“ an, drosselt,
// schreibt nur Eingang + Ereignis und liefert nie Daten (lib/prozesse/webhook*.ts). Dieselbe Form: lib/prozesse/webhook.ts `WEBHOOK_PFAD` (Wächter).
const PROZESS_WEBHOOK = /^\/api\/prozesse\/webhook\/pw-[a-f0-9]{24}$/;
// Öffentliche Buchungsseite (29.09., K4): NUR diese Pfade sind ohne Sitzung offen — die Seite einer Buchungsadresse,
// ihre Status-Seite und genau deren zwei Schnittstellen. Adresse = lesbarer Vorsatz + 96 Bit Zufall (lib/kalender/buchung.ts
// `slugOk`); alles andere (auch /buchen ohne Adresse oder tiefere Pfade) bleibt zu. Die Routen drosseln selbst.
const BUCHUNG_OFFEN = [/^\/buchen\/[a-z0-9-]{1,40}-[a-f0-9]{24}(\/status)?$/, /^\/api\/buchung\/[a-z0-9-]{1,40}-[a-f0-9]{24}(\/status)?$/];
// Formular „Angebot anfordern“ für externe Vertriebler (25.10., lib/crm/formulare.ts `LINK_SLUG`): NUR die Seite eines Links und ihre eine Schnittstelle,
// Adresse = lesbarer Vorsatz + 96 Bit Zufall (gespeichert nur als Fingerabdruck). Alles andere (auch /angebot ohne Adresse, tiefere Pfade) bleibt zu.
// Handelt nie als Person (Köpfe gelöscht); die Route drosselt selbst, prüft Honigtopf, Stempel und Größe und antwortet für jede Fehlerart gleich.
const ANGEBOT_OFFEN = [/^\/angebot\/[a-z0-9-]{1,40}-[a-f0-9]{24}$/, /^\/api\/angebot\/[a-z0-9-]{1,40}-[a-f0-9]{24}$/];
// Abmeldelink (05.10., Betroffenenrechte v2, lib/datenschutz/abmelden.ts): die Seite und ihre Schnittstelle sind ohne Sitzung offen — NUR mit
// einem Token der Form `a1-<32 hex>`. Die Seite zeigt nie Daten, die Schnittstelle kann nur abmelden (POST; auch One-Click nach RFC 8058 von den
// Servern der Mail-Anbieter, ohne Origin) und antwortet immer gleich. GET auf die Schnittstelle (Mail-Programm öffnet den List-Unsubscribe-Link)
// leitet nur auf die Seite um — deshalb auch von einer fremden Seite aus erreichbar (vor `crossSiteVerboten`).
const ABMELDE_OFFEN = [/^\/abmelden\/a1-[0-9a-f]{32}$/, /^\/api\/abmelden\/a1-[0-9a-f]{32}$/];
// Kampagne „Homepage“ (30.10.): öffentliche Website-Vorschau eines Betriebs — NUR GET/HEAD auf `/vorschau/v1-<32 hex>`, ohne Sitzung. Die Route
// handelt für niemanden, zeigt nur diese eine Seite (Token nur als Fingerabdruck im Bestand, Ablauf, gedrosselt) — lib/funde/typen.ts `VORSCHAU_TOKEN`.
const VORSCHAU_OFFEN = /^\/vorschau\/v1-[0-9a-f]{32}$/;
// Persönlicher Begrüßungs-Link (03.12., lib/zugang/begruessung.ts): NUR GET/HEAD auf `/anmelden/h1-<32 hex>`, ohne Sitzung. Die Seite meldet niemanden an
// (Passwort bleibt Pflicht), zeigt nur den Vornamen des einen Kontos, solange der Link gilt (Token nur als Fingerabdruck im Bestand, Ablauf).
const HALLO_OFFEN = /^\/anmelden\/h1-[0-9a-f]{32}$/;
// Social (28.10., Malin-Paket): Instagram holt Bilder/Videos selbst ab — NUR GET/HEAD auf `/api/social/medien/sm-<32 hex>(.jpg|.mp4)`, ohne Sitzung
// (Metas Server). Die Route handelt für niemanden, liefert nur EIN freigegebenes Medium, solange der Link gilt (lib/social/medien-link.ts `LINK_PFAD`).
const SOCIAL_MEDIEN_LINK = /^\/api\/social\/medien\/sm-[a-f0-9]{32}(\.(jpg|mp4))?$/;
// Kunden-Link (10.10., Fulfillment C2 — kommt AUSGESCHALTET, FULFILLMENT_KONZEPT.md 5.4): NUR diese vier Formen sind ohne Sitzung offen — die Seite
// `/kunde/kl-<24 hex>` und ihre Schnittstellen. Seite und API-Wurzel nur GET, `formular`/`upload`/`puls` nur POST (`kundeOffen`). Keine Ausnahme bei der
// Origin-Prüfung (die Formulare senden von der eigenen Seite). Die Routen handeln für niemanden (Köpfe gelöscht), drosseln selbst und antworten für jede
// Fehlerart (unbekannt, falsches Token, abgelaufen, Schalter aus) dieselbe 404. Wächter: tests/fulfillment-fundament-middleware.test.ts (+ C2).
const KUNDE_SEITE = /^\/kunde\/kl-[a-f0-9]{24}$/;
const KUNDE_API = /^\/api\/kunde\/kl-[a-f0-9]{24}(\/(formular|upload|puls))?$/;
/** Ist dieser Weg ein offener Kunden-Link-Weg (Pfad UND Methode)? */
function kundeOffen(pfad: string, methode: string): boolean {
  if (KUNDE_SEITE.test(pfad)) return methode === 'GET' || methode === 'HEAD';
  const m = KUNDE_API.exec(pfad);
  if (!m) return false;
  return m[2] ? methode === 'POST' : methode === 'GET' || methode === 'HEAD';
}

// Innovations-Check (24.10., lib/check/*, Branch `innovations-check`): die öffentliche Strecke — NUR die Seite `/check` (GET) und ihre EINE
// Schnittstelle `POST /api/check`. Die Route handelt für niemanden (Köpfe gelöscht), prüft Token, Honigtopf, Größe und drosselt selbst;
// ausgeschaltet (Einstellung, kommt AUS) antwortet sie mit 404. Keine Ausnahme bei der Origin-Prüfung (die Seite sendet von sich selbst).
// Wächter: tests/check-route.test.ts.
const CHECK_SEITE = /^\/check$/;
const CHECK_API = /^\/api\/check$/;
/** Ist dieser Weg ein offener Weg des Checks (Pfad UND Methode)? */
function checkOffen(pfad: string, methode: string): boolean {
  if (CHECK_SEITE.test(pfad)) return methode === 'GET' || methode === 'HEAD';
  return CHECK_API.test(pfad) && methode === 'POST';
}
// Newsletter-Anmeldung über die Website (30.10., lib/newsletter/*, Branch `newsletter-anmeldung`): NUR die Seite `/newsletter` (GET/HEAD) und ihre EINE
// Schnittstelle `/api/newsletter` (POST = anmelden/bestätigen, GET = Formular-Angaben für die statische Website). Das Token des Bestätigungslinks steht nur im Fragment (#t=…), nie im Pfad. Die Route handelt für niemanden
// (Köpfe gelöscht), drosselt selbst, prüft Honigtopf, Stempel und Größe; ausgeschaltet (kommt AUS) antwortet sie mit 404. Keine Ausnahme bei der
// Origin-Prüfung (die Seite sendet von sich selbst). Die interne Verwaltung (/api/newsletter/intern) bleibt hinter der Sitzung.
// Wächter: tests/newsletter-anmeldung.test.ts.
const NEWSLETTER_SEITE = /^\/newsletter$/;
const NEWSLETTER_API = /^\/api\/newsletter$/;
/** Ist dieser Weg ein offener Weg der Newsletter-Anmeldung (Pfad UND Methode)? */
function newsletterOffen(pfad: string, methode: string): boolean {
  if (NEWSLETTER_SEITE.test(pfad)) return methode === 'GET' || methode === 'HEAD';
  return NEWSLETTER_API.test(pfad) && (methode === 'POST' || methode === 'GET' || methode === 'HEAD');
}
// ── Kontaktformular der Website (31.10., Website-Anbau, lib/kontaktformular/*) ── eigener Block (die Homepage-Sitzung ergänzt daneben /api/unterlage).
// NUR die Seite `/anfrage` (GET/HEAD) und ihre EINE Schnittstelle `/api/anfrage` (POST = senden, GET/HEAD = nur „an/aus“). Die Route handelt für niemanden (Köpfe gelöscht), drosselt selbst,
// prüft Honigtopf, Stempel und Größe; ausgeschaltet (kommt AUS) antwortet sie mit 404. Die Verwaltung (/api/kontaktformular/intern) bleibt hinter der
// Sitzung. Wächter: tests/kontaktformular.test.ts.
const KONTAKTFORMULAR_SEITE = /^\/anfrage$/;
const KONTAKTFORMULAR_API = /^\/api\/anfrage$/;
/** Ist dieser Weg ein offener Weg des Kontaktformulars (Pfad UND Methode)? */
function kontaktformularOffen(pfad: string, methode: string): boolean {
  if (KONTAKTFORMULAR_SEITE.test(pfad)) return methode === 'GET' || methode === 'HEAD';
  return KONTAKTFORMULAR_API.test(pfad) && (methode === 'POST' || methode === 'GET' || methode === 'HEAD');
}
// ── Ende Kontaktformular ──
// Unterlagen per E-Mail anfordern (31.10., lib/unterlagen/*): das Formular steht auf der statischen Website (Caddy leitet nur /api/unterlage* an die
// App). Offen sind NUR GET/HEAD und POST auf `/api/unterlage` und GET/HEAD auf `/api/unterlage/laden` (der Download-Link aus der Mail — deshalb auch als
// Navigation aus einem Mail-Programm erreichbar, also vor `crossSiteVerboten`). Die Routen handeln für niemanden (Köpfe gelöscht), drosseln selbst,
// prüfen Honigtopf und Größe; ohne Website-Absender ist das Anfordern aus (404). Der Link trägt nur ein signiertes Token (Kennung + Ablauf, nie die
// Adresse). Keine Ausnahme bei der Origin-Prüfung für POST (das Formular sendet von der Website, die über denselben Host kommt).
// Wächter: tests/unterlage-anfordern.test.ts.
const UNTERLAGE_API = /^\/api\/unterlage$/;
const UNTERLAGE_LADEN = /^\/api\/unterlage\/laden$/;
/** Ist dieser Weg ein offener Weg der Unterlagen (Pfad UND Methode)? */
function unterlageOffen(pfad: string, methode: string): boolean {
  const lesen = methode === 'GET' || methode === 'HEAD';
  if (UNTERLAGE_API.test(pfad)) return lesen || methode === 'POST';
  return UNTERLAGE_LADEN.test(pfad) && lesen;
}
// Bausteine bestellen (31.10., lib/bausteine/*): das Bestellformular steht auf der statischen Website (Caddy leitet /api/bestellung und /api/baustein/*
// an die App). Offen sind NUR GET/HEAD und POST auf `/api/bestellung` und GET/HEAD auf `/api/baustein/laden` (der Download-Link aus der Liefer-Mail —
// deshalb auch als Navigation aus einem Mail-Programm erreichbar, also vor `crossSiteVerboten`). Die Routen handeln für niemanden (Köpfe gelöscht),
// drosseln selbst, prüfen Honigtopf, Stempel und Größe; ausgeschaltet antwortet POST mit 404. Der Link trägt nur ein signiertes Token (Bestell-Kennung
// + Ablauf, nie die Adresse). Die Verwaltung (/api/bausteine/intern) bleibt hinter der Sitzung. Wächter: tests/bausteine.test.ts.
const BESTELLUNG_API = /^\/api\/bestellung$/;
const BAUSTEIN_LADEN = /^\/api\/baustein\/laden$/;
/** Ist dieser Weg ein offener Weg der Bausteine (Pfad UND Methode)? */
function bausteinOffen(pfad: string, methode: string): boolean {
  const lesen = methode === 'GET' || methode === 'HEAD';
  if (BESTELLUNG_API.test(pfad)) return lesen || methode === 'POST';
  return BAUSTEIN_LADEN.test(pfad) && lesen;
}
// Website-Inhalte (31.10., lib/website/*): der Vertrag mit der statischen Website — NUR GET/HEAD auf `/api/website/inhalt` (sichtbare Inhalte, keine
// Personen), `/api/website/bild/wb-…` (ein freigegebenes Bild) und die feste Adresse `/erstgespraech` (Weiterleitung auf die gewählte Buchungsseite).
// Die Routen handeln für niemanden (Köpfe gelöscht), drosseln selbst, schreiben nichts. Die Pflege (/api/website/intern) bleibt hinter der Sitzung.
// Wächter: tests/website-bereich.test.ts.
const WEBSITE_INHALT = /^\/api\/website\/inhalt$/;
const WEBSITE_BILD = /^\/api\/website\/bild\/wb-[a-z0-9-]{4,64}$/;
const ERSTGESPRAECH = /^\/erstgespraech$/;
/** Ist dieser Weg ein offener Weg der Website-Inhalte (Pfad UND Methode)? */
function websiteOffen(pfad: string, methode: string): boolean {
  return (methode === 'GET' || methode === 'HEAD') && (WEBSITE_INHALT.test(pfad) || WEBSITE_BILD.test(pfad) || ERSTGESPRAECH.test(pfad));
}
// Schriften der öffentlichen Seiten (29.10.): der Check (und die helle Buchungsseite) laden Schibsted Grotesk aus public/schriften — ohne Sitzung
// leitete die Middleware die Datei auf /anmelden um, der Browser bekam HTML statt der Schrift. Offen ist NUR eine einzelne .woff2 direkt im Ordner,
// nur lesen; public/ trägt nichts Privates (Wächter: keine .html dort).
const SCHRIFT_OFFEN = /^\/schriften\/[a-z0-9-]{1,60}\.woff2$/;
const schriftOffen = (pfad: string, methode: string) => SCHRIFT_OFFEN.test(pfad) && (methode === 'GET' || methode === 'HEAD');

/** Solange die 2FA-Pflicht offen ist, erlaubt: den Faktor einrichten, sich selbst sehen, abmelden (05.10.). */
const ZF_EINRICHTEN: [string, RegExp][] = [['POST', /^\/api\/konto\/zwei-faktor$/], ['GET', /^\/api\/konto\/ich$/], ['POST', /^\/api\/konto\/abmelden$/]];

function adresseHost(): string | null {
  try { const a = process.env.MAKE_OS_ADRESSE?.trim(); return a ? new URL(a).host : null; } catch { return null; }
}

/** Den Riegel nur einmal je Prozess ins Log schreiben (sonst je Anfrage). */
let riegelGemeldet = false;

function verweigertApi(): NextResponse {
  return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 401 });
}

export async function middleware(req: NextRequest) {
  const schluessel = process.env.MAKE_OS_KEY;
  // Ohne konfigurierten Schlüssel bleibt alles zu — lieber gesperrt als offen.
  if (!schluessel) return new NextResponse('MAKE OS ist nicht eingerichtet (MAKE_OS_KEY fehlt).', { status: 503 });
  // Auf dem Server ist das Sitzungsgeheimnis Pflicht (26.09.) — kein Rückfall auf den Dienstschlüssel; im strengen
  // Start-Riegel (05.10.) zusätzlich mindestens 32 Zeichen. Den Rest (Datenschlüssel, Pepper) prüft instrumentation.ts.
  const riegel = sitzungsGeheimnisFehlt();
  if (riegel) { if (!riegelGemeldet) { riegelGemeldet = true; console.error(`[MAKE OS] Middleware: ${riegel} — alle Anfragen 503.`); } return new NextResponse(`MAKE OS ist nicht eingerichtet (${riegel}).`, { status: 503 }); }

  // CSRF-Schutz: Schreibzugriffe aus fremden Browser-Kontexten abweisen.
  if (req.method !== 'GET' && req.method !== 'HEAD' && !CSP_MELDEWEG.test(req.nextUrl.pathname) && !(GOOGLE_MELDEWEG.test(req.nextUrl.pathname) && req.method === 'POST') && !(WHATSAPP_WEBHOOK.test(req.nextUrl.pathname) && req.method === 'POST') && !(ZOE_WHATSAPP_WEBHOOK.test(req.nextUrl.pathname) && req.method === 'POST') && !(WHOOP_WEBHOOK.test(req.nextUrl.pathname) && req.method === 'POST') && !(BREVO_WEBHOOK.test(req.nextUrl.pathname) && req.method === 'POST') && !(BREVO_RUECKMELDUNG.test(req.nextUrl.pathname) && req.method === 'POST') && !(PROZESS_WEBHOOK.test(req.nextUrl.pathname) && req.method === 'POST')) {
    const origin = req.headers.get('origin');
    if (origin) {
      // Die eigene Adresse ist, was der Browser als Host schickt — hinter einem
      // Vorbau (Tailscale Serve, später Caddy auf Hetzner) steht sie in
      // X-Forwarded-Host, und fest eingetragen in MAKE_OS_ADRESSE. Ein Browser
      // kann X-Forwarded-Host bei einer fremden Seite nicht setzen, ohne an
      // der Vorabprüfung zu scheitern — der Schutz bleibt also dicht.
      // X-Forwarded-Host nur hinter dem eigenen Vorbau (Caddy) — direkt gesetzt wäre er frei wählbar (26.09.).
      const vorbau = process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY === '1';
      const eigene = [req.headers.get('host'), vorbau ? req.headers.get('x-forwarded-host') : null, adresseHost()].filter(Boolean);
      try { if (!eigene.includes(new URL(origin).host)) return verweigertApi(); }
      catch { return verweigertApi(); }
    }
  }

  const pfad = req.nextUrl.pathname;
  const kopf = new Headers(req.headers);
  // Brücke „Belegt“ (27.11.): die Marke setzt NUR diese Middleware, der Schlüssel-Kopf reist nie bis zur Route — beides von außen/innen gelöscht.
  const brueckeKopfWert = req.headers.get(BRUECKE_KOPF);
  kopf.delete(BRUECKE_MARKE);
  kopf.delete(BRUECKE_KOPF);
  // Kanal-Schlüssel Telegram/WhatsApp (18.12., lib/zugang/kanal.ts): Marke nur von hier, Schlüssel und Art reisen nie bis zur Route.
  const kanalKopfWert = req.headers.get(KANAL_KOPF);
  const kanalArtWert = req.headers.get(KANAL_ART_KOPF);
  const kanalPersonWert = req.headers.get('x-make-person');
  kopf.delete(KANAL_MARKE);
  kopf.delete(KANAL_KOPF);
  kopf.delete(KANAL_ART_KOPF);

  // Instanz-Art (27.11., Private App — lib/instanz/art.ts): eine Schnittstelle oder Seite, die es in dieser Art nicht gibt (Business in der
  // privaten App, Privates in der Business-App), antwortet 404 — für jeden Weg, vor jeder Anmeldung. EINE Stelle; die Zuordnung steht im
  // Routen-Register (`arten`, sonst abgeleitet in lib/instanz/routen-arten.ts). `voll` (ohne Variable): nichts ändert sich.
  const art = instanzArt();
  if (art !== 'voll') {
    if (pfad.startsWith('/api/') && !apiInArt(pfad, art)) return NextResponse.json({ ok: false, error: 'Nicht gefunden', fehler: 'Nicht gefunden' }, { status: 404 });
    if (pfad.startsWith('/os/') && !seiteInArt(pfad, art)) return NextResponse.rewrite(new URL('/os/_nicht-in-dieser-instanz', req.url), { status: 404 });
  }

  // Brücke „Belegt“: ohne eigenen Schlüssel gibt es die Route nicht (404, für jeden Weg).
  if (BRUECKE_PFAD.test(pfad) && !brueckeSchluessel()) return NextResponse.json({ ok: false, error: 'Nicht gefunden', fehler: 'Nicht gefunden' }, { status: 404 });

  // Sicht Privat · Business (Entscheidung 10.10.: „Business-Themen sind Business-Themen und Privat Privat“): eine Route, die NUR dem anderen
  // Bereich dient (Familie, Gesundheit … bzw. Markttraktion, Business-Index …), antwortet mit `?space=` der Sicht 403 — für jeden Weg, bevor
  // die Route läuft. Die Liste steht EINMAL in lib/zugang/sicht-bereich.ts (Wächter tests/sicht-business-privat.test.ts).
  if (pfad.startsWith('/api/')) {
    const sicht = sichtAus(req.nextUrl.searchParams.get('space'));
    if (sicht && sichtFremd(pfad, sicht)) return NextResponse.json({ ok: false, error: sichtFremdText(sicht), fehler: sichtFremdText(sicht), andererBereich: true }, { status: 403 });
  }

  // Zulieferer per Umgebung abgeschaltet (08.10., Lücke 10): POST /api/zulieferung → 410, vor jeder Schlüsselprüfung — damit ist
  // auch der Übergang (MAKE_OS_KEY von außen) zu. Ist er nur in der Instanz-Einstellung aus, antwortet die Route selbst mit 410.
  if (ZULIEFERUNG.test(pfad) && req.method === 'POST' && zuliefererUmgebung() === 'aus') return NextResponse.json(ZULIEFERER_AUS_ANTWORT, { status: 410 });

  // Alles, was nicht der interne Dienstweg ist, darf sich NICHT selbst benennen.
  const ohneSelbstbenennung = () => { for (const k of ['x-make-user', 'x-make-person', 'x-make-hoi', 'x-make-zulieferer']) kopf.delete(k); };

  // Interner Dienstweg: Arbeiter, Bote, Takt. Sie dürfen die Person im Kopf
  // mitgeben (x-make-person) — sie handeln im Auftrag.
  // Seit 05.10. NUR von innen (Docker-Netz, Loopback — lib/zugang/intern.ts): über Caddy ist der Dienstschlüssel kein
  // Generalschlüssel mehr. Einzige Ausnahme (Übergang): der Mac-Zulieferer, solange MAKE_OS_ZULIEFERER_KEY fehlt.
  const dienstKopf = req.headers.get('x-make-key');
  if (dienstKopf && gleich(dienstKopf, schluessel)) {
    if (anfrageIntern(req.headers)) return NextResponse.next({ request: { headers: kopf } });
    if (req.method === 'POST' && ZULIEFERUNG.test(pfad) && !zuliefererSchluessel()) {
      ohneSelbstbenennung();
      kopf.delete('x-make-key');
      kopf.set('x-make-zulieferer', 'alt');
      return NextResponse.next({ request: { headers: kopf } });
    }
    return verweigertApi();
  }
  ohneSelbstbenennung();

  // Eingeschränkter Schlüssel des Head of IT (27.09.): öffnet NUR /api/hoi/* — damit meldet der
  // GitHub-Läufer den Außenblick, ohne den Dienstschlüssel zu kennen. Für alles andere: 401.
  const hoiSchluessel = process.env.MAKE_OS_KEY_HOI?.trim();
  if (dienstKopf && hoiSchluessel && hoiSchluessel.length >= EINGESCHRAENKT_MIN && gleich(dienstKopf, hoiSchluessel)) {
    if (!pfad.startsWith('/api/hoi/')) return verweigertApi();
    kopf.set('x-make-hoi', '1');
    return NextResponse.next({ request: { headers: kopf } });
  }
  // Eigener Schlüssel des Mac-Zulieferers (05.10., Vorbild HOI): öffnet NUR die Zulieferung (POST), nie den Dienstweg.
  const zSchluessel = zuliefererSchluessel();
  if (dienstKopf && zSchluessel && gleich(dienstKopf, zSchluessel)) {
    if (req.method !== 'POST' || !ZULIEFERUNG.test(pfad)) return verweigertApi();
    kopf.delete('x-make-key');
    kopf.set('x-make-zulieferer', '1');
    return NextResponse.next({ request: { headers: kopf } });
  }
  // Eigener Schlüssel der Brücke „Belegt“ (27.11., Vorbild HOI/Zulieferer): öffnet NUR GET /api/bruecke/belegt — nie den Dienstweg, nie eine
  // andere Route (dort und bei jedem falschen Schlüssel: 401). Handelt nie als Person (Köpfe oben gelöscht).
  if (brueckeKopfWert) {
    if (!brueckeKopfGueltig(brueckeKopfWert) || req.method !== 'GET' || !BRUECKE_PFAD.test(pfad)) return verweigertApi();
    kopf.set(BRUECKE_MARKE, '1');
    return NextResponse.next({ request: { headers: kopf } });
  }
  // Eigener Schlüssel der Kanäle Telegram/WhatsApp (18.12., Vorbild Brücke): öffnet NUR POST /api/kimmi, NUR von innen, NUR mit gültiger Art
  // und Person — nie den Dienstweg (`istDienst` bleibt falsch), nie eine andere Route (dort und bei jedem Fehler: 401).
  if (kanalKopfWert) {
    const kanalArt = kanalArtAus(kanalArtWert);
    if (!kanalKopfGueltig(kanalKopfWert) || !anfrageIntern(req.headers) || !kanalWegErlaubt(req.method, pfad) || !kanalArt || !kanalPersonGueltig(kanalPersonWert)) return verweigertApi();
    kopf.set('x-make-person', kanalPersonWert);
    kopf.set(KANAL_MARKE, kanalArt);
    return NextResponse.next({ request: { headers: kopf } });
  }
  if (CSP_MELDEWEG.test(pfad) && req.method === 'POST') return NextResponse.next({ request: { headers: kopf } });
  if (GOOGLE_MELDEWEG.test(pfad) && req.method === 'POST') return NextResponse.next({ request: { headers: kopf } });
  // WhatsApp-Webhook: nie als jemand (Köpfe oben gelöscht) — die Route handelt für niemanden.
  if (WHATSAPP_WEBHOOK.test(pfad) && (req.method === 'GET' || req.method === 'POST')) return NextResponse.next({ request: { headers: kopf } });
  // Webhook der Manni-Nummer: ebenso nie als jemand — die Route ordnet den Absender selbst einer Person zu (nur bestätigte Nummern).
  if (ZOE_WHATSAPP_WEBHOOK.test(pfad) && (req.method === 'GET' || req.method === 'POST')) return NextResponse.next({ request: { headers: kopf } });
  // WHOOP-Webhook: nie als jemand (Köpfe oben gelöscht), nur POST — die Route handelt für niemanden aus dem Körper.
  if (WHOOP_WEBHOOK.test(pfad) && req.method === 'POST') return NextResponse.next({ request: { headers: kopf } });
  // Brevo-Webhook: nie als jemand (Köpfe oben gelöscht), nur POST — die Route liest nur die Deal-Kennung und holt den Rest selbst aus Brevo.
  if (BREVO_WEBHOOK.test(pfad) && req.method === 'POST') return NextResponse.next({ request: { headers: kopf } });
  // Brevo-Rückmeldungen: ebenso nie als jemand, nur POST — die Route ordnet Adressen selbst der Kartei zu und liefert nie Daten.
  if (BREVO_RUECKMELDUNG.test(pfad) && req.method === 'POST') return NextResponse.next({ request: { headers: kopf } });
  // Prozess-Webhook: nie als jemand (Köpfe oben gelöscht), nur POST — die Route handelt für niemanden aus dem Körper.
  if (PROZESS_WEBHOOK.test(pfad) && req.method === 'POST') return NextResponse.next({ request: { headers: kopf } });
  // Abmeldelink: nie als jemand (Köpfe oben gelöscht), auch nicht mit Sitzung — die Route handelt für niemanden.
  if (ABMELDE_OFFEN.some(r => r.test(pfad)) && (req.method === 'GET' || req.method === 'POST')) return NextResponse.next({ request: { headers: kopf } });
  // Website-Vorschau (Kampagne „Homepage“): nie als jemand (Köpfe oben gelöscht), nur GET/HEAD.
  if (VORSCHAU_OFFEN.test(pfad) && (req.method === 'GET' || req.method === 'HEAD')) return NextResponse.next({ request: { headers: kopf } });
  // Begrüßungs-Link: nie als jemand (Köpfe oben gelöscht), nur GET/HEAD — angemeldet wird erst mit dem Passwort über /api/konto/anmelden.
  if (HALLO_OFFEN.test(pfad) && (req.method === 'GET' || req.method === 'HEAD')) return NextResponse.next({ request: { headers: kopf } });
  // Social-Medienlink: nie als jemand (Köpfe oben gelöscht), nur GET/HEAD — die Route liefert nur ein freigegebenes Medium.
  if (SOCIAL_MEDIEN_LINK.test(pfad) && (req.method === 'GET' || req.method === 'HEAD')) return NextResponse.next({ request: { headers: kopf } });
  // Unterlagen per E-Mail: nie als jemand (Köpfe oben gelöscht), auch nicht mit Sitzung; der Download-Link auch aus einem Mail-Programm heraus.
  if (unterlageOffen(pfad, req.method)) return NextResponse.next({ request: { headers: kopf } });
  // Bausteine bestellen: ebenso nie als jemand (Köpfe oben gelöscht), auch nicht mit Sitzung; der Download-Link auch aus einem Mail-Programm heraus.
  if (bausteinOffen(pfad, req.method)) return NextResponse.next({ request: { headers: kopf } });
  // Website-Inhalte, Website-Bilder, /erstgespraech: nie als jemand (Köpfe oben gelöscht), auch nicht mit Sitzung; nur lesen.
  if (websiteOffen(pfad, req.method)) return NextResponse.next({ request: { headers: kopf } });

  // Eine Schnittstelle ist nie das Ziel einer Navigation von einer fremden Seite (26.09.): so kann kein
  // fremder Link mit dem Cookie im Gepäck eine GET-Route mit Wirkung auslösen.
  // Einzige Ausnahme: der Rückruf der Google-Anmeldung (lib/zugang/cross-site.ts).
  if (crossSiteVerboten(pfad, req.headers)) return verweigertApi();

  if (OFFEN.some(r => r.test(pfad))) return NextResponse.next({ request: { headers: kopf } });
  // Öffentliche Buchung: nie als jemand (Köpfe oben gelöscht), auch nicht mit Sitzung — die Routen handeln für niemanden.
  if (BUCHUNG_OFFEN.some(r => r.test(pfad))) return NextResponse.next({ request: { headers: kopf } });
  // Kunden-Link: nie als jemand (Köpfe oben gelöscht), auch nicht mit Sitzung — die Routen handeln für niemanden.
  if (kundeOffen(pfad, req.method)) return NextResponse.next({ request: { headers: kopf } });
  // Formular-Link „Angebot anfordern“: nie als jemand (Köpfe oben gelöscht), auch nicht mit Sitzung.
  if (ANGEBOT_OFFEN.some(r => r.test(pfad)) && (req.method === 'GET' || req.method === 'HEAD' || req.method === 'POST')) return NextResponse.next({ request: { headers: kopf } });
  // Innovations-Check: nie als jemand (Köpfe oben gelöscht), auch nicht mit Sitzung — die Route handelt für niemanden.
  if (checkOffen(pfad, req.method)) return NextResponse.next({ request: { headers: kopf } });
  // Newsletter-Anmeldung: nie als jemand (Köpfe oben gelöscht), auch nicht mit Sitzung — die Route handelt für niemanden.
  if (newsletterOffen(pfad, req.method)) return NextResponse.next({ request: { headers: kopf } });
  // Kontaktformular der Website (31.10.): nie als jemand (Köpfe oben gelöscht), auch nicht mit Sitzung — die Route handelt für niemanden.
  if (kontaktformularOffen(pfad, req.method)) return NextResponse.next({ request: { headers: kopf } });
  // Landingpage der privaten App (28.11., lib/instanz/landing.ts): NUR GET/HEAD /willkommen und POST /api/warteliste — nie als jemand (Köpfe
  // oben gelöscht). Ist die Landing aus, antworten Seite und Route selbst mit 404. Lesen/Löschen der Liste bleibt hinter der Sitzung (Inhaber).
  // Wächter: tests/warteliste.test.ts.
  if (landingOffen(pfad, req.method)) return NextResponse.next({ request: { headers: kopf } });
  if (schriftOffen(pfad, req.method)) return NextResponse.next({ request: { headers: kopf } });

  const sitzung = await sitzungPruefen(sitzungsGeheimnis(), req.cookies.get(SITZUNG_COOKIE)?.value);
  // Passt der Zettel noch zum Passwort? (nach einem Wechsel: alle anderen Geräte binnen einer Minute raus)
  const urteil = sitzung ? await standPruefen(req, sitzung, schluessel) : 'ungueltig';
  // Fail-closed (05.10.): weiß der Server gerade nicht, ob der Zettel gilt (kein frischer Stand, keine Antwort), gibt es
  // 503 statt still durchzulassen — die Sitzung bleibt, ein Neuladen in ein paar Sekunden genügt.
  if (sitzung && urteil === 'unklar') {
    if (pfad.startsWith('/api/')) return NextResponse.json({ error: 'MAKE OS ist gerade nicht erreichbar — bitte gleich noch einmal.' }, { status: 503, headers: { 'Retry-After': '5' } });
    return new NextResponse('MAKE OS startet gerade — bitte in ein paar Sekunden neu laden.', { status: 503, headers: { 'Retry-After': '5', 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (sitzung && urteil === 'gueltig') {
    // 2FA-Pflicht der Instanz (05.10.): wer noch keinen zweiten Faktor hat, darf nur ihn einrichten (oder sich abmelden).
    if (zweiterFaktorOffen(sitzung) && !ZF_EINRICHTEN.some(([m, r]) => m === req.method && r.test(pfad))) {
      if (pfad.startsWith('/api/')) return NextResponse.json({ error: 'Erst den zweiten Faktor einrichten.', zweiterFaktorEinrichten: true }, { status: 403 });
      const ziel = req.nextUrl.clone();
      ziel.pathname = '/anmelden';
      ziel.search = `?einrichten=2fa${pfad && pfad !== '/' ? `&zu=${encodeURIComponent(pfad)}` : ''}`;
      return NextResponse.redirect(ziel);
    }
    // Team-Freigaben (13.11., Kevin): ein OPERATIVES Konto erreicht nur die Whitelist (lib/zugang/freigabe.ts `OPERATIV_ROUTEN`/`OPERATIV_SEITEN`)
    // mit seinen freigegebenen Modulen — alles andere 403 (API) bzw. Weiterleitung auf seine Startseite. Eine neue Route steht nicht in der
    // Liste und ist damit für operative Konten automatisch gesperrt. Die erlaubten Routen filtern ihre Daten zusätzlich selbst.
    const freigabeModule = operativeModule(sitzung);
    if (freigabeModule) {
      if (pfad.startsWith('/api/')) {
        if (!operativApiErlaubt(pfad, req.method, freigabeModule)) return NextResponse.json({ ok: false, error: NICHT_FREIGEGEBEN, fehler: NICHT_FREIGEGEBEN, nichtFreigegeben: true }, { status: 403 });
      } else if (pfad === '/os' || pfad.startsWith('/os/')) {
        if (!operativSeiteErlaubt(pfad, req.nextUrl.searchParams, freigabeModule)) {
          const ziel = req.nextUrl.clone();
          const [p, q] = operativZiel(freigabeModule).split('?');
          ziel.pathname = p;
          ziel.search = q ? `?${q}` : '';
          return NextResponse.redirect(ziel);
        }
      } else if (pfad.startsWith('/zoe') || pfad.startsWith('/manni') || pfad.startsWith('/jarvis')) {
        const ziel = req.nextUrl.clone();
        const [p, q] = operativZiel(freigabeModule).split('?');
        ziel.pathname = p;
        ziel.search = q ? `?${q}` : '';
        return NextResponse.redirect(ziel);
      }
    }
    // Konto „nur Business“ (15.10., Abnahme 2 B8): eine Seite des Privat-Bereichs (`?space=privat`, Gesundheit, Familie …) führt nach
    // Business-Heute — serverseitig, auch bei Navigation im Browser. Die Schnittstellen bleiben, wie sie sind (filtern bzw. 403).
    if (!pfad.startsWith('/api/') && nurBusinessSitzung(sitzung) && privatSeite(pfad, req.nextUrl.search)) {
      const ziel = req.nextUrl.clone();
      const [p, q] = NUR_BUSINESS_START.split('?');
      ziel.pathname = p;
      ziel.search = q ? `?${q}` : '';
      return NextResponse.redirect(ziel);
    }
    kopf.set('x-make-user', sitzung.speicher);
    return NextResponse.next({ request: { headers: kopf } });
  }

  if (pfad.startsWith('/api/')) return verweigertApi();
  // Ohne Sitzung führt die Startadresse einer privaten Instanz mit Landingpage dorthin (statt auf /anmelden).
  if (pfad === '/' && landingAn()) {
    const z = req.nextUrl.clone();
    z.pathname = LANDING_PFAD;
    z.search = '';
    return NextResponse.redirect(z);
  }
  const ziel = req.nextUrl.clone();
  ziel.pathname = '/anmelden';
  ziel.search = pfad && pfad !== '/' ? `?zu=${encodeURIComponent(pfad)}` : '';
  const weiter = NextResponse.redirect(ziel);
  // Sitzung ungültig (abgelaufen, Passwort anderswo geändert): den lesbaren Namens-Zettel mit wegräumen — sonst hielten die
  // Kontexte im Browser (Aufgaben, Kalender) die Person für angemeldet und fragten auf /anmelden mit 401 an (29.09.).
  if (req.cookies.get(WER_COOKIE)?.value) weiter.cookies.set(WER_COOKIE, '', { maxAge: 0, path: '/' });
  return weiter;
}

// Alles schützen. Frei bleiben nur Next-interne Assets (kompilierter Code,
// keine Daten) und die PWA-Dateien — sonst scheitert die Home-Bildschirm-
// Installation auf dem iPhone am Icon.
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|zuhause.webmanifest|icon-192.png|icon-512.png|apple-touch-icon.png).*)'],
};
