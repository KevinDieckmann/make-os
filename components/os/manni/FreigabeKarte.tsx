'use client';

// ─── Vision Control › eine Karte zum Ja (Audit 18.12.) — Dock links und Freigaben rechts zeigen DIESELBE Karte ─────────────────────────
// Was passiert (Was), wofür (Wofür), der Bezug als Link und die volle `nachher`-Zeile (Betrag/Empfänger stehen dort, nie abgeschnitten); ein Chip
// sagt, ob es nach außen geht, Geld betrifft oder löscht. ⌘↵ auf der fokussierten Karte = Klick auf „Ja“ (`per: 'klick'`). Nach einer internen
// Freigabe steht kurz „Rückgängig“ (führt ins Protokoll der Freigaben, dort wird zurückgenommen). Entscheiden tut der Aufrufer (Route, Stand).
// Durcharbeiten (19.12.): J = Ja, N = Nein auf der fokussierten Karte — NIE bei Klick-Pflicht (Geld, nach außen, Löschen, nach fremdem Text; Regel
// `tasteFuerKarte` in ./karte.ts, als `per: 'wort'`, der Server prüft noch einmal). Fehlt der Bereich, wählt man ihn HIER (Business · Privat, Aktion
// `bereich` der Stapel-Route) — ein Konto „nur Business“ bekommt Privat nicht angeboten, und der Server lehnt es ohnehin ab.

import Link from 'next/link';
import { memo, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Chip } from '../ui';
import { BEDEUTUNG_FARBE, FARBE, ECKE, AKZENT_MODUS } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { klickPflicht, tasteFuerKarte, TASTE_PER, WIRKUNG_CHIP, type Karte, type Per } from './karte';
import { karteBereichWaehlen } from './entscheiden';
import { imBlattOeffnen } from './buehne-oeffnen';
import { useNurBusiness } from '../useInhaber';
import { BEREICH_NAME } from '@/lib/manni/bereich';
import { ProzessFluss } from './ArbeitsPlan';

export interface FreigabeKarteProps {
  karte: Karte;
  space: 'privat' | 'business';
  onEntscheiden: (k: Karte, entscheidung: 'freigeben' | 'ablehnen', per: Per) => void;
  /** Gesperrt (z. B. während „Alle freigeben“ läuft). */
  gesperrt?: boolean;
}

/** Am Handy im Vollbild-Gespräch öffnet ein Link der Karte als Blatt über dem Gespräch (19.12.) — sonst der normale Seitenwechsel. */
const imBlatt = (href: string, titel: string) => (e: { preventDefault: () => void }) => { if (imBlattOeffnen(href, titel)) e.preventDefault(); };

const zeile = { fontSize: 13, lineHeight: 1.45, color: FARBE.inkDim, margin: '4px 0 0', overflowWrap: 'anywhere' as const };
const knopf = { minHeight: 44, padding: '0 14px', borderRadius: ECKE.knopf, fontSize: 14, cursor: 'pointer', border: `1px solid ${FARBE.linie}`, background: 'transparent', color: FARBE.ink } as const;

type KartenBereich = 'business' | 'privat';

function FreigabeKarteRoh({ karte: roh, space, onEntscheiden, gesperrt }: FreigabeKarteProps) {
  // Bereich an der Karte gewählt: bis der Aufrufer die Karte neu liest, gilt der Stand aus der Antwort (sonst lehnte der Server das Ja als veraltet ab).
  const [bereich, setBereich] = useState<{ laeuft?: KartenBereich; gewaehlt?: KartenBereich; stand?: string; fehler?: string }>({});
  const nurBusiness = useNurBusiness();
  const hier = roh.ohneBereich && bereich.gewaehlt === space;
  const k: Karte = hier ? (({ ohneBereich: _weg, ...rest }) => ({ ...rest, ...(bereich.stand ? { stand: bereich.stand } : {}) }))(roh) : roh;
  const woanders = roh.ohneBereich && bereich.gewaehlt && bereich.gewaehlt !== space ? bereich.gewaehlt : null;
  const lebt = useRef(true);
  useEffect(() => { lebt.current = true; return () => { lebt.current = false; }; }, []);
  const bereichWaehlen = async (b: KartenBereich) => {
    if (bereich.laeuft) return;
    setBereich({ laeuft: b });
    const r = await karteBereichWaehlen(roh, b);
    if (!lebt.current) return;
    if (!r.ok) { setBereich({ fehler: r.fehler }); return; }
    setBereich({ gewaehlt: b, ...(r.stand ? { stand: r.stand } : {}) });
    // Die Listen lesen neu. Wandert die Karte in den anderen Bereich, bleibt der Satz dazu noch kurz stehen, bevor sie hier wegfällt.
    window.setTimeout(() => window.dispatchEvent(new Event('make-mission-neu')), b === space ? 0 : 4000);
  };
  // „Rückgängig“ verschwindet nach Ablauf von selbst (ein Zeitgeber je Karte, nur solange es etwas zu verstecken gibt).
  const [, neu] = useState(0);
  useEffect(() => {
    if (!k.rueckgaengigBis) return;
    const rest = k.rueckgaengigBis - Date.now();
    if (rest <= 0) return;
    const t = setTimeout(() => neu(n => n + 1), rest + 50);
    return () => clearTimeout(t);
  }, [k.rueckgaengigBis]);

  const [flussOffen, setFlussOffen] = useState(false);
  const offen = k.zustand === 'offen' || k.zustand === 'arbeit';
  const aus = gesperrt || k.zustand === 'arbeit';
  const a = k.anzeige;
  const chip = k.wirkung && k.wirkung !== 'intern' ? WIRKUNG_CHIP[k.wirkung] : null;
  // „Was“ kürzt bei 160 Zeichen — dann steht die volle nachher-Zeile darunter (Betrag und Empfänger dürfen nie abgeschnitten sein).
  const nachherVoll = k.nachher && a.was.endsWith('…') ? k.nachher : '';
  const rueckgaengig = k.zustand === 'frei' && !!k.rueckgaengigBis && k.rueckgaengigBis > Date.now();

  const perTaste = !klickPflicht(k);
  const taste = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && offen && !aus && !k.ohneBereich) { e.preventDefault(); onEntscheiden(k, 'freigeben', 'klick'); return; }
    // J/N: nur auf der Karte selbst bzw. ihren Knöpfen (nie aus einem Eingabefeld), nie bei Klick-Pflicht, nie mit gehaltener Taste.
    const ziel = e.target as HTMLElement;
    if (aus || woanders || ziel.tagName === 'INPUT' || ziel.tagName === 'TEXTAREA' || ziel.tagName === 'SELECT' || ziel.isContentEditable) return;
    const wahl = tasteFuerKarte(e, k);
    if (wahl) { e.preventDefault(); onEntscheiden(k, wahl, TASTE_PER); }
  };

  return (
    <div data-karte={k.id} tabIndex={0} onKeyDown={taste} aria-busy={k.zustand === 'arbeit' || undefined} aria-label={`Freigabe: ${a.titel}`} className="manni-karte"
      style={{ padding: 12, borderRadius: ECKE.flach, border: `1px solid ${k.zustand === 'frei' ? FARBE.aktiv : FARBE.linieWeich}`, background: FARBE.flaeche, whiteSpace: 'normal' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: FARBE.ink, flex: '1 1 160px', minWidth: 0 }}>{a.titel}</span>
        {chip && <Chip farbe={BEDEUTUNG_FARBE[chip.art]}>{chip.text}</Chip>}
        {a.beispiel && <Chip farbe={BEDEUTUNG_FARBE.neutral}>Beispiel</Chip>}
      </div>
      <p style={zeile}><span style={{ color: FARBE.inkLeise }}>Was: </span>{a.was}</p>
      {nachherVoll && <p style={{ ...zeile, color: FARBE.ink }}>{nachherVoll}</p>}
      <p style={zeile}><span style={{ color: FARBE.inkLeise }}>Wofür: </span>{a.wofuer}</p>
      {/* 23.12.: baut die Karte einen Ablauf, steht sein Bild (Fluss) einen Klick entfernt — dasselbe wie unter „Woran Manni arbeitet“. */}
      {k.prozess && (
        <>
          <button type="button" aria-expanded={flussOffen} onClick={() => setFlussOffen(o => !o)} data-karte-fluss={k.id}
            style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: 0, background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 13, color: AKZENT_MODUS }}>
            {flussOffen ? '▾' : '▸'} Ablauf als Bild · {k.prozess.knoten.filter(x => x.art === 'schritt').length} Schritte
          </button>
          {flussOffen && <ProzessFluss bild={k.prozess} />}
        </>
      )}
      {a.link && <Link href={a.link.href} onClick={imBlatt(a.link.href, a.link.text)} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 13, color: AKZENT_MODUS, textDecoration: 'none' }}>↗ {a.link.text}</Link>}
      {offen && woanders && (
        <p role="status" style={zeile}>Liegt jetzt unter {BEREICH_NAME[woanders]} — <Link href={WEG.freigaben(undefined, woanders)} style={{ color: AKZENT_MODUS }}>dort öffnen</Link>.</p>
      )}
      {offen && !woanders && (k.ohneBereich
        ? (
          <div role="group" aria-label="Bereich wählen" style={{ marginTop: 8 }}>
            <p style={{ ...zeile, margin: '0 0 6px' }}>Wohin gehört das? Erst danach lässt es sich freigeben.</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {/* Ein Konto „nur Business“ bekommt Privat nicht angeboten (solange unbekannt: auch nicht) — der Server lehnt es ohnehin ab. */}
              {(['business', 'privat'] as const).filter(b => b === 'business' || nurBusiness === false).map(b => (
                <button key={b} type="button" data-karte-bereich={b} disabled={gesperrt || !!bereich.laeuft} onClick={() => void bereichWaehlen(b)}
                  style={{ ...knopf, flex: '1 1 120px', opacity: gesperrt || bereich.laeuft ? 0.6 : 1 }}>{bereich.laeuft === b ? 'Läuft …' : BEREICH_NAME[b]}</button>
              ))}
            </div>
            {bereich.fehler && <p role="alert" style={{ ...zeile, color: BEDEUTUNG_FARBE.achtung }}>{bereich.fehler}</p>}
          </div>
        )
        : (
          <div className="manni-karte-knoepfe" style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button type="button" data-karte-ja={k.id} disabled={aus} onClick={() => onEntscheiden(k, 'freigeben', 'klick')} title={perTaste ? 'Freigeben (J oder ⌘↵)' : 'Freigeben (⌘↵) — nur per Klick'} aria-keyshortcuts={perTaste ? 'J Meta+Enter' : 'Meta+Enter'}
              style={{ ...knopf, flex: 1, background: AKZENT_MODUS, color: FARBE.grund, border: 'none', fontWeight: 600, opacity: aus ? 0.6 : 1 }}>{k.zustand === 'arbeit' ? 'Läuft …' : 'Ja, freigeben'}</button>
            <button type="button" disabled={aus} onClick={() => onEntscheiden(k, 'ablehnen', 'klick')} title={perTaste ? 'Ablehnen (N)' : 'Ablehnen'} aria-keyshortcuts={perTaste ? 'N' : undefined} style={{ ...knopf, color: FARBE.inkDim }}>Nein</button>
          </div>
        ))}
      {hier && k.zustand === 'offen' && !k.meldung && <p role="status" style={zeile}>Gehört jetzt zu {BEREICH_NAME[space]} — du kannst freigeben.</p>}
      {k.nurKlick && k.zustand === 'offen' && <p style={zeile}>Nur per Klick — entstand nach fremdem Text.</p>}
      {k.meldung && (
        <p role={k.zustand === 'fehlgeschlagen' || (k.zustand === 'offen' && k.meldung) ? 'alert' : 'status'}
          style={{ ...zeile, color: k.zustand === 'frei' ? FARBE.aktiv : k.zustand === 'nein' ? FARBE.inkDim : k.zustand === 'fehlgeschlagen' ? BEDEUTUNG_FARBE.kritisch : BEDEUTUNG_FARBE.achtung }}>
          {k.meldung}
          {rueckgaengig && <> · <Link href={WEG.freigaben('protokoll', space)} onClick={imBlatt(WEG.freigaben('protokoll', space), 'Letzte Aktionen')} className="manni-karte-rueck" style={{ color: AKZENT_MODUS }}>Rückgängig</Link></>}
        </p>
      )}
    </div>
  );
}

/** Gemerkt: eine Karte zeichnet nur neu, wenn sich IHR Zustand ändert (nicht bei jedem Zeichen im Strom). */
export const FreigabeKarte = memo(FreigabeKarteRoh);

/**
 * Eine Karte in den Fokus holen. `ja` (Vorgabe, nach „bitte per Klick“): ihr „Ja“-Knopf. `karte` (Weiterspringen nach einer Entscheidung): die Karte
 * SELBST, nie ihr Knopf — ein zweites Enter gibt so nichts frei; J/N wirken dort nur, wo keine Klick-Pflicht gilt, sonst bleibt ⌘↵ bzw. der Klick.
 * `in` grenzt die Suche ein (dieselbe Karte kann links im Gespräch und rechts in der Liste stehen).
 */
export function karteFokussieren(id: string, ziel: 'ja' | 'karte' = 'ja', bereich: ParentNode = document) {
  requestAnimationFrame(() => {
    const b = bereich.querySelector<HTMLElement>(ziel === 'karte' ? `[data-karte="${CSS.escape(id)}"]` : `[data-karte-ja="${CSS.escape(id)}"]`);
    b?.scrollIntoView({ block: 'nearest' }); b?.focus();
  });
}
