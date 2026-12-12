# Review Ledger public page contract

This page extends `ReviewLedger.publicLanding` in the existing application Intent.
It introduces no new evidence rules or acceptance permissions. Use only public
Kelft alpha.3 and the authenticated Codex adapter; no private compiler sources.

Public syntax reminders: construct payload-free enum values with parentheses,
such as ReviewStatus::Current(); match patterns use ReviewStatus::Current without
parentheses. u8 arithmetic requires explicit widening: use
i32_from_u8(string_byte(text, index)) before subtraction, division or modulo.
Use array_len::<Link>(links) for typed arrays. Do not invent casting syntax.

## Art direction

Build a polished, editorial product page for software-team release reviewers and
hackathon judges. Use dark teal (#16323c), pale lime (#b7e29a), warm off-white
(#f7f8f2), white and restrained muted text (#50636b). Use system sans-serif fonts
and monospace only for compact evidence labels. Avoid external fonts and scripts.
Design tokens should be typed Kelft data reused when composing CSS/SVG.

- Top navigation: a simple ledger/checkmark vector mark, Review Ledger wordmark,
  links to How it works, Why it matters, GitHub and Try it in Jira.
- Spacious two-column hero on dark teal. Eyebrow FOR JIRA SOFTWARE TEAMS. H1:
  "Does the passing check still cover the requirement?" Use responsive large type,
  an accent on the question's important words, and short supporting text about
  connecting a requirement revision, check evidence and human acceptance.
- Hero actions: the tested Watch the 3:40 demo link and a secondary Try it in Jira
  link. Explain underneath that installation is a free evaluation and a Jira site
  administrator is required. Do not call it a Marketplace-approved installation.
- The hero's right-hand visual is an attractive, clearly labeled "Illustrative
  example" showing the SAME passing run before/after a requirement edit: current
  evidence for original order becomes stale for newest first. Show distinct
  requirement and checked-revision labels, not invented real run identifiers.
- A prominent watch section shows the locally generated 16:9 demo-preview.svg,
  wrapped in the approved YouTube link. Give it a visible play symbol and caption
  "Watch the product in Jira · 3:40". The SVG should contain the Review Ledger
  wordmark, a concise "A passing check. A changed requirement." headline, play
  symbol, 3:40 badge and a small stylized evidence/revision motif. Do not simulate
  a screenshot or claim the graphic is footage. It should work as a README image.
- "From a green check to a reviewed decision" is a four-step section: inspect
  passing evidence; edit the requirement and see stale; refresh checks for the new
  revision; let an authorized human record acceptance in Jira. Explicitly say the
  AI explains evidence and cannot approve it.
- "Context for the person making the call" explains four practical capabilities:
  GitHub Actions (exact commit and designated checks); Acceptance Reviewer
  (explain why the result is stale); Atlassian MCP (a separate Studio agent reads
  the same evidence); related Jira work (visible linked findings add context,
  with invoking-user permissions). Use a balanced 2x2 layout, not a wall of badges.
- A compact four-status legend explains Current, Stale, Failed and Missing using
  actual status renderers. Avoid suggesting Any policy justifies every failed job.
- Closing call to try the free evaluation and inspect public evidence. Footer:
  source, support, privacy and "Marketplace submission — under review". Small
  accurate credit: "Authored and generated with Kelft." Link public source.

Keep reading width comfortable, generous margins and section rhythm, subtle
borders and shadows, and no distracting animation. At <=760px stack hero and
feature columns, wrap navigation and buttons; support 320px width without
horizontal overflow. Use relative text sizing, visible focus, useful alternative
text, landmarks, one h1, logical h2 headings, a skip link, and accessible contrast.
All status meanings must be readable in text, not conveyed only by color.

## Canonical links and metadata

The `links` command prints these eight URLs in this exact order, one per line:

1. https://youtu.be/2LxfYKuOrR8
2. https://github.com/EVMlord/jira-review-ledger/blob/main/docs/judges/quickstart.md
3. https://github.com/EVMlord/jira-review-ledger/blob/main/docs/judges/public-workflow.md
4. https://github.com/EVMlord/jira-review-ledger
5. https://github.com/EVMlord/jira-review-ledger/issues
6. https://github.com/EVMlord/jira-review-ledger/blob/main/PRIVACY.md
7. https://github.com/EVMlord/jira-review-ledger/blob/main/docs/marketplace/release.md
8. https://github.com/EVMlord/jira-review-ledger/blob/main/GITHUB-ACTIONS.md

Use a typed collection for these links and consume it in the HTML. Canonical page
URL is https://jira-review-ledger.vercel.app/. Title: "Review Ledger for Jira | Review the evidence behind the check".
Add a useful description, viewport, UTF-8 charset, favicon and Open Graph metadata
using the local preview asset at the production URL. No external runtime resources,
iframe, JavaScript, form, analytics, tracking, cookies, or reviewer API calls.
Ordinary anchors opening YouTube/GitHub are sufficient. Do not use target=_blank.
Relative asset URLs: styles.css, demo-preview.svg, favicon.svg.

## Kelft implementation constraints

One Core file `landing-core.kelft`, no imports and no filesystem/process/network
effects. The installed alpha.3 authoring profile requires an empty capability
policy. Kelft therefore renders all four artifacts as a JSON bundle on stdout;
a small host adapter writes the four fixed filenames. Core `println` appends LF; `eprint` does
not, so emit explicit LF for errors. Public intrinsics: `args`, `array_len`,
`string_len`, `string_byte` (u8), `string_slice` (byte offsets). Avoid JavaScript
syntax, interpolation, raw multiline string assumptions, and unsupported methods.
Use ordinary quoted strings with escaped double quotes and LF escapes. Iterate
typed arrays and compose ordinary strings. Match enum variants with `::` syntax.
Handle command arity before indexing args. Unknown command: stderr "Unknown command\n",
exit 2; no writes. `build` prints one valid JSON object with exactly four keys:
index.html, styles.css, demo-preview.svg, favicon.svg. Their values are the complete
generated UTF-8 text with LF endings and a trailing LF per artifact. JSON-escape
backslash, double quote and control characters properly; preserve Unicode. Define
render_page, render_css, render_preview and render_favicon and call them from the
bundle renderer. The host validates the exact filename set and writes only those
fixed outputs. No arbitrary output paths or file reads are accepted.

HTML helpers must escape text and attribute values. Preserve UTF-8 by appending
unchanged slices for non-special bytes. `escape TEXT` must exercise that helper,
not an independent implementation. Do not hard-code fixture output in branches.
`status NAME` maps current/stale/failed/missing into a typed ReviewStatus enum and
uses the page's actual status renderer. Its exact markup is defined in the Intent.
`video-link` uses the real Link renderer with class `button button-primary`.

Registered fixtures verify these bounded component contracts. Separate host-side
checks will inspect the generated HTML/CSS/SVG and visual layout. Passing fixtures
alone does not certify aesthetics, accessibility, links or deployment.
