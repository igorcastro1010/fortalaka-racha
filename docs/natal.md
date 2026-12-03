# Versão natalina

O cabeçalho do aplicativo exibe um gorro sobre o escudo de 1º a 31 de dezembro, no fuso `America/Fortaleza`. Uma aba aberta acompanha a virada. Ao retomar o aplicativo, o cabeçalho confere a data novamente.

O manifest, o Apple Touch Icon e o favicon usam os ícones oficiais o ano inteiro. O PWA mantém seu identificador, escopo e endereço de abertura. O service worker guarda apenas a imagem do gorro quando o cabeçalho a solicita.

Se um aparelho já adotou o ícone natalino da versão anterior, a volta ao ícone oficial depende da atualização do atalho pelo navegador e pelo sistema. No Android, o Chrome pode detectar a mudança ao abrir o app. No iOS, remover e adicionar novamente o atalho à Tela de Início atualiza um ícone que tenha ficado antigo. [Atualizações de PWAs no Chrome](https://developer.chrome.com/blog/improvements-to-web-app-updates) · [Ícones da Tela de Início no Safari](https://developer.apple.com/documentation/safari-release-notes/safari-17_2-release-notes)

Execute `node scripts/generate-pwa-icons.mjs --christmas` para regenerar somente o gorro do cabeçalho a partir de `scripts/assets/fortalaka-christmas-hat.svg`.
