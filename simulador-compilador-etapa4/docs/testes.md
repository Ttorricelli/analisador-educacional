# Registro de testes — Etapas 3 e 4

## Testes automatizados

O registro de execução automatizada disponível nesta versão do projeto apresenta:

| Módulo | Comando | Resultado registrado |
|---|---|---|
| Backend: scanner, validação, API, parser e AST | `cd backend && python -m pytest -q` | **60 aprovados, 0 reprovados** |
| Frontend: lógica, interface simulada, exemplos, HTML e regressão | `cd frontend && npm test` | **42 aprovados, 0 reprovados** |

**Total registrado: 102 testes automatizados aprovados.**

Os testes da Etapa 4 verificam, entre outros aspectos, posições dos nós, precedência,
associatividade, campos `esperado`/`encontrado`, acumulação de erros em linhas
distintas, retorno de `ast: null` em caso de erro sintático e apresentação da AST e
dos diagnósticos na interface.

## Testes manuais da interface

Os sete cenários abaixo foram executados na interface e confirmados como aprovados:

| ID | Cenário | Resultado | Status |
|---|---|---|---|
| CT01 | Programa com atribuições, operações e chamada de `print` | Código aceito e AST gerada | Aprovado |
| CT02 | Expressão incompleta (`x = 10 +`) | Erro sintático identificado | Aprovado |
| CT03 | Expressão com parênteses (`x = (10 + 5) * 2`) | AST respeita o agrupamento dos parênteses | Aprovado |
| CT04 | Parêntese de fechamento ausente em atribuição | Erro sintático identificado | Aprovado |
| CT05 | Parêntese de fechamento ausente em chamada de `print` | Erro sintático identificado | Aprovado |
| CT06 | Operador em posição inválida (`x = * 5`) | Erro sintático identificado | Aprovado |
| CT07 | Precedência de multiplicação sobre adição (`x = 10 + 5 * 2`) | AST representa a multiplicação como subexpressão da adição | Aprovado |

**Total: 7 cenários manuais aprovados.**

## Verificação integrada com Docker

Foi executado:

```bash
docker compose up --build -d
```

Na saída apresentada, a imagem foi construída, o contêiner do backend ficou com
estado `Healthy` e o contêiner do frontend iniciou (`Started`). A interface foi
acessada em `http://localhost:8080` e utilizada para executar os cenários manuais.

Para encerrar os serviços:

```bash
docker compose down
```

## Observações

- Os resultados documentam as execuções e confirmações realizadas durante a
  validação. O ambiente pode variar entre computadores.
- Os testes manuais e a verificação Docker devem ser repetidos caso haja alterações
  no código ou na configuração.
- O simulador implementa somente o subconjunto didático de Python descrito em
  `gramatica_ebnf.md`; não se propõe a reconhecer a linguagem Python completa.


## Atualização: interface (abas, árvore, sugestões) e mensagens do parser

Alterações feitas depois do registro acima:

- reorganização da interface (abas Explicação/Árvore, quadro de sugestões, contador de caracteres);
- posições `[linha:coluna início–fim]` na AST exibida;
- mensagens próprias do parser para palavra reservada em posição inválida.

Testes acrescentados:

| Módulo | O que verifica |
|---|---|
| `backend/tests/test_parser.py` | palavra reservada no início e dentro de expressão; operadores consecutivos; código só com comentário; associatividade à esquerda; efeito dos parênteses; consistência entre tokens e posições das folhas da AST |
| `frontend/tests/logica.test.js` | grafo da AST: um nó por elemento, pais à direita dos filhos, ausência de sobreposição, escape de conteúdo no SVG |
| `frontend/tests/app.test.js` | abas; AST na aba Árvore; sugestões por tipo de erro; contador e limite de 20.000 caracteres; posições da AST iguais às da tabela de tokens |

Resultado observado ao ajustar o projeto:

- `node --test "tests/*.test.js"` (frontend): 62 testes aprovados, 0 falhas.
- A visualização gráfica da AST (layout, escape do conteúdo e posição dos nós) tem testes em `frontend/tests/logica.test.js`; a aparência foi conferida em capturas de tela de um navegador automatizado, com a resposta da API simulada.
- Backend: os 28 testes de `test_parser.py` e `test_scanner.py` foram executados diretamente em Python e passaram. `test_api.py` e `test_validacao.py` **não foram reexecutados** nesta atualização, pois exigem `pytest`/FastAPI. Rode `python -m pytest -v` em `backend/` para registrar o total atualizado.
- Os testes manuais em navegador e a verificação com Docker **não foram repetidos** após essas alterações.


## Integração com IA (Ollama + Llama 3.2)

Execução neste ambiente de desenvolvimento (sem rede, sem Docker):

| Módulo | O que foi feito | Resultado |
|---|---|---|
| Frontend (`cd frontend && npm test`) | suíte completa, incluindo os testes novos de IA | **79 aprovados, 0 reprovados** |
| Backend `test_ia.py` | executado com um mini-executor compatível com pytest, pois o pytest não estava instalado | **40 aprovados, 0 reprovados** |
| Backend `test_api_ia.py` e demais testes de backend | **não executados** (FastAPI/pytest indisponíveis neste ambiente) | pendente: rodar `cd backend && python -m pytest -v` |
| `scripts/validar_ambiente.sh` com o serviço `ollama` | **não executado** (sem Docker) | pendente |
| Resposta real do Llama 3.2 | **não executada** | pendente: roteiro em [`docs/ia.md`](ia.md) |

Na primeira execução da suíte de backend, os testes novos de IA revelaram um defeito real (lexemas e mensagens de erro entravam no prompt sem neutralizar as marcas de delimitação); ele foi corrigido em `ia.py` e coberto por testes. Nos testes de interface, só foram acrescentados ids ao DOM simulado, para os elementos novos; nenhuma asserção anterior foi alterada.


## Execução complementar — Etapa 5

- Backend: `python -m pytest -q` — **129 testes aprovados**, sem falhas.
- Frontend: `npm test` — **79 testes aprovados**, após tornar os seletores de idioma/linguagem opcionais no DOM simulado e alinhar a expectativa do corpo JSON ao campo `linguagem` já enviado pelo frontend.
- Sintaxe JavaScript: `node --check js/app.js` — aprovado.
- Docker Compose: não validado neste ambiente, pois a execução do binário `docker` foi negada pelo ambiente.
