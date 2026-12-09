<#
.SYNOPSIS
    Read-only check of a project's agent documentation.
    Prints failures only. Exit code 1 if any check fails.
.PARAMETER Project
    Project root. Default: current folder.
.NOTES
    Reads the published hashes from template-hashes.txt in this script's folder.
#>
param([string]$Project = '.')
$ErrorActionPreference = 'Stop'
$Project = (Resolve-Path -LiteralPath $Project).Path
$Results = New-Object System.Collections.Generic.List[object]

function Add-Result([string]$Check, [string]$Target, [bool]$Pass, [string]$Detail = '') {
    $Results.Add([pscustomobject]@{ Check = $Check; Target = $Target; Pass = $Pass; Detail = $Detail })
}
function Read-Lines([string]$Path) { return @(Get-Content -LiteralPath $Path -Encoding UTF8) }
function Read-Text([string]$Path) {
    $raw = Get-Content -LiteralPath $Path -Raw -Encoding UTF8
    if ($null -eq $raw) { return '' }
    return ($raw -replace "`r`n", "`n").Trim()
}
function Get-TextHash([string]$Text) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    return -join ($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($Text)) | ForEach-Object { $_.ToString('x2') })
}
function Get-Headings([string]$Path) {
    foreach ($line in Read-Lines $Path) { if ($line -match '^##\s+(.+?)\s*$') { $Matches[1] } }
}
function Get-RelPath([string]$Full) { return ($Full.Substring($Project.Length).TrimStart('\', '/') -replace '\\', '/') }

# 1-2. Core files and required sections
$Required = [ordered]@{
    'AGENTS.md'      = @('Documentation map', 'Approvals', 'Project', 'Naming conventions', 'Commands', 'Architecture', 'Project rules', 'Exceptions to common policies')
    'WORKFLOW.md'    = @()
    'STATUS.md'      = @('Current state', 'Next step', 'Blockers', 'Unverified')
    'TESTS.md'       = @('Fast-track')
    'README.md'      = @()
    'plans/INDEX.md' = @('Plans')
}
foreach ($rel in $Required.Keys) {
    $path = Join-Path $Project $rel
    if (-not (Test-Path -LiteralPath $path)) { Add-Result 'Core file exists' $rel $false 'Missing'; continue }
    $found = @(Get-Headings $path)
    foreach ($h in $Required[$rel]) { Add-Result 'Required section' "$rel > $h" ($found -contains $h) 'Missing' }
}

# 3-4. Fixed text and size limits
$Known = @{}
$hashFile = Join-Path $PSScriptRoot 'template-hashes.txt'
if (Test-Path -LiteralPath $hashFile) {
    foreach ($line in Read-Lines $hashFile) {
        if ($line -match '^(\S+)\s+(v[\d.]+)\s+([0-9a-f]{64})$') { $Known["$($Matches[1]) $($Matches[2])"] = $Matches[3] }
    }
} else { Add-Result 'Hash file exists' $hashFile $false 'Missing; run sync-skills.ps1 -HashesOnly' }

$wfPath = Join-Path $Project 'WORKFLOW.md'
if (Test-Path -LiteralPath $wfPath) {
    $text = Read-Text $wfPath
    $ver  = [regex]::Match($text, '^<!-- workflow (v[\d.]+) -->').Groups[1].Value
    $key  = "workflow $ver"
    Add-Result 'WORKFLOW.md unchanged' "WORKFLOW.md $ver" ($Known.ContainsKey($key) -and $Known[$key] -eq (Get-TextHash $text)) 'Differs from the published version'
}
$agentsPath = Join-Path $Project 'AGENTS.md'
if (Test-Path -LiteralPath $agentsPath) {
    $m = [regex]::Match((Read-Text $agentsPath), '(?s)<!-- agents-core:start (v[\d.]+) -->.*?<!-- agents-core:end -->')
    if (-not $m.Success) { Add-Result 'agents-core block' 'AGENTS.md' $false 'Markers not found' }
    else {
        $key = "agents-core $($m.Groups[1].Value)"
        Add-Result 'agents-core block unchanged' "AGENTS.md $($m.Groups[1].Value)" ($Known.ContainsKey($key) -and $Known[$key] -eq (Get-TextHash $m.Value)) 'Differs from the published version'
    }
    Add-Result 'AGENTS.md size' 'AGENTS.md' ((Read-Lines $agentsPath).Count -le 300) 'More than 300 lines'
}
$statusPath = Join-Path $Project 'STATUS.md'
if (Test-Path -LiteralPath $statusPath) {
    Add-Result 'STATUS.md size' 'STATUS.md' ((Read-Lines $statusPath).Count -le 60) 'More than 60 lines'
}

# 5. Plan folders, plan files and slice files
$Short  = '[a-z0-9]+(-[a-z0-9]+)*'
$Plans  = @{}
$Slices = @{}
$plansDir = Join-Path $Project 'plans'
if (Test-Path -LiteralPath $plansDir) {
    foreach ($dir in Get-ChildItem -LiteralPath $plansDir -Directory) {
        $ok = $dir.Name -cmatch "^(P\d{3})-($Short)$"
        if (-not $ok -or $Matches[2].Length -gt 18) { Add-Result 'Plan folder name' $dir.Name $false; continue }
        $planId = $Matches[1]
        $planFiles = @(Get-ChildItem -LiteralPath $dir.FullName -File | Where-Object { $_.Name -cmatch '^plan-[a-z0-9]{2,6}\.md$' })
        if ($planFiles.Count -ne 1) { Add-Result 'One plan file' $dir.Name $false "Found $($planFiles.Count)"; continue }
        $pf = $planFiles[0]
        $Plans[$planId] = @{
            Rel   = (Get-RelPath $pf.FullName)
            Link  = "$($dir.Name)/$($pf.Name)"
            Title = (((Read-Lines $pf.FullName)[0]) -replace "^#\s+${planId}:\s*", '').Trim()
        }
        foreach ($f in Get-ChildItem -LiteralPath $dir.FullName -File -Filter '*.md') {
            if ($f.Name -eq $pf.Name) { continue }
            $ok = $f.Name -cmatch "^(${planId}-S\d{2})-($Short)\.md$"
            if (-not $ok -or $Matches[2].Length -gt 18) { Add-Result 'Slice file name' "$($dir.Name)/$($f.Name)" $false; continue }
            $sid   = $Matches[1]
            $lines = Read-Lines $f.FullName
            $statusLine = $lines | Where-Object { $_ -match '^- Status:' } | Select-Object -First 1
            $objective = ''
            $objIdx = [array]::IndexOf($lines, '## Objective')
            if ($objIdx -ge 0) {
                $objective = "$($lines | Select-Object -Skip ($objIdx + 1) | Where-Object { $_.Trim() } | Select-Object -First 1)".Trim()
            }
            $title = ($lines[0] -replace "^#\s+${sid}:\s*", '').Trim()
            if (-not $title) { Add-Result 'Slice Title present' $sid $false }
            $Slices[$sid] = @{
                Leaf      = $f.Name
                Title     = $title
                Objective = $objective
                Status    = ("$statusLine" -replace '^- Status:\s*', '').Trim()
            }
        }
    }
}

# 6. Relative links (skips .git, node_modules, .claude and .agents)
$Excluded = @('.git', 'node_modules', '.claude', '.agents')
$mdFiles = @(Get-ChildItem -LiteralPath $Project -File -Filter '*.md')
foreach ($d in Get-ChildItem -LiteralPath $Project -Directory -Force) {
    if ($Excluded -contains $d.Name) { continue }
    $mdFiles += @(Get-ChildItem -LiteralPath $d.FullName -Recurse -File -Filter '*.md' |
        Where-Object { $_.FullName -notmatch '[\\/]node_modules[\\/]' })
}
foreach ($file in $mdFiles) {
    $content = Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8
    if ($null -eq $content) { continue }
    foreach ($m in [regex]::Matches($content, '\]\(([^)#\s]+)(#[^)]*)?\)')) {
        $target = $m.Groups[1].Value
        if ($target -match '^[a-z][a-z0-9+.-]*:') { continue }   # external URL
        Add-Result 'Relative link' "$(Get-RelPath $file.FullName) -> $target" (Test-Path -LiteralPath (Join-Path $file.DirectoryName $target)) 'Broken'
    }
}

# 7 and 9. Slice Title copies and no slice status outside the slice file
$StatusWords = '\b(proposed|approved|in-progress|in-review|in-testing|closed|blocked|replaced)\b'
function Test-SliceMentions([string]$Rel) {
    $path = Join-Path $Project $Rel
    if (-not (Test-Path -LiteralPath $path)) { return }
    foreach ($line in Read-Lines $path) {
        foreach ($sid in $Slices.Keys) {
            $s = $Slices[$sid]
            if (-not $line.Contains($s.Leaf)) { continue }
            Add-Result 'Slice Title copy' "$Rel > $sid" ($line.Contains($s.Title)) 'Does not match the slice file'
            $rest = $line
            if ($s.Title)     { $rest = $rest.Replace($s.Title, '') }
            if ($s.Objective) { $rest = $rest.Replace($s.Objective, '') }
            Add-Result 'No slice status outside its file' "$Rel > $sid" ($rest -notmatch $StatusWords) 'Status word found'
        }
    }
}
foreach ($p in $Plans.Values) { Test-SliceMentions $p.Rel }
Test-SliceMentions 'STATUS.md'

# 7 and 10. Plan Title copies and INDEX status values
function Test-PlanMentions([string]$Rel, [bool]$MustList) {
    $path = Join-Path $Project $Rel
    if (-not (Test-Path -LiteralPath $path)) { return }
    $lines = Read-Lines $path
    foreach ($planId in $Plans.Keys) {
        $p = $Plans[$planId]
        $line = $lines | Where-Object { $_.Contains($p.Link) } | Select-Object -First 1
        if (-not $line) { if ($MustList) { Add-Result 'Plan listed' "$Rel > $planId" $false 'Missing row' }; continue }
        Add-Result 'Plan Title copy' "$Rel > $planId" ("$line".Contains($p.Title)) 'Does not match the plan file'
    }
}
Test-PlanMentions 'plans/INDEX.md' $true
Test-PlanMentions 'TESTS.md' $false

$indexPath = Join-Path $Project 'plans/INDEX.md'
if (Test-Path -LiteralPath $indexPath) {
    foreach ($line in Read-Lines $indexPath) {
        if ($line -notmatch '^\|\s*\[P\d{3}\]') { continue }
        $cells = @($line.Trim().Trim('|').Split('|') | ForEach-Object { $_.Trim() })
        $value = if ($cells.Count -gt 3) { $cells[3] } else { '' }
        Add-Result 'Plan Status value' $cells[0] ($value -cin @('proposed', 'active', 'closed', 'replaced')) "Status: $value"
    }
}

# 8 and 11. Active slice in STATUS.md
if (Test-Path -LiteralPath $statusPath) {
    $active = Read-Lines $statusPath | Where-Object { $_ -match '^- Active slice:' } | Select-Object -First 1
    if ($active -and $active -notmatch '^- Active slice:\s*None\s*$') {
        $sid = [regex]::Match($active, 'P\d{3}-S\d{2}').Value
        if (-not $Slices.ContainsKey($sid)) { Add-Result 'Active slice exists' "STATUS.md > $sid" $false 'Not found' }
        else {
            $s = $Slices[$sid]
            Add-Result 'Objective copy' "STATUS.md > $sid" ($active.Contains($s.Objective)) 'Does not match the slice file'
            Add-Result 'Active slice status' $sid ($s.Status -in @('in-progress', 'in-review', 'in-testing')) "Status: $($s.Status)"
        }
    }
}

# Output: failures only
$failures = @($Results | Where-Object { -not $_.Pass })
if ($failures.Count -gt 0) { $failures | Format-Table Check, Target, Detail -AutoSize -Wrap }
Write-Host ("verify-docs: {0} checks, {1} failed." -f $Results.Count, $failures.Count)
if ($failures.Count -gt 0) { exit 1 } else { exit 0 }
