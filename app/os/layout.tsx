// MAKE OS — Software-Rahmen. Seit 23.09. verschlankt: die Leiste (eine Ebene),
// der Inhalt, das Manni-Panel, der Taktgeber, der Fehlermelder. Weg sind
// Bereichs-Cockpit, Bauzeit-Hinweis, Onboarding-Erinnerung und Zurufe. Was
// mitläuft, muss etwas tun, nicht nur da sein.
import { Taktgeber } from '@/components/os/Taktgeber';
import { AnfrageBuendel } from '@/components/os/AnfrageBuendel';
import { Kopf } from '@/components/os/Kopf';
import { Leiste } from '@/components/os/Leiste';
import { ManniDock } from '@/components/os/manni/ManniDock';
import { MissionRechts } from '@/components/os/manni/MissionRechts';
import { MissionInstrumente } from '@/components/os/manni/MissionInstrumente';
import { MissionRaster } from '@/components/os/manni/MissionRaster';
import { VisionHuelle } from '@/components/os/manni/VisionHuelle';
import { Stimmung } from '@/components/os/ui/stimmung';
import { SchrittLeiste } from '@/components/os/manni/SchrittLeiste';
import { ManniPanelAusserMission } from '@/components/os/manni/PanelWahl';
import { FehlerMelder } from '@/components/os/FehlerMelder';
import { NutzungsMelder } from '@/components/os/NutzungsMelder';
import { Mitarbeit } from '@/components/os/Mitarbeit';
import { Willkommen } from '@/components/os/Willkommen';
import { UpdateHinweis } from '@/components/os/neuigkeiten/UpdateHinweis';
import { Schnellsuche } from '@/components/os/Schnellsuche';
import { NetzwerkenPopup } from '@/components/os/netzwerken/Popup';
import { NetzwerkenSender } from '@/components/os/netzwerken/Sender';
import { MedienSender } from '@/components/os/medien/Sender';
import { IdeeErfassen } from '@/components/os/bauplan/IdeeErfassen';
import { KuerzelHilfe } from '@/components/os/KuerzelHilfe';
import { BedienungAnwenden } from '@/components/os/ui/bedienung';
import { BereichFarbeQuelle } from '@/components/os/ui/bereich-farbe';
import { wache } from '@/lib/zugang/wache';
import { TeamQuelle } from '@/components/os/TeamQuelle';
import { teamAusKonten } from '@/lib/crm/team-liste';
import { ladeKonten } from '@/lib/zugang/konten';
import { kontoSichtAus } from '@/lib/zugang/konto-sicht';
import { KontoVorab } from '@/components/os/useInhaber';
import { instanzArt } from '@/lib/instanz/art';
import { PrivatHuelle } from '@/components/privat/Huelle';
import { OsHuelle, NurMitRahmen } from '@/components/os/BuehnenFassung';

// Alles hinter der Anmeldung wird je Anfrage gebaut (25.09., schneller Modus): Die Wache liest das
// Sitzungs-Cookie — beim Vorab-Erzeugen während `next build` gibt es keins.
export const dynamic = 'force-dynamic';

export default async function OsLayout({ children }: { children: React.ReactNode }) {
  // Seit 23.09.: ohne gültiges Konto keine Seite — die Middleware prüft die
  // Unterschrift, die Wache prüft, ob es das Konto noch gibt.
  const konto = await wache('/os');
  // CRM-Team aus den Konten (14.10.) — nur Kennung, Vorname, Farbe, Verantwortung; im Browser vor allen Seiten gesetzt.
  const konten = await ladeKonten();
  const team = teamAusKonten(konten.konten, konten.einstellungen);
  // Feinschliff 1 (23.10.): „nur Business“ steht schon beim ersten Bild fest (dieselbe Regel wie /api/konto/ich) — die Leiste zeigt Punkte nur für volle
  // Mitglieder (Unternehmen) nicht erst kurz an. Die Schranke bleibt der Server (403).
  const zuhause = instanzArt() === 'privat';
  const vorab = { nurBusiness: kontoSichtAus(konten, konto.speicher).nurBusiness };
  return (
    <KontoVorab wert={vorab}>
    {/* Bereichsfarbe (31.10.): aktive Wahl und Fokusring in der Farbe von Privat bzw. Business — components/os/ui/bereich-farbe.tsx. */}
    <BereichFarbeQuelle>
    {/* Bühnen-Fassung (18.12., `?fenster=1`): die Hülle trägt das Merkmal, alles in `NurMitRahmen` (Leiste, Kopf, Manni, Instrumente, Anwesenheit,
        Hinweise) wird dann gar nicht gebaut — schon auf dem Server, ohne Aufblitzen (components/os/BuehnenFassung.tsx). Rechte ändert das nicht. */}
    <OsHuelle style={{ display: 'flex', minHeight: '100vh', alignItems: 'stretch' }}>
      <TeamQuelle team={team} />
      {/* Tempo (27.09.): gleiche GET-Abfragen an /api werden geteilt statt dreifach gestellt. */}
      <AnfrageBuendel />
      {/* Bedienung je Gerät (10.10.): „⋯ immer sichtbar“ und die Dichte der Listen als Merkmale am <html> (Einstellungen › Bedienung). */}
      <BedienungAnwenden />
      {/* Schreibt Browser-Fehler mit, damit sie nicht nur auf dem Bildschirm stehen. */}
      <FehlerMelder />
      {/* Wer welchen Bestand geändert hat, schreibt seit 28.09. der Server selbst (lib/store/aenderungsprotokoll.ts). */}
      {/* Schreibt leise mit, welche Seiten benutzt werden — Grundlage der Verbesserungs-Vorschläge. */}
      <NutzungsMelder />
      {/* Die Leiste (26.09.): Home · Wachstum · Privat · Business · Agenten, unten Manni · Brain · System. */}
      {zuhause ? (
        // Private Instanz (28.11., „Unser Zuhause“): Räume oben, Maki-Pille unten statt Leiste und Kopf — components/privat/Huelle.tsx.
        <PrivatHuelle personen={(team ?? []).map(m => ({ id: m.id, name: m.name }))}>
          <Taktgeber />
          {children}
        </PrivatHuelle>
      ) : (<>
      {/* Vision-Stil (18.12., D1): die Stimmung des Modus für alle Bausteine — auch in der Bühne (darum außerhalb von NurMitRahmen). */}
      <Stimmung />
      {/* Vision Control (13.12.): links Manni statt der Leiste — nur, wenn eingeschaltet (app/globals.css › Vision Control). */}
      <NurMitRahmen>
      {/* Neue Hülle (18.12., F3b): die Erde dahinter, Stimmung des Modus, Lichtstrom zur Bühne, am Handy die Bühne als Blatt. */}
      <VisionHuelle />
      <ManniDock />
      <Leiste />
      </NurMitRahmen>
      {/* Höhe aus app/globals.css (18.10.): Fensterhöhe minus der Ablage unten (Manni-Kugel, Anwesenheit; am Handy plus Leiste) — der Inhalt rollt
          nur dort, wo nichts Festes liegt. */}
      <main style={{ flex: 1, minWidth: 0, overflowY: 'auto', overflowX: 'hidden' }}>
        {/* Der Kopf (26.09.): Suche im Space · Idee · Heute · Inbox · Kalender · Index des Space. */}
        <NurMitRahmen>
        <Kopf />
        {/* Vision Control (13.12., B1/B2): Instrumente oben; ab zwei Ansichten das Raster über dem Inhalt der Bühne. */}
        <MissionInstrumente />
        <MissionRaster />
        <Taktgeber />
        </NurMitRahmen>
        {children}
        {/* Unter der Bühne (F3b): jeder Schritt des laufenden Ablaufs — nur, was der Server sagt. */}
        <NurMitRahmen><SchrittLeiste /></NurMitRahmen>
      </main>
      <NurMitRahmen><MissionRechts /></NurMitRahmen>
      </>)}
      <NurMitRahmen>
      {/* Manni läuft rechts auf JEDER /os-Seite mit — in Stufen aufziehbar. In sichtbarer Vision Control gar nicht gebaut (Manni sitzt im Dock, Audit 18.12.). */}
      <ManniPanelAusserMission />
      {/* ⌘K von überall: Kontakte, Firmen, Chancen, Mandate, Bereiche (24.09.). */}
      <Schnellsuche />
      {/* „Idee“ von jeder Seite → Bauplan (25.09.). */}
      <IdeeErfassen />
      {/* „?“ zeigt die Tastenkürzel der Seite (25.12.). */}
      <KuerzelHilfe />
      {/* Zu zweit: wer ist gerade wo (24.09.). Nicht in der privaten App (30.11., Klicktest): „ist gerade hier“ zwischen Partnern
          wirkt wie Aufpassen — Leitplanke der Paar-Forschung (kein Druck, keine Kontrolle). */}
      {!zuhause && <Mitarbeit />}
      {/* Netzwerken (02.10.): „… hat dir einen Termin gebucht“ — die Karte erscheint einmal, bis sie gelesen ist. */}
      <NetzwerkenPopup />
      {/* Netzwerken (03.10.): sendet liegengebliebene Erfassungen von JEDER Seite aus (Öffnen, Netz da, sichtbar, alle 30 s) und zählt sie für die Handy-Leiste. */}
      <NetzwerkenSender />
      {/* Fotos & Videos (09.10.): lädt wartende Stücke von JEDER Seite aus weiter (Öffnen, Netz da, sichtbar) — App offen lassen bei großen Videos. */}
      <MedienSender />
      {/* Einmaliger Gruß beim allerersten Öffnen. */}
      <Willkommen zuhause={zuhause} />
      {/* Nach jedem Update einmal „Was ist neu“ je Person (18.10.) — der Server entscheidet, ob es etwas Neues gibt. */}
      <UpdateHinweis />
      </NurMitRahmen>
    </OsHuelle>
    </BereichFarbeQuelle>
    </KontoVorab>
  );
}
