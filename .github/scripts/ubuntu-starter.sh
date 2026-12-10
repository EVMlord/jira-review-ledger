#!/usr/bin/env bash
# Build in Ubuntu 24.04 userspace on a runner kernel that permits ordinary-user namespaces.
set -euo pipefail
starter=$1
compiler_dir=$2
root=$(mktemp -d)
image=ubuntu@sha256:b7521181b30c566b297c6b60a0a59124213353c05552c67c76285ffef2866486
context=$(mktemp -d)
cat > "$context/Dockerfile" <<EOF
FROM $image
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends bubblewrap ca-certificates curl git python3 && rm -rf /var/lib/apt/lists/*
EOF
docker build --quiet -t kelft-ci-noble "$context"
container=$(docker create kelft-ci-noble)
docker export "$container" | sudo tar -xpf - -C "$root"
docker rm "$container"
sudo cp -a "$starter" "$root/starter"
sudo cp -a "$compiler_dir" "$root/compiler"
sudo cp "$(command -v node)" "$root/usr/local/bin/node"
sudo cp -L /etc/resolv.conf "$root/etc/resolv.conf"
sudo chown -R "$(id -u):$(id -g)" "$root/starter"
# Mount proc and dev only within the transient build mount namespace.
sudo unshare --mount --propagation private bash -eu -c '
  root=$1
  mount -t proc proc "$root/proc"
  mount --rbind /dev "$root/dev"
  chroot --userspec="$2:$3" "$root" /bin/bash -eu -c "
    export HOME=/tmp
    cd /starter
    export KELFT_SOURCE=/tmp/source
    git clone --depth=1 --branch v0.1.0-alpha.2 --no-checkout https://github.com/kelftlang/kelft.git /tmp/source
    python3 ubuntu-runtime.py /compiler/bin/kelft /tmp/source /tmp/alpha-runtime
    export KELFT_BIN=/tmp/alpha-runtime/run-kelft
    node build.mjs
    node --test test.mjs
  "
' bash "$root" "$(id -u)" "$(id -g)"
cp "$root/starter/src/image.mjs" "$starter/src/image.mjs"
