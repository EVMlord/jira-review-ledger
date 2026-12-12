# Hackathon submission graphics

These four PNGs are the prepared Codegeist submission assets. Each is 1200 × 800 pixels (3:2). The gallery images show the included ordering quickstart rehearsal, not the later GitHub workflow shown in the approved demo video.

| File | Purpose |
| --- | --- |
| `01-cover.png` | Project cover |
| `02-stale-evidence.png` | A passing check becoming stale after a requirement edit |
| `03-agent-explanation.png` | The agent explaining the same evidence and revision mismatch |
| `04-related-work-optional.png` | Optional related-work gallery image |

The images were visually reviewed before being added to Git: no personal names, email addresses, avatars or account identifiers are visible. The public publisher name, demonstration run identifier and test issue key are intentional.

To regenerate on Windows with PowerShell and System.Drawing, run from the repository root:

```powershell
./docs/codegeist/render-graphics.ps1
```

The script uses the tracked source images in `docs/marketplace/images` and the Segoe UI font. Rendering can vary with the installed font and graphics stack. It overwrites these four PNGs; inspect any regenerated images before publishing them.

The owner confirmed that the hackathon entry was submitted. Keeping these assets in Git preserves the prepared submission materials; it does not change or resubmit the Devpost entry.
