# GitHub browser change proposal

This component implements the presentation gate described by `ReviewLedger.githubBrowser` in the existing [application Intent](../ReviewLedger.kelft). It does not replace Review Ledger or its authorization boundary.

The public alpha.3 compiler generated `browser-core.kelft` using the authenticated Codex CLI and `gpt-6.2-astra`, with medium reasoning. The owner explicitly approved the exact hash below on December 12, 2026; `kelft accept` applied that proposal. Integration and deployment checks are separate from proposal acceptance.

## Proposed behavior

- Signed-out, expired, denied and unavailable sessions cannot browse, save configuration or select a commit.
- A ready session progresses through repository, branch, workflow and designated-check selection.
- Only a caller with configuration permission can save a completed configuration.
- A ready reviewer can select a commit after choosing repository and branch, without gaining configuration permission.
- Commit selection accepts exactly 40 or 64 lowercase hexadecimal characters and preserves the entire value. It never substitutes a branch tip or records acceptance.

GitHub calls, token storage, caller permission checks and verification of branch ancestry remain in the host adapter. This small gate does not certify those adapters or the whole app.

## Review before acceptance

The staged proposal is in `build/ai/intent/235905ca2fffd542787e085c776ade09` beneath this directory. Read its `candidate/browser-core.kelft`, this Intent and the registered fixtures. All 13 registered fixtures passed compilation/execution: session states, missing selections, configuration permission, reviewer-only use, SHA-1, SHA-256 and uppercase-SHA rejection. The ready/checks fixtures also exercise an empty SHA. These examples are tests, not exhaustive proofs.

Review hash:

```text
sha256:85fa1d4dafaca717fe8147ee5ec9f984a42d396df7f0f0c2bf033de04a03c0d4
```

The hash identifies this staged proposal and the input/check evidence recorded by the public compiler: proposed file change, Intent, compiler/driver, configuration, policy and fixture digests. It is not a commit ID, compiler-download checksum, deployment approval or video approval. If any protected input changes, re-review the new hash.

From this directory, the owner can inspect and personally accept it:

```powershell
..\build\phase4-release\package\bin\kelft.exe review build/ai/intent/235905ca2fffd542787e085c776ade09
..\build\phase4-release\package\bin\kelft.exe accept build/ai/intent/235905ca2fffd542787e085c776ade09 --hash sha256:85fa1d4dafaca717fe8147ee5ec9f984a42d396df7f0f0c2bf033de04a03c0d4
```

After acceptance, the public Windows alpha.3 compiler rebuilt the source and replayed all 13 fixtures successfully through `kelft run`, with no Codex/provider invocation. The rebuilt executable SHA-256 was `a137fcd92bbb26ed5ed2c32689b645781302867c84967b5a00dc471b80af7f17`, matching the proposal artifact. The native executable requires the public Kelft capability launcher; directly launching it correctly rejects a missing capability context. This is provider-offline verification, not a claim that the machine's network was disabled.

`workflow-view.kelft` imports the accepted module during the Forge build. The host still checks Jira permissions, the caller's GitHub access and branch ancestry before writing any selection. Re-run the fixtures with `kelft run browser-core.kelft --project-root . --capabilities policy.json -- <fixture args>`.

With Node and the public `kelft` executable on PATH, `node github-browser/verify.mjs` replays every fixture from the repository root. Set `KELFT_BIN` to an absolute public executable path if needed. This runner invokes only `kelft run`; it never reads the synthesis configuration or invokes Codex.

For a public installation, use `kelft` on PATH instead of the local relative compiler path. Copy `config.json` to ignored `config.local.json`, provide the authenticated native Codex executable and exact available model, and confirm subscription coverage before running `kelft synth browser.kelft --config config.local.json`. No private compiler repository is required.
