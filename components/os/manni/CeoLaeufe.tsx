'use client';
// ─── Vision Control: die festen CEO-Läufe einrichten (13.12., MANNI_PLAN.md › 8) ─────────────────────────────────────────
// Zeigt die vier Läufe aus lib/manni/ceo-laeufe.ts mit Zeitplan und ob sie schon als Hintergrundaufgabe beim CEO-Office liegen.
// „Einrichten“ legt nur die fehlenden an — über den vorhandenen Weg POST /api/agenten/laeufe (aktion „planen“); kostet ein Lauf mehr als
// die Schwelle, kommt erst die Schätzung und ein zweiter Klick. Nur Business (Sicht des Plans über `space=business`).
import { useCallback, useEffect, useState } from 'react';
import { Hinweis, Karte, Knopf } from '../ui';
import { FARBE } from '@/lib/make-one/design';
import { CEO_HEAD, CEO_LAEUFE, ceoAuftrag, ceoLaufVon } from '@/lib/manni/ceo-laeufe';
import { neueKennung } from '@/lib/kennung';

type Plan = { id: string; titel: string; aktiv: boolean; letzterLauf?: string };
const TAG = ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function wann(z: (typeof CEO_LAEUFE)[number]['zeitplan']): string {
  if (z.art !== 'wiederkehrend') return 'einmalig';
  if (z.rhythmus === 'taeglich') return `täglich ${z.uhrzeit}`;
  if (z.rhythmus === 'werktags') return `werktags ${z.uhrzeit}`;
  return `${(z.tage ?? [1]).map(t => TAG[t]).join(', ')} ${z.uhrzeit}`;
}

export function CeoLaeufe() {
  const [plan, setPlan] = useState<Plan[] | null>(null);
  const [kiAus, setKiAus] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'achtung' | 'kritisch'; text: string } | null>(null);
  const [kosten, setKosten] = useState<string | null>(null);
  // Audit 18.12.: Ladefehler ≠ „nichts eingerichtet“. Bei einem Fehler gibt es KEIN „Einrichten“ — sonst legte ein Klick bezahlte Läufe doppelt an.
  const [fehler, setFehler] = useState(false);

  const laden = useCallback(() => {
    setFehler(false);
    fetch('/api/agenten/laeufe?space=business', { cache: 'no-store' })
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d: { plan?: unknown; hintergrundKi?: boolean }) => {
        if (!Array.isArray(d.plan)) throw new Error('ohne Plan');
        setPlan(d.plan as Plan[]); setKiAus(d.hintergrundKi === false);
      })
      .catch(() => { setPlan(null); setFehler(true); });
  }, []);
  useEffect(() => { laden(); }, [laden]);

  const da = new Set((plan ?? []).map(p => ceoLaufVon(p.titel)?.kennung).filter(Boolean));
  const fehlen = CEO_LAEUFE.filter(l => !da.has(l.kennung));

  const einrichten = async (bestaetigt: boolean) => {
    setLaeuft(true); setMeldung(null);
    let neu = 0;
    for (const l of fehlen) {
      const r = await fetch('/api/agenten/laeufe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aktion: 'planen', anfrageId: neueKennung('ceo'), kostenBestaetigt: bestaetigt, aufgabe: { agent: { art: 'head', headId: CEO_HEAD }, titel: l.titel, auftrag: ceoAuftrag(l), zeitplan: l.zeitplan } }),
      }).then(async x => ({ status: x.status, d: await x.json().catch(() => ({})) as { kostenBestaetigen?: boolean; schaetzung?: { text?: string }; fehler?: string; error?: string } }))
        .catch(() => ({ status: 0, d: { fehler: 'Nicht erreichbar.' } as { kostenBestaetigen?: boolean; schaetzung?: { text?: string }; fehler?: string; error?: string } }));
      if (r.status === 409 && r.d.kostenBestaetigen) { setKosten(r.d.schaetzung?.text ?? 'mehr als üblich'); break; }
      if (r.status !== 200) { setMeldung({ art: 'kritisch', text: `„${l.titel}“: ${r.d.fehler ?? r.d.error ?? 'nicht eingerichtet'}` }); break; }
      neu++;
    }
    if (neu) { setKosten(null); setMeldung({ art: 'gut', text: `${neu} ${neu === 1 ? 'Lauf' : 'Läufe'} eingerichtet.` }); }
    setLaeuft(false); laden();
  };

  return (
    <Karte>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 650, color: FARBE.ink }}>Feste CEO-Läufe</div>
        <div style={{ fontSize: 13, color: FARBE.inkLeise }} aria-busy={plan === null && !fehler}>{fehler ? 'Stand unbekannt' : plan === null ? <span className="manni-skelett" style={{ display: 'inline-block', width: 120, height: 14 }} aria-hidden /> : `${CEO_LAEUFE.length - fehlen.length} von ${CEO_LAEUFE.length} eingerichtet`}</div>
      </div>
      <p style={{ fontSize: 13, color: FARBE.inkDim, margin: '6px 0 10px' }}>
        Das CEO-Office arbeitet sie im Takt ab. Ergebnisse kommen als Bericht, Entscheidungen als Karte rechts — nichts verlässt das System ohne deinen Klick. Nur Business.
      </p>
      <div style={{ display: 'grid', gap: 8 }}>
        {CEO_LAEUFE.map(l => (
          <div key={l.kennung} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 4, padding: '8px 0', borderTop: `1px solid ${FARBE.linieWeich}` }}>
            <div style={{ fontSize: 14, color: FARBE.ink }}>{l.titel.replace('CEO · ', '')}</div>
            <div style={{ fontSize: 13, color: da.has(l.kennung) ? FARBE.gut : FARBE.inkLeise }}>{plan !== null && da.has(l.kennung) ? '✓ eingerichtet' : wann(l.zeitplan)}</div>
            <div style={{ fontSize: 13, color: FARBE.inkLeise, gridColumn: '1 / -1' }}>{l.kurz}</div>
          </div>
        ))}
      </div>
      {fehler && <div style={{ marginTop: 10 }}><Hinweis art="kritisch" titel="Stand der Läufe nicht geladen" aktion={<Knopf leise onClick={laden}>Neu laden</Knopf>}>Ob die Läufe schon eingerichtet sind, ist gerade nicht zu sehen. Darum gibt es jetzt kein „Einrichten“ — sonst entstünden Läufe doppelt.</Hinweis></div>}
      {kiAus && <div style={{ marginTop: 10 }}><Hinweis art="achtung">Die Hintergrund-KI ist aus (Einstellungen › Datenschutz) — eingerichtete Läufe starten erst, wenn sie an ist.</Hinweis></div>}
      {meldung && <div style={{ marginTop: 10 }}><Hinweis art={meldung.art}>{meldung.text}</Hinweis></div>}
      {plan !== null && !fehler && fehlen.length > 0 && (
        <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
          {kosten && <Hinweis art="info">Jeder Lauf kostet etwa {kosten}. Mit „Kosten bestätigen“ richtest du sie trotzdem ein.</Hinweis>}
          <Knopf haupt onClick={async () => { await einrichten(!!kosten); }} aus={laeuft}>
            {kosten ? 'Kosten bestätigen und einrichten' : fehlen.length === CEO_LAEUFE.length ? 'Alle vier Läufe einrichten' : `${fehlen.length} fehlende einrichten`}
          </Knopf>
        </div>
      )}
    </Karte>
  );
}
