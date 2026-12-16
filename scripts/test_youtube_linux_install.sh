#!/usr/bin/env bash
# Install the final packages in fresh distro images. No checkout, toolchain
# or host media utilities are mounted in the test containers.
set -euo pipefail
bundle=src-tauri/target/release/bundle
for format in deb rpm; do
  files=("$bundle/$format/"*."$format")
  [[ "${#files[@]}" == 1 && -f "${files[0]}" ]]
  image=ubuntu:24.04
  if [[ "$format" == rpm ]]; then image=quay.io/fedora/fedora:44; fi
  docker run --rm -i -v "$PWD/${files[0]}:/tmp/remix.$format:ro" "$image" bash -seu <<'CHECK'
if [[ -f /tmp/remix.deb ]]; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -qq -y --no-install-recommends /tmp/remix.deb
else
  dnf -q -y --setopt=install_weak_deps=False install /tmp/remix.rpm
fi
ldd /usr/bin/ascii-vj-remix >/tmp/linkage
if grep 'not found' /tmp/linkage; then exit 1; fi
bin=(/usr/lib/*/resources/ffmpeg/linux-x86_64/bin)
[[ "${#bin[@]}" == 1 ]]
helpers=/usr/libexec/ascii-vj-remix-dev/youtube
cd /tmp
export PATH=/no-external-tools
"$helpers/yt-dlp" --ignore-config --version
"$helpers/deno" eval 'if (6 * 7 !== 42) Deno.exit(1)'
"$bin/ffmpeg" -v error -f lavfi -i sine=duration=1 -c:a aac audio.m4a
"$bin/ffprobe" -v error -show_entries stream=codec_name audio.m4a
CHECK
  echo "Verified installed application linkage and isolated helpers on $image"
done
