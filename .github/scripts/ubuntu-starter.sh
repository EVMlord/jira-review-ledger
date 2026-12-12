#!/usr/bin/env bash
# Boot a disposable Noble guest. The release compiler runs as an ordinary guest
# user with its normal broker; hosted runner namespace policy stays intact.
set -euo pipefail
starter=$1
compiler_dir=$2
root=$(mktemp -d)
image=ubuntu@sha256:b7521181b30c566b297c6b60a0a59124213353c05552c67c76285ffef2866486
context=$(mktemp -d)
cp "$compiler_dir/tools/prepare-ubuntu-boundary.py" "$context/"
cat > "$context/Dockerfile" <<EOF
FROM $image
COPY prepare-ubuntu-boundary.py /tmp/
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends bubblewrap ca-certificates git python3-apt binutils gpgv libc6 libcap2 libselinux1 libpcre2-8-0 iproute2 linux-image-virtual initramfs-tools && /usr/bin/python3 -I /tmp/prepare-ubuntu-boundary.py && rm -rf /var/lib/apt/lists/*
EOF
docker build --quiet -t kelft-ci-noble "$context"
container=$(docker create kelft-ci-noble)
docker export "$container" | sudo tar -xpf - -C "$root"
docker rm "$container"
sudo cp -a "$starter" "$root/starter"
sudo cp -a "$compiler_dir" "$root/compiler"
sudo mkdir "$root/ledger"
sudo cp -a "$GITHUB_WORKSPACE"/{*.kelft,forge,remote,packages,related-work,github-browser} "$root/ledger/"
sudo mkdir -p "$root/ledger/examples"
sudo cp -a "$GITHUB_WORKSPACE/examples/support-queue" "$root/ledger/examples/"
(cd "$GITHUB_WORKSPACE" && sha256sum forge/src/{panel,rules}-image.mjs remote/wasm/*.wasm) | sudo tee "$root/ledger/baseline.sha256" >/dev/null
sudo cp "$(command -v node)" "$root/usr/local/bin/node"
sudo cp -L /etc/resolv.conf "$root/etc/resolv.conf"
sudo chmod 755 "$root"
if [[ ! -e "$root/dev/null" ]]; then sudo mknod -m 666 "$root/dev/null" c 1 3; fi
sudo chroot "$root" useradd --create-home --uid 20000 --user-group kelftbuild
sudo chown -R 20000:20000 "$root/starter" "$root/compiler" "$root/ledger"
# Prepare verified inputs before boot; the guest build runs offline.
sudo unshare --mount --propagation private bash -eu -c '
  root=$1
  mount -t proc proc "$root/proc"
  mount --rbind /dev "$root/dev"
  chroot --userspec="$2:$3" "$root" /bin/bash -eu -c "
    export HOME=/tmp
    cd /starter
    export KELFT_SOURCE=/tmp/source
    git clone --depth=1 --branch v0.1.0-alpha.3 --no-checkout https://github.com/kelftlang/kelft.git /tmp/source
  "
' bash "$root" 20000 20000
sudo tee "$root/ci-init" >/dev/null <<'GUEST'
#!/bin/bash
export PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
mountpoint -q /proc || mount -t proc proc /proc
mountpoint -q /sys || mount -t sysfs sys /sys
mountpoint -q /dev || mount -t devtmpfs dev /dev
mount -o remount,rw /
ip link set lo up || exit 1
cd /starter
export HOME=/home/kelftbuild KELFT_SOURCE=/tmp/source KELFT_BIN=/compiler/bin/kelft
if setpriv --reuid="$(stat -c %u .)" --regid="$(stat -c %g .)" --clear-groups bash -ec '
  node build.mjs
  node --test test.mjs
  cd /ledger/forge
  node build-review.mjs
  cd /ledger
  node github-browser/verify.mjs
  sha256sum -c baseline.sha256
  export REVIEW_PANEL_WASM=/ledger/forge/static/review.wasm
  echo "Native CLI preflight (120-second diagnostic limit; HTTP deadline remains 18 seconds)"
  time timeout 120 "$KELFT_BIN" run review.kelft --project-root . -- rev-1 rev-1 pass
  node --test --test-concurrency=1 forge/test/*.test.mjs examples/support-queue/queue.test.mjs remote/hosting.test.js remote/server.test.js
'; then
  echo KELFT_GUEST_BUILD_OK
fi
sync
echo b >/proc/sysrq-trigger
GUEST
sudo chmod 755 "$root/ci-init"
sudo apt-get update -qq
sudo apt-get install -y --no-install-recommends qemu-system-x86
disk=$(mktemp)
truncate -s 8G "$disk"
sudo mkfs.ext4 -q -F -d "$root" "$disk"
accel=tcg
cpu=max
if [[ -c /dev/kvm ]]; then accel=kvm; cpu=host; fi
sudo timeout 40m qemu-system-x86_64 -accel "$accel" -cpu "$cpu" -m 4096 -smp 2 -no-reboot -nographic -nic none \
  -kernel "$root"/boot/vmlinuz-* -initrd "$root"/boot/initrd.img-* \
  -drive "file=$disk,format=raw,if=virtio" \
  -append 'root=/dev/vda rw console=ttyS0 init=/ci-init' | tee "$context/guest.log"
grep -q '^KELFT_GUEST_BUILD_OK' "$context/guest.log"
sudo debugfs -R "dump /starter/src/image.mjs $starter/src/image.mjs" "$disk"
