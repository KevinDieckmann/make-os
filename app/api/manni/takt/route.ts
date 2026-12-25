// ─── MAKE OS — Der Takt (Route) ─────────────────────────────────────────────
// GET  zeigt, was gerade fällig wäre — ohne etwas zu tun.
// POST reiht das Fällige in die Warteschlange ein.
//
// Der Arbeiter fragt jede Minute, der Browser alle paar Minuten als Rückfall.
// Beides zusammen erzeugt nichts doppelt: die Fälligkeit kommt aus dem echten
// Zustand, und die Warteschlange lässt denselben Auftrag nur einmal offen.
// S1 #16 (29.09.): nur der Dienstweg (Arbeiter) oder eine Sitzung im Haushalt des Inhabers — vorher konnte jedes
// angemeldete Konto (auch ohne Haushalt) den Takt anstoßen und damit Abgleich, Sicherung und Aufträge auslösen.

import { herzschlag } from '@/lib/hoi/innen';
import { NextResponse } from 'next/server';
import { faellig } from '@/lib/manni/takt';
import { reihe } from '@/lib/manni/auftraege';
import { alleSichten } from '@/lib/business/speicher';
import { kalenderJobsImTakt } from '@/lib/kalender/takt-jobs';
import { crmSignaleImTakt } from '@/lib/crm/signale-server';
import { gmailJobsImTakt } from '@/lib/gmail/takt';
import { postfachJobsImTakt } from '@/lib/postfach/takt';
import { whatsappJobsImTakt } from '@/lib/whatsapp/takt';
import { whoopJobsImTakt } from '@/lib/whoop/takt';
import { manniWhatsappJobsImTakt } from '@/lib/manni-whatsapp/takt';
import { laufInArt } from '@/lib/instanz/laeufe';
import { localDay } from '@/lib/zeit';
import { istDienst } from '@/lib/zugang/dienst';
import { imHaushaltDesInhabers, KARTEI_GESPERRT } from '@/lib/zugang/haushalt-inhaber';

/** Darf diese Anfrage den Takt sehen/anstoßen? Dienstweg (mit oder ohne Person) oder Haushalt des Inhabers. */
async function taktErlaubt(req: Request): Promise<boolean> {
  return istDienst(req) || !!(await imHaushaltDesInhabers(req));
}
const TAKT_GESPERRT = () => NextResponse.json({ ...KARTEI_GESPERRT, error: KARTEI_GESPERRT.fehler }, { status: 403 });

/** Business-Index: einmal am Tag festhalten (Verlauf, Trend, Ampel-Wechsel, MRR für die NRR) — auch ohne offene Seite. */
let businessTag = '';
async function businessTagesstand() {
  const heute = localDay();
  if (businessTag === heute) return;
  businessTag = heute;
  await alleSichten(heute).catch(() => { businessTag = ''; });
}


export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!(await taktErlaubt(req))) return TAKT_GESPERRT();
  // ?in=<Minuten> schaut voraus, ohne etwas zu tun — so lässt sich prüfen, ob
  // der Takt später wirklich anspringt, statt darauf zu warten.
  const vor = Number(new URL(req.url).searchParams.get('in')) || 0;
  const jetzt = new Date(Date.now() + Math.max(0, Math.min(24 * 60, vor)) * 60_000);
  const dran = await faellig(jetzt);
  return NextResponse.json({
    ok: true,
    zeitpunkt: jetzt.toISOString(),
    faellig: dran.map(f => ({ id: f.id, grund: f.grund, name: f.auftrag.name, auftrag: f.auftrag.auftrag })),
  });
}

export async function POST(req: Request) {
  if (!(await taktErlaubt(req))) return TAKT_GESPERRT();
  // Herzschlag nur vom Arbeiter (Dienstweg) — der Browser stößt den Takt als Rückfall auch an; sein Anstoß hielt das Lagebild „Arbeiter“ grün
  // und Agenten-Läufe warteten unsichtbar, obwohl niemand die Warteschlange abholt (Durchstich 09.10.).
  if (istDienst(req)) void herzschlag();
  // Brain-Index alle 30 Minuten leise mit dem Vault abgleichen (27.09.; erst 10, seit der Tempo-Prüfung 30 — der Lauf
  // liest alle Notizen und rechnet synchron in SQLite) — nie blockierend.
  void import('@/lib/brain/index').then(ix => ix.indexFrischHalten(30)).catch(() => {});
  // Kalender (U1 M4): höchstens EIN iCloud-Job je Takt, gestaffelt — Abgleich (alle 5 Min., seit 27.09.: Manni, Morgenlauf
  // und Heute lesen den Stand auch ohne offene Seite), sonst die Tagessicherung (R-K1 #K5, 03:00–05:00, frühestens 30 Min.
  // nach dem Start), sonst der Event-Spiegel (K6a, alle 30 Min.; U1 B3: nur eigene, künftige Termine, Absagen → Glocke).
  // Nie blockierend; Fehler als eine Zeile `[kalender-sicherung] …` / `[spiegel] …` (lib/kalender/takt-jobs.ts).
  const kalenderJob = await kalenderJobsImTakt().catch(() => 'wartet' as const);
  // CRM-Signale (09.10., Takt robust): vergangene Termine → Verlauf und „letzter Kontakt“ — vorher nur, wenn jemand die Markttraktion
  // öffnete. Gestaffelt wie die Kalender-Jobs: nur, wenn dieser Takt keinen iCloud-Job hat und iCloud nicht pausiert; alle 10 Min.
  // Systemlauf ohne KI, nie blockierend (lib/crm/signale-server.ts).
  if (laufInArt('crm-signale')) void crmSignaleImTakt(kalenderJob).catch(() => {});
  // Gmail (03.10.): Abgleich je verbundener Person (alle 2 Min., mit Push alle 15) — nie blockierend, Fehler als eine Zeile `[gmail] …`.
  if (laufInArt('gmail')) void gmailJobsImTakt().catch(() => {});
  // Inbox 2 (06.10.): IMAP-Postfächer je Person (alle 2 Min., mit IDLE alle 15 + sofort bei neuer Post) — nie blockierend, `[postfach] …`.
  if (laufInArt('postfach')) void postfachJobsImTakt().catch(() => {});
  // WhatsApp (07.10.): Medien nachladen, die der Webhook nicht laden konnte, und Dateien ohne Nachricht entfernen — ohne Einrichtung nichts.
  if (laufInArt('whatsapp')) void whatsappJobsImTakt().catch(() => {});
  // Kampagnen-Motor (31.10., lib/crm/kampagnen-motor.ts): Sequenzen fortschreiben, Rückfluss (nach dem Postfach-Abgleich), gedrosselter Versand
  // freigegebener Stapel, Willkommensstrecke — alle 2 Min., ein Lauf je Prozess, nie blockierend.
  if (laufInArt('kampagnen-motor')) void import('@/lib/crm/kampagnen-motor').then(m => m.motorImTakt()).catch(() => {});
  // Follow-up-Regeln (19.12., lib/crm/followup-regel-server.ts): fällige Stufen mit vorab freigegebenem Text — höchstens alle 5 Min., ein Lauf je Prozess,
  // ohne Modell; nur mit dem Instanz-Schalter und allen Leitplanken wird gesendet, sonst Karte zum Klick. Nie blockierend.
  if (laufInArt('followup-regeln')) void import('@/lib/crm/followup-regel-server').then(m => m.followupRegelnImTakt()).catch(() => {});
  // WHOOP je Person (08.10.): Abgleich stündlich (mit Webhooks alle 6 h) — nie blockierend, Fehler als eine Zeile `[whoop] …`.
  if (laufInArt('whoop')) void whoopJobsImTakt().catch(() => {});
  // Brevo (13.11., Paket A): Kennzahlen stündlich holen (nur Summen) — ohne Schlüssel nichts, nie blockierend, Fehler als eine Zeile `[brevo] …`.
  if (laufInArt('brevo')) void import('@/lib/brevo/takt').then(m => m.brevoJobsImTakt()).catch(() => {});
  // Social (27.10., „voll automatisiert“): veröffentlichen, was die Leitplanken erlauben (nur mit Verbindung), Redaktions-Agent alle 6 h
  // (6–22 Uhr, nur Kanäle mit eingeschaltetem Agenten), Zahlen einmal am Tag — nie blockierend (lib/social/takt.ts).
  if (laufInArt('social')) void import('@/lib/social/takt').then(m => m.socialJobsImTakt()).catch(() => {});
  // Manni auf WhatsApp (08.10.): liegen gebliebene Nachrichten an Manni verarbeiten, Sprachnachrichten nach 30 Tagen löschen — ohne Einrichtung nichts.
  void manniWhatsappJobsImTakt().catch(() => {});
  // Schlaf-Hilfe (09.10.): Abend-Erinnerung zur Schlafenszeit je Person mit eingeschalteter Erinnerung und Einwilligung (a) — einmal je Tag
  // (Riegel im eigenen Bestand), Glocke immer, Handy nur auf Wunsch, beides neutral. Ohne KI, nie blockierend (lib/gesundheit/alltag-server.ts).
  if (laufInArt('schlaf')) void import('@/lib/gesundheit/alltag-server').then(m => m.schlafJobsImTakt()).catch(() => {});
  // 24.12.: Reha-Erinnerungen (Übungen · Check-in · Termin morgen) — nur Glocke an die Person selbst, Riegel je Art und Tag.
  if (laufInArt('schlaf')) void import('@/lib/gesundheit/reha-server').then(m => m.rehaErinnerungenImTakt()).catch(() => {});
  // Routinen 2 (10.10.): Erinnerungen aufs Handy — nur mit der Einstellung der Person und Einwilligung (a), neutral, einmal je Routine und Uhrzeit
  // (Riegel im eigenen Bestand). Die Glocke leitet ohne Takt ab. Ohne KI, nie blockierend (lib/planung/routinen-takt.ts).
  void import('@/lib/planung/routinen-takt').then(m => m.routinenErinnerungenImTakt()).catch(() => {});
  // Inbox (10.10., Roadmap Phase 1): Aufgaben-Vorschläge aus Mails/WhatsApp — Regelwerk ohne Modell, je Person höchstens alle 15 Min., nur
  // eigene Gespräche bzw. Team-Gespräche, um die sie sich kümmert; nur in den EIGENEN Freigabe-Stapel (lib/inbox/aufgaben-vorschlag-server.ts).
  if (laufInArt('inbox-vorschlaege')) void import('@/lib/inbox/aufgaben-vorschlag-server').then(m => m.inboxVorschlaegeImTakt()).catch(() => {});
  // Prozesse (21.10., C1 „Laufen intern“): der Motor im Takt — Ereignisse (eigener Cursor), Zeitpläne, Wecker, feste Wache (Art. 18/Werbesperre), bereite
  // Läufe voran. Ohne veröffentlichte Prozesse nichts; wartende Läufe kosten nichts. Regel-Schritte laufen nachts, Agenten-Schritte warten bis 7 Uhr.
  // Nie blockierend, wirft nie (lib/prozesse/lauf-server.ts).
  if (laufInArt('prozesse')) void import('@/lib/prozesse/lauf-server').then(m => m.prozesseImTakt()).catch(() => {});
  // Website-Eingänge (02.11., Prüfung A): offene Eingangszeilen nachholen, verfallene Terminanfragen melden — höchstens alle 15 Minuten.
  if (laufInArt('website-eingaenge')) void import('@/lib/oeffentlich/eingang-server').then(m => m.eingaengeImTakt()).catch(() => {});
  // Manni-Auslöser (22.12.): Termin-Push, Angebot → Follow-up-Regel-Karte, Antwort → Deal-Karte, Website-Lead → Antwort-Karte. Ohne Modell, nur Karten/Meldungen,
  // fail-closed (Not-Aus, Budget, unlesbar), nur Business (laufInArt, LAEUFE_NUR_BUSINESS), höchstens alle 5 Minuten (lib/manni/ausloeser-server.ts).
  if (laufInArt('manni-ausloeser')) void import('@/lib/manni/ausloeser-server').then(m => m.manniAusloeserImTakt()).catch(() => {});
  // Kennzahl-Wächter (25.12., lib/manni/waechter-server.ts): „Sag mir Bescheid, wenn …“ — höchstens stündlich, ohne Modell; meldet nur beim Umschlagen, Not-Aus hält an.
  if (laufInArt('manni-waechter')) void import('@/lib/manni/waechter-server').then(m => m.waechterImTakt()).catch(() => {});
  // Meeting-Automatik (23.12.): gespeicherte Protokolle an eigenen Business-Terminen über gespraech_auswerten im Hintergrund auswerten → Karten im Stapel,
  // nichts gesendet; Hintergrund-KI je Person, fail-closed, idempotent je Protokoll, höchstens alle 15 Minuten (lib/manni/meeting-automatik-server.ts).
  if (laufInArt('meeting-auswertung')) void import('@/lib/manni/meeting-automatik-server').then(m => m.meetingAuswertungImTakt()).catch(() => {});
  // Instanz-Art (27.11., lib/instanz/laeufe.ts): jeder Lauf oben nur in den Arten, zu denen er gehört.
  if (laufInArt('business-tagesstand')) void businessTagesstand();
  // Agenten (Härtetest 09.10.): verwaiste Läufe („läuft“ ohne Prozess nach einem Neustart, „wartet“ auf einen aufgegebenen Auftrag) enden
  // sichtbar mit „fehler“ und einer Glocke — nie „läuft“ für immer. Nie blockierend.
  void import('@/lib/agenten/delegation').then(m => m.verwaisteLaeufeAufraeumen()).catch(() => {});
  // Ereignisse (09.10., E1): Cursor je Konsument nachziehen, BEVOR eingereiht wird — erledigt ist ein Ereignis erst, wenn sein Auftrag in der
  // Warteschlange steht (GET schaut nur voraus und schreibt nie). Wirft nie.
  await import('@/lib/ereignisse/takt').then(m => m.ereignisCursorNachziehen()).catch(() => {});
  const dran = await faellig();
  if (!dran.length) return NextResponse.json({ ok: true, eingereiht: 0 });
  const { angelegt, schonDa, abgelehnt } = await reihe(dran.map(f => f.auftrag));
  // Überführung (Paket Ü 2): der alte Weg der Power Hour meldet dem Schatten-Vergleich, was er wirklich eingereiht hat — nur hier (GET meldet nie). Wirft nie.
  if (laufInArt('head-sales')) await import('@/lib/heads/takt').then(m => m.powerHourEingereihtMelden(angelegt)).catch(() => {});
  return NextResponse.json({
    ok: true,
    eingereiht: angelegt.length,
    schonDa,
    // Warteschlange voll (09.10.): abgelehnt statt gekürzt — der Head of IT zeigt es rot.
    ...(abgelehnt ? { abgelehnt } : {}),
    was: dran.map(f => `${f.id} (${f.grund})`),
  });
}
