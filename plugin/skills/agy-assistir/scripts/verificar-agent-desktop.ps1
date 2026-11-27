# Confere se o agent-desktop (https://github.com/vercel-labs/agent-desktop) esta
# instalado e registrado como MCP no Claude Code. Instala/registra o que faltar.
# Saida: JSON com o que achou e o que fez. "reiniciar": true quando o MCP foi
# registrado agora e a sessao do Claude Code precisa ser reaberta para carregar.
$ErrorActionPreference = 'Stop'
$feito = @()

function Get-AgentDesktopVersion {
    $cmd = Get-Command agent-desktop -ErrorAction SilentlyContinue
    if (-not $cmd) { return $null }
    try {
        $raw = (& agent-desktop version 2>$null | Out-String).Trim()
        try { return ($raw | ConvertFrom-Json).data.version } catch { return $raw }
    } catch { return 'instalado (versao ilegivel)' }
}

$versao = Get-AgentDesktopVersion
if (-not $versao) {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        [pscustomobject]@{ ok = $false; erro = 'npm nao encontrado; instale o Node.js antes' } | ConvertTo-Json -Compress
        exit 1
    }
    npm install -g agent-desktop | Out-Null
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'User') + ';' + [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $versao = Get-AgentDesktopVersion
    if (-not $versao) {
        [pscustomobject]@{ ok = $false; erro = 'npm install -g agent-desktop rodou mas o comando nao apareceu no PATH' } | ConvertTo-Json -Compress
        exit 1
    }
    $feito += 'instalou agent-desktop via npm'
}

$mcp = $false
if (Get-Command claude -ErrorAction SilentlyContinue) {
    $lista = (& claude mcp list 2>$null | Out-String)
    $mcp = $lista -match '(?m)^\s*agent-desktop\b'
    if (-not $mcp) {
        & claude mcp add agent-desktop --scope user -- agent-desktop mcp | Out-Null
        $feito += 'registrou MCP agent-desktop (escopo user)'
    }
} else {
    $feito += 'claude CLI nao encontrado; registre o MCP a mao: {"command":"agent-desktop","args":["mcp"]}'
}

[pscustomobject]@{
    ok        = $true
    versao    = $versao
    mcp_ja_registrado = $mcp
    feito     = $feito
    reiniciar = (-not $mcp)
} | ConvertTo-Json -Compress
