# Pacote de evolução 0.2.0 — 04/12/2026

## Checklist de entrega

- [x] Auditoria de permissões e migrações em leitura, correção de dependências e ensaio de restauração sintética.
- [ ] Comprovar backup real restaurável, incluindo os objetos do Storage, em destino isolado autorizado.
- [x] CI com lint, build, typecheck, suítes isoladas e artefatos.
- [x] Sorteio aleatório e equilibrado, com mediana de referência e fallback sem avaliações.
- [x] Ranking por temporada, filtro preservado no compartilhamento e expansão em blocos de dez.
- [x] Caixa e conciliação transacional de participações e multas.
- [x] Materiais com estoque, histórico e despesas vinculadas.
- [x] Relatório mensal com comparação, CSV, impressão em PDF e compartilhamento esportivo.
- [ ] Homologar o pacote em Supabase isolado completo e autorizar aplicação das migrações e publicação.

## Decisões operacionais

- A lista precisa estar fechada para sortear. A alocação equilibrada preserva os limites atuais e melhora a proximidade das médias por trocas entre times. Notas provisórias ficam somente no cálculo. O fluxo continua sem posição de goleiro e mantém o tratamento existente das inscrições legadas exigido pela validação do banco.
- O ranking por período usa a data oficial da rodada, no calendário de Fortaleza. Exibe partidas finalizadas e a nota calculada a partir das avaliações daquele período, com o mínimo de duas respostas. O geral continua usando o histórico existente.
- A abertura do Caixa registra a data inicial, o saldo e o responsável. Pagamentos anteriores ficam fora do extrato. A primeira entrada deve usar o saldo conciliado com os comprovantes. Lançamentos futuros de participação e multa vêm da confirmação existente. Lançamentos manuais são corrigidos por estorno com motivo e novo lançamento.
- Pendências mostram o estado atual das cobranças ligadas ao período. A consulta de um mês passado não reconstrói o saldo a receber na data de fechamento daquele mês. Um relatório anterior ao início do controle sinaliza ausência de caixa.
- Compras podem apontar para uma despesa existente ou gravar uma nova na mesma transação. O inventário inicial é informado pelo organizador. Um estorno financeiro fica no Caixa e a correção do estoque usa uma movimentação própria.
- Relatórios, Caixa e Materiais carregam sob demanda em Racha → Gestão → Mais opções. O PDF usa a opção de salvar em PDF da impressão do navegador. O compartilhamento inclui somente dados esportivos agregados e destaques.

## Migrações para homologação

Aplique na ordem indicada, somente em destino isolado com a linha de base de pagamentos, presença, penalidades e revisão financeira já instalada.

1. `20261204180000_ranking_temporada.sql`
2. `20261204181000_caixa.sql`
3. `20261204182000_materiais.sql`
4. `20261204183000_relatorio_mensal.sql`

As tabelas novas têm RLS habilitada, sem grants diretos para jogadores ou anônimos. As RPCs administrativas exigem organizador ativo. As funções de consulta do ranking preservam acesso para usuários ativos. A revisão financeira e a contabilidade precisam ser homologadas com as migrações juntas antes da produção.

## Escopo da validação

- A restauração sintética verifica dados e política de leitura em outra instância PGlite. O [procedimento de recuperação](backup-e-seguranca.md) registra a pendência do backup real. A busca de padrões específicos no histórico Git acessível e no estado versionado não encontrou correspondências, com cobertura limitada a esses padrões.
- Playwright e Chrome DevTools validam o fluxo administrativo com SQL real em ambiente sintético, controles móveis e desktop, download CSV e restrição do compartilhamento. CI usa PGlite e credenciais fictícias.
- A CI continua executando os testes legados. Somente as assinaturas de falha registradas no executor são reportadas como baseline. Falhas diferentes interrompem a suíte. A integração de otimização de avatar usa fixture HTTP externa própria e o teste de concorrência com conexões independentes exige PostgreSQL em Docker.
- Medição local inicial com a mesma versão do Next e Webpack. O conjunto de chunks JS emitidos passou de 1.527.910 para 1.561.082 bytes sem compressão, cerca de 2,2%. As três ferramentas administrativas ficam em chunks sob demanda. Esses totais medem o artefato completo.
