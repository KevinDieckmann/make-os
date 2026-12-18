// Gmail-Oberfläche (serverseitig gerendert, ohne Browser): Fremdtext wird nie als HTML eingefügt, Links nur http(s) mit rel=noopener,
// die Verbinden-Karte kennt ihre drei Zustände, die Inbox kennt Gmail als Quelle ohne die gemeinsame Manni-Einstufung.
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { GmailText } from '@/components/os/inbox/GmailText';
import { GmailVerbinden, type GmailMeta } from '@/components/os/inbox/GmailVerbinden';
import { BETREIBER_RICHTET_EIN } from '@/lib/betrieb/betreiber';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const quelle = (d: string) => readFileSync(path.resolve(__dirname, '..', d), 'utf8');

describe('GmailText — Fremdtext ist Text', () => {
  it('HTML im Text wird maskiert, nie eingefügt; Links nur http(s) mit rel, nie javascript:', () => {
    const m = html(createElement(GmailText, { text: 'Hallo <img src=x onerror=alert(1)> <script>alert(2)</script>\nhttps://x.example.invalid/pfad?a=1&b=2, javascript:alert(3)' }));
    expect(m).not.toMatch(/<img|<script/);
    expect(m).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(m).toContain('<a href="https://x.example.invalid/pfad?a=1&amp;b=2" target="_blank" rel="noopener noreferrer nofollow"');
    expect(m).not.toMatch(/href="javascript/);
    expect((m.match(/<a /g) ?? []).length).toBe(1);
  });
  it('Hinweise: nicht geladene Bilder (Tracking) und gekürzter Text', () => {
    expect(html(createElement(GmailText, { text: 'x', bilder: 3 }))).toContain('3 Bilder aus der Mail wurden nicht geladen');
    expect(html(createElement(GmailText, { text: 'x', bilder: 1 }))).toContain('1 Bild aus der Mail wurde nicht geladen');
    expect(html(createElement(GmailText, { text: 'x', gekuerzt: true }))).toContain('gekürzt');
    expect(html(createElement(GmailText, { text: 'nur Text' }))).not.toContain('nicht geladen');
  });
});

describe('GmailVerbinden — die Zustände', () => {
  const noop = () => undefined;
  const meta = (x: Partial<GmailMeta>): GmailMeta => ({ konfiguriert: true, verbunden: false, bereit: false, ...x });
  it('nicht eingerichtet: ein neutraler Satz, kein Knopf — die Anleitung (Repo-Dokument) nur in der Betreiber-Instanz', () => {
    // Seit 15.10. (Abnahme 2 A2): Betreiber-Texte nur in der Betreiber-Instanz (`useBetreiber`, der Server entscheidet). Ohne Antwort — hier
    // serverseitig gerendert, also „noch unbekannt“ — steht der neutrale Satz, nie ein Dateiname.
    const m = html(createElement(GmailVerbinden, { meta: meta({ konfiguriert: false }), onGeaendert: noop, meldung: noop }));
    expect(m).toContain(BETREIBER_RICHTET_EIN);
    expect(m).not.toContain('GOOGLE_GMAIL_EINRICHTEN.md');
    expect(m).not.toContain('<button');
    // In der Betreiber-Instanz bleibt der Verweis auf die Anleitung — nur hinter dem Tor.
    expect(quelle('components/os/inbox/GmailVerbinden.tsx')).toMatch(/betreiber \? '[^']*GOOGLE_GMAIL_EINRICHTEN\.md/);
  });
  it('nicht verbunden: Karte mit „Gmail verbinden“ und ehrlichem Text (was MAKE OS darf — und was nicht)', () => {
    const m = html(createElement(GmailVerbinden, { meta: meta({}), onGeaendert: noop, meldung: noop }));
    expect(m).toContain('Gmail verbinden');
    expect(m).toMatch(/Gesendet wird nur, wenn du auf „Senden“ klickst/);
    expect(m).toMatch(/nicht das endgültige Löschen/);
    const getrennt = html(createElement(GmailVerbinden, { meta: meta({ getrennt: { grund: 'widerrufen' } }), onGeaendert: noop, meldung: noop }));
    expect(getrennt).toContain('Neu verbinden'); expect(getrennt).toContain('widerrufen');
  });
  it('verbunden: Statuszeile (maskiert), Abgleich, Push, „Jetzt abgleichen“ und „Gmail ausschalten“ — nie ein Token', () => {
    const m = html(createElement(GmailVerbinden, { meta: meta({ verbunden: true, bereit: true, konto: 'k***@makeinnovation.de', abgleich: { vorMin: 3, veraltet: false }, push: 'aktiv' }), onGeaendert: noop, meldung: noop }));
    expect(m).toContain('k***@makeinnovation.de');
    expect(m).toContain('vor 3 Min.');
    expect(m).toContain('Push aktiv');
    expect(m).toContain('Jetzt abgleichen'); expect(m).toContain('Gmail ausschalten');
    const alt = html(createElement(GmailVerbinden, { meta: meta({ verbunden: true, bereit: true, konto: 'k***@x.de', abgleich: { vorMin: 90, veraltet: true, fehler: 'Google bittet um Pause' }, push: 'aus' }), onGeaendert: noop, meldung: noop }));
    expect(alt).toContain('(veraltet)'); expect(alt).toContain('alle 2 Minuten'); expect(alt).toContain('Google bittet um Pause');
  });
});

describe('Inbox 2: Antworten und Gespräch (alle Quellen, auch Gmail)', () => {
  it('Antworten sendet nur der Einzelklick — im Editor kein automatisches Senden, Verwerfen fragt, Aufgabe/Follow-up/Termin/Kontakt über die vorhandenen Wege', () => {
    const antwort = quelle('components/os/inbox/Antwort.tsx');
    expect(antwort).toMatch(/Gesendet wird nur mit dem Klick auf „Senden“/);
    expect(antwort.match(/\/api\/inbox\/senden/g)?.length).toBe(1);        // genau EIN Sendeweg, ausgelöst vom Knopf
    expect(antwort).toMatch(/onClick=\{\(\) => los\(false\)\}/);
    expect(antwort).not.toMatch(/useEffect\([^)]*los\(/);
    expect(antwort).toMatch(/titel: 'Entwurf verwerfen\?'/);
    const detail = quelle('components/os/inbox/Gespraech.tsx');
    expect(detail).toMatch(/\/api\/crm\/followup/); expect(detail).toMatch(/\/api\/crm\/anfrage/); expect(detail).toMatch(/NeuerTermin/);
    expect(detail).not.toMatch(/dangerouslySetInnerHTML/);
    // Aufgabe (seit Inbox-Flows 09.10.): nur über den Flow „Aufgabe“ (Flows.tsx) und dort über den Aufgaben-Weg `aufgabeAnlegen`
    // (Ort Bereich › Projekt › Liste) — keine eigene Direkt-Aufgabe mehr im Gespräch (die alte landete in `state.projects[0]`).
    expect(detail).toMatch(/import \{[^}]*\bFlowAufgabe\b[^}]*\} from '\.\/Flows'/);
    expect(detail).toMatch(/<FlowAufgabe\b/);
    expect(detail).not.toMatch(/type: 'ADD_TASK|projects\[0\]/);
    const flows = quelle('components/os/inbox/Flows.tsx');
    expect(flows).toMatch(/import \{[^}]*\baufgabeAnlegen\b[^}]*\} from '\.\.\/aufgaben\/hilfe'/);
    expect(flows.match(/aufgabeAnlegen\(/g)?.length).toBe(1);             // genau EIN Anlege-Weg …
    expect(flows).toMatch(/<Knopf onClick=\{anlegen\}/);                   // … ausgelöst vom Knopf (bzw. Enter im Titelfeld)
    expect(flows).not.toMatch(/useEffect\([^)]*anlegen\(/);
    expect(flows).not.toMatch(/type: 'ADD_TASK|projects\[0\]/);
    expect(quelle('components/os/aufgaben/hilfe.ts')).toMatch(/export function aufgabeAnlegen\((?:(?!\nexport )[\s\S])*?dispatch\(\{ type: 'ADD_TASK_MIT_ID'/);
    for (const f of ['GmailText', 'Antwort', 'Gespraech', 'Flows', 'GmailVerbinden', 'InboxZwei', 'Postfaecher', 'BelegAusMail']) expect(quelle(`components/os/inbox/${f}.tsx`), f).not.toMatch(/dangerouslySetInnerHTML|innerHTML|document\.write/);
  });
  it('Tippziele und Eingaben: Felder über den Baustein `eingabe` (48 px, 16 px), Passwort nie vorbelegt und nie angezeigt', () => {
    const antwort = quelle('components/os/inbox/Antwort.tsx');
    expect(antwort).toMatch(/style=\{eingabe\}/);
    const pf = quelle('components/os/inbox/Postfaecher.tsx');
    expect(pf).toMatch(/type="password" autoComplete="new-password"/);
    expect(pf).not.toMatch(/passwort: p\.|\.passwort\b(?! *:)/);
  });
});
