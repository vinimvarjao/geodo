# Perguntas frequentes

## O que é o Geodo?

O Geodo é um companheiro de leitura gratuito e de código aberto para Android e web. Você lê livros, notícias e vídeos, cristaliza o que aprendeu escrevendo ou falando, e um hábito diário com a Bolota, a tatu-bola, faz você voltar.

## O Geodo é gratuito?

Sim. Não há anúncios, plano pago nem assinatura. O código é licenciado sob GPL-3.0-or-later. Você paga só pelo assistente de IA que já usa, se usar algum.

## Quais formatos de livro ele lê?

EPUB, MOBI, AZW3, PDF e CBZ. Dá para destacar, anotar, alternar entre os temas claro, escuro e sépia, usar hifenização e dar zoom em PDF com pinça ou toque duplo.

## Como a parte de IA funciona sem chave de API?

O Geodo nunca chama um modelo por você. Depois que você escreve ou fala o que lembra, o seu próprio assistente transforma isso em um cristal (resumo, feedback, equívocos, lacunas, conexões, perguntas e flashcards). Você pode conectar o Claude com um [conector MCP personalizado](mcp.pt-BR.md) (OAuth, sem chave) ou copiar um prompt pronto para o Claude ou o ChatGPT e colar a resposta de volta. Usa a sua própria assinatura.

## Funciona offline?

Sim. O Geodo é offline-first: ler, destacar, escrever cristalizações e revisar cartões funciona sem conexão, e tudo sincroniza quando você volta a ficar online.

## Como funciona a sincronização?

Como no Kindle: livros, posições de leitura, destaques, reflexões e cartões sincronizam entre os seus dispositivos pelo seu próprio servidor. Você entra em Perfil, Conta e sincronização. A sincronização é opcional.

## Dá para hospedar por conta própria?

Dá. Um arquivo Docker Compose sobe o banco, a API, o app web e o site. Veja o [guia de auto-hospedagem](self-hosting.pt-BR.md), que também cobre o Coolify.

## Como funciona o feed anti-bolha?

Você adiciona portais de notícias RSS/Atom e canais do YouTube. O servidor ordena os itens misturando a sua afinidade com serendipidade garantida, oferece uma "outra lente" (a mesma notícia em uma fonte de linha editorial diferente, claramente identificada) e sugestões aleatórias. As estimativas de linha editorial das fontes são editáveis, e um índice de bolha mostra o quão estreita é a sua dieta de leitura, com o botão "me tire da bolha".

## Como funcionam as sequências?

Um dia completo é 10 minutos de leitura mais uma cristalização de 40 palavras; um dia mínimo (3 minutos e uma cristalização) também vale. Proteções, um dia de descanso semanal, pausas e o reparo em 48 horas protegem a sua sequência. Veja as [regras](gamification.pt-BR.md).

## Existe app para iOS?

Não há app na App Store. No iPhone e no iPad, abra o app web no Safari e use **Adicionar à Tela de Início** para instalar como PWA. O Android tem um APK assinado.

## E a minha privacidade?

Sem anúncios e sem rastreamento. Seus dados ficam no seu dispositivo e no servidor que você escolher. Veja a [página de privacidade](privacy.pt-BR.md).

## Qual é a licença?

GPL-3.0-or-later. O nome Geodo e a arte da Bolota não são cobertos pela licença do código, então forks devem usar outro nome e outra mascote.
