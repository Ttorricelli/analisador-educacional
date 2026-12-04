# Integração com IA (Ollama + Llama 3.2)

Diferencial opcional da Etapa 4. A IA **não** substitui o scanner nem o parser: ela recebe os resultados que eles produziram e os explica.

## Arquitetura

```text
Estudante → Interface web → Backend (FastAPI)
                              ├── scanner → parser → AST      (/api/analisar, independente da IA)
                              └── ia.py → Ollama → Llama 3.2  (/api/ia/explicar)
```

- O navegador nunca fala com o Ollama; o nginx apenas encaminha `/api/ia/` ao backend (com `proxy_read_timeout` de 180 s, maior que o `OLLAMA_TIMEOUT` de 120 s).
- O serviço `ollama` não publica a porta 11434 no host; o backend o acessa em `http://ollama:11434` pela rede interna do Compose.
- `depends_on` com `service_started` garante só a ordem de início. O backend não espera o modelo: se ainda não estiver pronto, as tentativas são limitadas (3) e o usuário recebe uma mensagem.

## Como o contexto é montado

1. O pedido traz o código **analisado** e uma referência ao que foi selecionado (índice do token/erro, ou caminho do nó na AST).
2. `ia.py` valida o código com as mesmas regras de `/api/analisar`, reexecuta scanner e parser e monta o prompt com tokens, AST e diagnósticos reais. Tokens ou AST enviados pelo cliente são ignorados (há teste para isso).
3. O prompt tem limites (código ≤ 1.500 caracteres, ≤ 80 tokens, AST ≤ 2.500 caracteres) para caber no contexto do modelo e evitar enviar dados desnecessários; cortes são sinalizados no texto.
4. A instrução de sistema (`SYSTEM_PROMPT`) segue as regras do enunciado (não inventar tokens/nós/erros, explicar passo a passo, apontar a regra gramatical, informar limitações) e inclui a gramática EBNF do subconjunto. Um teste confere que essa gramática corresponde à de `docs/gramatica_ebnf.md`.

### Tratamento de código como dado

Código, tokens, AST, erros e perguntas ficam entre as marcas `«DADOS»` e `«FIM DOS DADOS»`, e a instrução de sistema diz que esse conteúdo nunca é instrução. Antes de montar o prompt, os caracteres `«` e `»` dos dados do usuário são trocados, de modo que ele não consegue fechar o bloco de dados. Isso reduz, mas **não elimina**, o risco de *prompt injection*: um modelo pequeno pode ser influenciado mesmo assim, e por isso a explicação é tratada como apoio e não como resultado oficial.

## Falhas e limites

| Situação | Resposta |
|---|---|
| Ollama fora do ar / iniciando | 3 tentativas; depois 503 `ia_indisponivel` |
| Modelo não instalado | 503 `modelo_indisponivel`, com o comando `ollama pull` |
| Tempo esgotado (`OLLAMA_TIMEOUT`) | 504 `ia_timeout` (sem repetir a tentativa) |
| Resposta vazia ou em formato inesperado | 502 |
| Erro interno do Ollama | 502, sem repassar detalhes |
| Muitos pedidos simultâneos (`OLLAMA_MAX_SIMULTANEAS`, padrão 2) | 429 |
| Pergunta > 500 caracteres / código > 20.000 | 413 |

Mensagens nunca incluem caminhos internos, stack traces ou o corpo devolvido pelo Ollama.

## Testes

- `backend/tests/test_ia.py`: usa um servidor HTTP falso no lugar do Ollama e cobre comunicação (sucesso, 404, 500, JSON inválido, resposta vazia, timeout, serviço fora do ar, nova tentativa em 503), status, montagem do contexto (nó, ancestrais, token, erros léxico/sintático, pergunta), limites, neutralização de marcas forjadas, semáforo.
- `backend/tests/test_api_ia.py`: contrato HTTP dos endpoints e regressão (a análise funciona sem Ollama e nunca o chama).
- `frontend/tests/`: botões de IA, texto exibido sem HTML, indisponibilidade da IA sem afetar tokens/AST, descarte de resposta antiga, caminhos dos nós.
- `scripts/validar_ambiente.sh`: checa `/api/ia/status`, a rejeição de pedido inválido e a análise com o Compose no ar.

Os testes automatizados não exigem o modelo instalado. A validação com o Llama 3.2 de verdade é manual (roteiro abaixo).

## Roteiro de demonstração

1. `docker compose up --build -d` e `docker compose exec ollama ollama pull llama3.2`.
2. Analisar `resultado = 10 + 5 * 2` e conferir tokens e AST.
3. Na aba **Árvore**, selecionar o nó `× multiplicação` e clicar em **Explicar nó com IA**.
4. Analisar `x = 10 +` e usar **Entender erro com IA**.
5. Perguntar ao professor virtual: "Qual a diferença entre AST e árvore de derivação?".
6. Parar o serviço (`docker compose stop ollama`) e confirmar que a análise continua funcionando e que a IA mostra a mensagem de indisponibilidade.

> **Registro da demonstração (a preencher):** cole aqui a pergunta, os dados enviados e a resposta real obtida do Llama 3.2 na sua máquina. Este documento não traz uma resposta de exemplo porque ela depende do modelo e do equipamento e não foi gerada durante o desenvolvimento.

## Limitações conhecidas

- O modelo de 3B pode errar conceitos ou ignorar partes da instrução; revise as explicações.
- Em CPU a resposta é lenta, e a primeira requisição inclui o carregamento do modelo.
- Sem *streaming*: a explicação aparece inteira ao final.
- Cada pedido é independente (não há histórico de conversa).
- O limite de 429 é por instância do backend, não por usuário.
