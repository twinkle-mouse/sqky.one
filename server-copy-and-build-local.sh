#!/bin/bash

set -euo pipefail

echo "Copying files to local folder."
sudo rsync --chown=host:host -adrv $1 "$DST/"

if [ -z "$DRY_RUN" ]; then
    echo "Building local server."
    sudo -u host chmod +x "$DST/server-build.sh"
    sudo -iu host "$DST/server-build.sh" "$DST" "/mnt/shared/public/" "files1"

    echo "Restarting local systemd service."
    sudo systemctl restart nginx-index.service
    echo
fi

echo "Done!"