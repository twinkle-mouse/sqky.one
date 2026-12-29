#!/bin/bash

set -euo pipefail

DRY_RUN=""
NO_LOCAL=""
NO_REMOTE=""

while [[ $# -gt 0 ]]; do
  case $1 in
    -d|--dry)
      DRY_RUN="1"
      shift
      ;;
    -l|--no-local)
      NO_LOCAL="1"
      shift
      ;;
    -r|--no-remote)
      NO_REMOTE="1"
      shift
      ;;
    -*|--*)
      echo "Unknown option $1"
      exit 1
      ;;
  esac
done

export DRY_RUN;

export DST="/usr/local/etc/nginx-indexing"
export REMOTE="madeline@v2202508295396374808.supersrv.de"

FILES_TO_COPY=$(echo ./{"common","fonts","fonts.ts","noto-emoji","public","sites","site-configs.json","astro.config.ts","content.config.ts","tsconfig.json","typings","package.json","pnpm-lock.yaml","pnpm-workspace.yaml","server-build.sh"})

echo "Deleting dist folders..."
rm -rf ./sites/*/dist

if [ -z "$NO_LOCAL" ]; then
    echo "Installing local server..."
    chmod +x ./server-copy-and-build-local.sh
    ./server-copy-and-build-local.sh "$FILES_TO_COPY"
fi

if [ -z "$NO_REMOTE" ]; then
    echo "Installing remote server..."
    chmod +x ./server-copy-and-build-remote.sh
    ./server-copy-and-build-remote.sh "$FILES_TO_COPY"
fi