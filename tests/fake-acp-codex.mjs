// Adaptador ACP falso do Codex (E2): o fake-agy.mjs no papel do @agentclientprotocol/codex-acp.
process.env.FAKE_ACP_ADAPTADOR = 'codex';
await import('./fake-agy.mjs');
