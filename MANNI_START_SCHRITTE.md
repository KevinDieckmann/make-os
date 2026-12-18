# Manni zum Laufen bringen — deine Schritte (17.12.2026)

Nacheinander abarbeiten. Nach jedem Schritt kurz „Schritt N fertig“ in den Chat schreiben — den Rest mache ich.
Passwörter, Codes und 2FA tippst immer nur du; sie gehören nie in den Chat.

---

## Schritt 1 — GitHub-Repos auf privat (2 Minuten, Browser)

Am 13.12. waren beide öffentlich (inklusive Ordner „MAKE Brain privat“).

1. github.com/KevinDieckmann/make-os → **Settings** → ganz unten **Danger Zone** → **Change visibility** → **Make private** → bestätigen.
2. Dasselbe für github.com/KevinDieckmann/make-vault.
3. Prüfen: im privaten Browserfenster (ohne Anmeldung) beide Adressen öffnen → es muss „404“ kommen.

Ausrollen läuft weiter wie bisher (die Server-Aktion hat eigene Schlüssel).

---

## Schritt 2 — Mac: Hören einrichten (10–15 Minuten, Terminal)

Damit Manni auf dem Mac zuhören kann (der Server kann es schon, siehe Schritt 3).

**2a. Homebrew installieren** (fragt einmal dein Mac-Passwort):

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

Am Ende zeigt Homebrew zwei Zeilen „Next steps“ (`echo … >> ~/.zprofile` und `eval …`) — beide genau so ausführen.

**2b. whisper und ffmpeg:**

```bash
brew install whisper-cpp ffmpeg
```

**2c. Sprachmodell (≈ 466 MB, Deutsch gut):**

```bash
mkdir -p ~/.cache/make-os/modelle/whisper && curl -L -o ~/.cache/make-os/modelle/whisper/ggml-small.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin
```

→ „Schritt 2 fertig“. Ich prüfe dann Prüfsumme und Werkzeuge und mache den echten Hörtest im Dev-Server.

---

## Schritt 3 — Server: ist das Sprachmodell da? (2 Minuten, Terminal)

whisper selbst ist schon im Server-Bild. Nur das Modell muss in `/srv/make-os/modelle` liegen:

```bash
ssh make@2.28.108.162 'ls -la /srv/make-os/modelle/whisper/'
```

- Steht dort `ggml-small.bin` → nichts zu tun.
- Fehlt es (Fehler „No such file“) → einmal laden (fragt dein sudo-Passwort):

```bash
ssh -t make@2.28.108.162 sudo bash /srv/make-os/app/deploy/whisper-modell.sh
```

→ „Schritt 3 fertig“ (mit dem, was `ls` gezeigt hat).

---

## Schritt 4 — Server: Obsidian Sync anmelden (10 Minuten, Terminal)

Danach findet Manni deine neuesten Notizen (statt des alten Git-Stands vom September).

```bash
ssh -t make@2.28.108.162
```

Auf dem Server:

```bash
command -v ob || sudo npm install -g obsidian-headless
ob login
ob sync-list-remote
```

- `ob login`: E-Mail, Obsidian-Passwort und 2FA tippst du selbst.
- `ob sync-list-remote` zeigt deine Tresore. Schreib mir **nur den Namen des Tresors** und **welche Ordner NICHT auf den Server sollen**
  (z. B. private Ordner) — keine Passwörter.
- Fragt es nach einem Tresor-Passwort (Ende-zu-Ende-Verschlüsselung): auch das tippst nur du, wenn das Skript es verlangt.

→ „Schritt 4 fertig“ + Tresorname + Ausschluss-Ordner. Ich mache dann zuerst einen Trockenlauf und zeige dir, was passiert; erst auf dein Ja läuft es echt.

---

## Schritt 5 — Upload freigeben (nur ein Satz von dir)

Sobald 1–4 durch sind, mache ich: Commit im Zweig `manni` → Update-Probe mit Altbestand (Bericht „VERLUSTFREI: ja“) →
„Was ist neu“-Eintrag → Server-Sicherung. Dann zeige ich dir das Ergebnis, und **erst auf dein „hochladen“** geht es live.
