"""Prepare the public alpha's pinned host libraries for a single build process."""
import hashlib
import json
import os
from pathlib import Path
import shlex
import stat
import subprocess
import sys

compiler, source, output = map(Path, sys.argv[1:])
output.mkdir()
commit = "f567c21684362db37e0aa0a68e71e7614502c45a"
inventory = subprocess.check_output(["git", "-C", source, "show", commit + ":bootstrap/linux-x86_64/supervisor.json"])
packages = {
    "libc.so.6": "g/glibc/libc6_2.39-0ubuntu8.9_amd64.deb",
    "ld-linux-x86-64.so.2": "g/glibc/libc6_2.39-0ubuntu8.9_amd64.deb",
    "libpcre2-8.so.0.11.2": "p/pcre2/libpcre2-8-0_10.42-4ubuntu2.1_amd64.deb",
    "libselinux.so.1": "libs/libselinux/libselinux1_3.5-2ubuntu2.1_amd64.deb",
    "libcap.so.2.66": "libc/libcap2/libcap2_2.66-5ubuntu2.4_amd64.deb",
    "bwrap": "b/bubblewrap/bubblewrap_0.9.0-1ubuntu0.3_amd64.deb",
}

def matches(path, pin):
    return (path.is_file() and path.stat().st_size == pin["size"]
            and stat.S_IMODE(path.stat().st_mode) == pin["mode"]
            and "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest() == pin["sha256"])

command = ["bwrap", "--bind", "/", "/", "--dev-bind", "/dev", "/dev", "--proc", "/proc"]
for pin in json.loads(inventory)["hostBoundary"]["inputs"]:
    host = Path(pin["path"])
    if matches(host, pin):
        continue
    package = packages[host.name]
    archive = output / Path(package).name
    if not archive.exists():
        url = "https://snapshot.ubuntu.com/ubuntu/20261001T000000Z/pool/main/" + package
        print("Fetching", url, flush=True)
        subprocess.run(["curl", "--fail", "--location", "--retry", "5", "--retry-all-errors",
                        "--max-time", "75", "--output", archive, url], check=True)
        subprocess.run(["dpkg-deb", "-x", archive, output], check=True)
    library = output / host.relative_to("/")
    if not matches(library, pin):
        sys.exit("Ubuntu package differs from the public compiler inventory: " + str(library))
    command.extend(["--ro-bind", str(library), str(host)])
wrapper = output / "run-kelft"
wrapper.write_text("#!/bin/sh\nexec " + shlex.join(command + ["--", str(compiler)]) + ' "$@"\n')
os.chmod(wrapper, 0o700)
