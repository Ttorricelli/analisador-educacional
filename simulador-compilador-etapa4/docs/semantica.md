# Etapa 5 — Análise semântica

## Escopo efetivamente implementado

O analisador opera sobre a AST já construída pelo parser e cobre somente o subconjunto atual: atribuição simples, expressões com literais/identificadores, operadores unários e binários `+ - * / %`, e chamada `print(...)`.

Regras implementadas:

1. **Identificador não declarado:** todo identificador lido em uma expressão ou argumento de `print` deve ter sido introduzido por uma atribuição anterior.
2. **Inferência de tipos:** literais inteiros, reais e strings recebem os tipos didáticos `int`, `float` e `string`.
3. **Compatibilidade em reatribuições:** depois que uma variável recebe seu tipo inicial, as atribuições seguintes devem manter esse tipo.
4. **Operandos aritméticos:** `+`, `-`, `*`, `/` e `%` aceitam operandos numéricos; `+` também aceita duas strings.
5. **Uso de símbolos:** a tabela marca se o identificador já foi utilizado.

Não implementado: declaração tipada explícita (`int x`), redeclaração formal, conversões implícitas, booleanos, operadores relacionais/lógicos, condições, funções/assinaturas/parâmetros/retornos, escopos de bloco, shadowing, arrays, classes, genéricos e análise de fluxo de controle. Também não há verificação de variável possivelmente não inicializada em todos os caminhos.

**Importante sobre as linguagens do seletor:** a versão do parser fornecida reconhece uma gramática interna comum baseada em atribuições e `print`. O campo `linguagem` é preservado no contrato, mas não há normalização/gramática própria efetiva para JavaScript, Java, C ou C++. Portanto, não se deve interpretar a análise semântica como suporte completo ou fiel às cinco linguagens. O modelo de primeira atribuição como declaração e tipo estático de reatribuição é uma simplificação educacional, não a semântica real de Python.

## Estratégia e estruturas

Foi escolhido o percurso da AST (*tree walk*) em uma única passada. O subconjunto exige que a atribuição venha antes do uso, então não é necessária uma primeira passada de coleta de declarações.

`backend/semantico.py` mantém um dicionário indexado pelo nome do identificador. Cada registro contém:

- `nome`: identificador;
- `tipo`: tipo inferido;
- `escopo`: `global`;
- `linha` e `coluna`: posição da primeira atribuição;
- `inicializado`: indica que a primeira atribuição foi concluída;
- `usado`: indica se houve leitura posterior.

A busca é direta no dicionário. Não há pilha de escopos porque a AST não contém blocos. A tabela é serializada como lista para o contrato HTTP e exibida no painel Explicação, sem adicionar uma nova tela ou alterar a estrutura geral da interface.

## Política de erros

O backend executa scanner → parser → semântico. Se o scanner encontrar erro léxico, o parser e o semântico não são executados. Se o parser encontrar erro sintático, o semântico não é executado. Em ambos os casos os diagnósticos da etapa correspondente continuam disponíveis. A resposta semântica contém `executada: false`, `motivo`, lista de símbolos vazia e lista de erros vazia.

Erros semânticos não interrompem o percurso da AST. Quando um identificador não declarado aparece em uma expressão, o tipo dessa expressão fica desconhecido (`None`), evitando erros adicionais de tipo causados pelo mesmo identificador.

## Contrato da API

`POST /api/analisar` continua recebendo `codigo` e aceita opcionalmente `linguagem`. Os campos de léxico (`sucesso`, `tokens`, `erros`) e `analise_sintatica` foram preservados. O campo novo é:

```json
{
  "analise_semantica": {
    "executada": true,
    "sucesso": false,
    "tabela_simbolos": [
      {
        "nome": "x",
        "tipo": "int",
        "escopo": "global",
        "linha": 1,
        "coluna": 1,
        "inicializado": true,
        "usado": true
      }
    ],
    "erros": [
      {
        "tipo": "ERRO_SEMANTICO",
        "linha": 2,
        "coluna": 10,
        "regra": "IDENTIFICADOR_NAO_DECLARADO",
        "mensagem": "..."
      }
    ],
    "motivo": null
  }
}
```

Exemplo válido:

```python
x = 10
y = x + 2.5
print(y)
```

Exemplo com identificador não declarado:

```python
total = x + 5
```

Exemplo com incompatibilidade de tipo no modelo estático:

```python
x = 10
x = "texto"
```

## Interface e diferencial didático

A interface existente mantém editor, seletores, abas, tokens, AST e assistente de IA. No painel de resultados são acrescentados o resumo da análise semântica, os diagnósticos com linha, coluna, regra e explicação, e a tabela de símbolos. O recurso diferencial desta versão é tornar explícita a regra semântica violada e apresentar a tabela ao lado dos resultados já conhecidos, permitindo relacionar identificadores e tipos sem depender da IA.

Pergunta sugerida para avaliação: **“A explicação da regra semântica violada ajudou você a compreender por que o programa apresenta esse erro?”** (escala de 1 a 5).

## Testes

Testes unitários em `backend/tests/test_semantico.py` cobrem inferência, uso de identificador não declarado, reatribuição incompatível, operandos inválidos, concatenação de strings e programa vazio. Testes de API em `backend/tests/test_api.py` cobrem retorno da tabela, erro semântico e bloqueio da análise semântica após erros léxicos/sintáticos.

Comando:

```bash
cd backend
python -m pytest -v
```

A validação Docker e os testes de frontend devem ser executados no ambiente de entrega. Não se afirma aqui validação integral do Docker Compose ou teste de navegador.
