'use client';

// ─── Kontakt › E-Mail › „Aus Brevo-Vorlage senden“ (13.11.2026 spät) ──────────────────────────────────────────────────────────────────────
// Kevin: „Brevo ist nur noch Versand über die Schnittstelle“ — eine Mail aus einer Brevo-Vorlage an DIESEN einen Kontakt, nur per Klick:
//   Vorlage wählen → der Server prüft (Art. 18, Werbesperre, Mail-Ampel, Vorlage aktiv, Platzhalter) und belegt Platzhalter aus der Akte vor →
//   Rückfrage mit Empfänger, Adresse und Vorlage → Senden (POST /api/brevo/senden, einmalig über die anfrageId). Danach steht eine Aktivität „Mail“
//   mit Betreff und Brevo-Kennung (messageId) in der Akte — nie der Text. Vorlagen mit „Anwalt“ im Namen brauchen einen eigenen Haken.

import { useEffect, useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Knopf, Hinweis, feld, useRueckfrage } from '../../ui';
import type { Kontakt } from '@/lib/make-one/crm';
import type { BrevoVorlage } from '@/lib/brevo/vorlagen';
import type { CrmApi } from '../daten';
import { Wahl } from '../Wahl';

type Liste = { vorlagen: BrevoVorlage[]; eingerichtet: boolean; sendenAn: boolean };
type Geprueft = {
  an: string; email: string; vorlage: { id: number; name: string; kuerzel: string | null; betreff: string };
  anwalt: boolean; ampel: { farbe: string; grund: string }; platzhalter: string[]; params: Record<string, string>;
};
type Antwort = { ok: boolean; fehler?: string } & Record<string, unknown>;

async function post(url: string, body: object): Promise<Antwort> {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) return { ok: false, fehler: 'Keine Verbindung — nichts gesendet.' };
  return await r.json().catch(() => ({ ok: false, fehler: `Fehler ${r.status} — nichts gesendet.` })) as Antwort;
}

const neueAnfrage = (): string => crypto.randomUUID();

/**
 * `api` (Markttraktion) lädt nach dem Senden den CRM-Stand neu; die Team-Sicht (components/os/team/TeamCrm.tsx, 14.11.) gibt stattdessen
 * `nachSenden` — dort zeigt der Server den Knopf nur, wenn er senden darf (`brevoSenden`), und prüft je Kontakt die Team-Sicht.
 */
export function VorlageSenden({ k, api, nachSenden, onFertig }: { k: Pick<Kontakt, 'id'>; api?: Pick<CrmApi, 'laden'>; nachSenden?: () => Promise<unknown>; onFertig: (t: string) => void }) {
  const [auf, setAuf] = useState(false);
  const [liste, setListe] = useState<Liste | null>(null);
  const [wahl, setWahl] = useState<string | null>(null);
  const [g, setG] = useState<Geprueft | null>(null);
  const [werte, setWerte] = useState<Record<string, string>>({});
  const [anwalt, setAnwalt] = useState(false);
  const [fehler, setFehler] = useState('');
  // Eine anfrageId je Versuch — ein Doppelklick oder ein Netz-Wiederholer sendet nie zweimal (Server: einmalig).
  const [anfrage, setAnfrage] = useState(neueAnfrage);
  const { bestaetigen, dialog } = useRueckfrage();

  useEffect(() => {
    if (!auf || liste) return;
    void fetch('/api/brevo/vorlagen', { cache: 'no-store' }).then(r => r.json()).then((d: Antwort) => {
      if (!d.ok) { setFehler(d.fehler ?? 'Vorlagen nicht geladen.'); return; }
      setListe(d as unknown as Liste);
    }).catch(() => setFehler('Vorlagen nicht geladen.'));
  }, [auf, liste]);

  const pruefen = async (id: string) => {
    setWahl(id); setG(null); setFehler(''); setAnwalt(false); setAnfrage(neueAnfrage());
    const r = await post('/api/brevo/senden', { pruefen: true, kontaktId: k.id, vorlageId: Number(id) });
    if (!r.ok) { setFehler(r.fehler ?? 'Nicht prüfbar.'); return; }
    const x = r as unknown as Geprueft;
    setG(x); setWerte(x.params ?? {});
  };

  const senden = async () => {
    if (!g) return;
    const ja = await bestaetigen({
      titel: 'Mail über Brevo senden?',
      text: `An ${g.an || 'diesen Kontakt'} (${g.email}) mit der Vorlage „${g.vorlage.kuerzel ? `${g.vorlage.kuerzel} · ` : ''}${g.vorlage.name}“ — Betreff „${g.vorlage.betreff}“. Die Mail geht sofort raus.`,
      ja: 'Jetzt senden',
    });
    if (!ja) return;
    const params = Object.fromEntries(Object.entries(werte).filter(([, v]) => v.trim()));
    const koerper = { kontaktId: k.id, vorlageId: g.vorlage.id, params, anwaltBestaetigt: g.anwalt ? anwalt : undefined };
    let r = await post('/api/brevo/senden', { ...koerper, anfrageId: anfrage });
    // Ein früherer Versand derselben Vorlage blieb unklar (Server: lib/brevo/unklar.ts) — nur auf ausdrückliche Entscheidung noch einmal.
    if (!r.ok && r.unklar === true && !String(r.fehler ?? '').startsWith('Vorlage gesendet? unklar')) {
      const nochmal = await bestaetigen({ titel: 'Womöglich schon gesendet', text: r.fehler ?? '', ja: 'Trotzdem senden', gefahr: true });
      if (!nochmal) { setFehler(r.fehler ?? 'Nicht gesendet.'); return; }
      const neu = neueAnfrage();
      setAnfrage(neu);
      r = await post('/api/brevo/senden', { ...koerper, anfrageId: neu, trotzdem: true });
    }
    if (!r.ok) {
      setFehler(r.fehler ?? 'Nicht gesendet.');
      // Unklar: der Vermerk steht in der Akte — neu laden, damit er sichtbar ist; ein neuer Versuch bekommt eine neue anfrageId.
      if (r.unklar === true) { setAnfrage(neueAnfrage()); if (api) await api.laden(true); else await nachSenden?.(); }
      return;
    }
    setAuf(false); setG(null); setWahl(null); setAnfrage(neueAnfrage());
    if (api) await api.laden(true); else await nachSenden?.();
    onFertig(`Mail „${g.vorlage.betreff}“ über Brevo gesendet und in der Akte festgehalten.`);
  };

  if (!auf) return <Knopf leise onClick={() => setAuf(true)}>Aus Brevo-Vorlage senden</Knopf>;
  const aktive = (liste?.vorlagen ?? []).filter(v => v.aktiv);
  const inaktiv = (liste?.vorlagen.length ?? 0) - aktive.length;
  return (
    <section aria-label="Aus Brevo-Vorlage senden" style={{ display: 'grid', gap: 8, padding: 10, borderRadius: 12, border: '1px solid rgba(255,255,255,.08)' }}>
      {dialog}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: TYP.bedien, fontWeight: 700, color: C.ink }}>Aus Brevo-Vorlage</span>
        {liste && aktive.length > 0 && <Wahl label="Vorlage" liste={aktive.map(v => ({ id: String(v.id), label: v.kuerzel ? `${v.kuerzel} · ${v.name}` : v.name }))} wert={wahl} onWahl={id => void pruefen(id)} />}
        <span style={{ flex: 1 }} />
        <Knopf leise onClick={() => { setAuf(false); setG(null); setWahl(null); setFehler(''); }}>Schließen</Knopf>
      </div>
      {!liste && !fehler && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Vorlagen laden …</span>}
      {liste && !liste.eingerichtet && <Hinweis art="info">Brevo ist nicht eingerichtet.</Hinweis>}
      {liste && liste.eingerichtet && !liste.sendenAn && <Hinweis art="achtung">Senden über Brevo ist aus (BREVO_SCHREIBEN auf dem Server).</Hinweis>}
      {liste && liste.eingerichtet && aktive.length === 0 && <Hinweis art="achtung">Keine aktive Vorlage{inaktiv ? ` (${inaktiv} inaktiv)` : ''} — in Brevo aktivieren, dann unter Marketing › Mail-Vorlagen „Aus Brevo holen“.</Hinweis>}
      {g && (
        <div style={{ display: 'grid', gap: 6 }}>
          <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>An {g.an || 'Kontakt'} · {g.email} · Betreff „{g.vorlage.betreff}“{g.ampel.farbe === 'gelb' ? ` · Ampel gelb: ${g.ampel.grund}` : ''}</div>
          {g.platzhalter.map(n => (
            <label key={n} style={{ display: 'grid', gap: 3 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: C.inkLeise }}>{n}</span>
              <input value={werte[n] ?? ''} onChange={e => setWerte(w => ({ ...w, [n]: e.target.value }))} aria-label={`Platzhalter ${n}`} style={feld} />
            </label>
          ))}
          {g.anwalt && (
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: TYP.bedien, color: C.ink, minHeight: 44 }}>
              <input type="checkbox" checked={anwalt} onChange={e => setAnwalt(e.target.checked)} style={{ width: 20, height: 20 }} />
              Diese Vorlage trägt „Anwalt“ im Namen — ich bestätige, dass der Text so raus darf.
            </label>
          )}
          <div><Knopf aus={g.anwalt && !anwalt} onClick={senden}>Senden …</Knopf></div>
        </div>
      )}
      {fehler && <Hinweis art="kritisch" rolle="alert">{fehler}</Hinweis>}
    </section>
  );
}
