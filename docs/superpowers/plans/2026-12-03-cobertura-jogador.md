# Cobertura de jogador — plano de implementação

**Objetivo:** registrar cobertura por rodada sem alterar o time original; no confronto direto, escolher uma segunda pessoa apenas para aquela partida.

**Arquitetura:** vínculo persistente de cobertura controlado pelo organizador, refletido nas partidas abertas e futuras; participações de cada partida registram o time efetivo e eventos preservam sua autoria.

**Stack:** PostgreSQL/Supabase, Next.js, React, PGlite e Playwright.

**Especificação:** docs/superpowers/specs/2026-12-03-cobertura-jogador-design.md

1. Identificar funções instaladas, restrições de participação e pontos de leitura e gravação; atualizar a base de trabalho sem descartar o documento aprovado.
2. Escrever e executar testes de banco isolado para autenticação, cobertura persistente, confronto direto, súmula aberta, conflitos, encerramento, jogos e gols.
3. Implementar migração incremental com validações transacionais, preservação de eventos e controle de versão; executar os testes de banco.
4. Integrar controles na súmula e leitura em tempo real, com testes de navegador em telas móveis e contas de organizador e jogador.
5. Verificar alterações, testes de regressão, lint, build e Graphify. Relatar SQL pendente e não aplicar em produção sem autorização.
