# Abre uma TUI do Antigravity (agy) com Remote Control numa janela propria do
# Windows Terminal e devolve, em JSON, o link do Remote Control e o ID da conversa.
# Uso: powershell -File abrir-sessao.ps1 -Nome agy-1 -Pasta C:\caminho\do\projeto
param(
    [Parameter(Mandatory = $true)][string]$Nome,
    [string]$Pasta = $env:USERPROFILE,
    # Servidores MCP do agy liberados sem perguntar nesta sessao (ex.: playwright, agent-desktop)
    [string[]]$Mcp = @(),
    [int]$TimeoutSeg = 60
)

$ErrorActionPreference = 'Stop'
$agy = Join-Path $env:LOCALAPPDATA 'agy\bin\agy.exe'
if (-not (Test-Path $agy)) { throw "agy nao encontrado em $agy" }
if (-not (Test-Path $Pasta)) { throw "Pasta nao existe: $Pasta" }

$Pasta = (Resolve-Path $Pasta).Path.TrimEnd('\')

# Marca a pasta como confiavel (trustedWorkspaces), para a TUI nao perguntar yes/no.
# E o mesmo registro que o agy grava quando o usuario responde "yes".
$settingsPath = Join-Path $env:USERPROFILE '.gemini\antigravity-cli\settings.json'
$settings = if (Test-Path $settingsPath) { Get-Content $settingsPath -Raw | ConvertFrom-Json } else { [pscustomobject]@{} }
$lista = @()
if ($settings.PSObject.Properties.Name -contains 'trustedWorkspaces') { $lista = @($settings.trustedWorkspaces) }
if (-not ($lista | Where-Object { $_.TrimEnd('\') -ieq $Pasta })) {
    $lista += $Pasta
    if ($settings.PSObject.Properties.Name -contains 'trustedWorkspaces') { $settings.trustedWorkspaces = $lista }
    else { $settings | Add-Member -NotePropertyName trustedWorkspaces -NotePropertyValue $lista }
    Copy-Item $settingsPath "$settingsPath.bak-agy-delegar" -Force -ErrorAction SilentlyContinue
    [IO.File]::WriteAllText($settingsPath, ($settings | ConvertTo-Json -Depth 20), (New-Object Text.UTF8Encoding($false)))
}

$logDir = Join-Path $env:USERPROFILE '.gemini\antigravity-cli\log\agy-delegar'
New-Item -ItemType Directory -Force $logDir | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$log = Join-Path $logDir "$Nome-$stamp.log"

# Settings so desta sessao (nao gravados): libera ler/escrever na pasta do projeto,
# para a TUI nao parar em "Allow access to this file?".
$sessSettings = Join-Path $logDir "$Nome-$stamp.settings.json"
$pastaFwd = $Pasta -replace '\\', '/'
$allow = @("write_file($Pasta)", "write_file($pastaFwd)")
foreach ($m in ($Mcp | ForEach-Object { $_ -split ',' } | Where-Object { $_ })) { $allow += "mcp($($m.Trim())/*)" }
$perm = @{ permissions = @{ allow = $allow } }
[IO.File]::WriteAllText($sessSettings, ($perm | ConvertTo-Json -Depth 5), (New-Object Text.UTF8Encoding($false)))

# Launcher .cmd: evita problema de aspas do wt com caminhos com espaco
$launcher = Join-Path $logDir "$Nome-$stamp.cmd"
@"
@echo off
chcp 65001 >nul
cd /d "$Pasta"
"$agy" --remote-control --settings "$sessSettings" --log-file "$log"
"@ | Set-Content -Encoding ascii $launcher

Start-Process wt -ArgumentList @('-w', 'new', '--title', $Nome, '--suppressApplicationTitle', 'cmd', '/k', "`"$launcher`"")

$link = $null; $conv = $null
$fim = (Get-Date).AddSeconds($TimeoutSeg)
while ((Get-Date) -lt $fim -and (-not $link -or -not $conv)) {
    Start-Sleep -Milliseconds 700
    if (-not (Test-Path $log)) { continue }
    $txt = Get-Content $log -Raw -ErrorAction SilentlyContinue
    if (-not $txt) { continue }
    if (-not $link) {
        $m = [regex]::Match($txt, 'remote-control-([0-9a-f-]{36}-v2)\] Connection status: Connected')
        if ($m.Success) { $link = "https://antigravity.google.com/r/$($m.Groups[1].Value)" }
    }
    if (-not $conv) {
        $m = [regex]::Match($txt, 'Created conversation ([0-9a-f-]{36})')
        if ($m.Success) { $conv = $m.Groups[1].Value }
    }
}

if (-not $link -or -not $conv) {
    [pscustomobject]@{ ok = $false; nome = $Nome; log = $log; link = $link; conversa = $conv;
        erro = "Nao achei link e/ou conversa no log em $TimeoutSeg s" } | ConvertTo-Json -Compress
    exit 1
}

$url = "$link`?p=c%2F$conv%3Fproject%3Ddefault-cli-project"
[pscustomobject]@{ ok = $true; nome = $Nome; pasta = $Pasta; link = $link; conversa = $conv; url = $url; log = $log } |
    ConvertTo-Json -Compress
