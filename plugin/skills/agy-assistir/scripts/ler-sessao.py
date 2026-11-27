"""Le o andamento e a resposta de uma conversa do agy direto do disco.

Uso: python -I ler-sessao.py <conversation_id> [--tudo]
Saida: JSON com passos, ultima resposta do agente e se parece concluida.
"""
import json
import os
import sys

# Console do Windows (cp1252) quebra com caracteres como ◑; sempre UTF-8
sys.stdout.reconfigure(encoding="utf-8")

if len(sys.argv) < 2:
    sys.exit("uso: ler-sessao.py <conversation_id> [--tudo]")

conv = sys.argv[1]
tudo = "--tudo" in sys.argv
path = os.path.join(os.path.expanduser("~"), ".gemini", "antigravity-cli", "brain", conv,
                    ".system_generated", "logs", "transcript.jsonl")
if not os.path.exists(path):
    print(json.dumps({"ok": False, "conversa": conv, "erro": "sem transcript ainda (nenhuma mensagem?)"}))
    sys.exit(0)

passos = []
with open(path, encoding="utf-8") as f:
    for linha in f:
        try:
            passos.append(json.loads(linha))
        except ValueError:
            continue

ultima_resposta = ""
for p in passos:
    if p.get("type") == "PLANNER_RESPONSE" and (p.get("content") or "").strip():
        ultima_resposta = p["content"].strip()

ultimo = passos[-1] if passos else {}
# Concluida = ultimo passo e resposta do agente, DONE, com texto (sem tool pendente depois)
concluida = (ultimo.get("type") == "PLANNER_RESPONSE" and ultimo.get("status") == "DONE"
             and bool((ultimo.get("content") or "").strip()))

resumo = [{"i": p.get("step_index"), "tipo": p.get("type"), "status": p.get("status"),
           "texto": (p.get("content") or "")[: (4000 if tudo else 160)]}
          for p in (passos if tudo else passos[-6:])]

print(json.dumps({"ok": True, "conversa": conv, "n_passos": len(passos), "concluida": concluida,
                  "ultima_resposta": ultima_resposta, "passos": resumo}, ensure_ascii=False))
