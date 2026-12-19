'use client';

// ─── MAKE OS — Die Leiste (Aufräumen Etappe 1, 08.10.) ──────────────────────
// Kevin: „Die Software wirkt unaufgeräumt und überladen, ich weiß gar nicht mehr wo alles ist.“ Seitdem zeigt die Leiste
// NUR die Punkte des aktiven Space (höchstens zwölf, lib/make-one/spaces.ts `leisteFuer`): Heute · Inbox · Kalender ·
// Aufgaben · Planung · Finanzen · zwei Bereiche des Space · Kontakte · Manni. Den Space wählt man oben im Kopf (Privat |
// Business). Unten: Einstellungen, „Problem oder Idee melden“ (öffnet das Erfassen-Fenster, kein Seitenwechsel), Konto.
// Oben MAKE OS und das Klappzeichen — eingeklappt bleibt eine schmale Spalte mit Symbolen, der Stand wird gemerkt.
// Nachbesserung 08.10. (Kevin nach der Demo): EIN Schalter oben. Seit 09.10. nur noch Privat · Business (Kevin: „Oben der Knopf
// ‚Alles‘ kann raus — es gibt nur Business oder Privat“) — die Leiste zeigt immer die Punkte genau eines Space (`leisteFuer`).
// Handy: unten FÜNF Einträge — Heute · Inbox · Menü · Manni · Netzwerken (sechs liefen ineinander). „Menü“ öffnet das Blatt mit dem
// Schalter Privat/Business, allen Punkten der Wahl, Einstellungen und „Problem oder Idee melden“ — ein „Mehr“ daneben wäre
// dasselbe Blatt ein zweites Mal; den frei gewordenen Platz bekommt die Inbox (am Handy der häufigste Weg, sonst zwei Tipps entfernt).
// Werkzeug-Muster (22.10., lib/make-one/werkzeuge.ts; Kevin: „Menü wie HubSpot“): steht die Adresse in einem Werkzeug (Prozesse, Markttraktion, Produkte &
// Mandate, Unternehmen, Finanzen, Planung), klappt die Leiste
// auf dessen Unterpunkte um — oben „← MAKE OS“ (zeigt wieder die Punkte des Space, die Seite bleibt offen: ein ungespeicherter Entwurf geht nie verloren,
// und jeder Punkt ist von dort einen Klick entfernt), darunter Name und Symbol, dann die Unterpunkte; unten bleiben Einstellungen, Melden, Konto. Steht man so
// im Werkzeug, aber mit der Space-Leiste, klappt ein Klick auf den Punkt des Werkzeugs sie wieder um. Am Handy bleibt die Leiste unten, wie sie ist — das
// Blatt „Menü“ zeigt das Werkzeug oben.

import { MakiSymbol } from './maki/MakiSymbol';
import { istMaki } from '@/lib/make-one/assistent';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Settings, PanelLeftClose, PanelLeftOpen, MessageSquareWarning, Handshake, Sun, Inbox, LayoutGrid } from 'lucide-react';
import { FARBE as C, SCHRIFT, TYP, LEUCHT } from '@/lib/make-one/design';
import { MANNI_EINTRAG, SPACE_WAHLEN, aktiverSpaceEintrag, aktiverLeistenPunkt, leisteFuer, teamLeiste, spaceVon, type SpaceWahl, type SpaceEintrag } from '@/lib/make-one/spaces';
import { useSpace } from '@/hooks/useSpace';
import { problemMelden } from './bauplan/IdeeErfassen';
import { WEG } from '@/lib/wege';
import { useWartezahl, wartezahlText } from '@/lib/netzwerken/zaehler';
import { EINSTELLUNGEN_PFADE } from '@/lib/make-one/einstellungen';
import { useNurBusiness, useOperativ, useFreigabeModule } from './useInhaber';
import { werkzeugFuer, werkzeugFuerKonto, werkzeugKontext, werkzeugVonHref, WERKZEUG_ZURUECK } from '@/lib/make-one/werkzeuge';
import { WerkzeugMenue, MenueSymbol } from './werkzeug/menue';
import { useWerkzeugListen } from './werkzeug/listen';
import { WerkzeugSpalteZiel, useSpalteBelegt, SPALTE_BREITE } from './werkzeug/spalte';
import { useCrmQuelle } from './brevo/useCrmQuelle';
import { instanzArt } from '@/lib/instanz/art';

/** Einstellungen (08.10., vorher „System“): Adresse bleibt /os/system; leuchtet auf allen Seiten, die dort gelistet sind. */
export const EINSTELLUNGEN: SpaceEintrag = { href: '/os/system', label: 'Einstellungen', icon: Settings, passt: EINSTELLUNGEN_PFADE };
const MERKER = 'make-leiste';
/** Der Einstieg unten links (Kevin/Malin 28.09.) — früher der Knopf „Idee“ im Kopf. */
export const MELDEN_LABEL = 'Problem oder Idee melden';

/**
 * „Problem oder Idee melden“ als Knopf: löst `make-idee` aus, das Fenster
 * (IdeeErfassen im /os-Layout) öffnet sich über der aktuellen Seite und nimmt
 * sie mit. Eingeklappt nur das Symbol, der Name steht dann im Tooltip.
 */
export function MeldenKnopf({ zu, stil }: { zu: boolean; stil: CSSProperties }) {
  return (
    <button type="button" onClick={problemMelden} title={MELDEN_LABEL} aria-label={MELDEN_LABEL} className="fassbar" style={stil}>
      <MessageSquareWarning size={16} strokeWidth={1.75} style={{ flex: '0 0 auto' }} />
      {!zu && <span style={{ lineHeight: 1.3 }}>{MELDEN_LABEL}</span>}
    </button>
  );
}

/** Die Handy-Leiste unten — höchstens fünf Einträge, kurze Namen (Wächter in tests/aufraeumen-etappe1.test.ts). */
export const HANDY_LEISTE = ['Heute', 'Inbox', 'Menü', 'Manni', 'Netzwerken'] as const;
/** Private Instanz (27.11.): Inbox und Netzwerken gibt es dort nicht (Routen-Arten) — unten stehen Chat (28.11., Kevin: „Hauptbestandteil“) und Familie; Kalender im Menü. */
export const HANDY_LEISTE_PRIVAT = ['Heute', 'Chat', 'Menü', 'Maki', 'Familie'] as const;

/** Symbol eines Leisten-Punkts — in der privaten Instanz trägt der Assistent (Maki) sein eigenes Gesicht (28.11.). */
const symbolVon = (e: SpaceEintrag): SpaceEintrag['icon'] => (istMaki() && e === MANNI_EINTRAG ? MakiSymbol : e.icon);

/**
 * Handy: „Problem oder Idee melden“ als Zeile unten im Blatt (Menü) — ≥ 44 px hoch. `onWeg` schließt das Blatt,
 * danach öffnet sich das Erfassen-Fenster wie am Rechner.
 */
export function MeldenZeile({ onWeg }: { onWeg: () => void }) {
  return (
    <button type="button" onClick={() => { onWeg(); problemMelden(); }} title={MELDEN_LABEL} aria-label={MELDEN_LABEL} className="fassbar"
      style={{ marginTop: 6, width: '100%', display: 'flex', alignItems: 'center', gap: 9, padding: '12px 10px', minHeight: 44, borderRadius: 10, border: 'none', borderTop: `1px solid ${C.linie}`, background: 'transparent', color: C.inkDim, fontFamily: SCHRIFT.text, fontSize: TYP.body, fontWeight: 500, cursor: 'pointer', textAlign: 'left' }}>
      <MessageSquareWarning size={16} strokeWidth={1.75} />{MELDEN_LABEL}
    </button>
  );
}

export function Leiste() {
  const pfad = usePathname() ?? '/os';
  const { wahl, suche, setzen } = useSpace();
  const aktiv = aktiverSpaceEintrag(pfad, suche);
  const sp = spaceVon(wahl);
  const punktAn = aktiverLeistenPunkt(wahl, pfad, suche);
  const einstellungenAn = EINSTELLUNGEN.passt.some(p => pfad === p || pfad.startsWith(`${p}/`));
  const [konto, setKonto] = useState<{ name: string } | null>(null);
  const [offen, setOffen] = useState(false); // Handy-Blatt „Menü“
  const [blattWahl, setBlattWahl] = useState<SpaceWahl>(wahl); // im Blatt umschaltbar, ohne gleich zu springen
  // Konto „nur Business“ (09.10., E4-Rest): im Blatt wie im Kopf kein Knopf „Privat“ (der Server liefert dort nichts aus dem Haushalt).
  const nurBusiness = useNurBusiness();
  const operativ = useOperativ();
  // Team-Freigaben (13.11.): ein operatives Konto sieht nur Heute + seine freigegebenen Module (lib/make-one/spaces.ts `teamLeiste`) — ohne
  // Inbox, Kalender, Manni, Einstellungen, Melden, Werkzeug-Menüs. Gesperrt wird auf dem Server (Middleware-Whitelist); das hier zeigt nur das Erlaubte.
  const freieModule = useFreigabeModule();
  const team = operativ ? freieModule ?? [] : null;
  const leiste = (w: SpaceWahl): SpaceEintrag[] => (team ? teamLeiste(team) : leisteFuer(w, !!nurBusiness, !!operativ));
  const blattWahlen = team ? SPACE_WAHLEN.filter(id => id === 'business') : nurBusiness ? SPACE_WAHLEN.filter(id => id !== 'privat') : SPACE_WAHLEN;
  const wartezahl = useWartezahl(); // Netzwerken (03.10.): wie viele Erfassungen noch auf dem Gerät warten
  // Eingeklappt (Kevin 26.09.): nur Symbole, Stand gemerkt.
  const [zu, setZu] = useState(false);
  useEffect(() => { try { setZu(localStorage.getItem(MERKER) === 'zu'); } catch { /* egal */ } }, []);
  const klappen = () => setZu(v => { const n = !v; try { localStorage.setItem(MERKER, n ? 'zu' : 'auf'); } catch { /* egal */ } return n; });
  useEffect(() => {
    fetch('/api/konto/ich').then(r => r.json()).then(d => { if (d.ich) setKonto(d.ich); }).catch(() => {});
  }, []);
  useEffect(() => { setOffen(false); }, [pfad, suche]);
  useEffect(() => { if (offen) setBlattWahl(wahl); }, [offen]); // eslint-disable-line react-hooks/exhaustive-deps
  const vorname = konto?.name.split(' ')[0] ?? '';
  // Werkzeug-Muster: auf einer Werkzeug-Adresse zeigt die Leiste dessen Menü — außer man hat „← MAKE OS“ gewählt (bis zum nächsten Seitenwechsel).
  // Je Space (22.10. abends): Werkzeuge beider Spaces (Finanzen, Planung, Kalender, Inbox, Aufgaben, Manni) zeigen in Privat andere Punkte als in Business — der
  // Kontext trägt die Wahl im Kopf; ein Werkzeug „nur volle Mitglieder“ (Unternehmen, Gesundheit, Familie) steht für ein Konto „nur Business“ nicht da (wie sein
  // Leistenpunkt; der Server antwortet ihm ohnehin mit 403). `listen` = was die Seite für das Menü abgelegt hat (Bereiche der Inbox, Spaces der Aufgaben —
  // components/os/werkzeug/listen.ts).
  const werkzeug = team ? null : werkzeugFuerKonto(werkzeugFuer(pfad, suche), nurBusiness, operativ);
  const listen = useWerkzeugListen();
  // Brevo (13.11., Paket B): führt Brevo das CRM, zeigt das Menü der Markttraktion nur Überblick, „Inhalte & Social“ und Events (lib/brevo/sicht.ts).
  const crmBrevo = useCrmQuelle() === 'brevo';
  const wzKontext = useMemo(() => werkzeugKontext(pfad, suche, false, { space: wahl, nurBusiness: !!nurBusiness, listen, crmBrevo }), [pfad, suche, wahl, nurBusiness, listen, crmBrevo]);
  const wzBlattKontext = useMemo(() => werkzeugKontext(pfad, suche, true, { space: wahl, nurBusiness: !!nurBusiness, listen, crmBrevo }), [pfad, suche, wahl, nurBusiness, listen, crmBrevo]);
  // Eigene Spalte eines Werkzeugs (Kalender): breit steht sie in der Leiste unter dem Menü — die Leiste wird dann breiter (components/os/werkzeug/spalte.tsx).
  const spalteBelegt = useSpalteBelegt();
  const [spaceZeigen, setSpaceZeigen] = useState(false);
  useEffect(() => { setSpaceZeigen(false); }, [pfad]);
  useEffect(() => {
    const zurueck = () => setSpaceZeigen(true);
    window.addEventListener(WERKZEUG_ZURUECK, zurueck);
    return () => window.removeEventListener(WERKZEUG_ZURUECK, zurueck);
  }, []);
  const werkzeugMenue = !!werkzeug && !spaceZeigen;

  /** Ein Punkt der Leiste: Symbol + Text, eingeklappt nur das Symbol; aktiv in der Farbe des Space. */
  const zeileStil = (an: boolean, farbe: string = C.aktiv): CSSProperties => ({
    display: 'flex', alignItems: 'center', justifyContent: zu ? 'center' : 'flex-start', gap: 10, padding: zu ? '10px 0' : '9px 10px', minHeight: 44, boxSizing: 'border-box', borderRadius: 10, textDecoration: 'none',
    color: an ? farbe : C.inkDim, background: an ? `${farbe}1A` : 'transparent', transition: 'background .2s ease, color .2s ease, box-shadow .2s ease',
    ...(an ? { boxShadow: `inset 0 0 0 2px ${farbe}, 0 0 14px ${farbe}2E` } : {}),
    fontFamily: SCHRIFT.text, fontSize: TYP.bedien, fontWeight: an ? 600 : 500,
  });
  const zeile = (e: SpaceEintrag, an: boolean, farbe?: string) => {
    const Icon = symbolVon(e);
    // Im Werkzeug, aber mit der Space-Leiste: der Punkt des Werkzeugs klappt die Leiste wieder auf das Werkzeug um (kein Seitenwechsel).
    if (werkzeug && spaceZeigen && werkzeugVonHref(e.href)?.id === werkzeug.id) {
      return (
        <button key={e.href} type="button" onClick={() => setSpaceZeigen(false)} title={`${e.label} — Menü des Werkzeugs`} aria-current={an ? 'page' : undefined} className="fassbar" style={{ ...zeileStil(an, farbe), width: '100%', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
          <MenueSymbol icon={Icon} farbe={farbe ?? C.aktiv} an={an} />
          {!zu && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.label}</span>}
        </button>
      );
    }
    return (
      <Link key={e.href} href={e.href} title={e.label} aria-current={an ? 'page' : undefined} className="fassbar" style={zeileStil(an, farbe)}>
        <MenueSymbol icon={Icon} farbe={farbe ?? C.aktiv} an={an} />
        {!zu && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.label}</span>}
      </Link>
    );
  };
  const breite = zu ? 68 : werkzeug?.spalte && spalteBelegt ? SPALTE_BREITE : 232;

  // Handy unten: fünf Einträge (HANDY_LEISTE). Heute und Inbox folgen der Wahl; „Menü“ leuchtet, wenn das Blatt offen ist oder die
  // Seite ein Punkt der Leiste ist, der unten nicht eigens steht (Aufgaben, Finanzen, Gesundheit …), oder in den Einstellungen.
  const inboxEintrag = leiste(wahl).find(e => e.label === 'Inbox') ?? { href: WEG.inbox() };
  // Netzwerken gehört seit 22.10. abends zur Markttraktion (Business) — unten leuchtet dort nur „Netzwerken“, nicht zusätzlich „Menü“.
  const netzwerkenAn = pfad === WEG.netzwerken() || pfad.startsWith(`${WEG.netzwerken()}/`);
  const aufgabenEintrag = leiste(wahl).find(e => e.label === 'Aufgaben') ?? { href: WEG.aufgaben(), icon: LayoutGrid };
  const aufgabenAn = crmBrevo && (pfad === '/os/aufgaben' || pfad.startsWith('/os/aufgaben/'));
  const untenVoll = [
    { art: 'link' as const, href: sp.start, label: 'Heute', icon: Sun, an: pfad === '/os' },
    { art: 'link' as const, href: inboxEintrag.href, label: 'Inbox', icon: Inbox, an: pfad === '/os/inbox' || pfad.startsWith('/os/inbox/') },
    { art: 'menue' as const, href: '', label: 'Menü', icon: LayoutGrid, an: offen || einstellungenAn || (!!punktAn && !netzwerkenAn && !aufgabenAn && !(instanzArt() === 'privat' ? HANDY_LEISTE_PRIVAT as readonly string[] : ['Heute', 'Inbox', 'Manni']).includes(punktAn.label)) },
    // 19.12.: am Handy öffnet „Manni“ gleich das Gespräch im Vollbild (sprechen, Aufgaben geben) — im Bereich der aktuellen Wahl.
    { art: 'link' as const, href: WEG.manniChat(wahl === 'privat' ? 'privat' : 'business'), label: MANNI_EINTRAG.label, icon: symbolVon(MANNI_EINTRAG), an: aktiv.eintrag === MANNI_EINTRAG },
    // Brevo (13.11., Paket B, HANDY_LEISTE_BREVO): Netzwerken läuft in Brevo — der Platz gehört dann den Aufgaben.
    crmBrevo
      ? { art: 'link' as const, href: aufgabenEintrag.href, label: 'Aufgaben', icon: aufgabenEintrag.icon, an: aufgabenAn }
      : { art: 'link' as const, href: WEG.netzwerken(), label: 'Netzwerken', icon: Handshake, an: netzwerkenAn },
  ];
  // Private Instanz (HANDY_LEISTE_PRIVAT): Inbox → Chat, Netzwerken → Familie (beide aus der Leiste des Space, nie 404).
  if (instanzArt() === 'privat') {
    const chat = leiste(wahl).find(e => e.label === 'Chat');
    const fam = leiste(wahl).find(e => e.label === 'Familie');
    if (chat) untenVoll[1] = { art: 'link' as const, href: chat.href, label: chat.label, icon: chat.icon, an: pfad === '/os/familie/chat' };
    if (fam) untenVoll[4] = { art: 'link' as const, href: fam.href, label: fam.label, icon: fam.icon, an: (pfad === '/os/familie' || pfad.startsWith('/os/familie/') || pfad.startsWith('/os/menschen')) && pfad !== '/os/familie/chat' };
  }
  // Team-Konto: Heute, Menü und bis zu drei freigegebene Module — kein Inbox, Manni, Netzwerken.
  const unten = team
    ? [untenVoll[0], untenVoll[2], ...leiste('business').filter(e => e.label !== 'Heute').slice(0, 3).map(e => ({ art: 'link' as const, href: e.href, label: e.label, icon: e.icon, an: punktAn?.href === e.href }))]
    : untenVoll;

  return (
    <>
      <nav className="leiste-desktop" aria-label="Hauptnavigation" style={{
        width: breite, flex: `0 0 ${breite}px`, padding: zu ? '18px 10px' : '18px 14px', borderRight: `1px solid ${C.linie}`, background: C.grund,
        flexDirection: 'column', gap: 2, position: 'sticky', top: 0, height: '100vh', overflowY: 'auto', overflowX: 'hidden', transition: 'width .2s ease, flex-basis .2s ease',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: zu ? 'center' : 'space-between', gap: 6, padding: '4px 4px 14px' }}>
          {!zu && (
            <Link href={sp.start} title="Heute" style={{ display: 'flex', alignItems: 'center', gap: 9, fontFamily: SCHRIFT.display, fontWeight: 700, fontSize: TYP.body, letterSpacing: '-.01em', color: C.ink, textDecoration: 'none', padding: '0 6px' }}>
              <span className="zeit-puls" style={{ width: 9, height: 9, borderRadius: '50%', background: sp.farbe, boxShadow: `0 0 10px ${sp.farbe}33` }} />MAKE OS
            </Link>
          )}
          <button type="button" onClick={klappen} title={zu ? 'Leiste ausklappen' : 'Leiste einklappen'} aria-label={zu ? 'Leiste ausklappen' : 'Leiste einklappen'} className="fassbar" style={{ background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.08)', color: C.inkDim, borderRadius: 10, width: 44, height: 44, display: 'grid', placeItems: 'center', cursor: 'pointer', flex: '0 0 auto' }}>
            {zu ? <PanelLeftOpen size={16} strokeWidth={1.9} /> : <PanelLeftClose size={16} strokeWidth={1.9} />}
          </button>
        </div>

        {/* Werkzeug-Muster (22.10.): im Werkzeug dessen Menü — „← MAKE OS“, Name, Unterpunkte. */}
        {werkzeugMenue && werkzeug && <WerkzeugMenue werkzeug={werkzeug} kontext={wzKontext} variante="leiste" schmal={zu} farbe={sp.farbe} onZurueck={() => setSpaceZeigen(true)} />}
        {/* Die Wahl (oben im Kopf) — nur als Beschriftung, in ihrer Farbe. */}
        {!werkzeugMenue && !zu && <div style={{ fontFamily: SCHRIFT.display, fontSize: TYP.mikro, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: sp.farbe, padding: '0 10px 6px' }}>{sp.label}</div>}
        {/* Die Punkte des Space, dann ZOE (gemeinsam). */}
        {!werkzeugMenue && leiste(wahl).map(e => zeile(e, punktAn?.href === e.href, e === MANNI_EINTRAG ? C.aktiv : sp.farbe))}
        {/* Die eigene Spalte des Werkzeugs (Kalender) — unter dem Menü bzw. den Punkten des Space, nie als zweite Spalte daneben. */}
        {werkzeug?.spalte && !zu && <WerkzeugSpalteZiel />}

        <div style={{ marginTop: 'auto', display: 'grid', gap: 1 }}>
          <div style={{ borderTop: `1px solid ${C.linie}`, margin: '10px 0 8px' }} />
          {!team && zeile(EINSTELLUNGEN, einstellungenAn)}
          {/* Öffnet das Fenster, bleibt auf der Seite (Kevin/Malin 28.09.). Team-Konten: der Bauplan ist nicht freigegeben. */}
          {!team && <MeldenKnopf zu={zu} stil={{ ...zeileStil(false), width: '100%', border: 'none', cursor: 'pointer', textAlign: 'left' }} />}
          <Link href="/os/konto" title={vorname ? `Konto · ${vorname}` : 'Mein Konto'} style={{ display: 'flex', alignItems: 'center', justifyContent: zu ? 'center' : 'flex-start', gap: 9, padding: zu ? '8px 0 4px' : '8px 10px 4px', minHeight: 44, boxSizing: 'border-box', color: C.inkDim, textDecoration: 'none', fontSize: TYP.bedien }}>
            <span style={{ width: 24, height: 24, borderRadius: 7, background: C.flaeche, color: C.aktiv, display: 'grid', placeItems: 'center', fontFamily: SCHRIFT.display, fontSize: TYP.mikro, fontWeight: 700 }}>{(vorname || '?').charAt(0).toUpperCase()}</span>
            {!zu && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{vorname || '…'}</span>}
          </Link>
        </div>
      </nav>

      {/* Handy: Blatt „Menü“ — Schalter Privat/Business, die Punkte dieser Wahl, Einstellungen, Melden. */}
      {offen && (
        <div className="leiste-mobil-blatt" onClick={() => setOffen(false)} style={{ position: 'fixed', inset: 0, zIndex: 39, background: 'rgba(0,0,0,.45)' }}>
          <div onClick={e => e.stopPropagation()} style={{ position: 'absolute', left: 8, right: 8, bottom: 'calc(64px + env(safe-area-inset-bottom))', maxHeight: 'calc(100vh - 96px - env(safe-area-inset-bottom))', overflowY: 'auto', background: C.flaecheHoch, border: `1px solid ${spaceVon(blattWahl).farbe}55`, borderRadius: 16, padding: 10, boxShadow: '0 16px 40px -12px rgba(0,0,0,.8)' }}>
            {/* Werkzeug-Muster (22.10.): im Werkzeug steht sein Menü oben im Blatt, darunter wie bisher Bereich und Punkte. */}
            {werkzeug && <WerkzeugMenue werkzeug={werkzeug} kontext={wzBlattKontext} variante="blatt" farbe={sp.farbe} onWeg={() => setOffen(false)} />}
            {blattWahlen.length > 1 && <div role="group" aria-label="Bereich im Menü" style={{ display: 'grid', gridTemplateColumns: `repeat(${blattWahlen.length}, minmax(0, 1fr))`, gap: 4, padding: 3, marginBottom: 6, borderRadius: 999, background: 'rgba(255,255,255,.05)' }}>
              {blattWahlen.map(id => { const w = spaceVon(id); const an = id === blattWahl; return (
                <button key={id} type="button" aria-pressed={an} onClick={() => setBlattWahl(id)} className="fassbar"
                  style={{ minHeight: 44, borderRadius: 999, cursor: 'pointer', fontFamily: SCHRIFT.text, fontSize: TYP.bedien, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    border: `1px solid ${an ? `${w.farbe}66` : 'transparent'}`, background: an ? `${w.farbe}1F` : 'transparent', color: an ? w.farbe : C.inkDim }}>{w.label}</button>
              ); })}
            </div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
              {leiste(blattWahl).map(e => { const Icon = symbolVon(e); const an = blattWahl === wahl && punktAn?.href === e.href; const farbe = e === MANNI_EINTRAG ? C.aktiv : spaceVon(blattWahl).farbe; return (
                <Link key={e.href} href={e.href} onClick={() => { setzen(blattWahl); setOffen(false); }} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '10px 10px', minHeight: 44, minWidth: 0, boxSizing: 'border-box', borderRadius: 12, textDecoration: 'none', color: an ? farbe : C.ink, background: an ? `${farbe}14` : 'transparent', fontSize: TYP.body, fontWeight: an ? 600 : 500 }}>
                  <MenueSymbol icon={Icon} farbe={farbe} an={an} klein /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.label}</span>
                </Link>
              ); })}
            </div>
            {!team && <Link href={EINSTELLUNGEN.href} onClick={() => setOffen(false)} style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 9, padding: '12px 10px', minHeight: 44, boxSizing: 'border-box', borderRadius: 10, borderTop: `1px solid ${C.linie}`, textDecoration: 'none', color: einstellungenAn ? C.aktiv : C.inkDim, fontSize: TYP.body, fontWeight: 500 }}>
              <Settings size={16} strokeWidth={1.75} />{EINSTELLUNGEN.label}
            </Link>}
            {/* „Problem oder Idee melden“ ist am Handy nicht in der Leiste (dort steht Netzwerken) — hier bleibt es einen Tipp entfernt. */}
            {!team && <MeldenZeile onWeg={() => setOffen(false)} />}
          </div>
        </div>
      )}
      <nav className="leiste-mobil" aria-label="Hauptnavigation" style={{
        position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 40, borderTop: `1px solid ${C.linie}`, background: C.grund,
        padding: '6px 8px calc(6px + env(safe-area-inset-bottom))', justifyContent: 'space-around',
      }}>
        {unten.map(e => {
          const Icon = e.icon;
          const farbe = e.art === 'menue' ? sp.farbe : C.aktiv;
          // Netzwerken (03.10.): wartet etwas auf dem Gerät, steht es als Abzeichen am Knopf („2 warten“).
          const abzeichen = e.label === 'Netzwerken' ? wartezahlText(wartezahl) : null;
          const innen = <><Icon size={20} strokeWidth={1.75} /><span style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.label}</span>{abzeichen && <span data-netzwerken-zaehler aria-label={`${abzeichen} auf dem Gerät`} style={{ position: 'absolute', top: -5, left: '50%', marginLeft: 4, padding: '1px 6px', borderRadius: 999, fontSize: TYP.mikro, fontWeight: 700, lineHeight: 1.4, whiteSpace: 'nowrap', background: wartezahl.wartend ? LEUCHT.achtung : LEUCHT.kritisch, color: C.grund }}>{abzeichen}</span>}</>;
          // Fünf gleich breite Spalten (flex 1 1 0, minWidth 0): die Namen kürzen mit „…“, statt ineinanderzulaufen.
          const stil = { position: 'relative' as const, display: 'flex', flexDirection: 'column' as const, alignItems: 'center', gap: 3, flex: '1 1 0', minWidth: 0, padding: '6px 2px', border: 'none', background: 'none', textDecoration: 'none', color: e.an ? farbe : C.inkDim, fontFamily: SCHRIFT.text, fontSize: TYP.mikro, fontWeight: e.an ? 700 : 500, minHeight: 48, justifyContent: 'center', cursor: 'pointer' };
          return e.art === 'menue'
            ? <button key={e.label} type="button" onClick={() => setOffen(o => !o)} aria-expanded={offen} aria-label={`Menü · ${sp.label}`} className="fassbar" style={stil}>{innen}</button>
            : <Link key={e.label} href={e.href} className="fassbar" style={stil}>{innen}</Link>;
        })}
      </nav>
    </>
  );
}
