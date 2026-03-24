param(
    [string]$BackendLog,
    [string]$ClientLog,
    [int]$SampleSize = 5,
    [switch]$FailOnWarning
)

$ErrorActionPreference = 'Stop'

function Resolve-LogPath {
    param([string]$PathValue)

    if ([string]::IsNullOrWhiteSpace($PathValue)) {
        return $null
    }

    if ([System.IO.Path]::IsPathRooted($PathValue)) {
        return [System.IO.Path]::GetFullPath($PathValue)
    }

    return [System.IO.Path]::GetFullPath((Join-Path (Get-Location) $PathValue))
}

function Get-PatternMatches {
    param(
        [string[]]$Lines,
        [object[]]$Patterns
    )

    $foundMatches = [System.Collections.ArrayList]::new()

    for ($index = 0; $index -lt $Lines.Count; $index++) {
        $line = $Lines[$index]

        foreach ($pattern in $Patterns) {
            if ($line -match $pattern.Regex) {
                $matchEntry = [pscustomobject]@{
                    LineNumber = $index + 1
                    Label      = $pattern.Label
                    Text       = $line
                }
                [void]$foundMatches.Add($matchEntry)
                break
            }
        }
    }

    return ,$foundMatches
}

function Show-MatchBlock {
    param(
        [string]$Title,
        [System.Collections.IList]$Matches,
        [int]$SampleSize
    )

    if ($Matches.Count -eq 0) {
        Write-Host "${Title}: none"
        return
    }

    Write-Host "${Title}: $($Matches.Count)"
    foreach ($entry in ($Matches | Select-Object -Last $SampleSize)) {
        Write-Host ("  L{0} [{1}] {2}" -f $entry.LineNumber, $entry.Label, $entry.Text)
    }
}

function Show-MarkerBlock {
    param(
        [string]$Title,
        [string[]]$Lines,
        [object[]]$Markers
    )

    Write-Host $Title
    foreach ($marker in $Markers) {
        $found = $Lines | Select-String -Pattern $marker.Regex -SimpleMatch:$false -Quiet
        $status = if ($found) { 'OK' } else { 'MISS' }
        Write-Host ("  [{0}] {1}" -f $status, $marker.Label)
    }
}

function Invoke-LogAudit {
    param(
        [string]$Label,
        [string]$LogPath,
        [object[]]$CriticalPatterns,
        [object[]]$WarningPatterns,
        [object[]]$InfoPatterns,
        [object[]]$HealthMarkers,
        [int]$SampleSize
    )

    $resolvedPath = Resolve-LogPath $LogPath

    if (-not $resolvedPath) {
        return [pscustomobject]@{
            Label         = $Label
            Present       = $false
            CriticalCount = 0
            WarningCount  = 0
            InfoCount     = 0
            MissingHealth = 0
        }
    }

    if (-not (Test-Path $resolvedPath)) {
        throw "Log file for $Label not found: $resolvedPath"
    }

    $lines = Get-Content $resolvedPath
    $criticalMatches = Get-PatternMatches -Lines $lines -Patterns $CriticalPatterns
    $warningMatches = Get-PatternMatches -Lines $lines -Patterns $WarningPatterns
    $infoMatches = Get-PatternMatches -Lines $lines -Patterns $InfoPatterns

    Write-Host ""
    Write-Host "=== $Label ==="
    Write-Host "File: $resolvedPath"
    Write-Host "Lines: $($lines.Count)"

    Show-MatchBlock -Title 'Critical' -Matches $criticalMatches -SampleSize $SampleSize
    Show-MatchBlock -Title 'Warnings' -Matches $warningMatches -SampleSize $SampleSize
    Show-MatchBlock -Title 'Info' -Matches $infoMatches -SampleSize $SampleSize

    $missingHealth = 0
    if ($HealthMarkers.Count -gt 0) {
        Show-MarkerBlock -Title 'Health markers' -Lines $lines -Markers $HealthMarkers
        foreach ($marker in $HealthMarkers) {
            $found = $lines | Select-String -Pattern $marker.Regex -SimpleMatch:$false -Quiet
            if (-not $found) {
                $missingHealth += 1
            }
        }
    }

    return [pscustomobject]@{
        Label         = $Label
        Present       = $true
        CriticalCount = $criticalMatches.Count
        WarningCount  = $warningMatches.Count
        InfoCount     = $infoMatches.Count
        MissingHealth = $missingHealth
    }
}

$backendCriticalPatterns = @(
    @{ Label = 'uncaughtException'; Regex = '\[server\] uncaughtException' },
    @{ Label = 'unhandledRejection'; Regex = '\[server\] unhandledRejection' },
    @{ Label = 'error-handler'; Regex = '^\[error\]' },
    @{ Label = 'db-failed'; Regex = '\[(migrate|seed:teacher|import:students)\] failed' },
    @{ Label = 'connection-refused'; Regex = 'ECONNREFUSED' },
    @{ Label = 'port-in-use'; Regex = 'EADDRINUSE' },
    @{ Label = 'runtime-error'; Regex = '(TypeError|ReferenceError|SyntaxError|AggregateError)' }
)

$backendWarningPatterns = @(
    @{ Label = 'unauthorized'; Regex = '401|Unauthorized|Authorization token is required|Invalid or expired authorization token' },
    @{ Label = 'forbidden'; Regex = '403|permission' },
    @{ Label = 'cors'; Regex = 'CORS|Origin .* is not allowed' },
    @{ Label = 'not-implemented'; Regex = 'is not implemented yet' },
    @{ Label = 'auth-login-failed'; Regex = '\[auth\] login failed' }
)

$backendInfoPatterns = @(
    @{ Label = 'auth-login-success'; Regex = '\[auth\] login success .*role=' },
    @{ Label = 'auth-me-success'; Regex = '\[auth\] me success .*role=' },
    @{ Label = 'group-created'; Regex = '\[groups\] created ' },
    @{ Label = 'group-deleted'; Regex = '\[groups\] deleted ' },
    @{ Label = 'group-student-added'; Regex = '\[groups\] student added ' },
    @{ Label = 'group-student-removed'; Regex = '\[groups\] student removed ' },
    @{ Label = 'user-student-created'; Regex = '\[users\] student created ' },
    @{ Label = 'server-started'; Regex = '\[server\] listening on' }
)

$backendHealthMarkers = @(
    @{ Label = 'server started'; Regex = '\[server\] listening on' }
)

$clientCriticalPatterns = @(
    @{ Label = 'runtime-error'; Regex = '(TypeError|ReferenceError|SyntaxError|Unhandled)' },
    @{ Label = 'load-failed'; Regex = 'Failed to load' }
)

$clientWarningPatterns = @(
    @{ Label = 'unauthorized'; Regex = 'Unauthorized|401' },
    @{ Label = 'redirect-login'; Regex = '/login' }
)

$clientInfoPatterns = @()
$clientHealthMarkers = @()

$reports = [System.Collections.ArrayList]::new()

if ($BackendLog) {
    $backendReport = Invoke-LogAudit `
        -Label 'Backend log' `
        -LogPath $BackendLog `
        -CriticalPatterns $backendCriticalPatterns `
        -WarningPatterns $backendWarningPatterns `
        -InfoPatterns $backendInfoPatterns `
        -HealthMarkers $backendHealthMarkers `
        -SampleSize $SampleSize
    [void]$reports.Add($backendReport)
}

if ($ClientLog) {
    $clientReport = Invoke-LogAudit `
        -Label 'Client log' `
        -LogPath $ClientLog `
        -CriticalPatterns $clientCriticalPatterns `
        -WarningPatterns $clientWarningPatterns `
        -InfoPatterns $clientInfoPatterns `
        -HealthMarkers $clientHealthMarkers `
        -SampleSize $SampleSize
    [void]$reports.Add($clientReport)
}

if ($reports.Count -eq 0) {
    throw 'Pass at least one log file: -BackendLog <path> and/or -ClientLog <path>'
}

$totalCritical = ($reports | Measure-Object -Property CriticalCount -Sum).Sum
$totalWarnings = ($reports | Measure-Object -Property WarningCount -Sum).Sum
$totalInfo = ($reports | Measure-Object -Property InfoCount -Sum).Sum
$totalMissingHealth = ($reports | Measure-Object -Property MissingHealth -Sum).Sum

Write-Host ""
Write-Host "=== Audit summary ==="
Write-Host "Critical findings: $totalCritical"
Write-Host "Warnings: $totalWarnings"
Write-Host "Info events: $totalInfo"
Write-Host "Missing health markers: $totalMissingHealth"

if ($totalCritical -gt 0) {
    exit 1
}

if ($FailOnWarning -and ($totalWarnings -gt 0 -or $totalMissingHealth -gt 0)) {
    exit 1
}

exit 0
