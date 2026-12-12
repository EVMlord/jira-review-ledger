# Public toolchain verification

`standalone-forge.yml` runs for relevant pull-request changes to `dev` or `main`,
manual dispatches, and binding release tags. Branch pushes do not start a second
run. A newer run cancels an older run of the same PR; release runs are not cancelled.

Each operating system restores its release archive by version, platform,
architecture and SHA-256. `prepare-kelft.ps1` verifies the archive on every run,
including cache hits, and extracts it into a fresh directory. It also verifies the
cached public source commit and Git objects. Verified inputs are saved before
application builds/tests, so later failures do not discard downloads. There are no
fallback keys to another compiler version. Eviction or branch cache scope can
still cause a new download. All generated application artifacts are rebuilt.

The source path is supplied before building the starter as well as the app. Ubuntu
copies the verified source into its disposable, network-disconnected guest rather
than cloning again. No credentials or application test results are cached.

## Native correctness versus deployment latency

PR #14's Ubuntu job returned five HTTP 502s at the production adapter's 18-second
deadline. The public CLI preflight succeeded in 31.6 seconds on an AMD EPYC runner;
the earlier passing run took 16.2 seconds on an Intel Xeon runner. Both used KVM.
This establishes runner-dependent performance, not a compiler download failure.

The Ubuntu guest sets **test-only** `KELFT_TEST_NATIVE_TIMEOUT_MS=120000` for native
correctness/parity tests. The helper is imported only by tests. Production imports
`reviewer.js` directly, retains its 18-second deadline, and does not read this
variable. An authenticated HTTP test uses the real production adapter with a
stalled child and requires rejection at that deadline even in correctness mode.
Windows and macOS native tests continue using the production adapter unchanged.

Ubuntu logs record cold/repeated CLI timings and host virtualization/CPU details,
and are retained as a workflow artifact even if tests fail. A passing correctness
run **does not certify** that native HTTP requests meet the production deadline on
every Ubuntu VPS. Measure the actual target before deployment; a target exceeding
18 seconds needs a runtime/performance fix, not an increased CI correctness limit.
Wasm hosting is unaffected. No deployment claim is expanded by this CI change.
