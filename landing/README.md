# Public landing page

This proposal extends `ReviewLedger.publicLanding` in the existing [application Intent](../ReviewLedger.kelft). The landing page explains the existing review workflow and links to the approved demo and public evaluation instructions.

The owner accepted the exact proposal hash on December 12, 2026. See [the review record](REVIEW.md) for acceptance and verification evidence, and [the accepted source](landing-core.kelft). Deployment status is separate from acceptance.

Kelft owns the content, typed components, layout, CSS and SVG artwork. The public alpha.3 installed synthesis workflow requires an empty capability policy, so the proposed Core program prints a JSON bundle. `build.mjs` validates its four filenames and writes those bytes; it does not design the page. Visitors receive static HTML, CSS and SVG, without executing Kelft or loading a video player automatically.

## Review scope

Read [DESIGN.md](DESIGN.md), [landing.kelft](landing.kelft), the staged Core candidate and the eight [fixtures](fixtures). The protected Intent embeds the design contract and the root application's landing behavior because alpha.3 installed authoring requires empty context files.

The proposed page includes:

- A responsive introduction explaining why a passing check can become stale.
- A clearly labeled illustrative evidence card, four review steps and the human acceptance boundary.
- Practical explanations of GitHub evidence, Rovo, MCP and permission-filtered related work.
- The four review statuses, a clickable local demo preview, evaluation instructions and support/privacy/source links.
- An accurate Marketplace status of submitted/under review, without implying listing approval.

The public compiler's review hash binds the proposed Core file and the protected inputs/check evidence recorded in its session. It is not a Git commit or deployment approval. The host writer, browser checks, README integration and API regression checks require separate review. Acceptance of a proposal does not establish that the deployed site passes those checks.

## Public workflow

Install the public Kelft alpha.3 release and use `kelft` on PATH. Copy `config.json` to the ignored `config.local.json`, configure the authenticated Codex executable and available model, and confirm subscription coverage. Never commit credentials or local session files.

From this directory:

```text
kelft synth landing.kelft --config config.local.json
kelft review build/ai/intent/<session>
```

Inspect the candidate and reported checks before personally accepting its exact hash:

```text
kelft accept build/ai/intent/<session> --hash sha256:<reviewed-hash>
```

The installed alpha.3 adapter does not expose a reasoning-effort configuration field. An exact effort must not be claimed solely from choosing a model.

Before acceptance, render only a disposable local preview from the staged candidate, from the repository root:

```text
node landing/build.mjs --preview-source landing/build/ai/intent/<session>/candidate/landing-core.kelft
node landing/verify.mjs build/landing-preview
node landing/browser-check.mjs build/landing-preview
```

Set `KELFT_BIN` to an absolute public compiler executable if it is not on PATH. Browser checks use installed Edge on Windows or Chrome on macOS/Linux; `BROWSER_BIN` can select an executable. Captures and the report go to ignored `build/landing-preview-checks`.

After acceptance, these commands rebuild and check the static assets without invoking Codex:

```text
node landing/build.mjs
node landing/build.mjs --check
node landing/replay.mjs
node landing/verify.mjs
node landing/browser-check.mjs
```

The output is `remote/public/index.html`, `styles.css`, `demo-preview.svg` and `favicon.svg`. The README will link the same preview artwork to the approved YouTube demo. The existing authenticated reviewer API remains a separate deployment boundary.

Vercel's existing `remote/vercel.json` serves these checked-in files from `public` at the site root. The four API rewrites are unchanged. Vercel does not need Codex or a compiler at request time. When changing the page, regenerate the assets before committing; the PR/manual workflow verifies reproducibility with its cached public compiler on Windows, macOS and Ubuntu. The Ubuntu guest runs without a network interface.

The fixtures check links, HTML escaping, four status components, the video button and unknown-command handling. Structural and browser checks additionally cover local resources, responsive overflow, anchors, image loading and keyboard access. These checks complement visual review; they are not an exhaustive accessibility audit.
