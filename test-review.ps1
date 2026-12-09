# Run from any directory with the public kelft executable on PATH.
param([string]$Compiler = 'kelft')
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    function Test-Decision($Current, $Checked, $Outcome, $Expected) {
        $raw = & $Compiler run review.kelft --project-root . -- $Current $Checked $Outcome
        if ($LASTEXITCODE -ne 0) { throw "Reviewer failed for $Current $Checked $Outcome" }
        $decision = ($raw -join [Environment]::NewLine) | ConvertFrom-Json
        if ($decision.status -cne $Expected -or -not $decision.reason) {
            throw "Expected $Expected for $Current $Checked $Outcome, received $raw"
        }
    }

    Test-Decision rev-1 rev-1 pass current
    Test-Decision rev-2 rev-1 pass stale
    Test-Decision rev-2 rev-1 fail stale
    Test-Decision rev-2 rev-2 fail failed
    Test-Decision rev-2 '-' missing missing

    function Test-Invalid([string[]]$Inputs) {
        & $Compiler run review.kelft --project-root . -- @Inputs
        if ($LASTEXITCODE -ne 2) { throw "Expected usage error for [$Inputs], received $LASTEXITCODE" }
    }
    Test-Invalid @('rev-1', 'rev-1', 'unknown')
    Test-Invalid @('rev-1', '-', 'pass')
    Test-Invalid @('rev-1', 'rev-1', 'missing')
    Test-Invalid @('rev-1')
    Write-Output 'All review cases passed.'
} finally {
    Pop-Location
}
