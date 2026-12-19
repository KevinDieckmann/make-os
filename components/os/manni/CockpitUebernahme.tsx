'use client';
// ─── Vision Control: die Steuer-Tabelle einmal übernehmen (13.12., MANNI_PLAN.md › 8) ─────────────────────────────────────────
// Ablauf in drei Schritten: Reiter wählen + CSV-Datei → Vorschau (was kommt, was ist schon da, was wird übersprungen; Firma → Gesellschaft
// und Wer → Person zuordnen) → „n übernehmen“. Regeln in lib/manni/cockpit-import.ts, Schreiben über POST /api/manni/cockpit.
// 14.12.: dazu „Aus dem Brain“ — die jüngste Aufgaben-Notiz des Vaults (nur gelesen; lib/manni/brain-import.ts), gleicher Ablauf ohne Datei.
import { useState } from 'react';
import { Hinweis, Karte, Knopf, Pillen } from '../ui';
import { FARBE } from '@/lib/make-one/design';
import { finanzOrtName } from '@/lib/einheiten';
import { REITER, type ReiterArt, type CockpitZeile } from '@/lib/manni/cockpit-import';

type Quelle = ReiterArt | 'brain';
type Vorschau = { quelle?: string; zeilen: CockpitZeile[]; uebersprungen: { zeileNr: number; grund: string }[]; firmen: string[]; wers: string[]; schonDa: string[]; spaces: string[]; personen: string[] };
const ARTEN: Quelle[] = [...(Object.keys(REITER) as ReiterArt[]), 'brain'];
const QUELLE_TITEL = (a: Quelle) => (a === 'brain' ? 'Aus dem Brain' : REITER[a].titel);
const auswahl = { fontSize: 14, padding: '8px 10px', borderRadius: 8, background: FARBE.flaeche, color: FARBE.ink, border: `1px solid ${FARBE.linieWeich}`, minHeight: 40 } as const;

export function CockpitUebernahme() {
  const [art, setArt] = useState<Quelle>('aufgaben');
  const [csv, setCsv] = useState('');
  const [datei, setDatei] = useState('');
  const [v, setV] = useState<Vorschau | null>(null);
  const [firma, setFirma] = useState<Record<string, string>>({});
  const [wer, setWer] = useState<Record<string, string>>({});
  const [vorgabe, setVorgabe] = useState('');
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'achtung' | 'kritisch'; text: string } | null>(null);

  const senden = async (aktion: 'vorschau' | 'uebernehmen', text = csv) => {
    const r = await fetch('/api/manni/cockpit', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aktion, ...(art === 'brain' ? { quelle: 'brain' } : { art, csv: text }), zuordnung: { firma, wer, ...(vorgabe ? { vorgabeSpace: vorgabe } : {}) } }) })
      .then(async x => ({ ok: x.ok, d: await x.json().catch(() => ({})) as Record<string, unknown> }))
      .catch(() => ({ ok: false, d: { fehler: 'Nicht erreichbar.' } as Record<string, unknown> }));
    if (!r.ok) { setMeldung({ art: 'kritisch', text: String(r.d.fehler ?? r.d.error ?? 'Fehler') }); return null; }
    return r.d;
  };

  const lesen = async (f: File | undefined) => {
    if (!f) return;
    setMeldung(null); setV(null); setDatei(f.name);
    const text = await f.text();
    setCsv(text);
    const d = await senden('vorschau', text);
    if (d) { setV(d as unknown as Vorschau); if (!vorgabe) setVorgabe(String((d.spaces as string[])?.[0] ?? '')); }
  };

  const brainLesen = async () => {
    setMeldung(null); setV(null);
    const d = await senden('vorschau');
    if (d) { setV(d as unknown as Vorschau); setDatei(String(d.quelle ?? '')); if (!vorgabe) setVorgabe(String((d.spaces as string[])?.[0] ?? '')); }
  };

  const neuRechnen = async () => { const d = await senden('vorschau'); if (d) setV(d as unknown as Vorschau); };

  const uebernehmen = async () => {
    const d = await senden('uebernehmen');
    if (d) { setMeldung({ art: 'gut', text: `${d.neu} übernommen${Number(d.schonDa) ? `, ${d.schonDa} waren schon da` : ''}. Du findest sie unter Aufgaben im Projekt „Geschäftsführung“${art === 'brain' ? ', Liste „Aus dem Brain“ — die Notiz in Obsidian bleibt, wie sie ist' : ''}.` }); await neuRechnen(); }
  };

  const neu = v ? v.zeilen.filter(z => !v.schonDa.includes(z.id)) : [];
  return (
    <Karte>
      <div style={{ fontSize: 15, fontWeight: 650, color: FARBE.ink }}>Aufgaben übernehmen</div>
      <p style={{ fontSize: 13, color: FARBE.inkDim, margin: '6px 0 10px' }}>
        Ab jetzt führt MAKE OS Aufgaben, Fristen und Entscheidungen. Lade je Reiter der Steuer-Tabelle die CSV-Datei hoch (in Google Tabellen: Datei › Herunterladen ›
        CSV) oder lies die offenen Punkte der Aufgaben-Notiz aus dem Brain. Du siehst erst eine Vorschau; dieselbe Zeile zweimal ergibt nie eine Dublette.
      </p>
      <Pillen liste={ARTEN.map(a => ({ id: a, label: QUELLE_TITEL(a) }))} aktiv={art} onWahl={a => { setArt(a); setV(null); setCsv(''); setDatei(''); setMeldung(null); }} />
      {art === 'brain' ? (
        <div style={{ marginTop: 12, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Knopf onClick={async () => { await brainLesen(); }}>Aufgaben-Notiz lesen</Knopf>
          <span style={{ fontSize: 13, color: FARBE.inkLeise }}>{datei || 'Liest die jüngste Notiz „Aufgaben_JJJJ-MM“ — nur offene Punkte, Obsidian wird nicht verändert.'}</span>
        </div>
      ) : (
      <label style={{ display: 'block', marginTop: 12, fontSize: 14, color: FARBE.ink }}>
        <input type="file" accept=".csv,text/csv" onChange={e => { void lesen(e.target.files?.[0]); e.target.value = ''; }} style={{ fontSize: 14 }} />
        {datei && <span style={{ marginLeft: 8, color: FARBE.inkLeise, fontSize: 13 }}>{datei}</span>}
      </label>
      )}

      {v && (
        <div style={{ marginTop: 14, display: 'grid', gap: 10 }}>
          <div style={{ fontSize: 14, color: FARBE.ink }}>
            {neu.length} neu · {v.schonDa.length} schon da · {v.uebersprungen.length} übersprungen
          </div>
          {(v.firmen.length > 0 || v.spaces.length > 1) && (
            <div style={{ display: 'grid', gap: 6 }}>
              <div style={{ fontSize: 13, color: FARBE.inkLeise }}>Welche Gesellschaft? ({art === 'brain' ? 'je Abschnitt der Notiz' : 'Spalte „Firma“'})</div>
              {(v.firmen.length ? v.firmen : ['ohne Angabe']).map(f => (
                <label key={f} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, color: FARBE.ink }}>
                  <span style={{ minWidth: 110 }}>{f}</span>
                  <select style={auswahl} value={f === 'ohne Angabe' ? vorgabe : (firma[f] ?? vorgabe)}
                    onChange={e => (f === 'ohne Angabe' ? setVorgabe(e.target.value) : setFirma({ ...firma, [f]: e.target.value }))}>
                    {v.spaces.map(s => <option key={s} value={s}>{finanzOrtName(s as Parameters<typeof finanzOrtName>[0])}</option>)}
                  </select>
                </label>
              ))}
            </div>
          )}
          {v.wers.length > 0 && (
            <div style={{ display: 'grid', gap: 6 }}>
              <div style={{ fontSize: 13, color: FARBE.inkLeise }}>Wer ist verantwortlich? ({art === 'brain' ? '„· Wer“ am Ende eines Punkts' : 'Spalte „Wer“'} — ohne Zuordnung du, der Name steht dann in der Beschreibung)</div>
              {v.wers.map(w => (
                <label key={w} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, color: FARBE.ink }}>
                  <span style={{ minWidth: 110 }}>{w}</span>
                  <select style={auswahl} value={wer[w] ?? ''} onChange={e => { const n = { ...wer }; if (e.target.value) n[w] = e.target.value; else delete n[w]; setWer(n); }}>
                    <option value="">— ich —</option>
                    {v.personen.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
              ))}
            </div>
          )}
          <div style={{ display: 'grid', gap: 4, maxHeight: 260, overflow: 'auto', borderTop: `1px solid ${FARBE.linieWeich}`, paddingTop: 8 }}>
            {v.zeilen.slice(0, 80).map(z => (
              <div key={z.id} style={{ fontSize: 13, color: v.schonDa.includes(z.id) ? FARBE.inkLeise : FARBE.ink }}>
                {v.schonDa.includes(z.id) ? '✓ ' : '+ '}{z.titel}{z.dueDate ? ` · bis ${z.dueDate.split('-').reverse().join('.')}` : ''}{z.gekuerzt ? ' · Text gekürzt' : ''}
              </div>
            ))}
            {v.zeilen.length > 80 && <div style={{ fontSize: 13, color: FARBE.inkLeise }}>… und {v.zeilen.length - 80} weitere</div>}
            {v.uebersprungen.map(u => <div key={u.zeileNr} style={{ fontSize: 13, color: FARBE.achtung }}>Zeile {u.zeileNr}: {u.grund}</div>)}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Knopf leise onClick={async () => { await neuRechnen(); }}>Zuordnung anwenden</Knopf>
            {neu.length > 0 && <Knopf onClick={async () => { await uebernehmen(); }}>{neu.length} übernehmen</Knopf>}
          </div>
        </div>
      )}
      {meldung && <div style={{ marginTop: 10 }}><Hinweis art={meldung.art}>{meldung.text}</Hinweis></div>}
    </Karte>
  );
}
