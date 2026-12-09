// Adaptador ACP falso do Claude Code (E2): o fake-agy.mjs no papel do @agentclientprotocol/claude-agent-acp.
process.env.FAKE_ACP_ADAPTADOR = 'claude';
await import('./fake-agy.mjs');
