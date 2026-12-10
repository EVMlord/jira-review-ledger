# @evmlord/kelft-forge-binding

Install an exact release with `pnpm add --save-exact @evmlord/kelft-forge-binding@0.2.1` and commit the lockfile. To install the release archive, verify its SHA-256 checksum first, then use `pnpm add ./evmlord-kelft-forge-binding-0.2.1.tgz`.

The browser entry point exports `mountActionPanel`. Supply a button, output element, start event, action map, and authenticated resolver transition callback. Each transition receives state and an event and returns a version 0.2 frame containing state and ordered commands. A render command sets text and pending state. An invoke command calls an action explicitly registered by the consumer. Its result arrives as the configured success event, and failures produce an error event.

The `/worker` entry exports `executeModule(module, frame)` for a compiled browser-events-v1 Wasm module. Use it inside a Forge resolver under the default Custom UI script policy. The host enforces authorization for every privileged action. The `/storage` entry accepts the Forge KVS adapter and an entity name for conditional writes.

The Node `/build` entry exports `stageProject` and `runBuild`. Staging extracts the pinned public compiler libraries and copies `bridge.kelft` beside the application source. Set `KELFT_BIN` to the public v0.1.0-alpha.3 executable; an optional `KELFT_SOURCE` must contain commit `34d01441faf7d6b2b7025ace128f674120fb3f72`. Git and tar must be on PATH.
