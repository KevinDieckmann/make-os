#!/usr/bin/env bash
# ─── MAKE OS · Brain-Ausgaben hochladen (03.12.2026, Kevin: „Ja, auf die Ausgaben umstellen“) ──────────────────────────
# Seit Brain v4 geht NIE mehr der ganze Mac-Vault auf einen Server. Das Vault-Skript scripts/ausgaben.py baut drei Ausgaben
# (Konzept: 00. Fundament/Brain_Entwicklung/Bots_ans_Brain_2026-12-03.md):
#   business  alles außer 80. Privat und scope: privat → Business-Server /srv/make-os/vault (ZOE, Heads, Social, GF-Agent)
#   privat    80. Privat + KONSTITUTION + Regeln + AGENTS.md → nurfüruns.de /srv/make-os/privat/vault (Maki)
#   (oeffentlich geht nicht über dieses Skript, sondern in NEXO_WISSEN der Website.)
# Jede Ausgabe hat ihr EIGENES privates Git-Repo. Der Server gleicht es wie bisher mit deploy/vault-abgleich.sh ab.
#
# Aufruf:  bash deploy/ausgabe-hochladen.sh business|privat|alle [repo] [--ohne-bauen]
#   repo:  zweites Argument (nur bei einer Ausgabe) oder MAKE_AUSGABE_REPO_BUSINESS / MAKE_AUSGABE_REPO_PRIVAT
#   Vault: MAKE_VAULT_DIR, sonst ~/Vaults/MAKE/Make.Claude, sonst ~/Desktop/MAKE/Make.Claude
#   Ausgaben-Ordner: MAKE_AUSGABEN_DIR, sonst <Vault>/../../MAKE_Ausgaben (so schreibt ausgaben.py ohne Argument)
#   Arbeitskopien der Repos: MAKE_AUSGABE_REPOS_DIR, sonst ~/.make-os/ausgaben/<art>
#
# Wie die Schreibungen des Servers erhalten bleiben (ZOE legt Protokolle an, hängt an Zoe_Log & Co. an, legt Vorschläge
# in _inbox ab): Der Mac-Stand geht als Commit auf den Zweig `ausgabe` (Inhalt = genau die Ausgabe, ohne den Arbeitsordner
# anzufassen). `main` holt den Server-Stand und MERGT `ausgabe` hinein. So kommen nur echte Änderungen vom Mac an; was der
# Server selbst geschrieben hat, bleibt stehen, solange der Mac dieselbe Stelle nicht auch geändert hat. Bei einem echten
# Konflikt bricht es ab und meldet ihn, statt zu überschreiben (wie vault-abgleich.sh).
# Was der Server schreibt, kommt NICHT automatisch in den Mac-Vault zurück — der Mac-Vault ist die Wahrheit (Kevin 03.12.).
set -uo pipefail

ART="${1:-}"; shift || true
BAUEN=1; REPO_ARG=""
for a in "$@"; do case "$a" in --ohne-bauen) BAUEN=0 ;; *) REPO_ARG="$a" ;; esac; done
case "$ART" in business|privat|alle) ;; *) echo "Aufruf: $0 business|privat|alle [repo] [--ohne-bauen]"; exit 1 ;; esac
[ "$ART" = alle ] && [ -n "$REPO_ARG" ] && { echo "Bei „alle“ kein Repo als Argument — MAKE_AUSGABE_REPO_BUSINESS/_PRIVAT setzen."; exit 1; }

STANDARD="$HOME/Vaults/MAKE/Make.Claude"; [ -d "$STANDARD" ] || STANDARD="$HOME/Desktop/MAKE/Make.Claude"
VAULT="${MAKE_VAULT_DIR:-$STANDARD}"
[ -d "$VAULT" ] || { echo "Vault nicht gefunden: $VAULT"; exit 1; }
AUSGABEN="${MAKE_AUSGABEN_DIR:-$(cd "$VAULT/../.." && pwd)/MAKE_Ausgaben}"
REPOS="${MAKE_AUSGABE_REPOS_DIR:-$HOME/.make-os/ausgaben}"

melden() {
  echo "$(date '+%F %T') $1"
  [ "${MAKE_OS_VAULT_MITTEILUNG:-an}" = "aus" ] && return 0
  if [ "$(uname)" = "Darwin" ] && command -v osascript >/dev/null 2>&1; then
    osascript -e "display notification \"$1\" with title \"MAKE Brain-Ausgaben\"" >/dev/null 2>&1 || true
  fi
}

# 1 · Ausgaben frisch bauen (das Skript bricht selbst ab, wenn Privates in business landen würde)
if [ "$BAUEN" = 1 ]; then
  python3 "$VAULT/scripts/ausgaben.py" "$AUSGABEN" || { melden "Ausgaben nicht gebaut (ausgaben.py) — nichts hochgeladen"; exit 2; }
fi

hochladen() {
  local art="$1" repo="$2" quelle="$AUSGABEN/$1" ziel="$REPOS/$1"
  local name; name="$(printf '%s' "$art" | tr '[:lower:]' '[:upper:]')"   # macOS hat bash 3.2: kein ${art^^}
  [ -n "$repo" ] || { echo "Kein Repo für $art: MAKE_AUSGABE_REPO_$name setzen oder als zweites Argument geben."; return 1; }
  [ -f "$quelle/_AUSGABE.md" ] || { echo "Keine Ausgabe $art unter $quelle (erst scripts/ausgaben.py laufen lassen)."; return 1; }
  # Zweite Sicherung neben ausgaben.py: Business enthält nie 80. Privat (Ordner) — sonst kein Upload.
  if [ "$art" = business ] && { [ -e "$quelle/80. Privat" ] || [ -e "$quelle/02. MAKE Brain privat" ]; }; then
    melden "ABBRUCH: Business-Ausgabe enthält einen Privat-Ordner — nichts hochgeladen"; return 2
  fi
  mkdir -p "$ziel" && chmod 700 "$REPOS" 2>/dev/null
  cd "$ziel" || return 1
  if [ ! -d .git ]; then git init -q -b main && git remote add origin "$repo"; fi
  git remote set-url origin "$repo"
  local sperre=.git/ausgabe.sperre
  find "$sperre" -maxdepth 0 -mmin +30 -exec rmdir {} \; 2>/dev/null
  mkdir "$sperre" 2>/dev/null || { echo "$art: läuft schon"; return 0; }
  trap 'rmdir "'"$ziel/$sperre"'" 2>/dev/null' EXIT   # hochladen läuft in einer eigenen Subshell

  git fetch -q origin 2>/dev/null || true
  # Server-Stand: main vom Remote übernehmen (erste Runde) bzw. eigene Server-Schreibungen holen
  if git rev-parse -q --verify origin/main >/dev/null; then
    if ! git rev-parse -q --verify main >/dev/null; then git checkout -q -B main origin/main
    else git merge -q --ff-only origin/main 2>/dev/null || git merge -q --no-edit origin/main || { git merge --abort 2>/dev/null; melden "KONFLIKT $art (main) — bitte von Hand lösen: $ziel"; return 1; }
    fi
  fi
  git rev-parse -q --verify ausgabe >/dev/null || { git rev-parse -q --verify origin/ausgabe >/dev/null && git branch -q ausgabe origin/ausgabe; }

  # Mac-Stand als Commit auf `ausgabe` — über einen eigenen Index, der Arbeitsordner bleibt unberührt
  local idx; idx="$(mktemp)"; rm -f "$idx"
  GIT_INDEX_FILE="$idx" git --work-tree="$quelle" add -A . || { rm -f "$idx"; return 1; }
  local baum; baum="$(GIT_INDEX_FILE="$idx" git write-tree)"; rm -f "$idx"
  local eltern=""; git rev-parse -q --verify ausgabe >/dev/null && eltern="-p $(git rev-parse ausgabe)"
  if [ -z "$eltern" ] || [ "$(git rev-parse 'ausgabe^{tree}')" != "$baum" ]; then
    local c; c="$(git commit-tree "$baum" $eltern -m "Ausgabe $art vom Mac $(date '+%F %H:%M')")" && git update-ref refs/heads/ausgabe "$c"
  fi

  # main = Server-Stand + Mac-Änderungen
  if ! git rev-parse -q --verify main >/dev/null || [ -z "$(git rev-parse -q --verify HEAD 2>/dev/null)" ]; then
    git checkout -q -B main ausgabe
  elif ! git merge -q --no-edit -m "Ausgabe $art übernommen" ausgabe; then
    git merge --abort 2>/dev/null
    melden "KONFLIKT $art: Mac und Server haben dieselbe Stelle geändert — bitte von Hand lösen: $ziel"; return 1
  fi
  if git push -q origin main ausgabe; then echo "$(date '+%F %T') $art hochgeladen: $(git ls-files | wc -l | tr -d ' ') Dateien → $repo"
  else melden "Push $art fehlgeschlagen — nächster Versuch beim nächsten Lauf"; return 1; fi
}

FEHLER=0
if [ "$ART" = business ] || [ "$ART" = alle ]; then ( hochladen business "${REPO_ARG:-${MAKE_AUSGABE_REPO_BUSINESS:-}}" ) || FEHLER=1; fi
if [ "$ART" = privat ] || [ "$ART" = alle ]; then ( hochladen privat "${REPO_ARG:-${MAKE_AUSGABE_REPO_PRIVAT:-}}" ) || FEHLER=1; fi
exit $FEHLER
