# Pit Wall kullanıcının kendi zsh dosyalarını aynen yükler, sonra entegrasyonu ekler.
_pw_self=$ZDOTDIR
ZDOTDIR=${PITWALL_USER_ZDOTDIR:-$HOME}
[[ -r $ZDOTDIR/.zshenv ]] && . "$ZDOTDIR/.zshenv"
_pw_user=${ZDOTDIR:-$HOME}
ZDOTDIR=$_pw_self
