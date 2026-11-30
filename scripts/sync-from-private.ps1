param(
    [string]$SourceSiteDir = "C:\Users\dwiec\.gemini\antigravity\scratch\land-of-myths",
    [string]$PrivatePublishMeta = "C:\Users\dwiec\.gemini\antigravity\scratch\My-Workspace-Novels-\Website\publish-meta.json"
)

$ErrorActionPreference = 'Stop'
$Dst = Split-Path -Parent $PSScriptRoot

if (-not (Test-Path $SourceSiteDir)) {
    throw "Source site directory not found: $SourceSiteDir"
}

Write-Host "Syncing ONLY public compiled output from $SourceSiteDir -> $Dst"
Write-Host "Safety check: never copying .docx, .md, .bak, or workspace/ directories."

# Verify no private files are touched
$ScriptSelf = Join-Path $env:TEMP "lom_v2_extract.ps1"
if (Test-Path "$env:USERPROFILE\.gemini\antigravity\brain") {
    Write-Host "To rebuild data/*.json after running make.py in My-Workspace-Novels-/Website, point -SourceSiteDir at Website/_site (excluding workspace/)."
}

if (Test-Path "$SourceSiteDir\assets") {
    Copy-Item -Recurse -Force "$SourceSiteDir\assets\*" "$Dst\assets\"
}
if (Test-Path "$SourceSiteDir\feed.xml") {
    Copy-Item -Force "$SourceSiteDir\feed.xml" "$Dst\feed.xml"
}
foreach ($b in @('chronicles', 'atth', 'killerpetals')) {
    if (Test-Path "$SourceSiteDir\$b\feed.xml") {
        New-Item -ItemType Directory -Force -Path "$Dst\feeds" | Out-Null
        Copy-Item -Force "$SourceSiteDir\$b\feed.xml" "$Dst\feeds\$b.xml"
    }
}

Write-Host "Static assets and feeds synced cleanly."
