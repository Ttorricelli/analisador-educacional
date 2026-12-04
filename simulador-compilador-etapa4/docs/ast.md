# Árvore Sintática Abstrata (AST) — formato e exemplos

## 1. Tokens, árvore de derivação e AST

São três representações diferentes do mesmo programa:

| Representação | O que contém | Onde aparece no sistema |
|---|---|---|
| Sequência de tokens | Unidades reconhecidas pelo scanner, com tipo, lexema, linha e coluna | Tabela "Tokens identificados" (aba **Explicação**) |
| Árvore de derivação (concreta) | Todas as regras gramaticais aplicadas, inclusive parênteses e vírgulas | Não é exibida por este sistema |
| AST | Versão simplificada: mantém apenas o que importa para o significado do programa | Aba **Árvore** |

Na AST, os parênteses não geram nó próprio: eles apenas mudam o agrupamento. Em
`x = (10 + 5) * 2`, a soma aparece como filha da multiplicação, e o par de
parênteses só aparece nas posições do nó da soma.

## 2. Tipos de nó

| Tipo | `valor` | Filhos | Gramática (ver `gramatica_ebnf.md`) |
|---|---|---|---|
| `Programa` | `null` | instruções válidas, na ordem do código | `PROGRAMA` |
| `Atribuicao` | nome da variável | 1 filho: a expressão atribuída | `ATRIBUICAO` |
| `Chamada` | `print` | 0 ou mais argumentos (expressões) | `CHAMADA_PRINT` |
| `Binaria` | operador: `+`, `-`, `*`, `/` ou `%` | 2 filhos: operando esquerdo e direito | `EXPRESSAO`, `TERMO` |
| `Unario` | operador: `+` ou `-` | 1 filho: o operando | `FATOR` |
| `Literal` | texto do literal, como escrito no código | nenhum | `PRIMARIO` |
| `Identificador` | nome da variável | nenhum | `PRIMARIO` |

A precedência aparece na altura dos nós: operadores de maior precedência ficam
mais abaixo na árvore. A associatividade à esquerda aparece no filho esquerdo:
`20 - 5 - 3` vira `(20 - 5) - 3`, ou seja, o nó `Binaria: -` externo tem outro
`Binaria: -` como primeiro filho.

## 3. Formato JSON

Todos os nós seguem o mesmo padrão de campos:

```json
{
  "tipo": "Binaria",
  "valor": "+",
  "linha": 1,
  "coluna": 5,
  "linha_fim": 1,
  "coluna_fim": 15,
  "filhos": []
}
```

- `linha` e `coluna` indicam o início do trecho do nó (a partir de 1).
- `linha_fim` e `coluna_fim` indicam o fim do trecho; a coluna final é exclusiva
  (é a coluna logo após o último caractere do nó).
- Para `Binaria`, o início é o do operando esquerdo e o fim é o do operando direito.
- `filhos` é sempre uma lista (vazia nas folhas).

## 4. Exemplo: `x = 10 + 5 * 2`

A aba **Árvore** desenha a AST como um grafo, com a leitura da esquerda (valores) para a direita (programa). Nele, o nome da variável de uma `Atribuicao` é desenhado como uma folha própria, na mesma posição do token. Essa é uma escolha de visualização: no JSON, o nome continua sendo o `valor` do nó `Atribuicao`. A versão em texto, disponível em "Ver a árvore como texto", mostra cada nó com `[linha:coluna início–fim]`:

```text
Programa  [1:1–1:15]
  Atribuicao: x  [1:1–1:15]
    Binaria: +  [1:5–1:15]
      Literal: 10  [1:5–1:7]
      Binaria: *  [1:10–1:15]
        Literal: 5  [1:10–1:11]
        Literal: 2  [1:14–1:15]
```

A multiplicação aparece abaixo da adição porque tem precedência maior. As
posições dos literais (`10` em 1:5, `5` em 1:10, `2` em 1:14) são as mesmas da
tabela de tokens.

## 5. Quando não há AST

Se existir erro léxico, o parser não é executado. Se existir qualquer erro
sintático, a API devolve `"ast": null`. O sistema não mostra uma árvore parcial,
para que ninguém a confunda com um programa válido.

## 6. Relação com a Etapa 5

A análise semântica (declaração de identificadores, compatibilidade de tipos)
**ainda não foi implementada**. A AST descrita aqui, com nós `Atribuicao`,
`Identificador` e posições de início e fim, é a base prevista para a tabela de
símbolos e para as verificações da Etapa 5.
