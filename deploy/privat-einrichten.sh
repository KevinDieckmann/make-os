#!/usr/bin/env bash
# ─── MAKE OS · Private Instanz „nur für uns“ einrichten (27.11., Private App Etappe 3) ────────────────────────────────────────
# Kevin 27.11.: eine eigene App für den privaten Bereich — auf demselben Hetzner-Server als ZWEITER Container (compose: privat,
# privat-arbeiter; Profil „privat“), Adresse https://xn--nurfruns-95a.de (nurfüruns.de). Plan: PRIVAT_APP_PLAN.md,
# Anleitung: UPDATES.md › „Private App hochbringen (27.11.)“.
#
# Aufruf (als make, im App-Ordner, mit Terminal — das Skript fragt nach):
#   cd /srv/make-os/app && deploy/privat-einrichten.sh              # alles: Dateien, Sicherung, Probelauf, Rückfrage, Umzug, Start
#   cd /srv/make-os/app && deploy/privat-einrichten.sh --ohne-umzug # leere private Instanz (kein Umzug) → Einmal-Code fürs erste Konto
#   cd /srv/make-os/app && deploy/privat-einrichten.sh --nur-dateien # nur Ordner, Schlüssel und env-Dateien (kein Docker)
#
# Regeln (eiserne Regeln aus CLAUDE.md):
#   · Idempotent: was schon da ist, bleibt — es wird NIE ein Schlüssel, eine env-Datei oder ein Datenordner überschrieben. Passt etwas
#     nicht zusammen (anderer Brücken-Schlüssel, halb gefüllter Zielordner), bricht das Skript ab und sagt, was zu tun ist.
#   · Nie Werte ins Log: ausgegeben werden nur Namen, Längen und Zähler. Schlüssel entstehen mit `openssl rand -hex 32` (64 Zeichen).
#   · Die Daten der Business-App (/srv/make-os/daten) werden NUR gelesen: zuerst eine Nachtsicherung (deploy/sicherung.sh), dann bindet
#     der Umzug sie schreibgeschützt (:ro) ein. Der Umzug schreibt nur in den LEEREN Ordner /srv/make-os/privat/daten.
#   · Für den Umzug hält das Skript app und arbeiter kurz an (der Umzug lehnt eine laufende App ab) und startet sie IMMER wieder (trap).
#
# Tests: MAKE_OS_BASIS=<Testordner> (statt /srv/make-os) + --nur-dateien — tests/privat-container.test.ts.
set -Eeuo pipefail
umask 077

BASIS=${MAKE_OS_BASIS:-/srv/make-os}
APP=${MAKE_OS_APP:-$BASIS/app}
PRIVAT="$BASIS/privat"
QUELLE="$BASIS/daten"
# Adresse der Instanz (29.11., duplizierbar): Vorgabe ist unsere; für ein weiteres Paar auf eigenem Server MAKE_OS_PRIVAT_ADRESSE setzen
# (https, Umlaute als Punycode xn--…). Anleitung: PRIVAT_NEUE_INSTANZ.md.
ADRESSE=${MAKE_OS_PRIVAT_ADRESSE:-"https://xn--nurfruns-95a.de"}
case "$ADRESSE" in
  https://*) ;;
  *) echo "ABBRUCH: MAKE_OS_PRIVAT_ADRESSE muss mit https:// beginnen" >&2; exit 2 ;;
esac
if ! printf '%s' "$ADRESSE" | LC_ALL=C grep -Eq '^https://[a-z0-9.-]+$'; then
  echo "ABBRUCH: MAKE_OS_PRIVAT_ADRESSE nur Kleinbuchstaben, Ziffern, Punkt, Bindestrich (Umlaute als Punycode), ohne Pfad" >&2; exit 2
fi
BRUECKE_INTERN="http://privat:3000"
ENV_APP="$APP/.env"
ENV_PRIVAT="$APP/.env.privat"
ENV_ARBEITER="$APP/.env.privat-arbeiter"

MODUS=alles
case "${1:-}" in
  '') ;;
  --ohne-umzug) MODUS=ohne-umzug ;;
  --nur-dateien) MODUS=nur-dateien ;;
  *) echo "Aufruf: deploy/privat-einrichten.sh [--ohne-umzug | --nur-dateien]" >&2; exit 2 ;;
esac

schritt() { echo; echo "▸ $*"; }
abbruch() { echo "ABBRUCH: $*" >&2; exit 1; }
# Wert einer Zeile NAME=… aus einer env-Datei (nur intern verglichen, nie ausgegeben).
env_wert() { [ -f "$2" ] && sed -n "s/^$1=//p" "$2" | tail -1 | sed "s/^[\"']//; s/[\"']\$//" || true; }
zufall() { openssl rand -hex 32; }
# Zeilen an die .env der Business-App anhängen — vorher fehlenden Zeilenumbruch am Ende ergänzen (sonst verschmölzen zwei Zeilen).
env_anhaengen() { if [ -s "$ENV_APP" ] && [ -n "$(tail -c1 "$ENV_APP")" ]; then echo >> "$ENV_APP"; fi; printf '%s\n' "$@" >> "$ENV_APP"; }

[ "$(id -u)" != 0 ] || abbruch "nicht als root — als make ausführen (die Container laufen als UID 1000, sonst gehören die Dateien root)."
[ "$(id -u)" = 1000 ] || echo "Hinweis: UID $(id -u) — die Container lesen als UID 1000; Besitz der Ordner prüfen." >&2
command -v openssl >/dev/null || abbruch "openssl fehlt"
[ -f "$APP/compose.yml" ] || abbruch "$APP/compose.yml fehlt — im App-Ordner ausführen (cd /srv/make-os/app)"
[ -f "$ENV_APP" ] || abbruch "$ENV_APP fehlt — die Business-App ist nicht eingerichtet"

# ── 1 · Ordner (0700) ────────────────────────────────────────────────────────────────────────────────────────────
schritt "Ordner unter $PRIVAT"
for d in "$PRIVAT" "$PRIVAT/daten" "$PRIVAT/schluessel" "$PRIVAT/grabsteine" "$PRIVAT/vault" "$PRIVAT/sicherungen"; do
  if [ -d "$d" ]; then echo "  da: $d"; else mkdir -p "$d" && chmod 700 "$d" && echo "  neu: $d"; fi
done

# ── 2 · Schlüssel der privaten Instanz (Datenschlüssel, Pepper) — Dateien 0400, nie überschrieben ─────────────────
schritt "Schlüssel (Datenschlüssel, Pepper)"
for n in daten pepper; do
  f="$PRIVAT/schluessel/$n"
  if [ -s "$f" ]; then
    l=$(head -1 "$f" | tr -d '\r\n' | wc -c | tr -d ' ')
    [ "$l" -ge 32 ] || abbruch "$f ist kürzer als 32 Zeichen — von Hand prüfen (nicht überschrieben)"
    echo "  da: $n ($l Zeichen)"
  else
    zufall > "$f.tmp" && chmod 400 "$f.tmp" && mv "$f.tmp" "$f" && echo "  neu: $n (64 Zeichen)"
  fi
done
# Nie derselbe Schlüssel wie die Business-App (der Umzug prüft das auch).
if [ -s "$BASIS/schluessel/daten" ] && cmp -s "$BASIS/schluessel/daten" "$PRIVAT/schluessel/daten"; then
  abbruch "der private Datenschlüssel ist derselbe wie der der Business-App"
fi

# ── 3 · env-Dateien (chmod 600) ─────────────────────────────────────────────────────────────────────────────────
schritt "env-Dateien"
if [ -f "$ENV_PRIVAT" ]; then
  echo "  da: .env.privat (bleibt, wie sie ist)"
else
  {
    echo "# Private Instanz (deploy/privat-einrichten.sh, $(date +%F)) — eigene Geheimnisse, nie die der Business-App. Nie ins Repo."
    echo "MAKE_OS_ADRESSE=$ADRESSE"
    echo "MAKE_OS_KEY=$(zufall)"
    echo "SESSION_SECRET=$(zufall)"
    echo "MAKE_OS_BRUECKE_KEY=$(zufall)"
    echo "# Optional später (UPDATES.md): ANTHROPIC_API_KEY=… (eigener Schlüssel), TELEGRAM_…, ICLOUD_… — nur, was die private App braucht."
  } > "$ENV_PRIVAT.tmp"
  chmod 600 "$ENV_PRIVAT.tmp" && mv "$ENV_PRIVAT.tmp" "$ENV_PRIVAT" && echo "  neu: .env.privat (MAKE_OS_KEY, SESSION_SECRET, MAKE_OS_BRUECKE_KEY je 64 Zeichen)"
fi
chmod 600 "$ENV_PRIVAT"
# Landingpage /willkommen (28.11., lib/instanz/landing.ts): an. Impressum und Datenschutz sind eigene Seiten der Instanz
# (/willkommen/impressum, /willkommen/datenschutz) aus dem Verantwortlichen unter Einstellungen › Datenschutz — keine fremde Adresse.
# Optional von Hand: MAKE_OS_IMPRESSUM_REGISTER, MAKE_OS_IMPRESSUM_USTID, MAKE_OS_LANDING_PREIS_{PAAR,FAMILIE}_{MONAT,JAHR}, MAKE_OS_LANDING_KONTEN_{PAAR,FAMILIE}. Nur ergänzen, nie ändern.
for zeile in "MAKE_OS_LANDING=an"; do
  name="${zeile%%=*}"
  if grep -q "^$name=" "$ENV_PRIVAT"; then echo "  .env.privat: $name da (bleibt)"
  else { [ -n "$(tail -c1 "$ENV_PRIVAT")" ] && echo; printf '%s\n' "$zeile"; } >> "$ENV_PRIVAT"; echo "  .env.privat: $name ergänzt"; fi
done
PKEY=$(env_wert MAKE_OS_KEY "$ENV_PRIVAT"); BKEY=$(env_wert MAKE_OS_BRUECKE_KEY "$ENV_PRIVAT")
[ ${#PKEY} -ge 32 ] || abbruch ".env.privat: MAKE_OS_KEY fehlt oder ist kürzer als 32 Zeichen"
[ ${#BKEY} -ge 32 ] || abbruch ".env.privat: MAKE_OS_BRUECKE_KEY fehlt oder ist kürzer als 32 Zeichen"
SKEY=$(env_wert SESSION_SECRET "$ENV_PRIVAT")
[ ${#SKEY} -ge 32 ] || abbruch ".env.privat: SESSION_SECRET fehlt oder ist kürzer als 32 Zeichen"
[ "$PKEY" != "$(env_wert MAKE_OS_KEY "$ENV_APP")" ] || abbruch "der Dienstschlüssel der privaten Instanz ist derselbe wie der der Business-App"

if [ -f "$ENV_ARBEITER" ]; then
  [ "$(env_wert MAKE_OS_KEY "$ENV_ARBEITER")" = "$PKEY" ] || abbruch ".env.privat-arbeiter passt nicht zu .env.privat (MAKE_OS_KEY) — von Hand prüfen"
  echo "  da: .env.privat-arbeiter"
else
  { echo "# Nur der Dienstschlüssel der privaten Instanz für privat-arbeiter (deploy/privat-einrichten.sh)."; echo "MAKE_OS_KEY=$PKEY"; } > "$ENV_ARBEITER.tmp"
  chmod 600 "$ENV_ARBEITER.tmp" && mv "$ENV_ARBEITER.tmp" "$ENV_ARBEITER" && echo "  neu: .env.privat-arbeiter"
fi
chmod 600 "$ENV_ARBEITER"

# Brücke „Belegt“ in die .env der Business-App (intern über das Docker-Netz). Vorhanden und anders → Abbruch, nie ersetzen.
ALT=$(env_wert MAKE_OS_BRUECKE_KEY "$ENV_APP")
if [ -z "$ALT" ]; then
  env_anhaengen "# Brücke „Belegt“ zur privaten Instanz (deploy/privat-einrichten.sh, $(date +%F))" "MAKE_OS_BRUECKE_KEY=$BKEY"
  echo "  .env: MAKE_OS_BRUECKE_KEY ergänzt"
elif [ "$ALT" = "$BKEY" ]; then echo "  .env: MAKE_OS_BRUECKE_KEY da (passt)"
else abbruch ".env hat einen ANDEREN MAKE_OS_BRUECKE_KEY als .env.privat — eine der beiden Zeilen von Hand angleichen"; fi
ALT=$(env_wert MAKE_OS_BRUECKE_ADRESSE "$ENV_APP")
if [ -z "$ALT" ]; then env_anhaengen "MAKE_OS_BRUECKE_ADRESSE=$BRUECKE_INTERN"; echo "  .env: MAKE_OS_BRUECKE_ADRESSE=$BRUECKE_INTERN ergänzt"
elif [ "$ALT" = "$BRUECKE_INTERN" ]; then echo "  .env: MAKE_OS_BRUECKE_ADRESSE da (passt)"
else abbruch ".env: MAKE_OS_BRUECKE_ADRESSE zeigt nicht auf $BRUECKE_INTERN — von Hand prüfen"; fi

if [ "$MODUS" = nur-dateien ]; then echo; echo "▸ fertig (nur Dateien) — kein Docker, kein Umzug."; exit 0; fi

# ── 4 · Docker-Stand prüfen ─────────────────────────────────────────────────────────────────────────────────────
cd "$APP"
V=$(docker compose version --short 2>/dev/null | sed 's/^v//') || abbruch "docker compose fehlt"
VMAJ=${V%%.*}; VREST=${V#*.}; VMIN=${VREST%%.*}
{ [ "${VMAJ:-0}" -gt 2 ] || { [ "${VMAJ:-0}" -eq 2 ] && [ "${VMIN:-0}" -ge 24 ]; }; } || abbruch "Docker Compose $V — gebraucht ≥ 2.24 (env_file mit required: false)"
docker image inspect make-os:aktuell >/dev/null 2>&1 || abbruch "Bild make-os:aktuell fehlt — erst ausrollen (Push auf main)"

# ── 5 · Umzug (Sicherung → Probelauf → Rückfrage → Ausführen) ───────────────────────────────────────────────────
umzug_laufen() {
  # $@ = zusätzliche Argumente (leer = Probelauf, --ausfuehren = schreiben). Quelle NUR lesend (:ro), Ziel = der private Ordner.
  docker compose run --rm --no-deps -T \
    -v "$QUELLE:/umzug/quelle:ro" \
    -v "$PRIVAT/daten:/umzug/ziel" \
    -v "$PRIVAT/schluessel:/run/privat-schluessel:ro" \
    -e MAKE_OS_ZIEL_DATEN_SCHLUESSEL_DATEI=/run/privat-schluessel/daten \
    -e MAKE_OS_ZIEL_PEPPER_DATEI=/run/privat-schluessel/pepper \
    app node scripts/privat-umzug.mjs --quelle /umzug/quelle --ziel /umzug/ziel "$@" </dev/null
}
ANGEHALTEN=nein
wieder_starten() { if [ "$ANGEHALTEN" = ja ]; then echo "▸ Business-App wieder starten"; docker compose start app arbeiter || echo "WARNUNG: bitte von Hand: docker compose start app arbeiter" >&2; ANGEHALTEN=nein; fi; }
trap wieder_starten EXIT

if [ "$MODUS" = ohne-umzug ]; then
  schritt "ohne Umzug — die private Instanz startet leer"
elif [ -f "$PRIVAT/daten/system/umzug-bericht.json" ]; then
  schritt "Umzug ist schon gelaufen ($PRIVAT/daten/system/umzug-bericht.json) — übersprungen"
else
  [ -z "$(ls -A "$PRIVAT/daten" 2>/dev/null)" ] \
    || abbruch "$PRIVAT/daten ist nicht leer, aber ohne Umzug-Bericht (abgebrochener Lauf?) — nichts gelöscht. Inhalt prüfen; zum Wiederholen den Ordner leeren lassen (UPDATES.md › Rückweg)"
  [ -d "$QUELLE" ] || abbruch "$QUELLE fehlt"
  [ -t 0 ] || abbruch "der Umzug fragt nach — im Terminal ausführen (ssh -t)"
  docker compose run --rm --no-deps -T app node -e "require('jiti')" </dev/null >/dev/null 2>&1 \
    || abbruch "im Bild fehlt jiti (der Umzug braucht es) — erst den Stand mit jiti als Laufzeit-Abhängigkeit ausrollen"

  schritt "Sicherung der Business-Daten (deploy/sicherung.sh)"
  "$APP/deploy/sicherung.sh" || abbruch "die Sicherung ist gescheitert — ohne frische Sicherung kein Umzug"
  grep -q '"archiv":true' "$QUELLE/system/sicherung.json" || abbruch "die Sicherung meldet kein Archiv — kein Umzug"

  schritt "Business-App kurz anhalten (der Umzug liest einen ruhenden Ordner)"
  ANGEHALTEN=ja
  docker compose stop arbeiter app

  schritt "Probelauf (schreibt nichts) — Zähler je Bestand"
  RC=0; umzug_laufen || RC=$?
  [ "$RC" = 0 ] || abbruch "Probelauf mit Exit $RC (2 = Eingaben/Inhalt, 3 = eine App hält einen Ordner) — nichts geschrieben"

  echo
  echo "Der Umzug schreibt in den LEEREN Ordner $PRIVAT/daten (verschlüsselt mit dem neuen Schlüssel). Die Business-Daten bleiben unberührt."
  read -r -p "Ausführen? Zum Bestätigen UMZIEHEN tippen: " ANTWORT
  [ "$ANTWORT" = UMZIEHEN ] || abbruch "nicht bestätigt — nichts geschrieben"

  schritt "Umzug ausführen"
  RC=0; umzug_laufen --ausfuehren || RC=$?
  [ "$RC" = 0 ] || abbruch "Umzug mit Exit $RC — Bericht fehlt; der Zielordner ist unvollständig (UPDATES.md › Rückweg). Die Quelle ist unberührt."
  [ -f "$PRIVAT/daten/system/umzug-bericht.json" ] || abbruch "kein Umzug-Bericht — bitte prüfen"
  echo "  Bericht: $PRIVAT/daten/system/umzug-bericht.json"
  wieder_starten
fi

# ── 6 · Profil „privat“ einschalten und starten ─────────────────────────────────────────────────────────────────
schritt "Profil privat einschalten"
PROF=$(env_wert COMPOSE_PROFILES "$ENV_APP")
if [ -z "$PROF" ]; then env_anhaengen "COMPOSE_PROFILES=privat"; echo "  .env: COMPOSE_PROFILES=privat ergänzt"
elif printf '%s' ",$PROF," | grep -q ',privat,'; then echo "  .env: COMPOSE_PROFILES enthält privat"
else abbruch ".env: COMPOSE_PROFILES ist schon gesetzt (ohne privat) — von Hand „,privat“ anhängen"; fi

schritt "Container starten (app mit Brücke neu, privat, privat-arbeiter)"
docker compose up -d --no-build --wait app arbeiter privat privat-arbeiter

# ── 6b · Nachtsicherung der privaten Instanz (03:35, 20 Minuten nach der Business-Sicherung; gleiches Skript, gleiche Generationen) ──
schritt "Nachtsicherung der privaten Instanz (Cron)"
CRON_ZEILE="35 3 * * * MAKE_OS_BASIS=$PRIVAT MAKE_OS_APP=$APP MAKE_OS_SICHERUNG_DIENST=privat MAKE_OS_SICHERUNG_PUB=$BASIS/sicherung.pub MAKE_OS_SICHERUNG_PASSWORT=$BASIS/.sicherung-passwort bash $APP/deploy/sicherung.sh >> $PRIVAT/sicherungen/protokoll.txt 2>&1 # make-os-privat"
if crontab -l 2>/dev/null | grep -q '# make-os-privat$'; then echo "  da: Cron-Eintrag make-os-privat"
else { crontab -l 2>/dev/null || true; echo "$CRON_ZEILE"; } | crontab - && echo "  neu: Cron-Eintrag make-os-privat (03:35)"; fi

# ── 6c · Privater Vault (03.12.2026): gefüllt aus der Privat-Ausgabe des Mac-Vaults (deploy/ausgabe-hochladen.sh privat), als eigenes
#        Repo nach $PRIVAT/vault geklont. Abgleich alle 10 Minuten wie beim Business-Vault — Maki schreibt ins Log. Ohne Klon kein Eintrag.
if [ -d "$PRIVAT/vault/.git" ]; then
  schritt "Abgleich des privaten Vaults (Cron)"
  VZEILE="*/10 * * * * bash $APP/deploy/vault-abgleich.sh $PRIVAT/vault >> $PRIVAT/vault-abgleich.txt 2>&1 # make-os-privat-vault"
  if crontab -l 2>/dev/null | grep -q '# make-os-privat-vault$'; then echo "  da: Cron-Eintrag make-os-privat-vault"
  else { crontab -l 2>/dev/null || true; echo "$VZEILE"; } | crontab - && echo "  neu: Cron-Eintrag make-os-privat-vault (alle 10 Min.)"; fi
else
  echo "  Privater Vault noch nicht geklont: als make  git clone <privat-repo> $PRIVAT/vault  und dieses Skript erneut laufen lassen."
fi

# ── 7 · Erstes Konto: Einmal-Code nur, wenn der Umzug keine Konten gebracht hat ───────────────────────────────────
if [ -s "$PRIVAT/daten/konten.json" ] && [ "$(wc -c < "$PRIVAT/daten/konten.json" | tr -d ' ')" -gt 2 ]; then
  schritt "Konten übernommen — kein Einmal-Code nötig. Anmelden unter $ADRESSE/anmelden mit dem bisherigen Passwort."
  echo "  Danach: Konto › Einstellungen › „Zweiter Faktor für alle“ einschalten (die Pflicht kam nicht automatisch mit)."
else
  schritt "Einmal-Code für das erste Konto (gilt kurz, nur einmal)"
  docker compose exec -T privat node scripts/einrichtung-token.mjs </dev/null
fi

# ── 8 · Caddy (29.11.: liest /etc/caddy/Caddyfile; die frühere Aurelia-Konfiguration nur, wenn es sie im Container noch gibt) ──
CADDY_KONF=/etc/caddy/Caddyfile
if docker compose exec -T caddy test -f /etc/caddy-aurelia/Caddyfile </dev/null >/dev/null 2>&1; then CADDY_KONF=/etc/caddy-aurelia/Caddyfile; fi
schritt "Caddy prüfen und neu laden ($CADDY_KONF)"
if docker compose exec -T caddy caddy validate --config "$CADDY_KONF" --adapter caddyfile </dev/null >/dev/null 2>&1; then
  docker compose exec -T caddy caddy reload --config "$CADDY_KONF" --adapter caddyfile </dev/null && echo "  neu geladen"
else
  echo "WARNUNG: caddy validate scheitert — NICHT neu geladen. Von Hand: docker compose exec caddy caddy validate --config $CADDY_KONF --adapter caddyfile" >&2
fi

echo
echo "▸ fertig. Prüfen: curl -sI $ADRESSE/anmelden · docker stats --no-stream · free -m (UPDATES.md › Private App hochbringen)"
