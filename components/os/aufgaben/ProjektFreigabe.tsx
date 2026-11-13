'use client';

// ─── Projekt „Freigegeben für …“ (13.11., Team-Freigaben) ─────────────────────────────────────────────────────────────────────────────
// Ein operatives Team-Konto sieht Aufgaben NUR in Projekten, die hier für es freigegeben sind (und deren Space eine ihm freigegebene
// Gesellschaft ist — `projektFrei` in lib/zugang/freigabe.ts). Die Wahl zeigt nur operative Konten; die Liste kommt aus der Konten-Verwaltung
// des Inhabers (/api/konto/haushalt) — andere sehen die Wahl nicht. Der Server prüft beim Schreiben selbst (nur Inhaber/volles Mitglied).

import { useEffect, useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { WahlMehrfach } from '../crm/Wahl';
import { useInhaber } from '../useInhaber';

interface KontoKurz { speicher: string; name: string; operativ?: boolean; finanzRecht?: 'business' | null }

export function ProjektFreigabe({ wert, onWahl }: { wert: readonly string[]; onWahl: (liste: string[]) => void }) {
  const inhaber = useInhaber();
  const [team, setTeam] = useState<KontoKurz[] | null>(null);
  useEffect(() => {
    if (!inhaber) return;
    fetch('/api/konto/haushalt').then(r => r.json()).then(d => setTeam(d.ok ? (d.konten as KontoKurz[]).filter(k => k.operativ && k.finanzRecht === 'business') : [])).catch(() => setTeam([]));
  }, [inhaber]);
  if (!inhaber || !team || (!team.length && !wert.length)) return null;
  const liste = team.map(k => ({ id: k.speicher, label: k.name }));
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: TYP.bedien, color: C.inkLeise }}>Freigegeben für
      <WahlMehrfach klein label="Freigegeben für" liste={liste} wert={[...wert]} onWahl={m => onWahl(m)} leer="+ Teammitglied" /></span>
  );
}
