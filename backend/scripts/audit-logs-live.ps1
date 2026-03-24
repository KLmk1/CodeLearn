param(
    [string]$BackendLog,
    [string]$ClientLog,
    [int]$PollIntervalMs = 750,
    [int]$ReplayMatches = 5,
    [switch]$FromStart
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

function New-LogState {
    param(
        [string]$Label,
        [string]$PathValue,
        [object[]]$Patterns
    )

    $resolvedPath = Resolve-LogPath $PathValue

    if (-not $resolvedPath) {
        return $null
    }

    return [pscustomobject]@{
        Label          = $Label
        Path           = $resolvedPath
        Patterns       = $Patterns
        LastLineCount  = 0
        FileSeen       = $false
        CriticalCount  = 0
        WarningCount   = 0
        InfoCount      = 0
    }
}

function Write-AuditEvent {
    param(
        [string]$Label,
        [string]$Severity,
        [string]$RuleLabel,
        [string]$Text,
        [switch]$Replay
    )

    $timestamp = Get-Date -Format 'HH:mm:ss'
    $color = switch ($Severity) {
        'CRITICAL' { 'Red' }
        'WARNING' { 'Yellow' }
        default { 'DarkGray' }
    }

    $prefix = if ($Replay) { 'replay' } else { $Severity }
    Write-Host "[$timestamp] [$Label] [$prefix/$RuleLabel] $Text" -ForegroundColor $color
}

function Process-NewLines {
    param(
        [pscustomobject]$State,
        [string[]]$Lines,
        [switch]$Replay
    )

    foreach ($line in $Lines) {
        foreach ($pattern in $State.Patterns) {
            if ($line -match $pattern.Regex) {
                Write-AuditEvent `
                    -Label $State.Label `
                    -Severity $pattern.Severity `
                    -RuleLabel $pattern.Label `
                    -Text $line `
                    -Replay:$Replay

                switch ($pattern.Severity) {
                    'CRITICAL' { $State.CriticalCount += 1 }
                    'WARNING' { $State.WarningCount += 1 }
                    default { $State.InfoCount += 1 }
                }

                break
            }
        }
    }
}

function Replay-RecentMatches {
    param(
        [pscustomobject]$State,
        [string[]]$AllLines
    )

    if ($ReplayMatches -le 0 -or $AllLines.Count -eq 0) {
        return
    }

    $matchedEntries = [System.Collections.ArrayList]::new()

    foreach ($line in $AllLines) {
        foreach ($pattern in $State.Patterns) {
            if ($line -match $pattern.Regex) {
                [void]$matchedEntries.Add([pscustomobject]@{
                    Severity = $pattern.Severity
                    Label    = $pattern.Label
                    Text     = $line
                })
                break
            }
        }
    }

    if ($matchedEntries.Count -eq 0) {
        Write-Host "[replay] $($State.Label): no recent matching events in existing log" -ForegroundColor DarkGray
        return
    }

    $recentEntries = @($matchedEntries | Select-Object -Last $ReplayMatches)
    Write-Host "[replay] $($State.Label): showing last $($recentEntries.Count) matching event(s)" -ForegroundColor DarkGray

    foreach ($entry in $recentEntries) {
        Write-AuditEvent `
            -Label $State.Label `
            -Severity $entry.Severity `
            -RuleLabel $entry.Label `
            -Text $entry.Text `
            -Replay
    }
}

function Watch-Log {
    param([pscustomobject]$State)

    if (-not (Test-Path $State.Path)) {
        if (-not $State.FileSeen) {
            Write-Host "[wait] $($State.Label): waiting for $($State.Path)" -ForegroundColor DarkGray
            $State.FileSeen = $true
        }
        return
    }

    $allLines = @(Get-Content $State.Path)
    $lineCount = $allLines.Count

    if ($State.LastLineCount -gt $lineCount) {
        Write-Host "[info] $($State.Label): log truncated, restarting from beginning" -ForegroundColor DarkGray
        $State.LastLineCount = 0
    }

    if (-not $State.FileSeen) {
        $State.FileSeen = $true
        Write-Host "[watch] $($State.Label): $($State.Path)" -ForegroundColor Cyan

        if ($FromStart) {
            $State.LastLineCount = 0
        } else {
            Replay-RecentMatches -State $State -AllLines $allLines
            $State.LastLineCount = $lineCount
        }

        return
    }

    if ($lineCount -le $State.LastLineCount) {
        return
    }

    $newLines = @($allLines | Select-Object -Skip $State.LastLineCount)
    $State.LastLineCount = $lineCount
    Process-NewLines -State $State -Lines $newLines
}

$backendPatterns = @(
    @{ Severity = 'INFO'; Label = 'server-started'; Regex = '\[server\] listening on' },
    @{ Severity = 'INFO'; Label = 'auth-login-success'; Regex = '\[auth\] login success .*role=' },
    @{ Severity = 'INFO'; Label = 'auth-me-success'; Regex = '\[auth\] me success .*role=' },
    @{ Severity = 'INFO'; Label = 'group-created'; Regex = '\[groups\] created ' },
    @{ Severity = 'INFO'; Label = 'group-deleted'; Regex = '\[groups\] deleted ' },
    @{ Severity = 'INFO'; Label = 'group-student-added'; Regex = '\[groups\] student added ' },
    @{ Severity = 'INFO'; Label = 'group-student-removed'; Regex = '\[groups\] student removed ' },
    @{ Severity = 'INFO'; Label = 'user-student-created'; Regex = '\[users\] student created ' },
    @{ Severity = 'CRITICAL'; Label = 'uncaughtException'; Regex = '\[server\] uncaughtException' },
    @{ Severity = 'CRITICAL'; Label = 'unhandledRejection'; Regex = '\[server\] unhandledRejection' },
    @{ Severity = 'CRITICAL'; Label = 'error-handler'; Regex = '^\[error\]' },
    @{ Severity = 'CRITICAL'; Label = 'db-failed'; Regex = '\[(migrate|seed:teacher|import:students)\] failed' },
    @{ Severity = 'CRITICAL'; Label = 'connection-refused'; Regex = 'ECONNREFUSED' },
    @{ Severity = 'CRITICAL'; Label = 'port-in-use'; Regex = 'EADDRINUSE' },
    @{ Severity = 'CRITICAL'; Label = 'runtime-error'; Regex = '(TypeError|ReferenceError|SyntaxError|AggregateError)' },
    @{ Severity = 'WARNING'; Label = 'auth-login-failed'; Regex = '\[auth\] login failed' },
    @{ Severity = 'WARNING'; Label = 'unauthorized'; Regex = '401|Unauthorized|Authorization token is required|Invalid or expired authorization token' },
    @{ Severity = 'WARNING'; Label = 'forbidden'; Regex = '403|permission' },
    @{ Severity = 'WARNING'; Label = 'cors'; Regex = 'CORS|Origin .* is not allowed' },
    @{ Severity = 'WARNING'; Label = 'not-implemented'; Regex = 'is not implemented yet' }
)

$clientPatterns = @(
    @{ Severity = 'CRITICAL'; Label = 'runtime-error'; Regex = '(TypeError|ReferenceError|SyntaxError|Unhandled)' },
    @{ Severity = 'WARNING'; Label = 'load-failed'; Regex = 'Failed to load' },
    @{ Severity = 'WARNING'; Label = 'unauthorized'; Regex = 'Unauthorized|401' },
    @{ Severity = 'INFO'; Label = 'redirect-login'; Regex = '/login' }
)

$states = [System.Collections.ArrayList]::new()

$backendState = New-LogState -Label 'backend' -PathValue $BackendLog -Patterns $backendPatterns
if ($backendState) {
    [void]$states.Add($backendState)
}

$clientState = New-LogState -Label 'client' -PathValue $ClientLog -Patterns $clientPatterns
if ($clientState) {
    [void]$states.Add($clientState)
}

if ($states.Count -eq 0) {
    throw 'Pass at least one log file: -BackendLog <path> and/or -ClientLog <path>'
}

Write-Host '[live-audit] watching logs, press Ctrl+C to stop' -ForegroundColor Cyan

try {
    while ($true) {
        foreach ($state in $states) {
            Watch-Log -State $state
        }

        Start-Sleep -Milliseconds $PollIntervalMs
    }
} finally {
    Write-Host ''
    Write-Host '=== Live audit summary ==='
    foreach ($state in $states) {
        Write-Host (
            '{0}: critical={1} warning={2} info={3}' -f
            $state.Label,
            $state.CriticalCount,
            $state.WarningCount,
            $state.InfoCount
        )
    }
}
