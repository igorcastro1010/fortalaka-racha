# Penalidades por ausência — plano de implementação

**Objetivo:** cobrar apenas penalidades posteriores à instalação, com aceite explícito, auditoria e confirmação independente de pagamento.

**Decisões:** somar todas as penalidades pendentes; a correção da presença não isenta automaticamente. A inscrição deve ser protegida também contra escrita direta, inclusive por organizadores. A saída sem recebimento preserva a dívida. Valores e valores aceitos devem ser registrados em centavos no servidor.

1. Escrever testes isolados de geração, deduplicação, ausência de retroatividade, concorrência, acesso e correção de presença.
2. Criar SQL incremental transacional com configurações, penalidades e histórico restritos por RLS, integrando o registro de presença sem modificar dados anteriores.
3. Testar e implementar consulta da proposta, notificação de tentativa e aceite atômico associado à inscrição, validando valores e conjunto de penalidades no banco. Proteger todos os caminhos de escrita da lista.
4. Testar e integrar pagamentos, saída, reentrada, isenção justificada e reversão de recebimento, sem quitar penalidades que não foram efetivamente cobradas.
5. Acrescentar interface mobile para consentimento, gestão, configuração, histórico e identificação; manter o fluxo existente para quem não tem pendências.
6. Validar permissões, notificações sem duplicação, PIX e dinheiro, regressões e interface; executar lint, typecheck e build.
7. Documentar SQL, ordem de aplicação e decisões no projeto e no Obsidian; atualizar Graphify, revisar alterações e preparar commits limitados ao escopo.

**Riscos a testar:** troca de valores entre visualização e aceite; múltiplas inscrições concorrentes; baixas parciais ou revertidas; faltas repetidas na mesma rodada; nova falta registrada após o aceite; inclusão administrativa e atualizações diretas; migração instalada separadamente do frontend.
