# Manda uma tarefa para a TUI de uma sessao agy-N usando o CLI do agent-desktop
# (sem Chrome). Foca a janela pelo titulo, cola o texto e aperta Enter, conferindo
# o foco antes de cada tecla. Com -Conversa, confirma no transcript que chegou.
# Uso: powershell -File enviar-tarefa.ps1 -Nome agy-1 -Conversa <id> -Texto "..."
#      ou -Arquivo tarefa.txt (texto longo / com aspas)
param(
    [Parameter(Mandatory = $true)][string]$Nome,
    [string]$Texto,
    [string]$Arquivo,
    [string]$Conversa,
    [int]$TimeoutSeg = 20
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
if ($Arquivo) { $Texto = [IO.File]::ReadAllText($Arquivo) }
if (-not $Texto) { throw 'Passe -Texto ou -Arquivo' }
# A TUI envia no primeiro Enter: junta linhas para nao mandar pela metade
$Texto = ($Texto -replace "`r?`n", ' ').Trim()

function Invoke-AD([string[]]$AdArgs) {
    $out = (& agent-desktop @AdArgs 2>$null | Out-String)
    try { return $out | ConvertFrom-Json } catch { throw "agent-desktop $($AdArgs -join ' ') saida invalida: $out" }
}
function Get-Janela {
    $r = Invoke-AD @('list-windows', '--app', 'WindowsTerminal.exe')
    $w = @($r.data | Where-Object { $_.title -eq $Nome })
    if ($w.Count -ne 1) { throw "Esperava 1 janela com titulo '$Nome', achei $($w.Count)" }
    return $w[0]
}
function Set-Foco($id) {
    for ($i = 0; $i -lt 3; $i++) {
        $f = Invoke-AD @('focus-window', '--headed', '--window-id', $id)
        if ($f.ok -and $f.data.focused.is_focused -and $f.data.focused.title -eq $Nome) { return }
        Start-Sleep -Milliseconds 300
    }
    throw "Nao consegui focar a janela '$Nome'"
}
function Get-NInputs {
    if (-not $Conversa) { return -1 }
    $t = Join-Path $env:USERPROFILE ".gemini\antigravity-cli\brain\$Conversa\.system_generated\logs\transcript.jsonl"
    if (-not (Test-Path $t)) { return 0 }
    return @(Get-Content $t -Encoding UTF8 | Where-Object { $_ -match '"type":"USER_INPUT"' }).Count
}

$antes = Get-NInputs
$jan = Get-Janela

Set-Clipboard -Value $Texto
Set-Foco $jan.id
& agent-desktop press 'ctrl+v' --headed --window-id $jan.id | Out-Null
Start-Sleep -Milliseconds 600
Set-Foco $jan.id
& agent-desktop press 'return' --headed --window-id $jan.id | Out-Null

$chegou = $null
if ($Conversa) {
    $fim = (Get-Date).AddSeconds($TimeoutSeg); $chegou = $false
    while ((Get-Date) -lt $fim) {
        if ((Get-NInputs) -gt $antes) { $chegou = $true; break }
        Start-Sleep -Milliseconds 800
    }
}
[pscustomobject]@{ ok = ($chegou -ne $false); nome = $Nome; janela = $jan.id; conversa = $Conversa; chegou = $chegou } |
    ConvertTo-Json -Compress
if ($chegou -eq $false) { exit 1 }
