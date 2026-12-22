# zsh ve bash için ortak kısım.
# Claude'u, durumunu Pit Wall'a bildiren ek ayar dosyasıyla başlatır. ~/.claude/settings.json değişmez.
function claude {
  case "$1" in
    accept-program|agents|attach|auth|auto-mode|doctor|gateway|import|install|logs|mcp|plugin|plugins|purge|respawn|rm|setup-token|stop|kill|ultrareview|update|upgrade)
      command claude "$@"; return ;;
  esac
  local arg
  for arg in "$@"; do
    case "$arg" in --settings|--settings=*) command claude "$@"; return ;; esac
  done
  if [ -r "$PITWALL_SETTINGS" ]; then
    command claude --settings "$PITWALL_SETTINGS" "$@"
  else
    command claude "$@"
  fi
}
