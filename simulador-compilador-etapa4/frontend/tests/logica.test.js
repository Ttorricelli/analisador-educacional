const test = require("node:test");
const assert = require("node:assert/strict");
const { validarCodigo, enviarCodigo, MENSAGENS, ESTADOS, montarGrafoAST, svgDaArvore } = require("../js/logica.js");

const resp = (status, corpo, jsonValido = true) => ({
  status,
  json: async () => { if (!jsonValido) throw new SyntaxError("json"); return corpo; },
});

test("validarCodigo: código válido, com erro de sintaxe e com caracteres especiais", () => {
  assert.equal(validarCodigo("x = 10").valido, true);
  assert.equal(validarCodigo("x = 10 +\nprint(x").valido, true);
  assert.equal(validarCodigo('s = "ação ✓ 你好"').valido, true);
});

test("validarCodigo: vazio", () => {
  for (const v of ["", null, undefined, 42]) {
    const r = validarCodigo(v);
    assert.equal(r.valido, false);
    assert.equal(r.mensagem, "Informe um código-fonte antes de solicitar a análise.");
  }
});

test("validarCodigo: apenas espaços/tabs/quebras de linha", () => {
  for (const v of [" ", "   ", "\n\n", "\t \n "]) {
    const r = validarCodigo(v);
    assert.equal(r.valido, false);
    assert.equal(r.mensagem, MENSAGENS.apenasEspacos);
  }
});

test("enviarCodigo: sucesso envia POST JSON com código e linguagem", async () => {
  let chamada;
  const f = async (url, opts) => {
    chamada = { url, opts };
    return resp(200, { recebido: true, mensagem: "Código recebido com sucesso.", linhas: 1, caracteres: 6 });
  };
  const r = await enviarCodigo("x = 10", f);
  assert.equal(r.estado, ESTADOS.SUCESSO);
  assert.equal(r.mensagem, "Código recebido com sucesso.");
  assert.equal(chamada.url, "/api/analisar");
  assert.equal(chamada.opts.method, "POST");
  assert.equal(chamada.opts.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(chamada.opts.body), { codigo: "x = 10", linguagem: "python" });
});

test("enviarCodigo: preserva caracteres especiais no corpo", async () => {
  let corpo;
  const f = async (_u, o) => { corpo = JSON.parse(o.body); return resp(200, { recebido: true }); };
  const texto = 'a = "ação\\n ✓ 你好"\n\t# fim';
  await enviarCodigo(texto, f);
  assert.equal(corpo.codigo, texto);
});

test("enviarCodigo: 4xx do backend vira entrada_invalida com a mensagem do contrato", async () => {
  const f = async () => resp(422, { recebido: false, erro: { tipo: "entrada_vazia", mensagem: "Informe um código-fonte antes de solicitar a análise." } });
  const r = await enviarCodigo("", f);
  assert.equal(r.estado, ESTADOS.ENTRADA_INVALIDA);
  assert.equal(r.mensagem, "Informe um código-fonte antes de solicitar a análise.");
});

test("enviarCodigo: 4xx sem corpo no contrato usa mensagem padrão", async () => {
  const r = await enviarCodigo("x", async () => resp(400, {}));
  assert.equal(r.estado, ESTADOS.ENTRADA_INVALIDA);
  assert.equal(r.mensagem, MENSAGENS.entradaRejeitada);
});

test("enviarCodigo: fetch rejeitado (rede) vira falha_comunicacao", async () => {
  const r = await enviarCodigo("x", async () => { throw new TypeError("Failed to fetch"); });
  assert.equal(r.estado, ESTADOS.FALHA_COMUNICACAO);
  assert.equal(r.mensagem, "Não foi possível comunicar com o servidor. Verifique a conexão e tente novamente.");
});

test("enviarCodigo: 502/503/504 do proxy viram falha_comunicacao", async () => {
  for (const s of [502, 503, 504]) {
    const r = await enviarCodigo("x", async () => resp(s, null, false));
    assert.equal(r.estado, ESTADOS.FALHA_COMUNICACAO);
  }
});

test("enviarCodigo: 500 devolve mensagem genérica e não expõe o corpo", async () => {
  const f = async () => resp(500, { erro: { mensagem: "Traceback /app/main.py senha=123" } });
  const r = await enviarCodigo("x", f);
  assert.equal(r.estado, ESTADOS.ERRO_INESPERADO);
  assert.equal(r.mensagem, MENSAGENS.erroInesperado);
  assert.doesNotMatch(JSON.stringify(r), /Traceback|senha|\/app\//);
});

test("enviarCodigo: resposta 200 que não é JSON vira erro_inesperado", async () => {
  const r = await enviarCodigo("x", async () => resp(200, null, false));
  assert.equal(r.estado, ESTADOS.ERRO_INESPERADO);
});

test("enviarCodigo: 200 fora do contrato (sem recebido=true) vira erro_inesperado", async () => {
  const r = await enviarCodigo("x", async () => resp(200, { qualquer: "coisa" }));
  assert.equal(r.estado, ESTADOS.ERRO_INESPERADO);
});


const no = (tipo, valor, linha, coluna, linha_fim, coluna_fim, filhos = []) =>
  ({ tipo, valor, linha, coluna, linha_fim, coluna_fim, filhos });
const astSoma = () => no("Programa", null, 1, 1, 1, 15, [
  no("Atribuicao", "x", 1, 1, 1, 15, [
    no("Binaria", "+", 1, 5, 1, 15, [
      no("Literal", "10", 1, 5, 1, 7),
      no("Binaria", "*", 1, 10, 1, 15, [no("Literal", "5", 1, 10, 1, 11), no("Literal", "2", 1, 14, 1, 15)]),
    ]),
  ]),
]);

test("grafo da AST: um nó por elemento, com o nome da variável como folha", () => {
  const g = montarGrafoAST(astSoma());
  assert.equal(g.nos.length, 8);       // Programa, Atribuicao, x, +, 10, *, 5, 2
  assert.equal(g.arestas.length, 7);
  const rotulos = g.nos.map((n) => n.rotulo);
  assert.ok(rotulos.includes("× multiplicação") && rotulos.includes("+ soma") && rotulos.includes("= atribuição"));
  const alvo = g.nos.find((n) => n.categoria === "identificador");
  assert.match(alvo.titulo, /linha 1, coluna 1 a linha 1, coluna 2/);
});

test("grafo da AST: cada nó fica à direita dos seus filhos e a multiplicação abaixo da soma", () => {
  const g = montarGrafoAST(astSoma());
  const porId = new Map(g.nos.map((n) => [n.id, n]));
  for (const { de, para } of g.arestas) {
    const filho = porId.get(de), pai = porId.get(para);
    assert.ok(pai.x >= filho.x + filho.w, "o pai deve ficar à direita do filho");
  }
  const mult = g.nos.find((n) => n.rotulo === "× multiplicação");
  const soma = g.nos.find((n) => n.rotulo === "+ soma");
  assert.ok(mult.x < soma.x, "a multiplicação é calculada antes e fica mais à esquerda");
  assert.ok(g.largura > 0 && g.altura > 0);
});

test("grafo da AST: nós não se sobrepõem na mesma coluna", () => {
  const g = montarGrafoAST(astSoma());
  for (const a of g.nos) for (const b of g.nos) {
    if (a.id < b.id && a.coluna === b.coluna) assert.ok(Math.abs(a.y - b.y) >= a.h, "nós da mesma coluna sobrepostos");
  }
});

test("svgDaArvore escapa o conteúdo vindo do código do usuário", () => {
  const g = montarGrafoAST(no("Programa", null, 1, 1, 1, 12, [
    no("Atribuicao", "x", 1, 1, 1, 12, [no("Literal", '"<img src=x onerror=alert(1)>"', 1, 5, 1, 12)]),
  ]));
  const svg = svgDaArvore(g);
  assert.doesNotMatch(svg, /<img/);
  assert.match(svg, /&lt;img/);
  assert.match(svg, /^<svg /);
});

test("montarGrafoAST devolve null sem AST", () => {
  assert.equal(montarGrafoAST(null), null);
});

// ---------- Assistente de IA ----------
const { validarPerguntaIA, explicarComIA, MENSAGENS_IA, LIMITE_PERGUNTA_IA } = require("../js/logica.js");

const respostaJson = (corpo, status = 200) => async () => ({ status, json: async () => corpo });

test("IA: pergunta vazia ou só espaços é rejeitada; pergunta válida é aparada", () => {
  assert.equal(validarPerguntaIA("").valido, false);
  assert.equal(validarPerguntaIA("   ").valido, false);
  const v = validarPerguntaIA("  o que é AST?  ");
  assert.equal(v.valido, true);
  assert.equal(v.pergunta, "o que é AST?");
});

test("IA: pergunta acima do limite é rejeitada", () => {
  const v = validarPerguntaIA("a".repeat(LIMITE_PERGUNTA_IA + 1));
  assert.equal(v.valido, false);
  assert.equal(v.mensagem, MENSAGENS_IA.perguntaGrande);
});

test("IA: explicarComIA envia o pedido ao endpoint e devolve a explicação", async () => {
  let chamada;
  const f = async (url, opts) => { chamada = { url, opts }; return { status: 200, json: async () => ({ recebido: true, explicacao: "Texto", modelo: "llama3.2" }) }; };
  const r = await explicarComIA({ tipo: "pergunta", pergunta: "x?" }, f);
  assert.deepEqual(r, { ok: true, explicacao: "Texto", modelo: "llama3.2", mensagem: "" });
  assert.equal(chamada.url, "/api/ia/explicar");
  assert.equal(chamada.opts.method, "POST");
  assert.deepEqual(JSON.parse(chamada.opts.body), { tipo: "pergunta", pergunta: "x?" });
});

test("IA: usa a mensagem do backend quando há erro do contrato (ex.: Ollama indisponível)", async () => {
  const r = await explicarComIA({}, respostaJson({ recebido: false, erro: { tipo: "ia_indisponivel", mensagem: "Ollama fora do ar." } }, 503));
  assert.equal(r.ok, false);
  assert.equal(r.mensagem, "Ollama fora do ar.");
});

test("IA: falha de rede, 502 sem corpo JSON e resposta vazia viram mensagens amigáveis, sem lançar", async () => {
  const rede = await explicarComIA({}, async () => { throw new TypeError("Failed to fetch"); });
  assert.deepEqual(rede, { ok: false, mensagem: MENSAGENS_IA.indisponivel });
  const gateway = await explicarComIA({}, async () => ({ status: 502, json: async () => { throw new Error("html"); } }));
  assert.equal(gateway.ok, false);
  assert.equal(gateway.mensagem, MENSAGENS_IA.indisponivel);
  const vazia = await explicarComIA({}, respostaJson({ recebido: true, explicacao: "   " }));
  assert.equal(vazia.ok, false);
  assert.equal(vazia.mensagem, MENSAGENS_IA.inesperado);
});

test("IA: cada nó do grafo guarda o caminho na AST real; o nome da variável aponta para a Atribuicao", () => {
  const ast = { tipo: "Programa", valor: null, linha: 1, coluna: 1, linha_fim: 1, coluna_fim: 9, filhos: [
    { tipo: "Atribuicao", valor: "x", linha: 1, coluna: 1, linha_fim: 1, coluna_fim: 9, filhos: [
      { tipo: "Binaria", valor: "+", linha: 1, coluna: 5, linha_fim: 1, coluna_fim: 9, filhos: [
        { tipo: "Literal", valor: "1", linha: 1, coluna: 5, linha_fim: 1, coluna_fim: 6, filhos: [] },
        { tipo: "Literal", valor: "2", linha: 1, coluna: 9, linha_fim: 1, coluna_fim: 10, filhos: [] } ] } ] } ] };
  const g = montarGrafoAST(ast);
  const por = (fn) => g.nos.find(fn);
  assert.deepEqual(por((n) => n.tipo === "Programa").caminho, []);
  const alvo = por((n) => n.alvoAtribuicao);
  assert.equal(alvo.tipo, "Identificador");
  assert.deepEqual(alvo.caminho, [0]);
  assert.deepEqual(por((n) => n.tipo === "Binaria").caminho, [0, 0]);
  assert.deepEqual(g.nos.filter((n) => n.tipo === "Literal").map((n) => n.caminho), [[0, 0, 0], [0, 0, 1]]);
  assert.match(svgDaArvore(g), /data-no="\d+" tabindex="0" role="button"/);
});
