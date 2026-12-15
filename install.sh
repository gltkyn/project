#!/bin/sh
# Build, install and start the librarian as a systemd user service.
set -e
cd "$(dirname "$0")"

PROJECT_DIR="$(pwd -P)"
LIBRARY_DIR="$PROJECT_DIR/library"

cargo install --path . --force

mkdir -p "$HOME/.config/systemd/user" "$LIBRARY_DIR"
# Keep the service pointed at this checkout's library directory.
sed "s|@LIBRARY_DIR@|$LIBRARY_DIR|g" librarian.service > "$HOME/.config/systemd/user/librarian.service"
[ -e "$LIBRARY_DIR/rules.toml" ] || cp rules.example.toml "$LIBRARY_DIR/rules.toml"

systemctl --user daemon-reload
systemctl --user enable --now librarian
systemctl --user restart librarian

echo
echo "Running at http://localhost:3000   (logs: journalctl --user -u librarian -f)"
echo "Library: $LIBRARY_DIR"
echo "Optional, to keep it running while logged out:  loginctl enable-linger \$USER"
