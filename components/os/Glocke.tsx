'use client';

// ─── Die Glocke oben rechts (Kevin + Malin, 28.09. abends, Paket B2) ──────────
// „Wenn Kevin Malin eine Aufgabe zuteilt, bekommt sie eine Benachrichtigung — oben rechts
// leuchtet es rot.“ Zeigt: Zuweisungen an mich, Kommentare/Erwähnungen, fällig/überfällig.
// Rote Zahl, solange etwas ungelesen ist; kommt etwas NEUES dazu, pulsiert die Glocke kurz
// (aus bei prefers-reduced-motion). Klick öffnet die Liste (neueste zuerst), ein Eintrag führt
// zum Ziel und gilt als gelesen; „Alle gelesen“ oben.
//
// Sparsam abfragen (Tempo-Befund 27.09., 1 vCPU): beim Laden, bei Fensterfokus/Sichtbarwerden
// und alle 60 s NUR wenn die Seite sichtbar ist — immer mit ETag (304 ohne Inhalt). Der
// Anfrage-Bündler vor dem fetch teilt laufende gleiche Abfragen. Ohne Zugang (403) keine Glocke.

import { hauch } from '@/lib/make-one/hauch';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Erklaert } from './ui';
import { Bell, UserPlus, MessageSquare, AtSign, Clock, AlertTriangle, Layers, Sparkles, Cake, CalendarPlus, CalendarClock, CalendarX, ClipboardCheck, Hourglass, PhoneForwarded, Handshake, Mail, ShieldCheck, Unplug, Moon, ImageIcon, Repeat, FileSignature, Heart, type LucideIcon } from 'lucide-react';
import { AKZENT_MODUS, FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';
import { vorZeit, type GespeicherteArt, type AbgeleiteteArt, type Meldung, type MeldungenSicht } from '@/lib/meldungen/regeln';
import { HINWEIS_LABEL, type HinweisArt } from '@/lib/meldungen/hinweis-budget';
import { useTasks } from '@/context/TasksContext';
import { imArchiv } from '@/lib/aufgaben/neustart';
import { useSpace } from '@/hooks/useSpace';
import { assistentName } from '@/lib/make-one/assistent';

/** Was aus der Aufgabe einer Meldung geworden ist (29.09., #45) — null = gibt es noch (oder unbekannt). */
export type AufgabeLage = 'weg' | 'papierkorb' | 'archiv' | 'erledigt' | null;
const LAGE_TEXT: Record<Exclude<AufgabeLage, null>, string> = { weg: 'gibt es nicht mehr', papierkorb: 'im Papierkorb', archiv: 'archiviert', erledigt: 'erledigt' };

const TAKT_MS = 60_000;

// ── Stand im Fenster (eine Glocke je Seite, aber Seitenwechsel sollen nicht neu laden) ──
interface Stand { sicht: MeldungenSicht | null; gesperrt: boolean }
let stand: Stand = { sicht: null, gesperrt: false };
let etag: string | null = null;
let laeuft: Promise<void> | null = null;
/** Kennungen, die dieses Fenster schon ungelesen gesehen hat — nur NEUE lassen die Glocke pulsieren. */
const bekannt = new Set<string>();
const hoerer = new Set<(s: Stand, neu: boolean) => void>();
const setzen = (s: Stand, neu = false) => { stand = s; hoerer.forEach(h => h(s, neu)); };

function uebernehmen(sicht: MeldungenSicht) {
  let neu = false;
  for (const m of sicht.meldungen) if (!m.gelesen && !bekannt.has(m.id)) { bekannt.add(m.id); neu = true; }
  setzen({ sicht, gesperrt: false }, neu);
}

// Sicht Privat · Business (Entscheidung 10.10.: „Business-Themen sind Business-Themen und Privat Privat“): die Glocke zeigt nur den Bereich des
// Kopf-Schalters — der Server filtert (`?space=`, lib/meldungen/speicher.ts `meldungenSicht`), die Glocke schickt nur die Sicht mit.
let sichtJetzt: 'privat' | 'business' | null = null;
/** Sicht wechseln: Stand verwerfen und neu holen. */
function sichtSetzen(s: 'privat' | 'business' | null) {
  if (s === sichtJetzt) return;
  sichtJetzt = s;
  etag = null;
  void laden();
}
const adresse = () => `/api/meldungen${sichtJetzt ? `?space=${sichtJetzt}` : ''}`;

async function laden(): Promise<void> {
  if (laeuft) return laeuft.then(() => undefined);
  laeuft = (async () => {
    const fuer = sichtJetzt;
    try {
      const r = await fetch(adresse(), { cache: 'no-store', headers: etag ? { 'If-None-Match': etag } : {} });
      if (fuer !== sichtJetzt) return; // inzwischen umgeschaltet — die Antwort gehört zur alten Sicht
      if (r.status === 304) return;
      if (r.status === 401 || r.status === 403) { etag = null; setzen({ sicht: null, gesperrt: true }); return; }
      if (!r.ok) return;
      const d = (await r.json()) as { ok?: boolean } & MeldungenSicht;
      if (!d.ok || !Array.isArray(d.meldungen) || fuer !== sichtJetzt) return;
      etag = r.headers.get('etag');
      uebernehmen(d);
    } catch { /* offline — beim nächsten Takt wieder */ } finally {
      laeuft = null;
      if (fuer !== sichtJetzt) void laden();
    }
  })();
  return laeuft;
}

async function senden(body: Record<string, unknown>): Promise<void> {
  try {
    const fuer = sichtJetzt;
    const r = await fetch('/api/meldungen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, ...(fuer ? { space: fuer } : {}) }) });
    if (fuer !== sichtJetzt) return;
    const d = (await r.json().catch(() => null)) as ({ ok?: boolean } & MeldungenSicht) | null;
    if (r.ok && d?.ok && Array.isArray(d.meldungen)) { etag = null; uebernehmen(d); }
  } catch { /* nächster Takt holt den Stand */ }
}

/** Sofort in der Sicht als gelesen zeigen, dann speichern. */
function gelesenMarkieren(ids: string[] | 'alle') {
  const s = stand.sicht;
  if (s) {
    const meldungen = s.meldungen.map(m => (ids === 'alle' || ids.includes(m.id) ? { ...m, gelesen: true } : m));
    const ungelesen = meldungen.reduce((n, m) => n + (m.gelesen ? 0 : m.art === 'sammel' ? Math.max(1, m.anzahl ?? 1) : 1), 0);
    setzen({ sicht: { ...s, meldungen, ungelesen }, gesperrt: false });
  }
  void senden(ids === 'alle' ? { aktion: 'gelesen', alle: true } : { aktion: 'gelesen', ids });
}

const ART: Record<GespeicherteArt | AbgeleiteteArt, { Icon: LucideIcon; label: string; farbe: string }> = {
  zuweisung: { Icon: UserPlus, label: 'Zuweisung', farbe: C.aktiv },
  kommentar: { Icon: MessageSquare, label: 'Kommentar', farbe: C.inkDim },
  erwaehnung: { Icon: AtSign, label: 'Erwähnung', farbe: C.aktiv },
  faellig: { Icon: Clock, label: 'Fällig', farbe: C.achtung },
  ueberfaellig: { Icon: AlertTriangle, label: 'Überfällig', farbe: C.kritisch },
  zoe: { Icon: Sparkles, label: assistentName(), farbe: C.aktiv },
  buchung: { Icon: CalendarPlus, label: 'Terminanfrage', farbe: C.aktiv },
  // F1 (29.09.): ein Kalender-Spiegel ließ sich nicht nachziehen (lib/kalender/spiegel-server.ts).
  kalender: { Icon: CalendarX, label: 'Kalender', farbe: C.achtung },
  sammel: { Icon: Layers, label: 'Weitere', farbe: C.inkDim },
  // K2 (29.09.): Geburtstag am Vortag und am Tag — abgeleitet, nie gespeichert.
  geburtstag: { Icon: Cake, label: 'Geburtstag', farbe: '#FF7EB6' },
  // K6a (29.09.): was ansteht — abgeleitet, nie gespeichert (lib/heute/anstehend.ts).
  termin: { Icon: CalendarClock, label: 'Termin', farbe: C.aktiv },
  nachbereiten: { Icon: ClipboardCheck, label: 'Nachbereiten', farbe: C.achtung },
  frist: { Icon: Hourglass, label: 'Frist', farbe: C.achtung },
  followup: { Icon: PhoneForwarded, label: 'Follow-up', farbe: C.aktiv },
  vorschlag: { Icon: Sparkles, label: `${assistentName()}-Vorschlag`, farbe: C.aktiv },
  // Netzwerken (02.10.): jemand hat dir einen Termin gebucht bzw. eine Person zugeteilt (gespeichert) und „Danke-Mails bereit“ (abgeleitet).
  netzwerken: { Icon: Handshake, label: 'Netzwerken', farbe: C.aktiv },
  danke: { Icon: Mail, label: 'Danke-Mails', farbe: C.achtung },
  // 02.11. (Prüfung D): Kampagnen-Mails zur Freigabe, Briefe zum Drucken, Funde zum Prüfen — abgeleitet, nie gespeichert.
  kampagne: { Icon: Mail, label: 'Kundengewinnung', farbe: C.achtung },
  // 03.10.: etwas am eigenen Zugang wurde geändert (Anmelde-Adresse).
  sicherheit: { Icon: ShieldCheck, label: 'Sicherheit', farbe: C.achtung },
  // 04.10.: „kündigen bis“ eines Vertrags naht (Gesellschafts-Register).
  vertrag: { Icon: Hourglass, label: 'Vertragsfrist', farbe: C.achtung },
  // 06.10. (Inbox 2): ein Postfach braucht eine neue Anmeldung („Verbindung erneuern“).
  postfach: { Icon: Mail, label: 'Postfach', farbe: C.achtung },
  // 08.10.: eine eigene Verbindung (WHOOP) ist getrennt — neu verbinden.
  verbindung: { Icon: Unplug, label: 'Verbindung', farbe: C.achtung },
  // 09.10. (Agenten-Bereich): ein Lauf eines Heads/Mitarbeiters ist fertig — neutral, Link auf den Thread.
  agenten: { Icon: Sparkles, label: 'Agenten', farbe: C.aktiv },
  // 09.10. (Paket 4c): ein Medium wartet auf deine Freigabe bzw. ein KI-Video ist fertig.
  medien: { Icon: ImageIcon, label: 'Fotos & Videos', farbe: C.aktiv },
  // 10.10. (Leistungstreppe): Fortschritts-Report fällig bzw. ein Kunde ist reif für die nächste Stufe — neutral, Link ins Mandat.
  produkte: { Icon: Sparkles, label: 'Produkte & Mandate', farbe: C.aktiv },
  // Prozesse (21.10., C1): Freigabe wartet, Fehler, Flutschutz, Budget, Notbremse — Titel ohne Inhalte.
  prozess: { Icon: Layers, label: 'Prozesse', farbe: C.aktiv },
  // Formulare (25.10.): ein vom Vertrieb angefordertes Angebot ist verschickt bzw. wartet auf Freigabe.
  angebot: { Icon: FileSignature, label: 'Angebote', farbe: C.aktiv },
  // 08.10. (Lücke 7): Business-Hinweise, die während einer Business-freien Zeit kamen — gesammelt, danach EINE Meldung.
  businessfrei: { Icon: Moon, label: 'Aus der freien Zeit', farbe: C.aktiv },
  // 25.12. (Hinweis-Budget): Hinweise von Manni über dem Tagesbudget bzw. „weniger davon“ — gesammelt, nichts geht verloren.
  hinweise: { Icon: Layers, label: 'Gesammelte Hinweise', farbe: C.inkLeise },
  // 09.10. (Schlaf-Hilfe): die eigene Abend-Erinnerung zur Schlafenszeit — neutral.
  gesundheit: { Icon: Moon, label: 'Gesundheit', farbe: C.aktiv },
  // 10.10. (Routinen 2): eine Routine mit Erinnerung ist jetzt dran — abgeleitet, nie gespeichert.
  routine: { Icon: Repeat, label: 'Routine', farbe: C.aktiv },
  // 14.11. (Team-Konten): ein Team-Konto hat etwas an die Inhaber weitergegeben (Start, Liquiplan, Dublette) — Titel ohne Namen.
  team: { Icon: UserPlus, label: 'Team', farbe: C.achtung },
  // 27.11. (Paar-Funktionen): Wertschätzung, gute Nachricht, Stress-Check, Tagesfrage — Titel ohne Inhalt.
  familie: { Icon: Heart, label: 'Partnerschaft', farbe: C.aktiv },
  warteliste: { Icon: UserPlus, label: 'Warteliste', farbe: C.aktiv },
};
/**
 * Unternehmen › Schild (10.10.): Erinnerungen des Schilds tragen die vorhandene Art „vertrag“ (Rückweg: eine neue Art kennt die alte Glocke nicht) und
 * werden an ihrer Aufgaben-Kennung (`usp-`, `usd-`, `usm-`, `usr-`) als „Unternehmen“ beschriftet.
 */
const ART_UNTERNEHMEN = { Icon: Hourglass, label: 'Unternehmen', farbe: C.achtung };
const artVon = (m: { art: string; bezug?: { art?: string; id?: string } }) => (m.art === 'vertrag' && /^us[pdmr]-/.test(m.bezug?.id ?? '') ? ART_UNTERNEHMEN : ART[m.art as keyof typeof ART]);

function zeitVon(m: Meldung, jetzt: number): string {
  if (m.virtuell) return m.art === 'faellig' || m.art === 'termin' || m.art === 'nachbereiten' || m.art === 'frist' || m.art === 'followup' || m.art === 'vorschlag' || m.art === 'danke' || m.art === 'kampagne' || m.art === 'routine' ? 'heute' : m.art === 'geburtstag' ? (m.titel.includes(' morgen ') ? 'morgen' : 'heute') : 'überfällig';
  return vorZeit(m.am, jetzt);
}

/** „Weniger davon“ (25.12.): unter einem Hinweis von Manni — eigener Knopf außerhalb des Links (≥ 44 px), setzt nur die eigene Einstellung. */
function WenigerKnopf({ art, weniger }: { art: HinweisArt; weniger: (art: HinweisArt, an: boolean) => void }) {
  return (
    <button type="button" onClick={() => weniger(art, true)} className="fassbar" data-weniger={art}
      style={{ background: 'none', border: 'none', margin: '0 0 2px 48px', padding: '4px 10px', minHeight: 44, borderRadius: 8, cursor: 'pointer', color: C.inkLeise, font: 'inherit', fontSize: TYP.bedien }}>
      Weniger davon
    </button>
  );
}

/** Die Liste im Panel — eigene Komponente, damit sie ohne Browser prüfbar ist (Render-Test). */
export function GlockeListe({ sicht, jetzt, oeffnen, alleGelesen, telegram, lage, weniger }: {
  sicht: MeldungenSicht;
  jetzt: number;
  oeffnen: (m: Meldung) => void;
  alleGelesen: () => void;
  telegram: (an: boolean) => void;
  /** „Weniger davon“ je Hinweis-Art (25.12.) — `an: false` zeigt sie wieder einzeln. Fehlt (Test), gibt es keinen Knopf. */
  weniger?: (art: HinweisArt, an: boolean) => void;
  /** Lage der Aufgabe hinter einer Meldung (fehlt z. B. im Test). */
  lage?: (aufgabeId: string) => AufgabeLage;
}) {
  const gedrosselt = new Set<HinweisArt>(sicht.einstellungen.hinweise?.weniger ?? []);
  return (
    <div style={{ display: 'grid', gap: 0, fontFamily: SCHRIFT.text }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderBottom: `1px solid ${C.linie}` }}>
        <span style={{ fontSize: TYP.mikro, fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise, flex: 1 }}>
          Meldungen{sicht.ungelesen ? ` · ${sicht.ungelesen} neu` : ''}
        </span>
        <button type="button" onClick={alleGelesen} disabled={!sicht.ungelesen} className="fassbar"
          style={{ background: 'none', border: 'none', padding: '4px 10px', minHeight: 44, borderRadius: 8, cursor: sicht.ungelesen ? 'pointer' : 'default', color: sicht.ungelesen ? C.aktiv : C.inkLeise, font: 'inherit', fontSize: TYP.bedien, fontWeight: 600 }}>
          Alle gelesen
        </button>
      </div>
      {sicht.meldungen.length === 0 ? (
        <div style={{ padding: '22px 14px', fontSize: TYP.bedien, color: C.inkLeise, textAlign: 'center' }}>Keine Meldungen.</div>
      ) : (
        <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 4, display: 'grid', gap: 2 }}>
          {sicht.meldungen.map(m => {
            const a = artVon(m);
            return (
              <li key={m.id}>
                <Link href={m.link} onClick={() => oeffnen(m)} data-meldung={m.art}
                  style={{ display: 'grid', gridTemplateColumns: '28px minmax(0,1fr) auto', gap: 10, alignItems: 'start', padding: '9px 10px', borderRadius: 10, textDecoration: 'none', color: C.ink, background: m.gelesen ? 'transparent' : hauch(.035) }}>
                  <span aria-hidden style={{ width: 28, height: 28, borderRadius: 8, display: 'grid', placeItems: 'center', background: `${a.farbe}1a`, color: a.farbe }}>
                    <a.Icon size={14} strokeWidth={2} />
                  </span>
                  <span style={{ display: 'grid', gap: 2, minWidth: 0 }}>
                    <span style={{ fontSize: TYP.bedien, lineHeight: 1.35, color: m.gelesen ? C.inkDim : C.ink, fontWeight: m.gelesen ? 400 : 600, overflowWrap: 'anywhere' }}>{m.titel}</span>
                    <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{a.label} · {zeitVon(m, jetzt)}{(() => { const l = m.bezug?.art === 'aufgabe' ? lage?.(m.bezug.id) : null; return l ? <b style={{ color: l === 'erledigt' ? C.inkDim : C.kritisch, fontWeight: 600 }}> · Aufgabe {LAGE_TEXT[l]}</b> : null; })()}</span>
                  </span>
                  {!m.gelesen && <span aria-label="ungelesen" style={{ width: 8, height: 8, marginTop: 6, borderRadius: '50%', background: C.kritisch, boxShadow: `0 0 8px ${C.kritisch}` }} />}
                </Link>
                {weniger && m.hinweis && !gedrosselt.has(m.hinweis) ? <WenigerKnopf art={m.hinweis} weniger={weniger} /> : null}
                {/* Business-frei (Lücke 7): die gesammelten Meldungen stehen darunter — nichts geht verloren. */}
                {m.enthalten?.length ? (
                  <ul role="list" aria-label="Gesammelte Business-Hinweise" style={{ listStyle: 'none', margin: '0 0 4px 48px', padding: 0, display: 'grid', gap: 0 }}>
                    {m.enthalten.map(e => (
                      <li key={e.id}>
                        <Link href={e.link} onClick={() => oeffnen(m)} data-meldung-in={m.id}
                          style={{ display: 'block', padding: '6px 10px', minHeight: 32, borderRadius: 8, textDecoration: 'none', color: m.gelesen ? C.inkLeise : C.inkDim, fontSize: TYP.bedien, lineHeight: 1.35, overflowWrap: 'anywhere' }}>
                          {e.titel} <span style={{ color: C.inkLeise }}>· {artVon(e)?.label ?? ''} · {vorZeit(e.am, jetzt)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {weniger && gedrosselt.size ? (
        <div style={{ borderTop: `1px solid ${C.linie}`, padding: '0 6px 0 0' }}><Erklaert breit erklaerung="glocke.weniger" name="Weniger davon">
          <div style={{ display: 'grid', gap: 2, padding: '8px 14px' }}>
            <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Kommt nur gesammelt:</span>
            {[...gedrosselt].map(art => (
              <span key={art} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: TYP.bedien, color: C.inkDim }}>
                <span style={{ flex: 1 }}>{HINWEIS_LABEL[art]}</span>
                <button type="button" onClick={() => weniger(art, false)} className="fassbar" data-weniger-aus={art}
                  style={{ background: 'none', border: 'none', padding: '4px 10px', minHeight: 44, borderRadius: 8, cursor: 'pointer', color: C.aktiv, font: 'inherit', fontSize: TYP.bedien, fontWeight: 600 }}>
                  Wieder einzeln zeigen
                </button>
              </span>
            ))}
          </div>
        </Erklaert></div>
      ) : null}
      <div style={{ borderTop: `1px solid ${C.linie}`, padding: '0 6px 0 0' }}><Erklaert breit erklaerung="glocke.telegram" name="Telegram-Hinweise">
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', fontSize: TYP.bedien, color: C.inkLeise, cursor: 'pointer' }}>
          <input type="checkbox" checked={sicht.einstellungen.telegram} onChange={e => telegram(e.target.checked)} style={{ accentColor: C.aktiv }} />
          <span>Auch per Telegram — folgt; es wird noch nichts gesendet.</span>
        </label>
      </Erklaert></div>
    </div>
  );
}

/**
 * Der Stand der Glocke für andere Bauteile (02.10., Pop-up „Netzwerken“): dieselbe Abfrage und derselbe Takt der Glocke —
 * kein zweiter Abruf. `gelesen` markiert Meldungen sofort in der Sicht und speichert danach.
 */
export function useGlockenSicht(): { sicht: MeldungenSicht | null; gelesen: (ids: string[]) => void } {
  const [s, setS] = useState<Stand>(stand);
  useEffect(() => {
    const hoer = (n: Stand) => setS(n);
    hoerer.add(hoer);
    setS(stand);
    void laden();
    return () => { hoerer.delete(hoer); };
  }, []);
  return { sicht: s.sicht, gelesen: gelesenMarkieren };
}

/** Die Glocke im Kopf. */
export function Glocke() {
  const aufgaben = useTasks();
  // Die Sicht des Kopf-Schalters (10.10.) — vor dem ersten Laden gesetzt (Effekte laufen in dieser Reihenfolge).
  const { space, bereit } = useSpace();
  useEffect(() => { if (bereit) sichtSetzen(space); }, [space, bereit]);
  const [s, setS] = useState<Stand>(stand);
  const [auf, setAuf] = useState(false);
  const [puls, setPuls] = useState(false);
  const [ort, setOrt] = useState<{ top: number; right: number } | null>(null);
  const knopf = useRef<HTMLButtonElement>(null);
  const feld = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let pulsZeit: ReturnType<typeof setTimeout> | undefined;
    const hoer = (n: Stand, neu: boolean) => {
      setS(n);
      if (neu && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        setPuls(true);
        clearTimeout(pulsZeit);
        pulsZeit = setTimeout(() => setPuls(false), 3600);
      }
    };
    hoerer.add(hoer);
    setS(stand);
    void laden();
    const sichtbar = () => { if (document.visibilityState === 'visible') void laden(); };
    window.addEventListener('focus', sichtbar);
    document.addEventListener('visibilitychange', sichtbar);
    const takt = setInterval(sichtbar, TAKT_MS);
    return () => {
      hoerer.delete(hoer);
      clearTimeout(pulsZeit);
      clearInterval(takt);
      window.removeEventListener('focus', sichtbar);
      document.removeEventListener('visibilitychange', sichtbar);
    };
  }, []);

  const platzieren = useCallback(() => {
    const r = knopf.current?.getBoundingClientRect();
    // Am Handy ist das Feld fast so breit wie der Bildschirm: rechts so weit einrücken, dass links nie etwas abgeschnitten wird.
    const breite = Math.min(400, window.innerWidth - 32);
    if (r) setOrt({ top: Math.round(r.bottom + 10), right: Math.max(16, Math.min(Math.round(window.innerWidth - r.right), window.innerWidth - breite - 16)) });
  }, []);

  useEffect(() => {
    if (!auf) return;
    platzieren();
    const weg = (e: MouseEvent) => {
      const z = e.target as Node | null;
      if (feld.current?.contains(z) || knopf.current?.contains(z)) return;
      setAuf(false);
    };
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAuf(false); knopf.current?.focus(); } };
    document.addEventListener('mousedown', weg);
    document.addEventListener('keydown', taste);
    window.addEventListener('resize', platzieren);
    return () => { document.removeEventListener('mousedown', weg); document.removeEventListener('keydown', taste); window.removeEventListener('resize', platzieren); };
  }, [auf, platzieren]);

  if (s.gesperrt) return null;
  const zahl = s.sicht?.ungelesen ?? 0;
  const lage = (id: string): AufgabeLage => {
    if (!aufgaben.ready) return null;
    const t = aufgaben.state.tasks.find(x => x.id === id);
    if (t) return t.status === 'done' ? 'erledigt' : null;
    const v = aufgaben.voll.tasks.find(x => x.id === id);
    if (!v) return 'weg';
    if (v.geloeschtAm) return 'papierkorb';
    return imArchiv(v) || aufgaben.voll.projects.some(p => p.id === v.projectId && imArchiv(p)) ? 'archiv' : null;
  };
  // 19.12. (DESIGN_STANDARD: Rot nur für echte Dringlichkeit): Ungelesenes ist kein Notfall — Ring, Wort und Zähler im Akzent des Bereichs.
  const rot = zahl > 0;
  // Rot bleibt, wenn eine ungelesene Meldung „überfällig“ ist — das ist echte Dringlichkeit.
  const dringend = !!s.sicht?.meldungen.some(m => !m.gelesen && m.art === 'ueberfaellig');
  const ton = dringend ? C.kritisch : AKZENT_MODUS;

  return (
    <>
      <button ref={knopf} type="button" onClick={() => { setAuf(a => !a); if (!auf) void laden(); }}
        aria-haspopup="dialog" aria-expanded={auf}
        aria-label={rot ? `Meldungen — ${zahl} ungelesen` : 'Meldungen'} title={rot ? `${zahl} neue Meldung${zahl === 1 ? '' : 'en'}` : 'Meldungen'}
        className="kopf-knopf" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit', flex: '0 0 auto' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
          <div className={`kopf-rund${puls ? ' glocke-puls' : ''}`}
            style={{ position: 'relative', border: `2px solid ${rot || auf ? ton : hauch(.1)}`, color: rot || auf ? ton : C.inkDim }}>
            <Bell size={15} strokeWidth={1.9} />
            {rot && (
              <span aria-hidden style={{ position: 'absolute', top: -6, right: -8, minWidth: 18, height: 18, padding: '0 5px', borderRadius: 999, display: 'grid', placeItems: 'center', background: ton, color: dringend ? '#fff' /* hell-ok: Weiß auf roter Zähler-Fläche */ : C.grund, fontFamily: SCHRIFT.display, fontSize: TYP.mikro, fontWeight: 700, lineHeight: 1, fontVariantNumeric: 'tabular-nums', boxShadow: `0 0 0 2px ${C.grund}` }}>
                {zahl > 99 ? '99+' : zahl}
              </span>
            )}
          </div>
          <span className="wachstum-kopf-label" style={{ fontSize: TYP.mikro, color: rot || auf ? ton : C.inkLeise }}>Meldungen</span>
        </div>
      </button>
      {auf && ort && typeof document !== 'undefined' && createPortal(
        <div ref={feld} role="dialog" aria-label="Meldungen"
          style={{ position: 'fixed', top: ort.top, right: ort.right, zIndex: 60, width: 'min(400px, calc(100vw - 32px))', maxHeight: 'min(70vh, 560px)', overflowY: 'auto', borderRadius: 14, background: C.flaeche, border: `1px solid ${hauch(.08)}`, boxShadow: '0 18px 50px -12px rgba(0,0,0,.75)' }}>
          {s.sicht ? (
            <GlockeListe sicht={s.sicht} jetzt={Date.now()}
              lage={lage}
              oeffnen={m => { if (!m.gelesen) gelesenMarkieren([m.id]); setAuf(false); }}
              alleGelesen={() => gelesenMarkieren('alle')}
              telegram={an => { const x = stand.sicht; if (x) setzen({ sicht: { ...x, einstellungen: { ...x.einstellungen, telegram: an } }, gesperrt: false }); void senden({ aktion: 'einstellungen', telegram: an }); }}
              weniger={(art, an) => { void senden({ aktion: 'hinweise', weniger: { art, an } }); }} />
          ) : (
            <div style={{ padding: '22px 14px', fontSize: TYP.bedien, color: C.inkLeise, textAlign: 'center' }}>Lädt …</div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
