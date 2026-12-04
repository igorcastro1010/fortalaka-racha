# Backup e segurança — 04/12/2026

## Evidência desta auditoria

- O histórico remoto lista as migrações de penalidades, revisão financeira pós-auditoria e cobertura. A revisão com lista fechada deve continuar coberta pela suíte isolada.
- O catálogo remoto, consultado em transação somente leitura, mostrou RLS nas 28 tabelas públicas. Nenhuma função pública SECURITY DEFINER estava executável por anon ou sem search_path explícito. As funções internas de penalidades avaliadas também não concediam execução a authenticated. As RPCs públicas de pagamento e penalidades precisam manter os testes de autorização por perfil.
- O advisor ainda sinaliza funções SECURITY DEFINER para authenticated, RLS sem policy e proteção contra senhas vazadas. A ausência de policy pode ser intencional em tabelas de acesso exclusivo por RPC. O advisor de desempenho sinaliza FK sem índice, avaliação repetida de expressão RLS e policies permissivas sobrepostas. Avaliar volume e EXPLAIN antes de criar índices.
- A busca pontual por padrões de chaves no estado versionado atual não encontrou correspondências. O histórico completo e todos os tipos de credenciais ainda precisam de uma varredura dedicada.
- A atualização do Next.js e das dependências transitivas eliminou os alertas do npm audit nesta revisão.
- A organização está no plano Free. O acesso disponível não inclui listagem de backups, e nenhum dump real com objetos de Storage foi disponibilizado para comprovar a recuperação. Nenhum backup restaurável de produção está confirmado.

## Recuperação em ambiente isolado

1. No painel Database > Backups, identificar data, tipo e disponibilidade. Se for necessário gerar backup lógico, exportar roles, schema e dados pelo fluxo oficial de CLI usando acesso já autorizado. Guardar arquivos criptografados, fora do Git, com controle de acesso e hashes SHA-256.
2. Inventariar cada bucket, política e objeto com caminho, tamanho e hash. Exportar os objetos do Storage separadamente via API, CLI ou S3 e verificar a integridade depois da cópia. O dump do banco leva metadados de Storage.
3. Criar um destino local ou um projeto isolado autorizado. Conferir URL, credenciais e nome do destino antes de importar. Desativar envios reais, integrações externas e o vínculo com produção antes de abrir o app restaurado.
4. Restaurar roles, schema e dados com a versão de PostgreSQL compatível, reconfigurar Auth, Realtime e funções conforme necessário e restaurar os objetos via API do destino. Verificar contagens, constraints, RLS, login fictício e leitura de arquivos de teste.
5. Registrar versão, data do backup, tempo de recuperação, verificações e limitações. Uma restauração sintética valida o procedimento local. A recuperabilidade de produção exige a restauração de um backup real fora de produção.

O teste `tests/backup-restoration.test.mjs` abriu um snapshot sintético em uma nova instância PGlite e verificou hash do objeto de teste, dados e política de leitura. A cópia real de Storage e a restauração de produção seguem pendentes.

[Backup do banco](https://supabase.com/docs/guides/platform/backups) · [Restauração com a CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) · [Exportação de Storage](https://supabase.com/docs/guides/storage/management/download-objects)
