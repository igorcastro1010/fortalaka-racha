<p align="center"><img src="assets/github-cover.svg" alt="Racha Fortalaka" width="100%"></p>

# Racha Fortalaka

Gestão de futebol amador: da inscrição na rodada ao sorteio dos times, resultados e avaliações dos jogadores.

**Next.js · React · TypeScript · Tailwind CSS · Supabase**

[**⚽ Acessar o aplicativo**](https://fortalaka-racha.vercel.app) · [Instalação](docs/guia-instalacao.md) · [Fluxo da rodada](docs/fluxo-principal.md) · [Mais projetos](https://github.com/igorcastro1010)

[![Verificações](https://github.com/igorcastro1010/fortalaka-racha/actions/workflows/ci.yml/badge.svg)](https://github.com/igorcastro1010/fortalaka-racha/actions/workflows/ci.yml)

## Vídeo de apresentação

Conheça o fluxo de jogador e organizador: lista de participantes, sorteio dos times, placar, avaliações, ranking e instalação no celular.

<p align="center"><a href="https://github.com/igorcastro1010/fortalaka-racha/blob/master/assets/videos/apresentacao-fortalaka.mp4"><img src="assets/videos/capa.png" alt="Assistir ao vídeo de apresentação do Racha Fortalaka" width="320"></a></p>

[**▶ Assistir ao vídeo**](https://github.com/igorcastro1010/fortalaka-racha/blob/master/assets/videos/apresentacao-fortalaka.mp4) · [Baixar MP4](https://raw.githubusercontent.com/igorcastro1010/fortalaka-racha/master/assets/videos/apresentacao-fortalaka.mp4) · [Legendas em português](assets/videos/legendas.srt)

Vídeo vertical em Full HD, com 1min29 e narração sintética em português. Capturas da interface real em ambiente local com dados fictícios; não representam cadastros ou resultados de produção.

## Funcionalidades em tela

Capturas de demonstração local com dados fictícios, atualizadas em 28/10/2026. Não representam dados de produção. [Como foram produzidas](docs/capturas-demonstracao.md).

### Placar e partidas

<p align="center"><img src="assets/placar-mobile-20261028.png" alt="Placar de partida demonstrativa finalizada em 2 a 1, com dados fictícios" width="360"></p>

### Times confirmados

<p align="center"><img src="assets/times-mobile-20261028.png" alt="Dois times completos com cinco participantes fictícios cada" width="360"></p>

### Ranking

<p align="center"><img src="assets/ranking-mobile-20261028.png" alt="Três primeiros colocados por gols no ranking local com dados fictícios" width="360"></p>

## O que o projeto faz

- **Rodadas e inscrições:** data, horário, endereço e inscrição como jogador de linha ou goleiro.
- **Times:** sorteio e confirmação de composições, com tratamento separado dos goleiros.
- **Partidas e fila:** placares, gols, assistências, participação e histórico.
- **Resultados e ranking:** estatísticas derivadas de partidas finalizadas, sem edição direta dos totais no perfil.
- **Avaliações:** notas entre companheiros elegíveis e abertura controlada pelo organizador.
- **Permissões:** Supabase Auth, RLS e funções do banco para as operações administrativas.

## Começar localmente

Requer Node.js 24 e um projeto Supabase configurado. Instale as dependências e copie o modelo de ambiente:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Preencha as duas variáveis de `.env.local` com a URL e a chave pública do seu projeto. Abra [localhost:3000](http://localhost:3000). O guia de [instalação](docs/guia-instalacao.md) explica banco, scripts e verificações.

## Documentação

| Tema | Guia |
| --- | --- |
| Ambiente e banco | [Instalação](docs/guia-instalacao.md) |
| Jornada do organizador e do jogador | [Fluxo principal](docs/fluxo-principal.md) |
| Estatísticas históricas | [Partidas e estatísticas](docs/partidas-estatisticas.md) |
| Encerramento da rodada | [Finalizar rodada](docs/finalizar-rodada.md) |
| Sorteio | [Instalação do sorteio](docs/instalacao-sorteio-times.md) |
| Evolução 0.2 | [Escopo, migrações e homologação](docs/pacote-evolucao-2026-12-04.md) |
| Recuperação | [Backup e segurança](docs/backup-e-seguranca.md) |

**Banco de dados:** os scripts SQL precisam ser aplicados separadamente. A presença do código no GitHub e o deploy do frontend não confirmam a instalação das migrações no Supabase.

## Verificações automáticas

O workflow usa Node 24 e credenciais fictícias. Executa lint, build Webpack, TypeScript, testes unitários, SQL com PGlite, integração e Playwright. Os logs e as capturas ficam nos artefatos da execução. Use `npm run test:unit`, `npm run test:sql`, `npm run test:integration` e `npm run test:e2e` para repetir as suítes. O E2E precisa do build e de Chromium e WebKit instalados pelo Playwright.
