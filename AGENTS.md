<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships. Use it to locate code and trace dependencies between files, modules, and symbols.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

### RACHA FORTALAKA: local graph workflow

- Keep `graphify-out/` local and ignored. Version the integration and documentation, not generated graphs.
- If the graph is missing, run `graphify extract . --code-only` followed by `graphify cluster-only . --no-label`. After `git pull`, run `graphify update .`.
- Prefer bounded queries (`--budget 1000`). Portuguese questions can match tests first; refine with an exact symbol such as `--seed drawTeams` or `--seed EvaluationArea`.
- Keep extraction local: respect `.gitignore`, exclude environment files, credentials, dependencies and builds, and do not enable external semantic backends for routine updates. Graph output is not proof of runtime behavior or production database state.
- See `docs/graphify.md` for the validated CLI version, installation on another PC and commands.

## Skills do RACHA FORTALAKA

Consulte Graphify primeiro, conforme as regras acima. A skill instalada esta em `.codex/skills/graphify/SKILL.md`.
Use as skills locais conforme a tarefa, combinando-as quando necessario:
- Backend, Supabase e regras de negocio: `.agents/skills/fortalaka-backend/SKILL.md`.
- Frontend, design e UX: `.agents/skills/fortalaka-ui/SKILL.md`.
- Antes de finalizar tarefas: `.agents/skills/fortalaka-release/SKILL.md`.

### Find Skills

Use a [Find Skills oficial](https://skills.sh/vercel-labs/skills/find-skills) quando a tarefa exigir conhecimentos, ferramentas ou fluxos que as skills disponíveis não cubram. Consulte as skills do projeto e do ambiente primeiro. Se alguma já cobrir a necessidade, use-a diretamente. Para uma lacuna concreta, faça uma busca específica com `npx skills find <termos>`, conforme a orientação da skill. Reutilize instalações globais ou locais existentes.

## Obsidian

Quando houver um vault do projeto configurado, consulte as notas relevantes para retomar decisões, convenções e pendências. Registre decisões confirmadas e aprendizados reutilizáveis na nota correspondente, com data e referência ao commit, issue ou documento quando houver. Preserve o histórico das notas e mantenha credenciais, dados pessoais e logs brutos fora do vault. Se o vault ou a nota não estiver acessível, prossiga com as fontes do projeto. Veja a [documentação do Obsidian CLI](https://obsidian.md/help/cli).

## Diagnóstico de bugs

Fluxo: bug reportado → Graphify query → Playwright MCP reproduz → Chrome DevTools MCP inspeciona console/network/performance → identificar causa → abrir somente os arquivos necessários e corrigir → Playwright testa novamente → build/lint e testes pertinentes → commit → push, respeitando o pedido atual e `fortalaka-release`.

- MCPs locais: `playwright` e `chrome-devtools`; configuração no Codex deste PC, sem credenciais no Git. Reinicie a sessão do Codex se os novos servidores ainda não aparecerem como ferramentas.
- Prefira localhost quando disponível. Em produção, faça apenas navegação segura; sem login autorizado, limite o teste às páginas públicas. Não altere rodadas reais nem cadastre dados falsos para diagnóstico.
- Use perfis isolados; mantenha sessões, cookies, traces e saídas do navegador fora do repositório. Graphify permanece local e ignorado; a integração existente está em `.codex/skills/graphify/`.

## RTK para saídas do terminal

Quando o RTK estiver no PATH (`rtk --version`), use-o explicitamente no terminal deste projeto para reduzir saídas repetitivas:

- Git: `rtk git status` e `rtk git diff`. Use `git diff` para revisar o diff completo antes de commitar.
- Lint: `rtk lint npm run lint -- --max-warnings 0`.
- Testes: `rtk test node --test tests/sorteio.test.mjs tests/ranking.test.mjs`. Preserve os testes e argumentos exigidos pela tarefa.
- Diagnóstico detalhado: repita o comando original quando a saída resumida for insuficiente. Se o RTK estiver indisponível, use os comandos originais.
- Economia estimada nas saídas processadas: `rtk gain`.

O uso é manual, sem hook do RTK. Consulte o Graphify conforme as instruções acima. Para instalar o binário local, use as [releases oficiais do RTK](https://github.com/rtk-ai/rtk/releases).
