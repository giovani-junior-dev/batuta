#!/usr/bin/env node
// Status line das sessões do agy (Antigravity CLI), no mesmo formato da do Claude Code:
//   [####----] Context: 2% | Model: Gemini 4 Hydrogen · low | Quota: 5h 99% · week 95% | Mode: auto | Dir: app
// O agy manda um JSON pela entrada padrão (modelo, esforço, contexto, cota, estado, modo, pasta).
// Nunca mostra dados pessoais que vêm no JSON (e-mail, plano).
// Instalada pelo `agy-hub doctor --fix` em ~/.gemini/antigravity-cli/settings.json → statusLine.
let entrada = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { entrada += c; });
process.stdin.on('end', () => {
  try {
    const d = JSON.parse(entrada || '{}');
    const nome = String(d.model?.display_name || d.model?.id || 'agy').replace(/\s*\((low|medium|high|xhigh|max)\)\s*$/i, '');
    const esforco = d.model?.effort || (/\((low|medium|high|xhigh|max)\)/i.exec(d.model?.display_name || '') || [])[1]?.toLowerCase() || '';
    const pct = Math.round(Number(d.context_window?.used_percentage) || 0);
    const cheio = Math.min(20, Math.floor((pct * 20) / 100));
    const barra = `[${'#'.repeat(cheio)}${'-'.repeat(20 - cheio)}]`;
    const q = d.quota || {};
    const resta = (k) => (q[k]?.remaining_fraction != null ? `${Math.round(q[k].remaining_fraction * 100)}%` : null);
    const cota = [resta('gemini-5h') && `5h ${resta('gemini-5h')}`, resta('gemini-weekly') && `week ${resta('gemini-weekly')}`].filter(Boolean).join(' · ');
    const pasta = String(d.workspace?.current_dir || d.cwd || '').split(/[\\/]/).filter(Boolean).pop() || '-';
    const partes = [
      `${barra} Context: ${pct}%`,
      `Model: ${nome}${esforco ? ` · ${esforco}` : ''}`,
      cota && `Quota: ${cota}`,
      d.cycle_mode && `Mode: ${d.cycle_mode}`,
      `Dir: ${pasta}`,
    ].filter(Boolean);
    process.stdout.write(partes.join(' | '));
  } catch (e) {
    process.stdout.write(`agy | status line: ${e.message}`);
  }
});
