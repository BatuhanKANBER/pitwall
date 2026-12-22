# /etc/zshrc geçmiş dosyasını ZDOTDIR'e göre ayarladı; kullanıcının kendi geçmişine çevir.
[[ $HISTFILE == $_pw_self/* ]] && HISTFILE=$_pw_user/.zsh_history
ZDOTDIR=$_pw_user
[[ -r $ZDOTDIR/.zshrc ]] && . "$ZDOTDIR/.zshrc"
. "$_pw_self/../integration.sh"

_pw_preexec() { printf '\e]7770;run=%s\a' "${${${1%%$'\n'*}//[[:cntrl:]]/}[1,200]}"; }
_pw_precmd() { printf '\e]7770;cwd=%s\a' "$PWD"; }
autoload -Uz add-zsh-hook
add-zsh-hook preexec _pw_preexec
add-zsh-hook precmd _pw_precmd

[[ -z $PITWALL_USER_ZDOTDIR && $ZDOTDIR == $HOME ]] && unset ZDOTDIR
unset _pw_self _pw_user PITWALL_USER_ZDOTDIR
