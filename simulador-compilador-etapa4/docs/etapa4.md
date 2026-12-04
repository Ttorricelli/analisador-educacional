# Etapa 4 — implementação da análise sintática

## Escopo

A Etapa 4 implementa um parser descendente recursivo para um subconjunto didático de Python. Cada instrução é analisada em uma linha independente.

## Gramática

A gramática formal do subconjunto está documentada em [`gramatica_ebnf.md`](gramatica_ebnf.md).

O scanner classifica `print` como `IDENTIFICADOR`; o parser reconhece a chamada pelo lexema `print`.

## Fluxo

1. A API valida a requisição e o código recebido.
2. O scanner converte o código em tokens.
3. Se houver erro léxico, o parser não é executado.
4. O parser agrupa tokens por linha e reconhece atribuições ou chamadas de `print`.
5. As expressões são analisadas respeitando a precedência: parênteses; sinais unários; depois `*`, `/` e `%`; por fim `+` e `-`. Os operadores binários são associativos à esquerda.
6. Os nós reconhecidos são organizados em uma AST serializável, com posições de início e fim.
7. A API retorna tokens, erros léxicos e resultado sintático. A interface apresenta tokens, diagnósticos sintáticos (incluindo esperado/encontrado) e a AST somente quando a análise é bem-sucedida.

## Estratégia e justificativa

- **Estratégia:** parser descendente recursivo, escrito à mão em Python (`backend/parser.py`). Cada não terminal da gramática (`EXPRESSAO`, `TERMO`, `FATOR`, `PRIMARIO`) é uma função, o que torna fácil mostrar ao estudante como a precedência nasce da própria estrutura das chamadas.
- **Por que esta escolha:** a gramática do subconjunto é pequena e sem recursão à esquerda (os laços `{ ... }` da EBNF viram `while`). Isso dispensa tabelas LL(1)/LR e geradores de parser, que esconderiam o funcionamento.
- **O que é manual e o que é pronto:** o scanner, o parser e a AST são próprios, sem biblioteca de parsing. O FastAPI só expõe o resultado em JSON.
- **Vantagens:** código curto e legível, mensagens de erro sob controle (`esperado`/`encontrado`), posições exatas.
- **Limitações:** uma instrução por linha, sem blocos, condicionais, laços nem funções; cresce com esforço manual se a gramática aumentar.
- **Scanner:** é o da Etapa 3, sem reimplementação. O parser consome os tokens que ele produz; `print` chega como `IDENTIFICADOR` e é reconhecido pelo lexema.

## Interface

A tela segue o layout definido para o projeto: pílulas de exemplo e editor à esquerda, abas **Explicação** e **Árvore** à direita e o quadro **Sugestão para solucionar** abaixo do editor.

- **Explicação:** tokens, erros léxicos e erros sintáticos (com linha, coluna, esperado e encontrado). Erros léxicos e sintáticos aparecem em seções separadas.
- **Árvore:** a AST é desenhada como um grafo (folhas à esquerda, raiz `Programa` à direita), com nós coloridos e ligados por curvas. Verde: variável (formato arredondado); azul: valor (formato de pílula); roxo: operação ou instrução (retangular). A forma e o texto do rótulo repetem a informação da cor. Ao passar o mouse sobre um nó, aparecem o tipo, o valor e a posição `linha:coluna`. A versão em texto indentado fica em "Ver a árvore como texto" (útil para leitores de tela). Uma explicação curta de análise sintática e AST acompanha o desenho.
- **Sugestão para solucionar:** dicas geradas por regras simples a partir dos erros devolvidos pelo backend; não usa IA.
- **Limite de entrada:** o contador abaixo do editor informa o limite de 20.000 caracteres. Acima dele a análise não é enviada e a mensagem explica o motivo; o backend aplica o mesmo limite.

Veja o formato da AST em [`ast.md`](ast.md).

## Testes

Os testes automatizados do parser cobrem atribuições, chamadas de `print`, precedência, parênteses e situações de erro sintático.

Os sete cenários de teste manual executados na interface estão registrados em [`casos_de_teste.md`](casos_de_teste.md). Os resultados dos testes automatizados e as verificações de integração estão em [`testes.md`](testes.md).

## Diagnósticos

O parser acumula erros de instruções em linhas diferentes e sincroniza na próxima
linha após um erro. Cada diagnóstico contém linha, coluna, lista de elementos
esperados e lexema encontrado (quando houver). Se existir erro sintático, a API
retorna `ast: null`, evitando apresentar uma árvore parcial como resultado válido.
A análise sintática não é executada quando existem erros léxicos.

## Limitações

Cada instrução suportada ocupa uma linha. A implementação não reconhece Python completo nem blocos indentados, condicionais, laços, definições de função, listas, dicionários ou chamadas genéricas de função.
