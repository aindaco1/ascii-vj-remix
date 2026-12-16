#!/usr/bin/env bash
# Hosted runners also configure external package feeds. Only Ubuntu archives
# supply the desktop dependencies and the matching deb-src indexes.
set -euo pipefail
sources=/etc/apt/sources.list.d/ubuntu.sources
test -s "$sources"
apt=(sudo apt-get -o "Dir::Etc::sourcelist=$sources" -o Dir::Etc::sourceparts=- -o Acquire::Retries=3)
"${apt[@]}" update
"${apt[@]}" install -y "$@"
