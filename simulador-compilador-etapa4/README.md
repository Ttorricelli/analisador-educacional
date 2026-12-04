# Simulador Educacional de Compiladores — Multilinguagem (subconjuntos)

## Objetivo

Aplicação educacional que recebe trechos introdutórios de Python, JavaScript, Java, C e C++ e apresenta sua **análise léxica**, **análise sintática**, **análise semântica** e **Árvore Sintática Abstrata (AST)**. O simulador não executa o código-fonte nem avalia os resultados das expressões.

O projeto foi desenvolvido em etapas. A Etapa 4 acrescenta o parser e a construção da AST, preservando a análise léxica, a API e a interface das etapas anteriores.

## Escopo da linguagem reconhecida

O scanner identifica categorias léxicas comuns de Python, incluindo:

- palavras reservadas;
- identificadores;
- literais inteiros, reais e strings;
- operadores aritméticos, relacionais, de atribuição e outros operadores;
- delimitadores;
- comentários de linha, que são ignorados;
- espaços em branco e quebras de linha, que não são emitidos como tokens.

Caracteres ou sequências não reconhecidas geram erros léxicos com localização. A análise sintática, por sua vez, aceita o subconjunto educacional descrito abaixo.

### Subconjunto sintático da Etapa 4

O parser é descendente recursivo e analisa cada instrução em uma linha independente. São reconhecidas:

- atribuições simples, no formato `identificador = expressão`;
- chamadas de `print(...)`, com zero ou mais argumentos;
- identificadores e literais inteiros, reais e strings;
- expressões entre parênteses;
- operadores unários `+` e `-`;
- operadores binários `*`, `/`, `%`, `+` e `-`, respeitando a precedência usual.

A gramática completa do subconjunto está em [`docs/gramatica_ebnf.md`](docs/gramatica_ebnf.md).

**Limitações:** o projeto não implementa Python completo. Não são reconhecidos blocos indentados, condicionais, laços, definições de função, listas, dicionários, chamadas genéricas de função ou expressões distribuídas por várias linhas.

## Tecnologias

| Camada | Tecnologia |
|---|---|
| Frontend | HTML, CSS e JavaScript puro |
| Servidor da interface e proxy | Nginx |
| Backend | Python 3.11, FastAPI e Uvicorn |
| Análise léxica | Scanner próprio em Python |
| Análise sintática | Parser descendente recursivo em Python |
| AST | Estruturas de nós próprias, serializadas em JSON |
| Testes backend | pytest e httpx / TestClient |
| Testes frontend | Node.js `node:test` |
| Assistente de IA (opcional) | Ollama + Llama 3.2, acessado só pelo backend |
| Ambiente | Docker Compose |

## Como executar

Pré-requisito: Docker com Docker Compose instalado.

Na pasta que contém `docker-compose.yml`, execute:

```bash
docker compose up --build -d
```

Acesse a interface em:

<http://localhost:8080>

A documentação interativa da API fica disponível em:

<http://localhost:8000/docs>

Para encerrar os serviços:

```bash
docker compose down
```

## Como utilizar

1. Abra a interface no navegador.
2. Escreva um trecho de código no editor ou selecione um exemplo.
3. Clique em **Analisar código**.
4. Consulte a tabela de tokens e os eventuais erros léxicos.
5. Se não houver erros léxicos, consulte o resultado da análise sintática.
6. Quando a estrutura estiver correta, a aba **Árvore** apresenta a AST em formato hierárquico, com a posição de cada nó. O painel **Explicação** também apresenta a análise semântica, a tabela de símbolos e eventuais diagnósticos.
7. O quadro **Sugestão para solucionar** traz dicas de correção quando há erros.
8. (Opcional) Use **Explicar** em um token, **Explicar nó com IA** após clicar em um nó da árvore, **Entender erro com IA** em um erro, ou pergunte ao professor virtual no cartão **Assistente de IA**. Veja a seção abaixo.

O editor aceita até 20.000 caracteres; o contador abaixo dele mostra o uso.

**Token** é uma unidade reconhecida pelo scanner; **lexema** é o texto exato encontrado no código. A análise léxica pode reconhecer os tokens de uma entrada que depois seja rejeitada pelo parser por erro sintático.

## Exemplos

| Entrada | Resultado |
|---|---|
| `x = 10 + 5 * 2` | válido; AST com a multiplicação abaixo da adição |
| `x = (10 + 5) * 2` | válido; a soma fica abaixo da multiplicação |
| `x = 10 +` | erro sintático: fim inesperado, linha 1, coluna 9 |
| `print(x` | erro sintático: era esperado `)`, linha 1, coluna 8 |
| `x = * 5` | erro sintático: encontrado `*`, linha 1, coluna 5 |
| `if = 3` | erro sintático: `if` é palavra reservada, linha 1, coluna 1 |
| `x = 10 @ 2` | erro léxico em `@`; o parser não é executado |

## Limitações conhecidas e próxima etapa

Uma instrução por linha; sem blocos, condicionais, laços, funções, listas ou operadores relacionais. A Etapa 5 implementa análise semântica limitada ao modelo estático didático descrito em [`docs/semantica.md`](docs/semantica.md).

## API

### `POST /api/analisar`

Recebe um JSON com o campo `codigo`:

```json
{
  "codigo": "x = 10 + 5 * 2"
}
```

A resposta preserva os dados da análise léxica (`sucesso`, `tokens` e `erros`) e o campo `analise_sintatica`, e acrescenta `analise_semantica` (com `executada`, `sucesso`, `tabela_simbolos`, `erros` e `motivo`), com o resultado sintático (`sucesso`, `erros` e `ast`). Cada erro sintático inclui `linha`, `coluna`, `esperado` e `encontrado`. A AST contém posições de início/fim dos nós; quando há erro sintático, `ast` é `null`. A análise sintática só é executada quando não há erros léxicos.

Exemplo de resposta para `x = 10 +` (erro sintático):

```json
{
  "recebido": true,
  "sucesso": true,
  "tokens": ["..."],
  "erros": [],
  "analise_sintatica": {
    "sucesso": false,
    "ast": null,
    "erros": [
      {
        "tipo": "ERRO_SINTATICO",
        "linha": 1,
        "coluna": 9,
        "mensagem": "Fim inesperado da instrução: era esperado literal, identificador ou '('.",
        "esperado": ["literal, identificador ou '('"],
        "encontrado": null
      }
    ]
  }
}
```

Os campos `sucesso`, `tokens` e `erros` no topo são os da análise léxica (Etapa 3) e foram preservados. Quando há erro léxico, o parser não é executado (decisão documentada em [`docs/etapa4.md`](docs/etapa4.md)): as mensagens sintáticas de uma sequência inválida de tokens não ajudariam o estudante.

O formato completo da AST, os tipos de nó e a diferença entre tokens, árvore de derivação e AST estão em [`docs/ast.md`](docs/ast.md).

Endpoints preservados:

- `GET /api/saude`: verificação de saúde do backend.
- `GET /api/hello`: endpoint mantido para regressão da integração.

## Assistente de IA (diferencial: Ollama + Llama 3.2)

Complemento didático **opcional**. O scanner, o parser e a AST continuam sendo a única fonte dos resultados; a IA só explica. Se o Ollama estiver fora do ar, a análise léxica e sintática funciona normalmente e apenas os botões de IA mostram uma mensagem de indisponibilidade.

| Item | Detalhe |
|---|---|
| Serviço | `ollama` (imagem `ollama/ollama:latest`) no `docker-compose.yml`, volume `ollama_data`, **sem publicar a porta 11434** no host |
| Modelo | `llama3.2` (variante 3B padrão da biblioteca do Ollama), configurável por `OLLAMA_MODEL` |
| Endereço | `OLLAMA_BASE_URL` (padrão `http://ollama:11434`); `OLLAMA_TIMEOUT` (padrão 120 s) |
| Quem acessa | somente o backend (`backend/ia.py`); o navegador chama `POST /api/ia/explicar` |
| Contexto | o backend **reexecuta** scanner e parser sobre o `codigo` recebido e monta o prompt com esses resultados; tokens/AST enviados pelo navegador não são usados |

### Primeira execução

```bash
docker compose up --build -d
docker compose exec ollama ollama pull llama3.2   # baixa o modelo (uma vez; fica no volume)
docker compose exec ollama ollama list
```

Sem o `pull`, o botão de IA informa que o modelo não está instalado e mostra esse comando. A primeira pergunta após subir os serviços é mais lenta, porque o modelo é carregado na memória; em CPU, cada resposta pode levar dezenas de segundos.

### Funcionalidades na interface

- **Explicar token**: botão em cada linha da tabela de tokens.
- **Explicar nó da AST**: clique (ou Tab + Enter) em um nó e use **Explicar nó com IA**; o backend envia ao modelo o nó, seus ancestrais e filhos.
- **Entender erro com IA**: botão em cada erro léxico ou sintático; a IA recebe o diagnóstico produzido pelo parser.
- **Professor virtual**: caixa de perguntas e perguntas sugeridas; se já houve análise, o código analisado vai como contexto.

As respostas são exibidas como texto puro, com aviso de que foram geradas por IA.

### Contrato

`POST /api/ia/explicar`

```json
{ "tipo": "no", "codigo": "resultado = 10 + 5 * 2", "caminho": [0, 0, 1] }
```

| Campo | Uso |
|---|---|
| `tipo` | `token`, `no`, `erro` ou `pergunta` |
| `codigo` | código analisado (mesmas validações e limite de `/api/analisar`); opcional em `pergunta` |
| `indice` | índice do token ou do erro (`token`, `erro`) |
| `origem` | `lexico` ou `sintatico` (`erro`) |
| `caminho` / `alvo_atribuicao` | nó da AST como índices de filhos a partir da raiz (`no`) |
| `pergunta` | texto livre, até 500 caracteres |

Sucesso (200): `{ "recebido": true, "gerado_por_ia": true, "modelo": "llama3.2", "tipo": "no", "explicacao": "..." }`.
Erros usam o formato `{ "recebido": false, "erro": { "tipo", "mensagem" } }`: 422 pedido inválido, 413 entrada grande, 429 assistente ocupado, 502 resposta inválida do modelo, 503 Ollama/modelo indisponível, 504 tempo esgotado.

`GET /api/ia/status` informa `disponivel`, `modelo` e `modelo_instalado` (sempre 200).

Detalhes de prompt, segurança, testes e limitações em [`docs/ia.md`](docs/ia.md).

## Testes automatizados

Backend:

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest -v
```

Frontend:

```bash
cd frontend
npm test
```

Verificação integrada do ambiente:

```bash
bash scripts/validar_ambiente.sh
```

O registro dos testes automatizados e manuais está em [`docs/testes.md`](docs/testes.md). Os casos manuais estão detalhados em [`docs/casos_de_teste.md`](docs/casos_de_teste.md).

## Estrutura do projeto

```text
simulador-compilador-etapa4/
├── backend/
│   ├── main.py
│   ├── validacao.py
│   ├── scanner.py
│   ├── parser.py
│   ├── ast_nodes.py
│   ├── ia.py
│   └── tests/
├── frontend/
│   ├── index.html
│   ├── js/
│   └── tests/
├── docs/
│   ├── arquitetura.md
│   ├── casos_de_teste.md
│   ├── etapa4.md
│   ├── fluxograma.md
│   ├── gramatica_ebnf.md
│   ├── ast.md
│   └── testes.md
├── scripts/
├── docker-compose.yml
└── README.md
```

## Documentação complementar

- [`docs/etapa4.md`](docs/etapa4.md): escopo e implementação da Etapa 4.\n- [`docs/semantica.md`](docs/semantica.md): escopo, estratégia, tabela de símbolos e contrato da Etapa 5.
- [`docs/gramatica_ebnf.md`](docs/gramatica_ebnf.md): gramática formal do subconjunto.
- [`docs/ast.md`](docs/ast.md): formato da AST, tipos de nó e exemplos.
- [`docs/arquitetura.md`](docs/arquitetura.md): componentes e comunicação do sistema.
- [`docs/fluxograma.md`](docs/fluxograma.md): sequência de processamento.
- [`docs/casos_de_teste.md`](docs/casos_de_teste.md): casos de teste manuais.
- [`docs/ia.md`](docs/ia.md): integração com Ollama/Llama 3.2 (diferencial).
- [`docs/testes.md`](docs/testes.md): registro das verificações automatizadas e manuais.


## Idiomas e linguagens adicionais (atualização)

A interface oferece seletor para oito idiomas: português, inglês, chinês mandarim (rótulo simplificado), hindi, espanhol, francês, árabe e bengali. Nesta versão, a tradução cobre os principais controles e rótulos; textos detalhados de resultados e explicações ainda podem aparecer em português.

O seletor de linguagem oferece Python, JavaScript, Java, C e C++. Python mantém o scanner e parser originais. Para as outras quatro linguagens, o backend normaliza formas introdutórias de declaração de variável e comandos simples de saída para a gramática interna do simulador. Exemplos suportados incluem atribuições aritméticas e `console.log(...)`, `System.out.println(...)`, `printf(...)` ou `cout << ...`.

**Limitação importante:** isto não equivale a suporte completo às especificações de JavaScript, Java, C ou C++. Não há compilação nem execução; construções avançadas, blocos, funções, classes, ponteiros, arrays, tipos complexos e controle de fluxo não são reconhecidos. O resultado sintático é produzido pela gramática didática comum após normalização.


## Etapa 5 — Análise semântica

A análise semântica percorre a AST produzida pelo parser. O escopo implementado é intencionalmente restrito ao subconjunto de atribuições, expressões aritméticas e `print(...)`:

- primeira atribuição a um nome: registra o identificador na tabela de símbolos;
- uso de identificador: exige atribuição anterior;
- inferência didática de tipos `int`, `float` e `string` a partir dos literais e expressões;
- reatribuição: exige que o tipo inferido seja o mesmo da primeira atribuição;
- operadores aritméticos: exigem operandos numéricos; `string + string` é aceito;
- chamada `print`: verifica semanticamente os identificadores usados nos argumentos.

A tabela apresenta nome, tipo inferido, escopo, linha e coluna da primeira atribuição, inicialização e uso. Como o parser atual não representa blocos ou funções, todos os símbolos pertencem ao escopo global.

**Fora do escopo:** declarações tipadas de C/Java/C++, redeclaração formal, blocos e escopos aninhados, shadowing, funções e parâmetros, chamadas com assinatura, condicionais, laços, retornos, fluxo de controle e análise de variável possivelmente não inicializada em todos os caminhos. A atribuição inicial é usada como declaração no modelo didático; isso não pretende reproduzir integralmente as regras de declaração de Python ou das outras linguagens listadas no seletor.

A análise semântica não é executada se houver erro léxico ou sintático. Essa decisão evita diagnósticos derivados de uma AST inexistente ou inválida. Os resultados léxicos e sintáticos continuam sendo retornados.

O diferencial didático desta etapa é apresentar a regra violada e uma explicação textual junto à tabela de símbolos, sem depender de um serviço de IA. A IA existente permanece opcional e não determina os resultados oficiais.

Consulte [`docs/semantica.md`](docs/semantica.md) para estratégia, contrato, exemplos e limitações.
