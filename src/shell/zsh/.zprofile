ZDOTDIR=$_pw_user
[[ -r $ZDOTDIR/.zprofile ]] && . "$ZDOTDIR/.zprofile"
_pw_user=${ZDOTDIR:-$HOME}
ZDOTDIR=$_pw_self
