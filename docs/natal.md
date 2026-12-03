# Versão natalina

O cabeçalho do aplicativo exibe um gorro sobre o escudo de 1º a 31 de dezembro, no fuso `America/Fortaleza`. Uma aba aberta acompanha a virada. Ao retomar o aplicativo, o cabeçalho confere a data novamente.

O manifest mantém o mesmo identificador, escopo e endereço de abertura do PWA. Ele entrega os caminhos de ícones da época, assim como os endereços `/apple-touch-icon.png` e `/favicon.ico`. Em janeiro esses endereços voltam a entregar os ícones originais. O service worker mantém seletores sazonais fora do cache e guarda os arquivos natalinos quando solicitados.

## Ícones já instalados

A atualização do ícone na tela inicial de uma instalação existente depende do sistema e do navegador. No Android, o Chrome verifica atualizações de WebAPKs em ocasiões como a abertura do app. A mudança pode levar algum tempo e exigir confirmação. [Atualizações de PWAs no Chrome](https://developer.chrome.com/blog/improvements-to-web-app-updates)

No iOS, Safari usa os ícones declarados ao adicionar o app à Tela de Início. Se um atalho existente continuar com o ícone anterior, remover e adicionar o atalho novamente faz uma nova instalação com o ícone disponível na época. O gorro no cabeçalho acompanha o calendário independentemente da atualização do atalho. [Ícones da Tela de Início no Safari](https://developer.apple.com/documentation/safari-release-notes/safari-17_2-release-notes)

## Assets

Execute `node scripts/generate-pwa-icons.mjs --christmas` para regenerar os arquivos em `public/pwa/natal-v2-*`. A fonte do gorro fica em `scripts/assets/fortalaka-christmas-hat.svg`. Os arquivos originais são preservados. O favicon padrão fica em `public/pwa/favicon.ico`.
