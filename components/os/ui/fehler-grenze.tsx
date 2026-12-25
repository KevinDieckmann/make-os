'use client';
// ─── Fehlergrenze (25.12., Bewertung „10/10“) ────────────────────────────────────────────────────────────────────────────────────────
// Bis heute gab es in MAKE OS keine einzige Fehlergrenze: warf eine Karte auf Heute beim Zeichnen, war die ganze Seite weg. Jetzt fängt
// jede Kachel ihren eigenen Fehler — ruhig („konnte nicht geladen werden · erneut“), nie rot, ohne technische Meldung für die Nutzer.
// Die Meldung selbst geht nur in die Browser-Konsole (keine Inhalte an Dritte).
import { Component, type ReactNode } from 'react';
import { Karte } from './flaechen';
import { Leer } from './rueckmeldung';
import { Knopf } from './knoepfe';

export class FehlerGrenze extends Component<{ name: string; children: ReactNode }, { fehler: boolean; versuch: number }> {
  state = { fehler: false, versuch: 0 };
  static getDerivedStateFromError(): Partial<{ fehler: boolean }> { return { fehler: true }; }
  componentDidCatch(e: unknown): void { console.warn(`[MAKE OS] „${this.props.name}“ konnte nicht gezeichnet werden:`, e); }
  render(): ReactNode {
    if (!this.state.fehler) return <KinderMitSchluessel key={this.state.versuch}>{this.props.children}</KinderMitSchluessel>;
    return (
      <Karte i={0}>
        <Leer symbol="↻" aktion={<Knopf leise onClick={() => this.setState(s => ({ fehler: false, versuch: s.versuch + 1 }))}>Erneut versuchen</Knopf>}>
          {this.props.name} konnte gerade nicht geladen werden. Der Rest der Seite läuft weiter.
        </Leer>
      </Karte>
    );
  }
}

/** Neuer Schlüssel je Versuch: „Erneut“ baut die Kachel frisch auf (eigene Zustände und Abrufe beginnen von vorn). */
function KinderMitSchluessel({ children }: { children: ReactNode }) { return <>{children}</>; }
