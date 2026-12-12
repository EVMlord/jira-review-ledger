Add-Type -AssemblyName System.Drawing
$outDir = Join-Path $PSScriptRoot 'images'
$sourceDir = Join-Path $PSScriptRoot '../marketplace/images'
[void](New-Item -ItemType Directory -Force -Path $outDir)
$dark = [System.Drawing.ColorTranslator]::FromHtml('#16323C')
$green = [System.Drawing.ColorTranslator]::FromHtml('#B7E29A')
$white = [System.Drawing.Color]::White
$ink = [System.Drawing.SolidBrush]::new($dark)
$light = [System.Drawing.SolidBrush]::new($white)
$accent = [System.Drawing.SolidBrush]::new($green)
$title = [System.Drawing.Font]::new('Segoe UI', 38, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$body = [System.Drawing.Font]::new('Segoe UI', 28, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$small = [System.Drawing.Font]::new('Segoe UI', 22, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
function New-Canvas {
    $script:canvas = [System.Drawing.Bitmap]::new(1200, 800)
    $script:g = [System.Drawing.Graphics]::FromImage($canvas)
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.Clear($dark)
}
function Save-Canvas([string]$name) {
    $canvas.Save((Join-Path $outDir $name), [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $canvas.Dispose()
}
New-Canvas
$logo = [System.Drawing.Image]::FromFile((Join-Path $sourceDir 'app-logo.png'))
$g.DrawImage($logo, 66, 64, 144, 144)
$logo.Dispose()
$hero = [System.Drawing.Font]::new('Segoe UI', 64, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$g.DrawString('Review Ledger for Jira', $hero, $light, 72, 254)
$g.DrawString("Does the passing check still cover`nthe requirement under review?", $title, $light, 76, 366)
$g.FillRectangle($accent, 78, 530, 94, 6)
$g.DrawString('Inspect the evidence. Record the human decision.', $body, $light, 76, 570)
$g.DrawString('EVMlord', $body, $accent, 76, 704)
Save-Canvas '01-cover.png'
$hero.Dispose()
$cards = @(
    @{ File='02-stale-evidence.png'; Source='review-evidence.png'; Title='A passing check can become stale'; Subtitle='The check passed, but it covered a different requirement revision.' },
    @{ File='03-agent-explanation.png'; Source='agent-explanation.png'; Title='Ask why the evidence is stale'; Subtitle='The agent explains the mismatch and references the same evidence.' },
    @{ File='04-related-work-optional.png'; Source='linked-work.png'; Title='Inspect related work'; Subtitle='A linked Jira issue provides another path for the reviewer to investigate.' }
)
foreach ($card in $cards) {
    New-Canvas
    $g.DrawString($card.Title, $title, $light, 60, 42)
    $g.DrawString($card.Subtitle, $small, $light, 62, 108)
    $g.FillRectangle([System.Drawing.Brushes]::White, 60, 176, 1080, 528)
    $shot = [System.Drawing.Image]::FromFile((Join-Path $sourceDir $card.Source))
    # Keep every screenshot pixel, at its original size, on a larger 3:2 canvas.
    $g.DrawImageUnscaled($shot, 140, 215)
    $shot.Dispose()
    $g.DrawString('Review Ledger for Jira  /  Included quickstart', $small, $accent, 62, 739)
    Save-Canvas $card.File
}
foreach ($resource in @($ink, $light, $accent, $title, $body, $small)) { $resource.Dispose() }
