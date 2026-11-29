'use client';

// ─── Familie — „Inzwischen geändert“ (29.11., Stand je Eintrag) ─────────────────────────────────────────────────────────────────
// Lehnt der Server eine Änderung mit 409 ab (jemand anderes schrieb dazwischen), lädt `useFamilie` den Serverstand nach und behält die
// eigene Fassung hier: „Meine Fassung speichern“ legt sie auf den neuen Stand, „Verwerfen“ nimmt den Serverstand. Nie still verworfen.
// Zwei Gesichter: `zuhause` für die Räume der privaten App (ruhige Zuhause-Klassen), sonst der gemeinsame Baustein `Hinweis`.

import { Hinweis, Knopf } from '../ui';
import type { FamilieApi } from './daten';

export function KonfliktHinweis({ api, zuhause }: { api: Pick<FamilieApi, 'konflikt'>; zuhause?: boolean }) {
  const k = api.konflikt;
  if (!k) return null;
  if (zuhause) {
    return (
      <div role="alert" className="zh-hinweis" style={{ display: 'grid', gap: 8 }}>
        <span>{k.text}</span>
        {k.eigene && <span className="zh-klein">Deine Fassung: „{k.eigene}“</span>}
        <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="zh-knopf" onClick={() => void k.erneut()}>Meine Fassung speichern</button>
          <button type="button" className="zh-pille" onClick={k.verwerfen}>Verwerfen</button>
        </span>
      </div>
    );
  }
  return (
    <Hinweis art="achtung" titel="Inzwischen geändert" rolle="alert" aktion={<><Knopf onClick={async () => { await k.erneut(); }}>Meine Fassung speichern</Knopf> <Knopf leise onClick={k.verwerfen}>Verwerfen</Knopf></>}>
      {k.text}{k.eigene ? <> Deine Fassung: „{k.eigene}“</> : null}
    </Hinweis>
  );
}
