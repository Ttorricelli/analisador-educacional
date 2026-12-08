# Acessibilidade (deficiência visual)

A barra **Acessibilidade**, no cabeçalho, reúne os recursos abaixo. Todos funcionam em português, inglês, chinês, hindi, espanhol, árabe, francês e bengali, e as preferências ficam salvas no navegador (`localStorage`, chave `simulador.acessibilidade`).

## Leitura em voz alta

Usa a síntese de voz do próprio navegador (Web Speech API), sem enviar nada a servidores do projeto. A voz acompanha o idioma da interface; se o sistema não tiver voz naquele idioma, o navegador usa a voz padrão. Se o navegador não oferecer síntese de voz, os botões ficam desabilitados e o motivo aparece como dica do botão.

| Controle | O que faz |
|---|---|
| **Ouvir resultado** | Lê o resumo da análise, os tokens (até 40), os erros léxicos e sintáticos, as dicas de correção e a árvore descrita em palavras ("nível 2: operação de soma"). |
| **Parar leitura** / tecla **Esc** | Interrompe a fala. A leitura também para ao analisar de novo, limpar, trocar de idioma ou de linguagem. |
| **Ler resultados automaticamente** | Liga a leitura assim que a análise termina. Desligado por padrão. |
| **Ouvir explicação** | Aparece junto da resposta do assistente de IA e lê a explicação frase por frase. |

A árvore é narrada nível a nível, porque o desenho do grafo não pode ser percebido sem ver. A versão em texto da árvore (`Ver a árvore como texto`) continua disponível para leitores de tela.

## Leitores de tela (NVDA, JAWS, VoiceOver, TalkBack, Orca)

- **Aviso curto do resultado.** A área de resultados deixou de ser uma região `aria-live` (que fazia o leitor ler a tela inteira a cada análise). Agora uma região oculta `#anuncio` recebe só o essencial: "Análise concluída com 2 erro(s)…". Entradas inválidas, falhas de servidor e outros estados também passam por ela.
- **Foco no resultado.** Ao terminar a análise, o foco vai para o título do resultado; o leitor de tela continua a leitura dali.
- **Link "Pular para o conteúdo principal"**, o primeiro item da página, visível ao receber foco.
- **Tabela de tokens** com legenda (`<caption>`) e cabeçalhos de coluna (`scope="col"`).
- **Árvore:** cada nó é um botão com nome acessível (`tipo: valor — linha, coluna`) e funciona com Tab, Enter e espaço.
- **Idioma e direção** do documento (`lang`, `dir`) acompanham o idioma escolhido, para o leitor trocar de voz.
- Áreas com nome: `role="region"` no resultado, `role="group"` na barra de acessibilidade e nos exemplos.

## Baixa visão

- **Alto contraste:** fundo preto, texto branco e destaques em amarelo, com contornos nos cartões e no grafo. Se o sistema já pede mais contraste (`prefers-contrast: more`) e não há escolha salva, ele liga sozinho.
- **Tamanho do texto:** botões **A−** e **A+**, de 100% a 200% em seis passos. Toda a página usa `rem`, então o layout acompanha.
- **Foco visível** em todos os controles (contorno laranja de 3 px) e **movimento reduzido** respeitado (`prefers-reduced-motion`).

## Limites conhecidos

- Os nomes técnicos dos tipos de token na tabela (`IDENTIFICADOR`, `OPERADOR`…) vêm do backend e permanecem iguais; na leitura em voz alta eles são traduzidos.
- A qualidade e a disponibilidade das vozes dependem do sistema operacional e do navegador. Vozes de hindi, bengali e árabe costumam exigir instalação nas configurações do sistema.
- Não foi possível testar com leitores de tela reais neste ambiente; os testes automáticos cobrem os atributos ARIA, o foco, os avisos e a fala (com uma síntese de voz simulada). Vale validar com NVDA/VoiceOver antes de usar em sala.
