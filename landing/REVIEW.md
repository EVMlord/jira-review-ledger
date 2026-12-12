# Landing-page proposal review

Date: December 12, 2026. Status: the owner approved the exact hash below and the public compiler accepted it.

Acceptance event: `sha256:048ba0d74368bc7128a97d3c4b6ce4b351e4cec36b21723231d334042f2ddf66`.

## What this proposal does

The proposed `landing-core.kelft` extends the existing application's public landing behavior. Typed links, review steps, features, statuses and design tokens produce the page's HTML, CSS, demo-preview SVG and favicon. The page explains stale evidence, shows the review journey and integration benefits, and links to the existing video, evaluation, source, support and privacy materials. Its evidence card is explicitly illustrative.

The public alpha.3 compiler generated and verified the proposal through the authenticated Codex CLI using `gpt-6.2-astra`. No private compiler repository was used. The adapter does not expose a reasoning-effort setting; medium effort is not independently verified.

## Inspect locally

- [Rendered page](../build/landing-preview/index.html)
- [Desktop capture](../build/landing-preview-checks/desktop.png)
- [Mobile capture](../build/landing-preview-checks/mobile.png)
- [320-pixel capture](../build/landing-preview-checks/narrow.png)
- [Candidate Core source](build/ai/intent/2ba04a73bad882d59693448033d74671/candidate/landing-core.kelft)
- [Accepted Core source, available in the repository](landing-core.kelft)
- [Protected Intent](landing.kelft), [design brief](DESIGN.md), [fixtures](fixtures)
- Separately reviewed host files: [build.mjs](build.mjs), [verify.mjs](verify.mjs), [browser-check.mjs](browser-check.mjs)

The preview, captures and proposal session are ignored local files; they are not public URLs.

## Results

- Public compiler: compiled successfully, all eight registered fixtures passed, no reported findings.
- The Core program generated exactly four valid UTF-8/LF artifacts through the empty capability policy.
- Structural checks passed: required destinations, actual tested status/link components, semantic landmarks, metadata, local resources and 16:9 artwork.
- Isolated headless Edge checks passed at 1440, 390 and 320 pixels: no horizontal overflow, broken fragment links or detected clipped text; images loaded; keyboard Tab exposed the skip link; no browser exceptions or automatic external requests.
- Full-page captures were visually inspected at all three widths. This is not a comprehensive assistive-technology audit.
- All eight canonical public destinations returned HTTP 200 on this date. HTTP reachability does not certify third-party service availability indefinitely.

The generated preview bytes have these SHA-256 digests:

| File | SHA-256 |
| --- | --- |
| index.html | `4308508a8b27c4fa9a51ede3913c7bedb3db0d82dff40ebc856080de444e66cd` |
| styles.css | `9a269e3682e6075791f098f08ee9b5d96bfa8e2665ac497175649ab690bbed45` |
| demo-preview.svg | `9fc9bcc35d10934ad04f5c73454442b1d047ab1c237f67282f24a19abab9b37f` |
| favicon.svg | `e3826f324df3b16304b0a622c730b5f7ae5cab50ba29257985979cb62a519e91` |

## Exact acceptance

```text
sha256:3bb1502fce2bfb4d1bbc4d6684c26cfc391496c2c286aea0bbeb7f9800f6a52f
```

This is the public compiler's review hash for this candidate and its recorded protected inputs and fixture evidence. It is not an asset checksum, Git revision, deployment approval, or a hash of the separate browser review. Changing protected inputs requires a new review hash.

From `landing/`, the owner can inspect and personally accept:

```powershell
..\build\phase4-release\package\bin\kelft.exe review build/ai/intent/2ba04a73bad882d59693448033d74671
..\build\phase4-release\package\bin\kelft.exe accept build/ai/intent/2ba04a73bad882d59693448033d74671 --hash sha256:3bb1502fce2bfb4d1bbc4d6684c26cfc391496c2c286aea0bbeb7f9800f6a52f
```

An independent public installation can use `kelft` on PATH instead of this workspace's relative executable. See the [public workflow](README.md).

## Integration after acceptance

The generated assets are integrated into `remote/public`, and the repository README uses the same SVG as a clickable YouTube preview. The existing PR/manual workflow now rebuilds and compares the static assets and replays the fixtures using the cached public compiler on all three supported operating systems. Existing API rewrites and authentication code are unchanged.

The post-acceptance public-compiler rebuild and a second comparison build reproduced all four hashes above without invoking Codex. All eight fixtures passed provider-offline replay. This means no provider invocation, not that the Windows machine's network was disabled.

The integrated site passed structural and headless browser checks. The existing Wasm HTTP contract tests passed; the native parity case was skipped in that focused run because this change does not alter native reviewer code. The local Vercel function bundler also produced working signed responses for all four operations through both route forms. Unauthenticated requests to all eight route forms returned 401, and an unknown operation returned 404.

Deployment and remote CI results must be recorded separately; local acceptance is not evidence that the production homepage has changed.
