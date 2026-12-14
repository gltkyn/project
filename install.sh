#!/bin/sh
# Build, install and start the librarian as a systemd user service.
set -e
cd "$(dirname "$0")"

cargo install --path . --force

mkdir -p ~/.config/systemd/user ~/YZ
cp librarian.service ~/.config/systemd/user/librarian.service
[ -e ~/YZ/rules.toml ] || cp rules.example.toml ~/YZ/rules.toml

systemctl --user daemon-reload
systemctl --user enable --now librarian
systemctl --user restart librarian

echo
echo "Running at http://localhost:3000   (logs: journalctl --user -u librarian -f)"
echo "Rules:   ~/YZ/rules.toml"
echo "Optional, to keep it running while logged out:  loginctl enable-linger \$USER"
