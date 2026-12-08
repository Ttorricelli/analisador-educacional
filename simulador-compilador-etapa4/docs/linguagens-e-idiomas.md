# Linguagens de programação e idiomas da interface

## Linguagens de programação aceitas

O simulador analisa as cinco primeiras linguagens do índice TIOBE de novembro de 2026: **Python, C, Java, C++ e C#**. O estudante escolhe a linguagem no seletor do cabeçalho; sem escolha, vale Python (a API continua aceitando requisições antigas, que só enviam `codigo`).

JavaScript, muito usado na web, ocupa a 6ª posição no TIOBE e por isso ficou de fora. Para incluí-lo (ou trocar qualquer linguagem), basta acrescentar uma entrada em `backend/linguagens.py` e os exemplos em `frontend/js/exemplos.js`: o scanner e o parser são genéricos e leem as regras dessa descrição.

### Subconjunto reconhecido

É o mesmo subconjunto educacional em todas, adaptado à sintaxe de cada linguagem. Não há blocos, funções, classes, `if`, laços, arrays nem booleanos.

| | Python | C | Java | C++ | C# |
|---|---|---|---|---|---|
| Fim da instrução | fim da linha | `;` | `;` | `;` | `;` |
| Declaração com tipo | — | `int x = 1;` | `int x = 1;` | `int x = 1;` | `int x = 1;` |
| Tipos | — | `int long short char float double signed unsigned` | `int long short byte char float double String var` | os de C + `auto string std::string` | `int long short byte sbyte uint ulong ushort char float double decimal string var` |
| Modificadores | — | `const static volatile register extern` | `final` | os de C + `constexpr` | `const` |
| Atribuição | `x = 1` | `x = 1;` | `x = 1;` | `x = 1;` | `x = 1;` |
| Saída padrão | `print(...)` | `printf(...)` `puts(...)` | `System.out.println(...)` `System.out.print(...)` | `printf(...)` `puts(...)` `std::cout << ...` `cout << ...` | `Console.WriteLine(...)` `Console.Write(...)` |
| Diretivas | — | `#include ...` | `import ...;` `package ...;` | `#include ...` `using ...;` | `using ...;` |
| Comentários | `# ...` | `// ...` `/* ... */` | `// ...` `/* ... */` | `// ...` `/* ... */` | `// ...` `/* ... */` |
| Aspas simples | string | caractere | caractere | caractere | caractere |

Também valem, nas quatro linguagens da família C: vários declaradores (`int a = 1, b;`), várias instruções na mesma linha, instruções em várias linhas, literais hexadecimais (`0xFF`) e sufixos numéricos (`10L`, `1.5f`, `3u`, `1.5m`), conforme a linguagem. Em C++, `std::endl`/`endl` são aceitos no fluxo `cout`.

### Nós da AST acrescentados

| Nó | Quando | Filhos |
|---|---|---|
| `Declaracao` (`valor` = nome da variável) | `int x = 10;` | `Tipo` e, se houver, a expressão inicial |
| `Tipo` (`valor` = `int`, `const unsigned long long`...) | dentro de `Declaracao` | — |
| `Diretiva` (`valor` = texto da linha) | `#include`, `using`, `import` | — |
| `Chamada` | `printf(...)`, `System.out.println(...)`, `std::cout << ...` | os argumentos (ou itens do fluxo) |

`Atribuicao`, `Binaria`, `Unario`, `Literal` e `Identificador` não mudaram. Um `Literal` pode agora ter caractere (`'a'`) como valor.

### Contrato da API

`POST /api/analisar` aceita o campo opcional `linguagem` (`python` | `c` | `java` | `cpp` | `csharp`) e devolve o campo `linguagem`. Valor desconhecido: `422` com `erro.tipo = "linguagem_invalida"`. `POST /api/ia/explicar` aceita `linguagem` e `idioma` (ambos opcionais).

## Idiomas da interface

Os oito idiomas com mais falantes no mundo (total de falantes, nativos e não nativos): **português, inglês, chinês (mandarim), hindi, espanhol, árabe, francês e bengali**. O árabe usa leitura da direita para a esquerda (`dir="rtl"`); o código-fonte e as tabelas de tokens permanecem sempre da esquerda para a direita.

A interface abre no idioma salvo no navegador, depois no idioma do navegador, depois em português. A escolha é guardada em `localStorage`.

### Como as mensagens de erro são traduzidas

O backend continua devolvendo `mensagem` em português, mas cada erro agora traz também `codigo` e `params`. O navegador monta o texto no idioma escolhido a partir deles (`frontend/js/i18n.js`); sem `codigo` (ou com um código novo, ainda sem tradução), a interface mostra a `mensagem` em português.

| Origem | Códigos |
|---|---|
| Léxico | `caractere_nao_reconhecido`, `literal_numerico_malformado`, `escape_invalido`, `string_nao_terminada`, `caractere_nao_terminado`, `caractere_invalido`, `comentario_nao_terminado` |
| Sintático | `fim_inesperado`, `esperado_encontrado`, `reservada_em_expressao`, `reservada_inicio`, `instrucao_nao_reconhecida`, `token_apos_fim` |

Em `params.esperado`, as palavras `literal`, `identificador`, `tipo` e `fim da instrução` são traduzidas; qualquer outro valor é um símbolo (`;`, `)`, `=`) e aparece entre aspas.

### Assistente de IA

O `idioma` escolhido é enviado ao backend, que instrui o modelo a responder naquela língua (mantendo código, tokens e nomes de nós sem tradução). A `linguagem` escolhida faz o prompt citar o subconjunto e a gramática certos. Respostas do modelo já exibidas não são retraduzidas ao trocar de idioma; apenas o título e a nota ao redor delas.

### Como acrescentar um idioma

1. Acrescente a entrada em `IDIOMAS` e o dicionário completo em `frontend/js/i18n.js`, e a opção em `index.html`.
2. Acrescente o idioma em `backend/idiomas.py`.
3. `npm test` falha enquanto faltar uma chave ou um `{parâmetro}` em relação ao português.
