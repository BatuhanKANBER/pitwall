#!/bin/bash
# Claude'un durum satırı verisinden limitleri Pit Wall'a iletir, sonra kullanıcının kendi durum satırını aynen çalıştırır.
input=$(cat)
printf '%s' "$input" | /usr/bin/curl -s -m 1 --unix-socket "$PITWALL_SOCK" --data-binary @- "http://pitwall/$PITWALL_ID/StatusLine" >/dev/null 2>&1
dir=${CLAUDE_PROJECT_DIR:-$PWD}
for f in "$dir/.claude/settings.local.json" "$dir/.claude/settings.json" "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json"; do
  [ -r "$f" ] || continue
  cmd=$(/usr/bin/plutil -extract statusLine.command raw -o - "$f" 2>/dev/null) || continue
  [ -n "$cmd" ] || continue
  printf '%s' "$input" | /bin/sh -c "$cmd"
  exit $?
done
exit 0
