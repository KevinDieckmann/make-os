'use client';

// ─── Marketing › Newsletter — Versand über Brevo per Klick (14.11.2026) ──────────────────────────────────────────────────────────
// Kevin 13.11. spät: „CRM bleibt in MAKE OS, Brevo nur noch als Versand.“ Nur sichtbar mit dem Schalter „Newsletter über Brevo versenden“
// (Brevo-Einstellungen) und einem Entwurf in Brevo. Drei Schritte, alles per Klick:
//   1. Empfänger abgleichen   — GET/POST /api/brevo/newsletter/empfaenger (Vorschau nur Zahlen, nie Adressen)
//   2. Test-Mail senden       — nur an die eigene Konto-Adresse (der Server nimmt keine andere)
//   3. Jetzt versenden        — Rückfrage „An n Empfänger …“ mit der Zahl, die Brevo jetzt meldet; doppelklick-sicher (anfrageId je Bestätigung)
// Nach dem Versand: Kennzahlen, die der Takt stündlich liest (zugestellt, geöffnet, geklickt, Abmeldungen, Rückläufer). Regeln am Server:
// lib/brevo/newsletter-versand-server.ts, lib/brevo/newsletter-liste-server.ts.

import { useCallback, useEffect, useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Knopf, Chip, LEUCHT, useRueckfrage } from '../../ui';
import type { NewsletterAusgabe } from '@/lib/crm/typen';

interface Lage {
  ok: boolean; fehler?: string; frisch: boolean; offen: number; drauf: number;
  vorschau?: { empfaenger: number; hinzu: number; runter: number; ohne: Record<string, number> };
  letzterAbgleich: { am: string; empfaenger: number } | null;
}

const zeit = (iso: string) => new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const post = async (url: string, body: unknown): Promise<{ status: number; d: Record<string, unknown> | null }> => {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, d: await r.json().catch(() => null) as Record<string, unknown> | null };
};
const fehlerVon = (d: Record<string, unknown> | null, sonst: string) => (typeof d?.fehler === 'string' ? d.fehler : typeof d?.error === 'string' ? d.error : sonst);
const neueAnfrageId = (): string => crypto.randomUUID(); // wie VorlageSenden — nie Zeit/Math.random als Kennung (tests/kennungen.test.ts)

/** Abgleich, Test-Mail und „Jetzt versenden“ — nur für eine Ausgabe mit Entwurf in Brevo, die noch nicht versendet ist. */
export function NewsletterVersand({ a, melde, laden }: { a: NewsletterAusgabe; melde: (t: string) => void; laden: () => Promise<unknown> }) {
  const [lage, setLage] = useState<Lage | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const { bestaetigen, dialog } = useRueckfrage();

  const lageLaden = useCallback(async () => {
    const r = await fetch('/api/brevo/newsletter/empfaenger', { cache: 'no-store' }).catch(() => null);
    setLage(r?.ok ? await r.json().catch(() => null) as Lage | null : null);
  }, []);
  useEffect(() => { void lageLaden(); }, [lageLaden]);

  const abgleichen = async () => {
    setLaeuft(true);
    try {
      const { status, d } = await post('/api/brevo/newsletter/empfaenger', { aktion: 'abgleichen' });
      if (status !== 200) { melde(fehlerVon(d, 'Abgleich gescheitert.')); return; }
      const v = d?.vorschau as Lage['vorschau'] | undefined;
      melde(`Abgleich angestoßen — ${v?.hinzu ?? 0} kommen dazu, ${v?.runter ?? 0} gehen herunter. Brevo übernimmt das in den nächsten Minuten.`);
    } catch { melde('Brevo ist gerade nicht erreichbar.'); } finally { setLaeuft(false); await lageLaden(); }
  };

  const testMail = async () => {
    setLaeuft(true);
    try {
      const { status, d } = await post('/api/brevo/newsletter', { aktion: 'test', id: a.id });
      melde(status === 200 ? `Test-Mail an ${String(d?.an ?? 'deine Adresse')} unterwegs.` : fehlerVon(d, 'Test-Mail gescheitert.'));
    } catch { melde('Brevo ist gerade nicht erreichbar.'); } finally { setLaeuft(false); }
  };

  const versenden = async () => {
    setLaeuft(true);
    try {
      const l = await post('/api/brevo/newsletter', { aktion: 'versand-lage', id: a.id });
      if (l.status !== 200) { melde(fehlerVon(l.d, 'Versand gerade nicht möglich.')); return; }
      const n = Number(l.d?.empfaenger ?? 0);
      const ok = await bestaetigen({
        titel: `An ${n} Empfänger versenden?`,
        text: `„${a.titel}“ geht jetzt über Brevo an alle ${n} Kontakte der Newsletter-Liste — davon ${Number(l.d?.ausMakeOs ?? 0)} aus MAKE OS abgeglichen. Das lässt sich nicht zurückholen.`,
        ja: `An ${n} Empfänger versenden`, gefahr: true,
      });
      if (!ok) return;
      const s = await post('/api/brevo/newsletter', { aktion: 'senden', id: a.id, anfrageId: neueAnfrageId(), bestaetigt: true, empfaenger: n });
      if (s.status !== 200) { melde(fehlerVon(s.d, 'Versand gescheitert.')); if (s.status === 504) await laden(); return; }
      melde(`Versendet an ${n} Empfänger — die Zahlen kommen in der nächsten Stunde.`);
      await laden();
    } catch { melde('Brevo ist gerade nicht erreichbar.'); } finally { setLaeuft(false); }
  };

  const frisch = !!lage?.frisch && !lage.offen;
  const unklar = a.brevoEntwurf?.unklar;
  return (
    <div style={{ display: 'grid', gap: 6, marginTop: 8, padding: 10, borderRadius: 10, background: 'rgba(255,255,255,.03)' }}>
      <div style={{ fontSize: TYP.bedien, color: C.inkDim, fontWeight: 600 }}>Versand über Brevo</div>
      {lage && !lage.ok && <div style={{ fontSize: TYP.bedien, color: LEUCHT.achtung }}>{lage.fehler}</div>}
      {lage?.ok && lage.vorschau && (
        <div style={{ fontSize: TYP.bedien, color: C.inkLeise, lineHeight: 1.5 }}>
          Mit Double-Opt-in: <strong style={{ color: C.ink }}>{lage.vorschau.empfaenger}</strong>
          {lage.vorschau.hinzu || lage.vorschau.runter ? ` · beim Abgleich ${lage.vorschau.hinzu} dazu, ${lage.vorschau.runter} herunter` : ' · Liste aktuell'}
          {' · '}{lage.letzterAbgleich ? `zuletzt abgeglichen ${zeit(lage.letzterAbgleich.am)}` : 'noch nie abgeglichen'}
          {lage.offen ? ` · ${lage.offen} Aufträge an Brevo laufen noch` : ''}
        </div>
      )}
      {unklar && <div style={{ fontSize: TYP.bedien, color: LEUCHT.achtung }}>Versand vom {zeit(unklar.am)} unklar — Brevo hat nicht geantwortet. MAKE OS fragt nach; bis dahin wird nichts erneut gesendet.</div>}
      {lage?.ok && !frisch && <div style={{ fontSize: TYP.bedien, color: LEUCHT.achtung }}>Vor dem Versand die Empfänger abgleichen — der Abgleich gilt 24 Stunden.</div>}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <Knopf leise aus={laeuft || !lage?.ok} onClick={abgleichen}>Empfänger abgleichen</Knopf>
        <Knopf leise aus={laeuft} onClick={testMail}>Test-Mail senden</Knopf>
        <Knopf aus={laeuft || !frisch || !!unklar} onClick={versenden}>Jetzt versenden</Knopf>
      </div>
      {dialog}
    </div>
  );
}

/** Kennzahlen aus Brevo nach dem Versand — nur Zahlen, stündlich in den ersten 7 Tagen nachgezogen. */
export function NewsletterKennzahlen({ a }: { a: NewsletterAusgabe }) {
  const b = a.brevoEntwurf;
  if (!b?.versendetAm) return null;
  const k = b.kennzahlen;
  const quote = (x: number) => (k && k.zugestellt ? ` (${Math.round((x / k.zugestellt) * 1000) / 10} %)` : '');
  return (
    <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
      <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>
        Über Brevo versendet {zeit(b.versendetAm)}{b.empfaenger !== undefined ? ` an ${b.empfaenger} Empfänger` : ''}
        {b.kennzahlenAm ? ` · Zahlen von ${zeit(b.kennzahlenAm)}` : ' · Zahlen kommen in der nächsten Stunde'}
      </div>
      {k && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Chip farbe={LEUCHT.gut}>Zugestellt {k.zugestellt}</Chip>
          <Chip farbe={C.inkDim}>Geöffnet {k.geoeffnet}{quote(k.geoeffnet)}</Chip>
          <Chip farbe={C.inkDim}>Geklickt {k.geklickt}{quote(k.geklickt)}</Chip>
          <Chip farbe={k.abmeldungen ? LEUCHT.achtung : C.inkDim}>Abmeldungen {k.abmeldungen}</Chip>
          <Chip farbe={k.ruecklaeufer ? LEUCHT.achtung : C.inkDim}>Rückläufer {k.ruecklaeufer}</Chip>
        </div>
      )}
      {k && <div style={{ fontSize: 12, color: C.inkLeise }}>Öffnungen sind ein Richtwert — manche Mail-Programme laden vorab.</div>}
    </div>
  );
}
