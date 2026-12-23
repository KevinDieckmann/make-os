// ─── MAKE OS — Tagesstart ───────────────────────────────────────────────────
// Einmal pro Tag, beim ersten Öffnen: alles frisch holen und den Morgen-Loop
// laufen lassen. Kevin soll morgens nichts anklicken müssen — er macht auf und
// weiß, wo er steht.
//
// GET  → Status: lief heute schon ein Tagesstart? Was fehlt noch?
// POST → führt ihn aus (Kalender auffrischen + Morgen-Loop) und merkt sich das.
// 28.09.: vorneweg die Angebote — gestellte nach „gültig bis“ → abgelaufen, mit Follow-up-Hinweis
// (lib/crm/angebot-server.ts `ablaufNachziehen`); vorher geschah das nur beim Lesen der Markttraktion.
// 28.09. spät (Paket C3): danach die Aufgaben-Serien — fällige wiederkehrende Listen und nachzuholende
// Serien-Aufgaben (lib/aufgaben/serie-server.ts), nur Haushalt des Inhabers oder Systemlauf.
// S1 (29.09.): kein Rückfall auf „kevin“ mehr (Regel 5) — die internen Hops tragen nur eine ausdrücklich benannte Person
// (`personStreng`), sonst laufen sie als Systemlauf. Der Kalender-Schritt liest nichts mehr aus dem Altweg
// /api/apple-calendar: er stößt den Abgleich an und zählt über `termineFuerZoe` (für die Person gefiltert).

import { jsonBegrenzt, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { NextResponse } from 'next/server';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { recentRuns } from '@/lib/agent-log';
import { resolveVitals, localDay } from '@/lib/vitals';
import { innenAdresse } from '@/lib/innen';
import { personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { termineFuerManni } from '@/lib/kalender/manni-sicht-server';
import { tagePlus } from '@/lib/zeit';
import { ablaufNachziehen } from '@/lib/crm/angebot-server';
import { imHaushaltOderSystemlauf, haushaltDesInhabers, inhaberSpeicher } from '@/lib/zugang/haushalt-inhaber';
import { tagesstartLaeuft } from '@/lib/manni/takt';
import { laufInArt } from '@/lib/instanz/laeufe';
import { aufgabenSerienNachziehen, papierkorbAufraeumen } from '@/lib/aufgaben/serie-server';
import { produktePapierkorbAufraeumen, crmPapierkorbAufraeumen } from '@/lib/crm/produkte-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** `laeuft` (09.10., Takt robust): Riegel „gestartet, noch nicht fertig“ — Tag + Beginn; `lastRun` am Ende löscht ihn. */
interface StartLog { lastRun?: string; laeuft?: { tag: string; seit: string }; /** 02.11.: gescheiterte Schritte des letzten Laufs (nur Tag, Zahl, Namen) — HOI. */ fehler?: import('@/lib/tagesstart/fehler').MorgenlaufFehler }

/** Was ist heute schon passiert und was fehlt? `person` = wer fragt (ohne: Systemlauf) — Läufe nur die eigenen + Systemläufe (08.10.). */
async function status(today: string, person: string | null) {
  const start = (await loadJson<StartLog>('tagesstart')) ?? {};
  // Vitalwerte nur der benannten Person (08.10., Regel 5) — der Systemlauf ohne Person prüft keine Werte (vorher: die einer festen Person).
  const vitals = person ? await resolveVitals(today, person) : null;
  const cal = await loadJson<{ at?: string }>('calendar-cache');
  const calAgeH = cal?.at ? (Date.now() - new Date(cal.at).getTime()) / 3_600_000 : null;
  const loops = await recentRuns(person, { agent: 'loop-morgen', limit: 5 });
  const loopHeute = loops.some(e => e.ts.slice(0, 10) === today);

  return {
    today,
    gelaufen: start.lastRun === today,
    loopHeute,
    vitalsHeute: vitals?.heute ?? null,
    vitalsStand: vitals?.stand ?? null,
    kalenderAlterStd: calAgeH == null ? null : Math.round(calAgeH),
    // Was Kevin noch selbst tun muss, damit die Zahlen von heute stimmen.
    offen: [
      vitals && !vitals.heute ? 'Morgen-Check: Whoop-Werte eintragen (/os/gesundheit)' : null,
      calAgeH == null || calAgeH > 12 ? 'Kalender auffrischen (/os/kalender öffnen)' : null,
    ].filter(Boolean) as string[],
  };
}

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  return NextResponse.json(await status(localDay(), zugang.person));
}

export async function POST(req: Request) {
  let body: { force?: boolean } = {};
  try { body = await jsonBegrenzt(req, JSON_GROSS); } catch { /* Aufruf ohne Body ist ok */ }
  const today = localDay();
  const st = await status(today, personStreng(req));

  // Schon gelaufen und kein ausdrücklicher Neustart → nichts doppelt tun.
  if (st.gelaufen && !body.force) {
    const letzte = (await recentRuns(personStreng(req), { agent: 'loop-morgen', limit: 1 }))[0];
    return NextResponse.json({ ...st, uebersprungen: true, loop: letzte?.payload ?? null });
  }

  // Riegel „läuft“ (09.10., Takt robust) — in EINER Sperre gesetzt: läuft der Morgenlauf heute schon (z. B. weil der Arbeiter nach einer
  // Zeitüberschreitung neu anstieß, der erste Lauf aber noch arbeitet), tut ein zweiter Start nichts doppelt. Nach
  // `TAGESSTART_LAEUFT_MIN` Minuten gilt ein nie beendeter Lauf als abgebrochen; `lastRun` am Ende löscht den Riegel.
  let schonLaeuft = false;
  await updateJson<StartLog>('tagesstart', cur => {
    schonLaeuft = tagesstartLaeuft(cur, today, new Date());
    return schonLaeuft ? (cur as StartLog) : { ...(cur ?? {}), laeuft: { tag: today, seit: new Date().toISOString() } };
  });
  if (schonLaeuft) return NextResponse.json({ ...st, uebersprungen: true, laeuft: true });

  const origin = innenAdresse(req);
  const schritte: { name: string; ok: boolean; info?: string }[] = [];
  // Interne Hops: Dienstschlüssel + die ausdrücklich benannte Person (Regel 7) — ohne Person ein Systemlauf, nie „kevin“.
  const person = personStreng(req);
  const dienst = { 'x-make-key': process.env.MAKE_OS_KEY ?? '', ...(person ? { 'x-make-person': person } : {}) };

  // 0) Angebote: Ablauf nach „gültig bis“ serverseitig nachziehen (ohne Netz, schreibt nur bei Bedarf, Protokoll „System“).
  try {
    const n = await ablaufNachziehen();
    schritte.push({ name: 'Angebote', ok: true, info: n ? `${n} abgelaufen — Follow-up „nachfassen oder Version 2“` : 'keins abgelaufen' });
  } catch (err) {
    schritte.push({ name: 'Angebote', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0b) Aufgaben-Serien: fällige wiederkehrende Listen anlegen, Serien-Aufgaben nachholen (ohne Netz, schreibt nur
  //     wenn fällig, höchstens eine neue Liste je Serie und Lauf, Protokoll „System“).
  try {
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Aufgaben-Serien', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const s = await aufgabenSerienNachziehen();
      const was = [s.listen ? `${s.listen} Liste${s.listen === 1 ? '' : 'n'}` : '', s.aufgaben ? `${s.aufgaben} Aufgabe${s.aufgaben === 1 ? '' : 'n'}` : ''].filter(Boolean).join(', ');
      schritte.push({ name: 'Aufgaben-Serien', ok: true, info: [was ? `angelegt: ${was}` : 'nichts fällig', ...s.hinweise].join(' · ') });
    }
  } catch (err) {
    schritte.push({ name: 'Aufgaben-Serien', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0c) Aufgaben-Papierkorb (29.09.): älter als 30 Tage → endgültig (samt Kette und Dateien), Protokoll „System“.
  try {
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Aufgaben-Papierkorb', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const p = await papierkorbAufraeumen();
      const was = [p.projekte ? `${p.projekte} Projekt${p.projekte === 1 ? '' : 'e'}` : '', p.aufgaben ? `${p.aufgaben} Aufgabe${p.aufgaben === 1 ? '' : 'n'}` : '', p.dateien ? `${p.dateien} Datei${p.dateien === 1 ? '' : 'en'}` : ''].filter(Boolean).join(', ');
      schritte.push({ name: 'Aufgaben-Papierkorb', ok: true, info: was ? `endgültig gelöscht: ${was}` : 'nichts älter als 30 Tage' });
    }
  } catch (err) {
    schritte.push({ name: 'Aufgaben-Papierkorb', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0d) Produkte-Papierkorb (04.10.): älter als 30 Tage und ohne Verweise → endgültig; mit Verweisen bleibt es im Papierkorb.
  if (laufInArt('produkte-papierkorb')) try { // 29.11.: nur voll/business (lib/instanz/laeufe.ts)
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Produkte-Papierkorb', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const p = await produktePapierkorbAufraeumen();
      schritte.push({ name: 'Produkte-Papierkorb', ok: true, info: p.produkte ? `endgültig gelöscht: ${p.produkte} Produkt${p.produkte === 1 ? '' : 'e'}` : 'nichts älter als 30 Tage' });
    }
  } catch (err) {
    schritte.push({ name: 'Produkte-Papierkorb', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0d2) Produkte · Leistungstreppe (10.10.): je aktivem Mandat alle zwei Wochen ein Vorschlag „Fortschritts-Report“ und einmal je erreichter
  //      Stufe „nächste Stufe anbieten“ — nur in den Freigabe-Stapel + Glocke, idempotent über die Marken im Bestand; verschickt wird nichts.
  if (laufInArt('produkte-fortschritt')) try { // 29.11.: nur voll/business (lib/instanz/laeufe.ts)
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Produkte: Fortschritt', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { treppeMorgenlauf } = await import('@/lib/crm/treppe-server');
      const t = await treppeMorgenlauf(today);
      const was = [t.reports ? `${t.reports} Report-Vorschl${t.reports === 1 ? 'ag' : 'äge'}` : '', t.stufen ? `${t.stufen}× nächste Stufe` : ''].filter(Boolean).join(', ');
      schritte.push({ name: 'Produkte: Fortschritt', ok: true, info: was ? `im Stapel: ${was}` : 'nichts fällig' });
    }
  } catch (err) {
    schritte.push({ name: 'Produkte: Fortschritt', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0d2a) Follow-up-Regeln (19.12., lib/crm/followup-regel-server.ts): fällige Stufen abarbeiten — Antworten erkennen (Regel endet), ohne Automatik bzw. bei
  //       Zweifel eine Karte zum Klick; gesendet wird nur der vorab freigegebene Text, nur im Sendefenster (sonst wartet die Stufe auf den Takt). Ohne KI.
  if (laufInArt('followup-regeln')) try {
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Follow-up-Regeln', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { regelnAbarbeiten } = await import('@/lib/crm/followup-regel-server');
      const f = await regelnAbarbeiten(new Date());
      const was = [f.gesendet ? `${f.gesendet} gesendet` : '', f.karten ? `${f.karten} als Karte` : '', f.beendet ? `${f.beendet} beendet` : '', f.wartet ? `${f.wartet} warten` : ''].filter(Boolean).join(', ');
      schritte.push({ name: 'Follow-up-Regeln', ok: true, info: was || 'nichts fällig' });
    }
  } catch (err) {
    schritte.push({ name: 'Follow-up-Regeln', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0d2b) Event-Nachfassen (24.10., Paket Ü 2): der Kern ist abgeleitet (Glocke „n Danke-Mails bereit“) — nur im Schatten eines überführten Prozesses meldet der
  //       Morgenlauf dem Vergleich, was die Glocke heute für die Events von gestern zeigt. Schreibt sonst nichts, wirft nie.
  if (laufInArt('event-nachfassen')) try { // 29.11.: nur voll/business (lib/instanz/laeufe.ts)
    if (await imHaushaltOderSystemlauf(req)) {
      const { nachfassLageMorgenlauf } = await import('@/lib/crm/nachfassen-server');
      const n = await nachfassLageMorgenlauf(today);
      if (n.gemeldet) schritte.push({ name: 'Event-Nachfassen (Vergleich)', ok: true, info: `${n.gemeldet} Glocke${n.gemeldet === 1 ? '' : 'n'} gemeldet` });
    }
  } catch (err) {
    schritte.push({ name: 'Event-Nachfassen (Vergleich)', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0d3) Fulfillment (10.10., FULFILLMENT_KONZEPT.md): Onboarding-Vorschläge, Nachsorge, Puls, Art.-14-Uhr — nur Vorschläge in den Stapel
  //      (+ Glocke), idempotent über Marken; verschickt, eingeladen oder gestartet wird nichts (lib/fulfillment/morgenlauf.ts → die drei Pakete).
  if (laufInArt('fulfillment')) try { // 29.11.: nur voll/business (lib/instanz/laeufe.ts)
    const h = (await imHaushaltOderSystemlauf(req)) ? await haushaltDesInhabers() : null;
    if (!h) schritte.push({ name: 'Fulfillment', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { fulfillmentMorgenlauf } = await import('@/lib/fulfillment/morgenlauf');
      const f = await fulfillmentMorgenlauf(h, today);
      schritte.push({ name: 'Fulfillment', ok: true, info: f.text });
    }
  } catch (err) {
    schritte.push({ name: 'Fulfillment', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0d4) Website-Eingänge (02.11., Prüfung A „Eingänge und Datenbasis“): was von der Website kam und nicht ankam — offene Eingangszeilen (Unterlage,
  //      Newsletter), Check-Leads ohne CRM, Bestellungen ohne Vorbereitung, Newsletter-Bestätigungen — noch einmal (idempotent), dazu die Glocke
  //      „Terminanfrage verfallen, ohne Reaktion“. Bleibt etwas offen: EINE neutrale Glocke an die Marketing-Verantwortliche.
  if (laufInArt('website-eingaenge')) try { // 29.11.: nur voll/business (lib/instanz/laeufe.ts)
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Website-Eingänge', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { websiteEingaengeNachholen } = await import('@/lib/oeffentlich/eingang-server');
      const w = await websiteEingaengeNachholen();
      const was = [w.nachgeholt ? `${w.nachgeholt} nachgeholt` : '', w.offen ? `${w.offen} weiter offen` : '', w.verfallen ? `${w.verfallen} Terminanfrage${w.verfallen === 1 ? '' : 'n'} verfallen` : ''].filter(Boolean).join(' · ');
      schritte.push({ name: 'Website-Eingänge', ok: !w.offen, info: was || 'alles angekommen' });
    }
  } catch (err) {
    schritte.push({ name: 'Website-Eingänge', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0e) CRM-Papierkorb der übrigen Listen (04.10., lib/crm/ablage.ts): Firmen, Mandate, Events, Segmente, Beiträge, Ausgaben,
  //     Kampagnen — älter als 30 Tage und ohne Verweise → endgültig; Events mit Kalender-Termin/Übergaben nur von Hand.
  if (laufInArt('crm-papierkorb')) try { // 29.11.: nur voll/business (lib/instanz/laeufe.ts)
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'CRM-Papierkorb', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const p = await crmPapierkorbAufraeumen();
      schritte.push({ name: 'CRM-Papierkorb', ok: true, info: p.eintraege ? `endgültig gelöscht: ${p.eintraege} Eintr${p.eintraege === 1 ? 'ag' : 'äge'}${p.bleiben ? ` · ${p.bleiben} mit Verweisen bleiben` : ''}` : p.bleiben ? `${p.bleiben} mit Verweisen bleiben im Papierkorb` : 'nichts älter als 30 Tage' });
    }
  } catch (err) {
    schritte.push({ name: 'CRM-Papierkorb', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0f) Gesellschaften-Papierkorb (04.10., Register): Einträge älter als 30 Tage → endgültig; eine Gesellschaft nur ohne Verweise.
  if (laufInArt('gesellschaften')) try { // 29.11.: nur voll/business (lib/instanz/laeufe.ts)
    const h = (await imHaushaltOderSystemlauf(req)) ? await haushaltDesInhabers() : null;
    if (!h) schritte.push({ name: 'Gesellschaften-Papierkorb', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { registerPapierkorbAufraeumen, vertragsErinnerungen } = await import('@/lib/gesellschaften/server');
      const p = await registerPapierkorbAufraeumen(h);
      schritte.push({ name: 'Gesellschaften-Papierkorb', ok: true, info: p.eintraege ? `endgültig gelöscht: ${p.eintraege} Eintr${p.eintraege === 1 ? 'ag' : 'äge'}` : 'nichts älter als 30 Tage' });
      // 04.10. Nachtrag: Erinnerung vor „kündigen bis“ (Aufgabe + Glocke, idempotent).
      const e = await vertragsErinnerungen(h);
      schritte.push({ name: 'Vertrags-Erinnerungen', ok: true, info: e.neu ? `${e.neu} neue Erinnerung${e.neu === 1 ? '' : 'en'}` : 'keine fällig' });
      // 10.10. Unternehmen › Schild: Papierkorb (30 Tage) und Erinnerungen (Pflichten, Abläufe, Marken/Versicherungen, Risiko-Runde) — idempotent.
      const schild = await import('@/lib/gesellschaften/schild-server');
      const sp = await schild.schildPapierkorbAufraeumen(h);
      const se = await schild.schildErinnerungen(h);
      await schild.schildVerlaufMerken(h); // 11.10.: Gesundheits-Verlauf — ein Punkt je Tag (Ton + vier Dimensionen), idempotent
      schritte.push({ name: 'Unternehmen › Schild', ok: true, info: [se.neu ? `${se.neu} neue Erinnerung${se.neu === 1 ? '' : 'en'}` : 'keine fällig', se.geschlossen ? `${se.geschlossen} erledigt` : '', se.umbenannt ? `${se.umbenannt} Titel nachgezogen` : '', sp.eintraege ? `Papierkorb: ${sp.eintraege} endgültig` : ''].filter(Boolean).join(' · ') });
    }
  } catch (err) {
    schritte.push({ name: 'Gesellschaften-Papierkorb', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0e1) Morgen-Briefing über der Welt (18.12., Vision Control B1): öffentliche Feeds holen (nur Titel/Link/Zeit/Quelle, 8 s je Feed),
  //      höchstens alle 3 h; optional Kurzsätze über das KI-Tor (Hintergrund-KI aus → keine). Gemeinsamer Lauf beider Instanz-Arten.
  try {
    const { briefingMorgenlauf } = await import('@/lib/welt-briefing/server');
    const w = await briefingMorgenlauf();
    schritte.push({ name: 'Welt-Briefing', ok: true, info: 'uebersprungen' in w ? w.uebersprungen : `${w.meldungen} Meldungen in ${w.kapitel} Kapiteln${w.fehler ? ` · ${w.fehler} Quelle${w.fehler === 1 ? '' : 'n'} nicht erreichbar` : ''}${w.ki ? ' · Sätze mit KI' : ''}` });
  } catch (err) {
    schritte.push({ name: 'Welt-Briefing', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0f0) Manni von selbst (14.12., MANNI_PLAN.md): die Runde „Was hängt“ als EINE Glocke je Person im Haushalt — nur Business, ohne KI,
  //      neutral (keine Titel/Namen), eine ungelesene je Person (Bezug `manni-runde`). Hängt nichts, meldet er nichts.
  if (laufInArt('manni-runde')) try {
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Manni: Was hängt', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { rundeMorgenlauf } = await import('@/lib/manni/runde-server');
      const n = await rundeMorgenlauf(today);
      schritte.push({ name: 'Manni: Was hängt', ok: true, info: n ? `${n} Glocke${n === 1 ? '' : 'n'}` : 'nichts hängt' });
    }
  } catch (err) {
    schritte.push({ name: 'Manni: Was hängt', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0f0b) Vertriebs-Assistenten (23.12., lib/manni/vertrieb-assist-server.ts): Glocke je hängendem eigenen Deal (je Deal und Woche einmal), Karten „wieder
  //       melden“ für eingeschlafene Leads (je Kontakt und Monat einmal), montags der Hinweis auf den Vertriebsbericht — ohne KI, nur Business, Texte neutral.
  if (laufInArt('manni-runde')) try {
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Manni: Vertrieb', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { vertriebMorgenlauf } = await import('@/lib/manni/vertrieb-assist-server');
      const v = await vertriebMorgenlauf(today);
      if (v.sperre) schritte.push({ name: 'Manni: Vertrieb', ok: true, info: `angehalten (${v.sperre})` });
      else schritte.push({ name: 'Manni: Vertrieb', ok: true, info: [v.deals ? `${v.deals} Deal-Warnung${v.deals === 1 ? '' : 'en'}` : 'kein Deal hängt neu', v.karten ? `${v.karten} Karte${v.karten === 1 ? '' : 'n'} „wieder melden“` : '', v.montag ? 'Montagsbericht angekündigt' : ''].filter(Boolean).join(' · ') });
    }
  } catch (err) {
    schritte.push({ name: 'Manni: Vertrieb', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0f1) Head of Recht (10.10., lib/recht): einmal je ISO-Woche der Recht-Check (Fristen 4 Wochen, Pflichten-Ampel, was fehlt, Datenschutz-Zähler —
  //      ohne Modell) mit Vorschlägen in den Stapel, und je Gesellschaft mit fälliger Runde die Vorbereitung der Risikorunde — idempotent, nur Vorschläge.
  if (laufInArt('head-recht')) try { // 29.11.: nur voll/business (lib/instanz/laeufe.ts)
    const h = (await imHaushaltOderSystemlauf(req)) ? await haushaltDesInhabers() : null;
    if (!h) schritte.push({ name: 'Head of Recht', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { rechtMorgenlauf } = await import('@/lib/recht/server');
      const r = await rechtMorgenlauf(h, today);
      const was = [r.check ? 'Recht-Check erstellt' : '', r.runden ? `Risikorunde vorbereitet (${r.runden})` : '', r.vorschlaege ? `${r.vorschlaege} Vorschl${r.vorschlaege === 1 ? 'ag' : 'äge'} im Stapel` : ''].filter(Boolean).join(' · ');
      schritte.push({ name: 'Head of Recht', ok: true, info: r.uebersprungen ? `übersprungen — ${r.uebersprungen}` : was || 'diese Woche schon geprüft' });
    }
  } catch (err) {
    schritte.push({ name: 'Head of Recht', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0f2) Mahnvorschläge (08.10., Rechnungen mit PDF): je fälliger Mahnstufe EINE Aufgabe (`mahn-<rechnung>-<stufe>`, idempotent, Titel ohne
  //      Betrag/Namen). Verschickt wird nichts — nur per Klick in Finanzen › Rechnungen & Zahlungen.
  try {
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Mahnvorschläge', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { mahnAufgabenNachziehen } = await import('@/lib/finanzen/rechnung/server');
      const m = await mahnAufgabenNachziehen();
      // Kreislauf Geld (29.10., B7): Ereignis „Rechnung überfällig“ je frisch fälliger Mahnstufe (einmal je Stufe) — nur Kennungen, wirft nie.
      const { ueberfaelligNachziehen } = await import('@/lib/finanzen/rechnung/kreislauf');
      const ue = await ueberfaelligNachziehen();
      // 02.11. (Prüfung C): ein gescheiterter Lauf ist ✕ — vorher stand „nichts fällig“ da.
      schritte.push({ name: 'Mahnvorschläge', ok: !m.fehler, info: [m.fehler ?? (m.neu ? `${m.neu} neue Mahn-Aufgabe${m.neu === 1 ? '' : 'n'}` : 'nichts fällig'), ue ? `${ue} Überfällig-Ereignis${ue === 1 ? '' : 'se'}` : ''].filter(Boolean).join(' · ') });
    }
  } catch (err) {
    schritte.push({ name: 'Mahnvorschläge', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0f3) Rechnungen vorbereiten (29.10., Kevin: „der Morgenlauf legt den Rechnungs-ENTWURF automatisch an + Aufgabe ‚Rechnung prüfen & stellen‘“): je aktivem
  //      Mandat höchstens EIN Entwurf für die fällige Rate bzw. den fälligen Leistungsmonat — nur ab dem Monat des ersten Laufs, je Mandat und Monat einmal.
  //      Gestellt wird nie (Klick im Editor). Stellschraube unter Finanzen › Rechnungen & Zahlungen (Vorgabe an).
  try {
    const h = (await imHaushaltOderSystemlauf(req)) ? await haushaltDesInhabers() : null;
    if (!h) schritte.push({ name: 'Rechnungen vorbereiten', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { rechnungenVorbereiten } = await import('@/lib/finanzen/rechnung/kreislauf');
      const v = await rechnungenVorbereiten(h, today);
      // 02.11. (Prüfung C): übersprungene Mandate mit Grund (nur Zahl je Grund — keine Namen) und die Hinweis-Aufgaben (Gesellschaft wählen, wiederholt gescheitert).
      const gruende = Array.from((v.gruende ?? []).reduce((mm, g) => mm.set(g.grund, (mm.get(g.grund) ?? 0) + 1), new Map<string, number>()).entries()).map(([g, n]) => `${n}× ${g}`);
      schritte.push({ name: 'Rechnungen vorbereiten', ok: true, info: v.aus ? 'ausgeschaltet' : [v.entwuerfe ? `${v.entwuerfe} Entwurf${v.entwuerfe === 1 ? '' : 'e'} angelegt` : 'nichts fällig', v.aufgaben ? `${v.aufgaben} Aufgabe${v.aufgaben === 1 ? '' : 'n'}` : '', v.uebersprungen ? `${v.uebersprungen} übersprungen${gruende.length ? ` (${gruende.join('; ')})` : ''}` : '', v.hinweisAufgaben ? `${v.hinweisAufgaben} Hinweis-Aufgabe${v.hinweisAufgaben === 1 ? '' : 'n'}` : ''].filter(Boolean).join(' · ') });
    }
  } catch (err) {
    schritte.push({ name: 'Rechnungen vorbereiten', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0f4) Mandate: Laufzeit abgelaufen (02.11., Prüfung C) — aktiv, Ende vorbei, niemand hat verlängert oder beendet → EINE Aufgabe je Mandat und Ende
  //      (idempotent). Steht an und Glocke zeigen dasselbe abgeleitet, bis entschieden ist.
  try {
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Mandate: Laufzeit', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { laufzeitAufgabenNachziehen } = await import('@/lib/finanzen/rechnung/kreislauf');
      const l = await laufzeitAufgabenNachziehen(today);
      schritte.push({ name: 'Mandate: Laufzeit', ok: !l.fehler, info: l.fehler ?? (l.neu ? `${l.neu} Mandat${l.neu === 1 ? '' : 'e'}: Laufzeit abgelaufen — Aufgabe angelegt` : 'nichts abgelaufen') });
    }
  } catch (err) {
    schritte.push({ name: 'Mandate: Laufzeit', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0g) Kapazität deaktivierter Team-Personen (DSGVO-Nachtrag 04.10.): 30 Tage nach dem Deaktivieren Grundwert, Urlaub/Blöcke,
  //     Zuweisungen und Einwilligung löschen (idempotent, Protokoll „System“); alte Einträge ohne Zeitpunkt bekommen „jetzt“.
  if (laufInArt('kapazitaet-aufraeumen')) try { // 29.11.: nur voll/business (lib/instanz/laeufe.ts)
    const h = (await imHaushaltOderSystemlauf(req)) ? await haushaltDesInhabers() : null;
    if (!h) schritte.push({ name: 'Kapazität deaktivierter Personen', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { kapaDeaktivierteAufraeumen } = await import('@/lib/kapazitaet/server');
      const k = await kapaDeaktivierteAufraeumen(h);
      // 05.10. (DSGVO-Grundlagen): auch die Kapazitätsdaten entfernter Konten (vorher ohne Löschfrist).
      const { kapaEntfernteKontenAufraeumen } = await import('@/lib/kapazitaet/server');
      const e = await kapaEntfernteKontenAufraeumen(h);
      const was = [k.personen ? `gelöscht: Kapazität von ${k.personen} Person${k.personen === 1 ? '' : 'en'}` : '', e.personen ? `entfernte Konten: ${e.personen}` : '', k.gestempelt ? `Frist begonnen für ${k.gestempelt}` : ''].filter(Boolean).join(' · ');
      schritte.push({ name: 'Kapazität deaktivierter Personen', ok: true, info: was || 'nichts fällig' });
    }
  } catch (err) {
    schritte.push({ name: 'Kapazität deaktivierter Personen', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0h) Wochenplan festhalten (Kevin 05.10.): montags bzw. beim ersten Lauf der Woche den Plan je Person ablegen — Grundlage der
  //     echten Plan-Treue „geplant vs. Ist“ (lib/kapazitaet/plan.ts). Idempotent; Wochen älter als 24 Monate fallen weg.
  if (laufInArt('wochenplan-festhalten')) try { // 29.11.: nur voll/business (lib/instanz/laeufe.ts)
    const h = (await imHaushaltOderSystemlauf(req)) ? await haushaltDesInhabers() : null;
    if (!h) schritte.push({ name: 'Wochenplan festhalten', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { kapaPlanFesthalten } = await import('@/lib/kapazitaet/server');
      const p = await kapaPlanFesthalten(h, today);
      const was = [p.neu ? `Woche ab ${p.woche.slice(8, 10)}.${p.woche.slice(5, 7)}. festgehalten (${p.personen} Person${p.personen === 1 ? '' : 'en'})` : 'diese Woche schon festgehalten', p.entfernt ? `${p.entfernt} alte Woche${p.entfernt === 1 ? '' : 'n'} gelöscht` : ''].filter(Boolean).join(' · ');
      schritte.push({ name: 'Wochenplan festhalten', ok: true, info: was });
    }
  } catch (err) {
    schritte.push({ name: 'Wochenplan festhalten', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0h1) Wochenvorschlag bereitlegen (Planung mit Manni, 31.10.): montags bzw. beim ersten Lauf der Woche je Person den Vorschlag der Woche rechnen und
  //      ABLEGEN — nichts in den Kalender (das geschieht erst auf den Klick der Person) — plus EINE neutrale Meldung. Regelwerk, keine KI; idempotent.
  try {
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Wochenvorschlag bereitlegen', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { wochenvorschlaegeBereitlegen } = await import('@/lib/planung/wochenvorschlag-server');
      const w = await wochenvorschlaegeBereitlegen();
      schritte.push({ name: 'Wochenvorschlag bereitlegen', ok: true, info: w.neu ? `für ${w.neu} Person${w.neu === 1 ? '' : 'en'} bereitgelegt` : 'diese Woche schon bereit' });
    }
  } catch (err) {
    schritte.push({ name: 'Wochenvorschlag bereitlegen', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0h2) Routinen-Blöcke (Routinen 2, 10.10.): je Person die eigenen Routinen mit „Kalender-Block“ für die nächsten zwei Wochen nachziehen
  //      (lib/planung/routinen-takt.ts — feste UIDs, idempotent; entfernt nur eigene, künftige Blöcke). Ohne Kalender bleibt alles, wie es ist.
  try {
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Routinen-Blöcke', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const [{ alleSpeicher }, { routineBloeckeAbgleichen }] = await Promise.all([import('@/lib/zugang/konten'), import('@/lib/planung/routinen-takt')]);
      let an = 0, weg = 0;
      const fehler: string[] = [];
      for (const p of await alleSpeicher()) {
        const r = await routineBloeckeAbgleichen(p, new Date()).catch(e => ({ angelegt: 0, entfernt: 0, fehler: e instanceof Error ? e.message : 'Fehler' }));
        an += r.angelegt; weg += r.entfernt;
        if (r.fehler) fehler.push(r.fehler);
      }
      schritte.push({ name: 'Routinen-Blöcke', ok: !fehler.length, info: [an ? `${an} angelegt` : '', weg ? `${weg} entfernt` : '', fehler[0] ?? ''].filter(Boolean).join(' · ') || 'nichts zu tun' });
    }
  } catch (err) {
    schritte.push({ name: 'Routinen-Blöcke', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 0i) Einrichtung festhalten (Onboarding B10, Update 2): je Konto im Haushalt die Schritte mit Prüfung merken, die gerade fertig sind —
  //     fällt einer später auf Rot, zeigt die Karte auf Heute „braucht dich“ (lib/onboarding-status.ts `einrichtungFesthalten`). Nur
  //     Kennungen und Tage, idempotent; Lesen (GET /api/onboarding) schreibt nie.
  try {
    if (!(await imHaushaltOderSystemlauf(req))) schritte.push({ name: 'Einrichtung festhalten', ok: false, info: 'nur im Haushalt des Inhabers' });
    else {
      const { einrichtungFesthalten } = await import('@/lib/onboarding-status');
      const e = await einrichtungFesthalten(today);
      schritte.push({ name: 'Einrichtung festhalten', ok: true, info: e.neu ? `${e.neu} Schritt${e.neu === 1 ? '' : 'e'} neu grün` : 'nichts Neues' });
    }
  } catch (err) {
    schritte.push({ name: 'Einrichtung festhalten', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 1) Kalender auffrischen — nur wenn er wirklich alt ist. Der osascript-Read
  //    ist zäh (bis ~55s), das muss nicht jeden Morgen sein.
  if (st.kalenderAlterStd == null || st.kalenderAlterStd > 12) {
    try {
      // Nur auffrischen (iCloud-Abgleich bzw. Mac-Lesen) — der Inhalt wird hier nicht gelesen. Gezählt wird über den EINEN
      // Lesepfad für Personen (`termineFuerZoe`: privat/Gesundheit der anderen nur „Belegt“).
      const r = await fetch(`${origin}/api/apple-calendar?refresh=1`, { headers: dienst, signal: AbortSignal.timeout(75_000) });
      await r.body?.cancel().catch(() => {});
      const n = r.ok && person ? (await termineFuerManni(person, today, tagePlus(today, 21))).termine.length : null;
      schritte.push({ name: 'Kalender', ok: r.ok, info: !r.ok ? 'Zugriff fehlt' : n !== null ? `${n} Termine` : 'aufgefrischt' });
    } catch {
      schritte.push({ name: 'Kalender', ok: false, info: 'zu langsam — letzter Stand bleibt' });
    }
  } else {
    schritte.push({ name: 'Kalender', ok: true, info: `Stand ${st.kalenderAlterStd} Std. — frisch genug` });
  }

  // 2) Die volle Kette: Postfächer → Termine → Aufgaben → Lage → Wächter →
  //    Ausrichtung. Ersetzt den einzelnen Morgen-Loop — der Tagesstart IST
  //    jetzt der Einstieg in den Tageslauf.
  let loop: unknown = null;
  try {
    // 09.10. (Takt robust): der Tageslauf rechnet im Systemlauf ohnehin für den Inhaber (`laufPerson`) — er bekommt ihn jetzt auch als
    // Person, sonst übersprang er die Post („ohne Person keine Post“). Post nur der eigenen Person; nie ein fester Name.
    const fuer = person ?? (await inhaberSpeicher());
    const r = await fetch(`${origin}/api/tageslauf`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...dienst, ...(fuer ? { 'x-make-person': fuer } : {}) },
      body: JSON.stringify({ art: 'voll' }),
      signal: AbortSignal.timeout(240_000),
    });
    const d = await r.json();
    const lauf = d.lauf as { ausrichtung?: Record<string, unknown>; alarm?: string; schritte?: { name: string; stand: string; kurz: string }[] } | undefined;
    loop = lauf?.ausrichtung ? { ...lauf.ausrichtung, alarm: lauf.alarm } : null;
    schritte.push({ name: 'Tageslauf (volle Kette)', ok: !!lauf?.ausrichtung, info: lauf?.schritte?.map(x => x.name).join(' → ') });
  } catch (err) {
    schritte.push({ name: 'Tageslauf', ok: false, info: err instanceof Error ? err.message : 'Fehler' });
  }

  // 2b) Prozesse „nach dem Morgen-Loop“ (21.10., C1, N11): hier endet der Morgen (der Tageslauf oben) — einer je Prozess und Tag (Schlüssel mit dem Tag).
  if (laufInArt('prozesse')) try { // 29.11.: nur voll/business (lib/instanz/laeufe.ts)
    const n = await (await import('@/lib/prozesse/lauf-server')).prozesseNachLoop('morgen', { person });
    if (n) schritte.push({ name: 'Prozesse nach dem Morgen-Loop', ok: true, info: `${n} gestartet` });
  } catch {
    schritte.push({ name: 'Prozesse nach dem Morgen-Loop', ok: false });
  }

  // 3) Performance-Schnappschuss — nur so entsteht ein Verlauf.
  try {
    await fetch(`${origin}/api/performance`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...dienst }, body: '{}', signal: AbortSignal.timeout(20_000) });
    schritte.push({ name: 'Index', ok: true });
  } catch {
    schritte.push({ name: 'Index', ok: false });
  }

  // 02.11. (Prüfung C): gescheiterte Schritte wirken nicht mehr wie Erfolg — EINE Glocke je Tag an den Haushalt des Inhabers und der Zähler für den HOI.
  const { morgenlaufFehler, morgenlaufFehlerMelden } = await import('@/lib/tagesstart/fehler');
  const fehler = morgenlaufFehler(today, schritte);
  await morgenlaufFehlerMelden(today, fehler);
  await updateJson<StartLog>('tagesstart', () => ({ lastRun: today, ...(fehler ? { fehler } : {}) }));

  return NextResponse.json({ ...(await status(today, person)), schritte, loop });
}
