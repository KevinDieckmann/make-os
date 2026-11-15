'use client';

// ─── Brevo — Homepage-Leads: Vorschau „was ginge je Kanal an Brevo“ (15.11.2026) ────────────────────────────────────────────────────
// Zeigt, ohne etwas zu senden (GET /api/brevo?nur=lead-daten, volle Mitglieder): welche Felder Brevo kennt und welche dort noch fehlen, je Kanal
// ein erfundenes Beispiel mit genau den Körpern für Brevo (Kontakt, Liste, Ereignis) und zu den echten Einträgen des Probelaufs dasselbe —
// frisch aus der Akte gerechnet, die Adresse maskiert. Gerechnet wird nur auf dem Server (lib/brevo/lead-daten.ts); hier wird nur gezeichnet.

import { useState } from 'react';
import { FARBE as C, SCHRIFT } from '@/lib/make-one/design';
import { Chip, Knopf, Hinweis, LEUCHT } from '../ui';
import type { LeadVorschau, LeadVorschauZeile } from '@/lib/brevo/lead-daten-server';
import type { FeldErgebnis, FeldStatus } from '@/lib/brevo/lead-daten';
import { PROBE_GRUND_TEXT } from '@/lib/brevo/probelauf';

const STATUS_TEXT: Record<FeldStatus, string> = {
  gesendet: 'geht an Brevo', fehlt: 'fehlt in Brevo — weggelassen', 'art-passt-nicht': 'andere Art in Brevo — weggelassen',
  'wert-fehlt': 'Auswahl in Brevo kennt den Wert nicht — weggelassen', belassen: 'bleibt, wie es in Brevo steht',
};
const BEDINGT_TEXT: Record<string, string> = { leer: 'nur, wenn in Brevo leer', rang: 'nur aufwärts', vereinen: 'kommt dazu', plus: 'Stand in Brevo + 1' };
const zeit = (iso: string) => new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const zeigen = (v: unknown): string => (Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'ja' : 'nein') : String(v));

function Felder({ felder }: { felder: FeldErgebnis[] }) {
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      {felder.map(f => (
        <div key={f.key} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline', color: f.status === 'gesendet' ? C.ink : C.inkLeise }}>
          <code style={{ fontFamily: SCHRIFT.mono, minWidth: 190 }}>{f.name}</code>
          <span>{zeigen(f.wert)}</span>
          {f.status !== 'gesendet' && <span style={{ color: C.inkDim }}>· {STATUS_TEXT[f.status]}</span>}
          {f.status === 'gesendet' && f.bedingt && <span style={{ color: C.inkDim }}>· {BEDINGT_TEXT[f.bedingt] ?? f.bedingt}</span>}
        </div>
      ))}
    </div>
  );
}

function Zeile({ z }: { z: LeadVorschauZeile }) {
  const [offen, setOffen] = useState(false);
  const a = z.abbild;
  const geht = a ? a.felder.filter(f => f.status === 'gesendet').length : 0;
  const fehlt = a ? a.felder.filter(f => f.status === 'fehlt' || f.status === 'art-passt-nicht' || f.status === 'wert-fehlt').length : 0;
  return (
    <div style={{ display: 'grid', gap: 6, padding: '8px 0', borderTop: `1px solid ${C.linie}` }}>
      <button type="button" onClick={() => setOffen(!offen)} aria-expanded={offen} style={{ all: 'unset', cursor: 'pointer', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline', minHeight: 44 }}>
        <span style={{ fontWeight: 600, color: C.ink }}>{z.titel}</span>
        {z.am && <span style={{ color: C.inkDim }}>{zeit(z.am)}</span>}
        {a && <span style={{ color: C.inkLeise }}>{geht} Felder{fehlt ? ` · ${fehlt} weggelassen` : ''} · Ereignis {a.ereignis.event_name}</span>}
        {z.entfaellt && <span style={{ color: C.inkLeise }}>{z.entfaellt}</span>}
        <span style={{ color: C.inkDim }}>{offen ? 'zuklappen' : 'ansehen'}</span>
      </button>
      {offen && a && (
        <div style={{ display: 'grid', gap: 10 }}>
          {z.grund && <div style={{ color: C.inkLeise }}>{PROBE_GRUND_TEXT[z.grund]}</div>}
          <div style={{ color: C.inkLeise }}>Kontakt {a.kontakt ? `(${a.kontakt.email}, Kennung ${a.kontakt.ext_id})` : '(nur ändern — legt keinen Kontakt an)'}</div>
          <Felder felder={a.felder} />
          {a.kontakt?.listIds?.length ? <div>Liste in Brevo: <code style={{ fontFamily: SCHRIFT.mono }}>{a.kontakt.listIds.join(', ')}</code></div> : <div style={{ color: C.inkLeise }}>Keine Liste (in den Brevo-Einstellungen ist für diesen Kanal keine benannt).</div>}
          <div>Ereignis <code style={{ fontFamily: SCHRIFT.mono }}>{a.ereignis.event_name}</code>{a.ereignis.event_properties ? <>: <code style={{ fontFamily: SCHRIFT.mono, color: C.inkDim }}>{Object.entries(a.ereignis.event_properties).map(([k, v]) => `${k}=${zeigen(v)}`).join(' · ')}</code></> : null}</div>
        </div>
      )}
    </div>
  );
}

export function LeadDatenVorschau() {
  const [d, setD] = useState<LeadVorschau | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = async (frisch: boolean) => {
    setFehler(null);
    const r = await fetch(`/api/brevo?nur=lead-daten${frisch ? '&frisch=1' : ''}`, { cache: 'no-store' }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || !j?.ok) { setFehler(j?.fehler ?? 'Vorschau gerade nicht lesbar.'); return; }
    setD(j as LeadVorschau);
  };
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Knopf leise onClick={() => laden(false)}>{d ? 'Vorschau neu laden' : 'Vorschau je Kanal ansehen'}</Knopf>
        {d?.eingerichtet && <Knopf leise onClick={() => laden(true)}>Felder neu aus Brevo lesen</Knopf>}
      </div>
      {fehler && <Hinweis art="achtung">{fehler}</Hinweis>}
      {d && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ color: C.inkLeise }}>
            {d.attribute ? `Felder aus Brevo gelesen am ${zeit(d.attribute.geholt)} (${d.attribute.anzahl}).` : 'Felder aus Brevo noch nicht gelesen — es gilt der Plan vom 15.11.'}
            {' '}Die Vorschau sendet nichts. Felder mit einem Zusatz wie „nur, wenn in Brevo leer“ hängen vom Stand des Kontakts in Brevo ab — der wird erst beim Senden gelesen.
          </div>
          {d.attributeFehler && <Hinweis art="info">{d.attributeFehler}</Hinweis>}
          {d.felder.fehlt.length > 0 && (
            <Hinweis art="info">
              <div style={{ fontWeight: 600 }}>Fehlt in Brevo ({d.felder.fehlt.length}) — wird erst gesendet, wenn es dort angelegt ist</div>
              <div style={{ display: 'grid', gap: 2, marginTop: 6 }}>
                {d.felder.fehlt.map(f => (
                  <div key={f.key}><code style={{ fontFamily: SCHRIFT.mono }}>{f.name}</code> · {f.art}{f.grund === 'andere-art' ? ` (in Brevo: ${f.artInBrevo})` : ''} · {f.wozu}</div>
                ))}
              </div>
            </Hinweis>
          )}
          <div>
            <div style={{ fontWeight: 600 }}>Beispiel je Kanal (erfundene Daten)</div>
            {d.beispiele.map(z => <Zeile key={z.titel} z={z} />)}
          </div>
          <div>
            <div style={{ fontWeight: 600 }}>Aus dem Probelauf ({d.probelaufGesamt}{d.probelaufGesamt > d.probelauf.length ? `, gezeigt ${d.probelauf.length}` : ''})</div>
            {!d.probelauf.length && <div style={{ color: C.inkLeise }}>Noch kein Homepage-Lead im Probelauf.</div>}
            {d.probelauf.map(z => <Zeile key={z.id} z={z} />)}
          </div>
          <div style={{ display: 'grid', gap: 4 }}>
            <div style={{ fontWeight: 600 }}>Geht nie an Brevo</div>
            {d.nie.map(n => <div key={n} style={{ color: C.inkLeise }}>{n}</div>)}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {d.kanaele.map(k => <Chip key={k.kanal} farbe={k.an ? LEUCHT.gut : LEUCHT.achtung}>{k.name}: {k.an ? 'an' : 'aus'}</Chip>)}
          </div>
        </div>
      )}
    </div>
  );
}
