# MAKE OS — Übergabe an einen weiteren Entwickler und Betreiber

Stand 23.11.2026. Für eine Person, die am Code weiterbaut UND den Live-Server mit betreut. Hier stehen nur Wege und Regeln, keine
Schlüssel, keine Adressen, keine Daten. Die Zugänge vergeben Kevin oder Malin, nie die neue Person selbst.

> **Wichtig vorab:** Wer Zugang zum Live-Server hat (`make` darf `sudo`), kann alle echten Daten lesen. Das schließt Gesundheit,
> Finanzen, Familie, CRM und Postfächer ein, denn der Datenschlüssel liegt in der Server-`.env`. Deshalb gibt es den Server-Zugang
> **erst nach** unterschriebenem Auftragsverarbeitungsvertrag (Art. 28 DSGVO) und Vertraulichkeitsvereinbarung. Den Code-Zugang und
> die Demo gibt es sofort.

---

## 1 · Zugänge — wer was bekommt, in welcher Reihenfolge

| # | Zugang | Wofür | Wer richtet ein | Wann |
|---|---|---|---|---|
| 1 | GitHub: Mitarbeit am Repo `make-os` (Rolle „Write“), **nicht** `make-vault` | Code lesen, Branches, Pull Requests | Kevin (GitHub › Settings › Collaborators) | sofort |
| 2 | Schutz für `main`: nur über Pull Request mit Freigabe von Kevin; kein direkter Push, kein Force-Push | Ein Push auf `main` rollt live aus (siehe 4) | Kevin (Settings › Branches › Branch protection) | **vor** Nr. 1 |
| 3 | Vertrag: AVV + Vertraulichkeit (Vorlage `datenschutz/AVV_VORLAGE.md`, für diesen Fall anpassen und anwaltlich prüfen lassen) | Rechtsgrundlage für den Blick in echte Daten | Kevin | vor Nr. 4 |
| 4 | SSH: eigener Schlüssel für den Admin-Nutzer `make` | Server betreuen, Sicherung, Notfall | Kevin oder Malin mit `deploy/ssh-schluessel-hinzufuegen.sh` | nach Nr. 3 |
| 5 | Hetzner: Mitglied im Projekt (Rolle so klein wie möglich) | Konsole, Abbilder, Neustart im Notfall | Kevin (Hetzner Console › Projekt › Mitglieder) | nach Nr. 3 |
| 6 | Optional App-Konto (Einladung, `finanzRecht: 'business'`, ohne Haushalt) | Bauplan-Board sehen und Karten abarbeiten | Kevin in der App (Konto › Konten) | bei Bedarf |
| 7 | Notfall-Schlüssel (Datenschlüssel, age-Identität, Sicherungspasswort, NOTFALL.md › 1) | nur, wenn die Person den Notfall allein lösen soll | Kevin entscheidet | später, bewusst |

**SSH-Schlüssel eintragen (Nr. 4):**

```bash
# am Rechner der neuen Person — privat bleibt dort, mit Passphrase
ssh-keygen -t ed25519 -C "<vorname>-make-os"
# Kevin oder Malin trägt NUR die .pub-Zeile ein
ssh -t make@<SERVER> bash /srv/make-os/app/deploy/ssh-schluessel-hinzufuegen.sh
# die neue Person prüft
ssh make@<SERVER> 'sudo -n true && echo ok'
```

Wieder entziehen: `… ssh-schluessel-hinzufuegen.sh --entfernen "<Schlüssel>"`, dazu GitHub-Mitarbeit und Hetzner-Mitgliedschaft
entfernen. `--liste` zeigt die eingetragenen Fingerabdrücke.

**Im Datenschutz der App nachtragen** (System › Datenschutz › Empfänger): Eintrag „Betrieb und Weiterentwicklung (extern)“,
Rolle Auftragsverarbeiter, AVV-Status mit Datum und Unterlage.

---

## 2 · Erste Tage — ohne echte Daten

1. **Lesen, in dieser Reihenfolge:** `README.md` → `CLAUDE.md` (vor allem „Eiserne Regeln“, „Plattform-Regel“, „Datenschicht“) →
   `DEPLOY.md` → `NOTFALL.md` → `DEMO.md` → `BAUSTAND.md` (was gerade läuft) → `ROADMAP_Q4.md` (Plan) → `UPDATES.md` (was online ist,
   was wartet). Je Bereich liegt eine eigene `CLAUDE.md` im Ordner (z. B. `lib/gesundheit/CLAUDE.md`).
2. **Lokal starten:** Node 22, `npm ci`, dann `./start.sh --entwicklung` → http://localhost:3001. Das legt eine `.env.local` mit
   Wegwerf-Schlüsseln an. Erstes Konto über den Einmal-Code: `node scripts/einrichtung-token.mjs`.
3. **Mit Beispieldaten arbeiten:** die Demo-Instanz (`DEMO.md` › „Lokal starten“) sät einen erfundenen Haushalt mit Konten, CRM,
   Aufgaben, Kalender, Finanzplan. Damit lässt sich jede Ansicht vorführen und testen.
4. **Prüfen wie die CI:** `npx tsc --noEmit` (mit `NODE_OPTIONS=--max-old-space-size=8192`), `npx vitest run`, `npx next lint`.
   Alles muss grün sein, sonst rollt nichts aus.

---

## 3 · So wird gearbeitet

- **Branches:** gebaut wird auf Feature-Branches, gesammelt auf einem Update-Branch. Auf `main` kommt nur ein Pull Request, den
  Kevin freigegeben hat (CLAUDE.md › „Hochladen nur auf Kevins Wort“). Frühere Freigaben gelten nicht für neue Stände.
- **Vor jedem Upload, Pflicht:**
  1. Update-Probe mit Altbestand (`DEPLOY.md` › „Update-Probe“). Steht im Bericht „VERLUSTFREI: nein“, wird nicht hochgeladen.
  2. Frische Sicherung am Server (`bash deploy/sicherung.sh`, letzte Zeile `: ok`).
  3. Eintrag „Was ist neu“ in `lib/neuigkeiten/eintraege.ts`.
  4. Einmal-Schritte und Rückweg in `UPDATES.md`.
- **Updates sind additiv:** neue Felder optional, neue Bestände neben die alten, nie Daten umschreiben ohne Sicherung und Rückweg.
- **Neue Route →** Eintrag im Routen-Register (`lib/zugang/routen-register.ts`). **Neuer Bestand mit Personenbezug →** Speicher-Register
  (`lib/crm/speicher-register.ts`). Die Wächter-Tests werden sonst rot.
- **Trennung serverseitig:** Privat/Business, Personen und Haushalte filtert der Server. Die Oberfläche blendet nie nur aus.
  Jede neue Ansicht bekommt einen Wächtertest „Sicht X bekommt nichts aus Y“.
- **Aufgaben kommen vom Bauplan-Board** (`/os/bauplan`): Ideen → Bereit → In Arbeit → Zum Testen → Fertig. Abgearbeitet wird „Bereit“
  von oben. Fertig gebaute Karten gehen mit „So testet ihr“ nach „Zum Testen“. Nach „Fertig“ schieben nur Kevin oder Malin, nach ihrer
  Abnahme.

---

## 4 · Betrieb des Live-Servers

- **Aufbau:** Hetzner, Docker Compose mit `app` · `arbeiter` · `caddy`. Ordner unter `/srv/make-os/{app,daten,vault,sicherungen}`.
  Admin-Nutzer `make` mit `sudo`, kein Root-Login.
- **Ausrollen:** ein Merge auf `main` startet `.github/workflows/pruefen-und-ausrollen.yml`. Die Action prüft (tsc, vitest, lint), baut das
  Bild und schickt es an den Server (`DEPLOY.md` › „Ausrollen“). Das dauert etwa 5 Minuten, die alte Version läuft solange weiter. Nie auf
  dem Server selbst bauen (1 vCPU).
- **Sicherung:** jede Nacht um 03:15 verschlüsselt (age), 14/8/12 Generationen. Der Mac holt sie morgens ab, dazu kommen tägliche
  Hetzner-Abbilder. Probe-Restore einmal im Quartal (`DEPLOY.md` › „Probe-Restore“).
- **Lagebild:** in der App unter `/os/hoi` (Head of IT). Es zeigt Sicherung, Abholung, Zertifikate, Fehler und Sperren, nur als Zahlen.
- **Notfall:** `NOTFALL.md` (Server weg → läuft wieder, Rückweg nach einem Upload).
- **Geheimnisse** liegen nur in `/srv/make-os/app/.env` am Server, gesetzt über die Skripte in `deploy/` (z. B. `google-verbinden.sh`,
  `whatsapp-verbinden.sh`). Diese Werte nie ins Repo, nie in Chats, Tickets oder fremde Werkzeuge kopieren.

---

## 5 · Regeln für echte Daten (nicht verhandelbar)

1. **Echte Daten bleiben auf dem Server.** Nie `.data` oder Sicherungen auf den eigenen Rechner kopieren. Ausnahme: ein Notfall, den Kevin
   ausdrücklich freigibt.
2. **Nie echte Daten in Tests, Fixtures, Screenshots, Issues, KI-Werkzeuge oder Fehlerberichte.** Zum Nachstellen nimmt man die Demo-Saat.
3. **In echte Bestände nur schauen, wenn es für eine konkrete Aufgabe nötig ist** (Fehler, Restore). Jeder solche Blick steht kurz im
   Bauplan-Kommentar der Karte: was, wann, warum.
4. **Nichts geht an Dritte** ohne Freigabe von Kevin oder Malin. Das gilt für Mails, Nachrichten, Exporte und Konten.
5. **Keine fremden Konten auf der Live-Instanz.** Testkunden bekommen eine eigene Instanz (CLAUDE.md › Plattform-Regel).
6. **Nichts Persönliches in den Code:** keine Namen, Gesundheitsangaben, festen Firmen oder Beträge in Code, Prompts oder Standards.
   Die Wächter `tests/vor-upload-datenschutz.test.ts`, `tests/privat-neutral.test.ts` und `tests/repo-sauber.test.ts` prüfen das.
7. **Fällt etwas auf** (Datenpanne, verlorenes Gerät, verdächtiger Zugriff): sofort Kevin und Malin informieren. Prozess:
   `datenschutz/DATENPANNEN.md`.

---

## 6 · Stand bei der Übergabe

- **Online** ist `main`. Der nächste gesammelte Stand liegt auf dem Branch `update-2111` und wartet auf Kevins Upload-Freigabe.
  Inhalt und Klickliste stehen in `BAUSTAND.md` und `UPDATES.md`.
- **Die Software in den Alltag bringen:** Kevin und Malin legen im Bauplan-Board fest, was zuerst wirklich benutzt werden soll. Je Bereich
  gilt: fertig bauen, benutzen, Rückmeldung als Karte, dann der nächste Bereich (`PLAN.md`). Einmal pro Woche schauen alle gemeinsam
  aufs Board: Was ist im Test, was hakt, was kommt als Nächstes?
- **Bekannte offene Punkte:** `ROADMAP_Q4.md`, `PLATTFORM_PLAN.md` (Plattform-Schulden), offene Fragen am Ende der jeweiligen
  Bereichs-Dokumente.
