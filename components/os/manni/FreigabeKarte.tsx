'use client';

// ─── Vision Control › eine Karte zum Ja (Audit 18.12.) — Dock links und Freigaben rechts zeigen DIESELBE Karte ─────────────────────────
// Was passiert (Was), wofür (Wofür), der Bezug als Link und die volle `nachher`-Zeile (Betrag/Empfänger stehen dort, nie abgeschnitten); ein Chip
// sagt, ob es nach außen geht, Geld betrifft oder löscht. ⌘↵ auf der fokussierten Karte = Klick auf „Ja“ (`per: 'klick'`). Nach einer internen
// Freigabe steht kurz „Rückgängig“ (führt ins Protokoll der Freigaben, dort wird zurückgenommen). Entscheiden tut der Aufrufer (Route, Stand).

import Link from 'next/link';
import { memo, useEffect, useState, type KeyboardEvent } from 'react';
import { Chip } from '../ui';
import { BEDEUTUNG_FARBE, FARBE, ECKE, AKZENT_MODUS } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { WIRKUNG_CHIP, type Karte, type Per } from './karte';

export interface FreigabeKarteProps {
  karte: Karte;
  space: 'privat' | 'business';
  onEntscheiden: (k: Karte, entscheidung: 'freigeben' | 'ablehnen', per: Per) => void;
  /** Gesperrt (z. B. während „Alle freigeben“ läuft). */
  gesperrt?: boolean;
}

const zeile = { fontSize: 13, lineHeight: 1.45, color: FARBE.inkDim, margin: '4px 0 0', overflowWrap: 'anywhere' as const };
const knopf = { minHeight: 44, padding: '0 14px', borderRadius: ECKE.knopf, fontSize: 14, cursor: 'pointer', border: `1px solid ${FARBE.linie}`, background: 'transparent', color: FARBE.ink } as const;

function FreigabeKarteRoh({ karte: k, space, onEntscheiden, gesperrt }: FreigabeKarteProps) {
  // „Rückgängig“ verschwindet nach Ablauf von selbst (ein Zeitgeber je Karte, nur solange es etwas zu verstecken gibt).
  const [, neu] = useState(0);
  useEffect(() => {
    if (!k.rueckgaengigBis) return;
    const rest = k.rueckgaengigBis - Date.now();
    if (rest <= 0) return;
    const t = setTimeout(() => neu(n => n + 1), rest + 50);
    return () => clearTimeout(t);
  }, [k.rueckgaengigBis]);

  const offen = k.zustand === 'offen' || k.zustand === 'arbeit';
  const aus = gesperrt || k.zustand === 'arbeit';
  const a = k.anzeige;
  const chip = k.wirkung && k.wirkung !== 'intern' ? WIRKUNG_CHIP[k.wirkung] : null;
  // „Was“ kürzt bei 160 Zeichen — dann steht die volle nachher-Zeile darunter (Betrag und Empfänger dürfen nie abgeschnitten sein).
  const nachherVoll = k.nachher && a.was.endsWith('…') ? k.nachher : '';
  const rueckgaengig = k.zustand === 'frei' && !!k.rueckgaengigBis && k.rueckgaengigBis > Date.now();

  const taste = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && offen && !aus && !k.ohneBereich) { e.preventDefault(); onEntscheiden(k, 'freigeben', 'klick'); }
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
      {a.link && <Link href={a.link.href} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 32, fontSize: 13, color: AKZENT_MODUS, textDecoration: 'none' }}>↗ {a.link.text}</Link>}
      {offen && (k.ohneBereich
        ? <div style={{ marginTop: 8 }}><Link href={WEG.freigaben(undefined, space)} style={{ ...knopf, display: 'inline-flex', alignItems: 'center', textDecoration: 'none', color: FARBE.inkDim }}>Bereich wählen</Link></div>
        : (
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button type="button" data-karte-ja={k.id} disabled={aus} onClick={() => onEntscheiden(k, 'freigeben', 'klick')} title="Freigeben (⌘↵)"
              style={{ ...knopf, flex: 1, background: AKZENT_MODUS, color: FARBE.grund, border: 'none', fontWeight: 600, opacity: aus ? 0.6 : 1 }}>{k.zustand === 'arbeit' ? 'Läuft …' : 'Ja, freigeben'}</button>
            <button type="button" disabled={aus} onClick={() => onEntscheiden(k, 'ablehnen', 'klick')} style={{ ...knopf, color: FARBE.inkDim }}>Nein</button>
          </div>
        ))}
      {k.nurKlick && k.zustand === 'offen' && <p style={zeile}>Nur per Klick — entstand nach fremdem Text.</p>}
      {k.meldung && (
        <p role={k.zustand === 'fehlgeschlagen' || (k.zustand === 'offen' && k.meldung) ? 'alert' : 'status'}
          style={{ ...zeile, color: k.zustand === 'frei' ? FARBE.aktiv : k.zustand === 'nein' ? FARBE.inkDim : k.zustand === 'fehlgeschlagen' ? BEDEUTUNG_FARBE.kritisch : BEDEUTUNG_FARBE.achtung }}>
          {k.meldung}
          {rueckgaengig && <> · <Link href={WEG.freigaben('protokoll', space)} style={{ color: AKZENT_MODUS }}>Rückgängig</Link></>}
        </p>
      )}
    </div>
  );
}

/** Gemerkt: eine Karte zeichnet nur neu, wenn sich IHR Zustand ändert (nicht bei jedem Zeichen im Strom). */
export const FreigabeKarte = memo(FreigabeKarteRoh);

/** Den „Ja“-Knopf einer Karte fokussieren (nach „bitte per Klick“). */
export function karteFokussieren(id: string) {
  requestAnimationFrame(() => {
    const b = document.querySelector<HTMLButtonElement>(`[data-karte-ja="${CSS.escape(id)}"]`);
    b?.scrollIntoView({ block: 'nearest' }); b?.focus();
  });
}
