'use client';

// ─── Markttraktion ↔ Manni (28.09., Paket C7) ─────────────────────────────────
// „Manni fragen“: öffnet das schwebende Manni-Fenster mit Bezug (Art + Kennung, nie Text) — Manni liest dann selbst nach
// (kontakt_akte, firma_akte, pipeline …). „Manni-Vorschläge“: die offenen Stapel-Einträge der Art „crm“ zu diesem
// Kontakt bzw. dieser Firma — freigeben oder mit Grund ablehnen direkt hier. Freigeben läuft über /api/manni/stapel
// (Art „crm“, lib/manni/crm-vorschlag.ts) und damit über die normalen Schreibwege; nichts wird versendet.

import { hauch } from '@/lib/make-one/hauch';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';
import { Knopf, LEUCHT, feld } from '../ui';
import { MANNI_FRAGEN_EREIGNIS, passtZuBezug, type CrmBezug } from '@/lib/manni/crm-bezug';
import { WEG } from '@/lib/wege';
import { kontaktAkte } from '@/lib/crm/adresse';
import type { FeldWahl } from '@/lib/manni/crm-felder-wahl';
import { headDef } from '@/lib/agenten/katalog';
import { headFarbe } from '../agenten/Avatar';

/**
 * Den Chat unten mit Bezug öffnen (ZoePanel hört auf das Ereignis). `ziel` (10.10., Chat je Bereich): `seite` = mit dem Head, der zur Seite
 * passt (ob die Person ihn nutzen darf, entscheidet der Server — sonst antwortet Manni mit Hinweis), `zoe` = mit Manni; ohne Angabe wie bisher.
 */
export function manniFragen(b: CrmBezug, ziel?: 'seite' | 'zoe') {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(MANNI_FRAGEN_EREIGNIS, { detail: { ...b, ...(ziel ? { ziel } : {}) } }));
}

/**
 * Knopf „Manni fragen“ — klein für Köpfe von Akten und Reitern. Mit `headId` (10.10.) der schlanke Einstieg „Mit <Head> sprechen“ in der Farbe
 * des Heads: er öffnet den Chat unten beim Head der Seite (Name aus dem Katalog); umschalten zu Manni geht dort mit „↔ Manni“.
 */
export function ManniFragenKnopf({ bezug, titel, headId }: { bezug: CrmBezug; titel?: string; headId?: string }) {
  const head = headId ? headDef(headId) : null;
  const farbe = head ? headFarbe(head.farbe) : LEUCHT.agenten;
  const text = titel ?? (head ? `Mit ${head.name} sprechen` : 'Manni fragen');
  return (
    <button type="button" onClick={() => manniFragen(bezug, head ? 'seite' : undefined)} className="fassbar zoe-fragen" aria-label={text}
      title={head ? `${head.name} im Chat unten öffnen — liest hier selbst nach und schlägt nur vor; „↔ Manni“ wechselt zu Manni` : 'Manni öffnen — er liest hier selbst nach und schlägt nur vor'}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: `${farbe}1F`, color: farbe, border: 'none', borderRadius: 999, padding: '8px 14px', minHeight: 40, fontFamily: SCHRIFT.text, fontSize: TYP.bedien, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
      {/* Am Handy steht nur das Zeichen (16.10., Abnahme 2 · C11: vorher ein leerer Kreis) — eine Sprechblase, der Name im aria-label/title. */}
      <span aria-hidden className="zoe-fragen-punkt" style={{ width: 8, height: 8, borderRadius: '50%', border: `1.5px solid ${farbe}` }} />
      <MessageCircle aria-hidden className="zoe-fragen-symbol" size={18} strokeWidth={2} />
      <span className="zoe-fragen-text">{text}</span>
    </button>
  );
}

interface Vorschlag { id: string; werkzeug: string; titel: string; vorher?: string; nachher: string; anlass?: string; eingabe: Record<string, unknown>; bezug?: { art: string; id: string }; status: string; /** Stand, wie GET ihn liefert — geht beim Freigeben mit (18.12.: Geld/Außenwirkung nur mit Stand). */ stand?: string }

/** Offene Manni-Vorschläge zu einem Kontakt/einer Firma — `null`, wenn es keine gibt (keine leere Karte). */
export function ManniVorschlaege({ art, id, onUebernommen }: { art: 'kontakt' | 'firma'; id: string; onUebernommen?: () => void }) {
  const [liste, setListe] = useState<Vorschlag[]>([]);
  const [grund, setGrund] = useState<Record<string, string>>({});
  const [meldung, setMeldung] = useState<Record<string, { ok: boolean; text: string }>>({});

  const laden = useCallback(async () => {
    try {
      const r = await fetch('/api/manni/stapel', { cache: 'no-store' });
      const d = await r.json() as { vorschlaege?: Vorschlag[] };
      setListe((d.vorschlaege ?? []).filter(v => v.status === 'offen' && passtZuBezug(v, art, id)));
    } catch { /* ohne Stapel keine Karte */ }
  }, [art, id]);
  useEffect(() => { void laden(); }, [laden]);
  useEffect(() => {
    const neu = () => { void laden(); };
    window.addEventListener('focus', neu);
    return () => window.removeEventListener('focus', neu);
  }, [laden]);

  const entscheiden = async (v: Vorschlag, entscheidung: 'freigeben' | 'ablehnen') => {
    const r = await fetch('/api/manni/stapel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: v.id, entscheidung, ...(entscheidung === 'ablehnen' ? { grund: grund[v.id] ?? '' } : {}), ...(entscheidung === 'freigeben' && v.stand ? { stand: v.stand } : {}) }) });
    const d = await r.json().catch(() => ({})) as { ok?: boolean; ergebnis?: string; error?: string };
    setMeldung(m => ({ ...m, [v.id]: { ok: !!d.ok, text: d.ok ? (entscheidung === 'ablehnen' ? 'Abgelehnt.' : d.ergebnis ?? 'Übernommen.') : d.error ?? 'Nicht übernommen.' } }));
    if (d.ok) { await laden(); if (entscheidung === 'freigeben') onUebernommen?.(); }
  };

  if (!liste.length && !Object.keys(meldung).length) return null;
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, color: C.inkDim, letterSpacing: '.08em', textTransform: 'uppercase' }}>
        <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: LEUCHT.agenten }} />Manni-Vorschläge{liste.length ? ` · ${liste.length}` : ''}
      </div>
      {liste.map(v => {
        const t = typeof v.eingabe.text === 'string' && ['nachricht_entwurf', 'anruf_leitfaden', 'einladung_entwurf', 'danke_entwurf', 'beitrag_entwurf'].includes(String(v.eingabe.art)) ? v.eingabe.text : '';
        const mailto = typeof v.eingabe._mailto === 'string' ? v.eingabe._mailto : '';
        return (
          <div key={v.id} style={{ display: 'grid', gap: 6, padding: '10px 12px', borderRadius: 12, background: hauch(.03), border: `1px solid ${LEUCHT.agenten}22` }}>
            <div style={{ fontSize: TYP.bedien, fontWeight: 700, color: C.ink }}>{v.titel}</div>
            {v.vorher && <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>vorher: {v.vorher}</div>}
            <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.5 }}>{v.nachher}</div>
            {t && <div style={{ whiteSpace: 'pre-wrap', fontSize: TYP.bedien, color: C.inkDim, background: hauch(.03), borderRadius: 8, padding: '8px 10px', maxHeight: 200, overflowY: 'auto', lineHeight: 1.5 }}>{t}</div>}
            {v.anlass && <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Warum: {v.anlass}</div>}
            <input value={grund[v.id] ?? ''} onChange={e => setGrund(g => ({ ...g, [v.id]: e.target.value }))} placeholder="Grund fürs Ablehnen (optional)" aria-label="Grund fürs Ablehnen" style={{ ...feld, padding: '7px 10px', fontSize: TYP.bedien }} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Knopf onClick={async () => { await entscheiden(v, 'freigeben'); }}>{t ? 'Übernehmen' : 'Freigeben'}</Knopf>
              <Knopf leise onClick={async () => { await entscheiden(v, 'ablehnen'); }}>Ablehnen</Knopf>
              {t && <button type="button" onClick={() => { void navigator.clipboard?.writeText(t); }} style={{ background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer', fontSize: TYP.bedien, fontFamily: SCHRIFT.text }}>Kopieren</button>}
              {mailto && <a href={mailto} style={{ color: C.aktiv, fontSize: TYP.bedien, textDecoration: 'none' }}>Im Mail-Programm öffnen ↗</a>}
            </div>
          </div>
        );
      })}
      {Object.entries(meldung).map(([vid, m]) => <div key={vid} style={{ fontSize: TYP.bedien, color: m.ok ? LEUCHT.gut : LEUCHT.kritisch }}>{m.text}</div>)}
      <div style={{ fontSize: 12, color: C.inkLeise }}>Manni schlägt nur vor — erst dein Klick übernimmt. Versendet wird nichts.</div>
    </div>
  );
}

/**
 * Im Stapel (Aufträge & Freigaben): was Manni in der Markttraktion vorbereitet hat — Text zum Kopieren, Mail-Programm
 * (nur bei zulässigem Kanal vorbereitet) und der Sprung zum Kontakt/zur Firma. Freigeben/Ablehnen macht der Stapel selbst.
 */
export function CrmStapelDetail({ v, wahl, gewaehlt, onWahl }: {
  v: { eingabe: Record<string, unknown>; bezug?: { art: string; id: string } };
  /** Häkchen je Feld (22.10. spät, Prozess-Schritt mit Feldern — lib/manni/crm-felder-wahl.ts): die vorbereiteten Felder; ohne = nur als Ganzes. */
  wahl?: readonly FeldWahl[] | null; gewaehlt?: ReadonlySet<string>; onWahl?: (f: ReadonlySet<string>) => void;
}) {
  const e = v.eingabe;
  const t = typeof e.text === 'string' ? e.text : typeof e.inhalt === 'string' ? e.inhalt : '';
  const mailto = typeof e._mailto === 'string' ? e._mailto : '';
  const [art, id] = (v.bezug?.id ?? '').split(':');
  const ziel = !id ? '' : art === 'kontakt' ? kontaktAkte(id) : art === 'firma' ? WEG.firma(id) : art === 'deal' ? WEG.deal(id) : '';
  const an = gewaehlt ?? new Set((wahl ?? []).map(f => f.id));
  return (
    <div style={{ marginTop: 12, display: 'grid', gap: 8, fontSize: TYP.bedien, color: C.inkDim }}>
      {wahl && onWahl && (
        <div role="group" aria-label="Felder übernehmen" style={{ display: 'grid', gap: 2 }}>
          <div style={{ fontSize: 12, color: C.inkLeise }}>Übernommen wird nur, was angehakt ist:</div>
          {wahl.map(f => (
            <label key={f.id} style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 44, cursor: 'pointer' }}>
              <input type="checkbox" checked={an.has(f.id)} onChange={x => { const n = new Set(an); if (x.target.checked) n.add(f.id); else n.delete(f.id); onWahl(n); }} style={{ width: 20, height: 20 }} />
              <span><b style={{ color: C.ink }}>{f.name}</b> · {f.wert}</span>
            </label>
          ))}
        </div>
      )}
      {t && <div style={{ whiteSpace: 'pre-wrap', background: hauch(.03), border: `1px solid ${hauch(.06)}`, borderRadius: 10, padding: '10px 12px', maxHeight: 240, overflowY: 'auto', lineHeight: 1.5 }}>{t}</div>}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {t && <button type="button" onClick={() => { void navigator.clipboard?.writeText(t); }} style={{ background: 'none', border: 'none', padding: 0, color: C.aktiv, cursor: 'pointer', fontSize: TYP.bedien, fontFamily: SCHRIFT.text }}>Kopieren</button>}
        {mailto && <a href={mailto} style={{ color: C.aktiv, fontSize: TYP.bedien, textDecoration: 'none' }}>Im Mail-Programm öffnen ↗</a>}
        {ziel && <Link href={ziel} style={{ color: C.aktiv, fontSize: TYP.bedien, textDecoration: 'none' }}>In der Markttraktion öffnen ›</Link>}
      </div>
    </div>
  );
}
