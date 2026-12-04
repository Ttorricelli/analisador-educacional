/* Testes de interface: executa js/app.js contra um DOM simulado mínimo. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class El {
  constructor(tag) {
    this.tag = tag; this.children = []; this.listeners = {}; this.attrs = {}; this.dataset = {};
    this.value = ""; this.disabled = false; this.className = ""; this.type = ""; this._text = ""; this._html = "";
    this.focused = false;
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
  set innerHTML(v) { this._html = v; this.children = []; this._text = v.replace(/<[^>]+>/g, ""); }
  get innerHTML() { return this._html; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  append(...n) { this.children.push(...n); }
  replaceChildren(...n) { this.children = n; this._text = ""; }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  async click() { if (this.disabled) return; for (const fn of this.listeners.click || []) await fn(); }
  input(v) { this.value = v; for (const fn of this.listeners.input || []) fn(); }
  focus() { this.focused = true; }
  querySelectorAll(sel) { return sel === "button" ? this.children.filter((c) => c.tag === "button") : []; }
}

function montar(fetchFn) {
  const ids = {};
  for (const id of ["codigo", "btn-analisar", "btn-limpar", "exemplos", "resultado", "descricao-exemplo",
    "arvore", "sugestao", "contador", "aba-explicacao", "aba-arvore", "painel-explicacao", "painel-arvore",
    "ia-resposta", "ia-pergunta", "ia-sugestoes", "btn-ia-perguntar"]) ids[id] = new El("x");
  ids["btn-analisar"].tag = "button";
  ids.arvore.innerHTML = "<p>Árvore inicial</p>";
  ids.sugestao.innerHTML = "<p>Sugestão inicial</p>";
  ids["painel-arvore"].hidden = true;
  ids["ia-resposta"].innerHTML = "<p>IA inicial</p>";
  ids["ia-resposta"].dataset.estado = "inicial";
  ids["btn-ia-perguntar"].tag = "button";
  ids.codigo.value = "x = 10\nprint(x)\n";
  ids.resultado.innerHTML = "<p>Texto inicial</p>";
  ids.resultado.dataset.estado = "inicial";
  const document = { getElementById: (i) => ids[i], createElement: (t) => new El(t) };
  const window = { document };
  const ctx = vm.createContext({ window, document, fetch: fetchFn, String, JSON, Error });
  for (const f of ["exemplos.js", "logica.js", "app.js"]) {
    const codigo = fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8");
    vm.runInContext(codigo, ctx, { filename: f });
  }
  return { ids, window };
}

const ok = (corpo, status = 200) => async () => ({ status, json: async () => corpo });
const botoes = (ids) => ids.exemplos.children;

test("renderiza um botão por exemplo", () => {
  const { ids, window } = montar(ok({}));
  assert.equal(botoes(ids).length, window.EXEMPLOS.length);
  assert.ok(botoes(ids).length >= 3);
});

test("cada exemplo, ao ser selecionado, preenche o campo e substitui o conteúdo anterior", async () => {
  const { ids, window } = montar(ok({}));
  for (let i = 0; i < window.EXEMPLOS.length; i++) {
    await botoes(ids)[i].click();
    assert.equal(ids.codigo.value, window.EXEMPLOS[i].codigo);
    assert.equal(ids["descricao-exemplo"].textContent, window.EXEMPLOS[i].descricao);
    assert.equal(botoes(ids)[i].getAttribute("aria-pressed"), "true");
  }
});

test("exemplo carregado pode ser editado e a edição é preservada", async () => {
  const { ids } = montar(ok({}));
  await botoes(ids)[0].click();
  ids.codigo.input("y = 99");
  assert.equal(ids.codigo.value, "y = 99");
  assert.equal(ids["descricao-exemplo"].textContent, "");
  assert.ok(botoes(ids).every((b) => b.getAttribute("aria-pressed") === "false"));
});

test("análise com campo vazio mostra a mensagem e NÃO chama o servidor", async () => {
  let chamadas = 0;
  const { ids } = montar(async () => { chamadas++; return { status: 200, json: async () => ({}) }; });
  ids.codigo.value = "";
  await ids["btn-analisar"].click();
  assert.equal(chamadas, 0);
  assert.equal(ids.resultado.dataset.estado, "entrada_invalida");
  assert.match(ids.resultado.textContent, /Informe um código-fonte antes de solicitar a análise\./);
});

test("análise com apenas espaços mostra orientação e não chama o servidor", async () => {
  let chamadas = 0;
  const { ids } = montar(async () => { chamadas++; });
  ids.codigo.value = "  \n\t ";
  await ids["btn-analisar"].click();
  assert.equal(chamadas, 0);
  assert.match(ids.resultado.textContent, /apenas espaços em branco/);
  assert.equal(ids.codigo.value, "  \n\t ");
});

test("análise bem-sucedida exibe a resposta do backend e preserva o código", async () => {
  const corpo = { recebido: true, mensagem: "Código recebido com sucesso.", linhas: 2, caracteres: 15 };
  const { ids } = montar(ok(corpo));
  await ids["btn-analisar"].click();
  assert.equal(ids.resultado.dataset.estado, "sucesso");
  assert.match(ids.resultado.textContent, /Código recebido com sucesso\./);
  assert.match(ids.resultado.textContent, /2/);
  assert.equal(ids.codigo.value, "x = 10\nprint(x)\n");
  assert.equal(ids["btn-analisar"].disabled, false);
});

test("falha de comunicação mostra mensagem compreensível e reabilita o botão", async () => {
  const { ids } = montar(async () => { throw new TypeError("Failed to fetch"); });
  await ids["btn-analisar"].click();
  assert.equal(ids.resultado.dataset.estado, "falha_comunicacao");
  assert.match(ids.resultado.textContent, /Não foi possível comunicar com o servidor/);
  assert.equal(ids["btn-analisar"].disabled, false);
  assert.equal(ids.codigo.value, "x = 10\nprint(x)\n");
});

test("erro 500 mostra mensagem genérica", async () => {
  const { ids } = montar(ok({ erro: { mensagem: "Traceback interno" } }, 500));
  await ids["btn-analisar"].click();
  assert.equal(ids.resultado.dataset.estado, "erro_inesperado");
  assert.doesNotMatch(ids.resultado.textContent, /Traceback/);
});

test("erro 422 do backend é exibido como entrada inválida", async () => {
  const { ids } = montar(ok({ recebido: false, erro: { tipo: "requisicao_invalida", mensagem: "Requisição inválida." } }, 422));
  await ids["btn-analisar"].click();
  assert.equal(ids.resultado.dataset.estado, "entrada_invalida");
  assert.match(ids.resultado.textContent, /Requisição inválida\./);
});

test("Limpar esvazia o campo e restaura a área de resultados", async () => {
  const { ids } = montar(ok({ recebido: true, linhas: 1, caracteres: 1 }));
  await ids["btn-analisar"].click();
  await ids["btn-limpar"].click();
  assert.equal(ids.codigo.value, "");
  assert.equal(ids.resultado.dataset.estado, "inicial");
  assert.match(ids.resultado.textContent, /Texto inicial/);
});

test("regressão: selecionar exemplo não interfere no envio do código", async () => {
  let corpo;
  const { ids, window } = montar(async (_u, o) => { corpo = JSON.parse(o.body); return { status: 200, json: async () => ({ recebido: true, linhas: 1, caracteres: 1 }) }; });
  await botoes(ids)[1].click();
  await ids["btn-analisar"].click();
  assert.equal(corpo.codigo, window.EXEMPLOS[1].codigo);
});


test("análise léxica exibe a tabela de tokens e a explicação didática", async () => {
  const corpo = {
    recebido: true, sucesso: true, mensagem: "Análise léxica concluída.",
    linhas: 1, caracteres: 6, erros: [],
    tokens: [
      { tipo: "IDENTIFICADOR", lexema: "x", linha: 1, coluna: 1 },
      { tipo: "OPERADOR", lexema: "=", linha: 1, coluna: 3 },
      { tipo: "LITERAL_INTEIRO", lexema: "10", linha: 1, coluna: 5 },
    ],
  };
  const { ids } = montar(ok(corpo));
  await ids["btn-analisar"].click();
  assert.equal(ids.resultado.dataset.estado, "sucesso");
  assert.match(ids.resultado.textContent, /Tokens identificados/);
  assert.match(ids.resultado.textContent, /IDENTIFICADOR/);
  assert.match(ids.resultado.textContent, /LITERAL_INTEIRO/);
  assert.match(ids.resultado.textContent, /lexema/);
});

test("erros léxicos são apresentados com linha, coluna e mensagem", async () => {
  const corpo = {
    recebido: true, sucesso: false, mensagem: "Análise léxica concluída com erros.",
    linhas: 1, caracteres: 5, tokens: [], 
    erros: [{ tipo: "ERRO_LEXICO", lexema: "@", linha: 1, coluna: 5, mensagem: "Caractere não reconhecido: '@'." }],
  };
  const { ids } = montar(ok(corpo));
  await ids["btn-analisar"].click();
  assert.equal(ids.resultado.dataset.estado, "analise_com_erros");
  assert.match(ids.resultado.textContent, /Erros léxicos/);
  assert.match(ids.resultado.textContent, /Linha 1, coluna 5/);
  assert.match(ids.resultado.textContent, /@/);
});


test("análise sintática válida exibe a AST hierárquica", async () => {
  const corpo = {
    recebido: true, sucesso: true, mensagem: "Análise concluída.",
    linhas: 1, caracteres: 7, erros: [],
    tokens: [{ tipo: "IDENTIFICADOR", lexema: "x", linha: 1, coluna: 1 }],
    analise_sintatica: {
      sucesso: true, erros: [],
      ast: { tipo: "Programa", valor: null, filhos: [
        { tipo: "Atribuicao", valor: "x", filhos: [
          { tipo: "Literal", valor: "1", filhos: [] }
        ]}
      ]}
    }
  };
  const { ids } = montar(ok(corpo));
  await ids["btn-analisar"].click();
  assert.match(ids.resultado.textContent, /Análise sintática/);
  assert.match(ids.arvore.textContent, /Atribuicao: x/);
  assert.match(ids.arvore.textContent, /Literal: 1/);
  assert.doesNotMatch(ids.resultado.textContent, /Atribuicao: x/);
});

test("erro sintático é exibido sem mostrar AST parcial", async () => {
  const corpo = {
    recebido: true, sucesso: true, mensagem: "Análise concluída.",
    linhas: 1, caracteres: 8, erros: [], tokens: [],
    analise_sintatica: {
      sucesso: false, ast: null,
      erros: [{ tipo: "ERRO_SINTATICO", linha: 1, coluna: 8,
        mensagem: "Era esperado um valor.", esperado: ["literal", "identificador"],
        encontrado: ")" }]
    }
  };
  const { ids } = montar(ok(corpo));
  await ids["btn-analisar"].click();
  assert.match(ids.resultado.textContent, /Erros sintáticos|erro\(s\) sintático/);
  assert.match(ids.resultado.textContent, /Esperado: literal ou identificador/);
  assert.match(ids.resultado.textContent, /Encontrado: '\)'/);
  assert.doesNotMatch(ids.arvore.textContent, /Atribuicao/);
  assert.match(ids.arvore.textContent, /Nenhuma árvore foi gerada/);
});


const corpoSintatico = (sint) => ({
  recebido: true, sucesso: true, mensagem: "ok", linhas: 1, caracteres: 6, erros: [],
  tokens: [{ tipo: "IDENTIFICADOR", lexema: "x", linha: 1, coluna: 1 }],
  analise_sintatica: sint,
});

test("análise válida mostra sugestão de sucesso", async () => {
  const { ids } = montar(ok(corpoSintatico({ sucesso: true, erros: [], ast: { tipo: "Programa", filhos: [] } })));
  await ids["btn-analisar"].click();
  assert.equal(ids.sugestao.dataset.estado, "sucesso");
  assert.match(ids.sugestao.textContent, /Nenhum problema encontrado/);
});

test("abas alternam a visibilidade dos painéis", async () => {
  const { ids } = montar(ok({}));
  await ids["aba-arvore"].click();
  assert.equal(ids["painel-arvore"].hidden, false);
  assert.equal(ids["painel-explicacao"].hidden, true);
  assert.equal(ids["aba-arvore"].getAttribute("aria-selected"), "true");
  await ids["aba-explicacao"].click();
  assert.equal(ids["painel-explicacao"].hidden, false);
  assert.equal(ids["painel-arvore"].hidden, true);
  assert.equal(ids["aba-explicacao"].getAttribute("aria-selected"), "true");
});

test("parêntese ausente gera sugestão específica", async () => {
  const sint = { sucesso: false, ast: null, erros: [{ tipo: "ERRO_SINTATICO", linha: 2, coluna: 8,
    mensagem: "Fim inesperado da instrução: era esperado ')'.", esperado: [")"], encontrado: null }] };
  const { ids } = montar(ok(corpoSintatico(sint)));
  await ids["btn-analisar"].click();
  assert.equal(ids.sugestao.dataset.estado, "erro");
  assert.match(ids.sugestao.textContent, /Linha 2/);
  assert.match(ids.sugestao.textContent, /parêntese/);
});

test("expressão sem operando gera sugestão sobre o valor esperado", async () => {
  const sint = { sucesso: false, ast: null, erros: [{ tipo: "ERRO_SINTATICO", linha: 1, coluna: 9,
    mensagem: "Era esperado um literal, identificador ou '(', mas foi encontrado ')'.",
    esperado: ["literal", "identificador", "("], encontrado: ")" }] };
  const { ids } = montar(ok(corpoSintatico(sint)));
  await ids["btn-analisar"].click();
  assert.match(ids.sugestao.textContent, /onde deveria haver/);
});

test("Limpar restaura árvore, sugestão e volta para a aba Explicação", async () => {
  const { ids } = montar(ok(corpoSintatico({ sucesso: true, erros: [], ast: { tipo: "Programa", filhos: [] } })));
  await ids["btn-analisar"].click();
  await ids["aba-arvore"].click();
  await ids["btn-limpar"].click();
  assert.match(ids.arvore.textContent, /Árvore inicial/);
  assert.match(ids.sugestao.textContent, /Sugestão inicial/);
  assert.equal(ids["painel-explicacao"].hidden, false);
});


test("contador informa o tamanho do código e o limite", async () => {
  const { ids } = montar(ok({}));
  assert.match(ids.contador.textContent, /16 \/ 20\.000 caracteres/);
  ids.codigo.input("a".repeat(20001));
  assert.match(ids.contador.textContent, /acima do limite/);
  assert.equal(ids.contador.dataset.estado, "excedido");
});

test("código acima do limite não é enviado ao servidor", async () => {
  let chamadas = 0;
  const { ids } = montar(async () => { chamadas++; return { status: 200, json: async () => ({}) }; });
  ids.codigo.input("a".repeat(20001));
  await ids["btn-analisar"].click();
  assert.equal(chamadas, 0);
  assert.match(ids.resultado.textContent, /excede o limite de 20000 caracteres/);
});

test("consistência: posições da AST coincidem com as da tabela de tokens", async () => {
  const corpo = {
    recebido: true, sucesso: true, mensagem: "ok", linhas: 1, caracteres: 7, erros: [],
    tokens: [
      { tipo: "IDENTIFICADOR", lexema: "x", linha: 1, coluna: 1 },
      { tipo: "OPERADOR", lexema: "=", linha: 1, coluna: 3 },
      { tipo: "LITERAL_INTEIRO", lexema: "10", linha: 1, coluna: 5 },
    ],
    analise_sintatica: { sucesso: true, erros: [], ast: { tipo: "Programa", valor: null, linha: 1, coluna: 1, linha_fim: 1, coluna_fim: 7, filhos: [
      { tipo: "Atribuicao", valor: "x", linha: 1, coluna: 1, linha_fim: 1, coluna_fim: 7, filhos: [
        { tipo: "Literal", valor: "10", linha: 1, coluna: 5, linha_fim: 1, coluna_fim: 7, filhos: [] } ] } ] } },
  };
  const { ids } = montar(ok(corpo));
  await ids["btn-analisar"].click();
  assert.match(ids.arvore.textContent, /Atribuicao: x\s+\[1:1–1:7\]/);
  assert.match(ids.arvore.textContent, /Literal: 10\s+\[1:5–1:7\]/);
  const tabela = ids.resultado.textContent;
  assert.match(tabela, /LITERAL_INTEIRO/);
  assert.ok(tabela.includes("10") && tabela.includes("5"));
});

test("erro sintático por palavra reservada gera sugestão própria", async () => {
  const sint = { sucesso: false, ast: null, erros: [{ tipo: "ERRO_SINTATICO", linha: 1, coluna: 1,
    mensagem: "'if' é palavra reservada do Python e não pode iniciar uma instrução neste subconjunto: era esperado um nome de variável (atribuição) ou 'print'.",
    esperado: ["identificador", "print"], encontrado: "if" }] };
  const { ids } = montar(ok(corpoSintatico(sint)));
  await ids["btn-analisar"].click();
  assert.match(ids.sugestao.textContent, /palavra reservada do Python/);
});

// ---------- Assistente de IA na interface ----------
function achar(el, pred, acc = []) {
  if (pred(el)) acc.push(el);
  for (const c of el.children || []) achar(c, pred, acc);
  return acc;
}
const botoesIA = (el) => achar(el, (e) => e.className === "btn-ia");
const corpoComAst = () => ({
  recebido: true, sucesso: true, mensagem: "ok", linhas: 1, caracteres: 6, erros: [],
  tokens: [
    { tipo: "IDENTIFICADOR", lexema: "x", linha: 1, coluna: 1 },
    { tipo: "OPERADOR", lexema: "=", linha: 1, coluna: 3 },
    { tipo: "LITERAL_INTEIRO", lexema: "10", linha: 1, coluna: 5 },
  ],
  analise_sintatica: { sucesso: true, erros: [], ast: { tipo: "Programa", valor: null, linha: 1, coluna: 1, linha_fim: 1, coluna_fim: 7, filhos: [
    { tipo: "Atribuicao", valor: "x", linha: 1, coluna: 1, linha_fim: 1, coluna_fim: 7, filhos: [
      { tipo: "Literal", valor: "10", linha: 1, coluna: 5, linha_fim: 1, coluna_fim: 7, filhos: [] } ] } ] } },
});
// fetch que separa /api/analisar de /api/ia/explicar e registra os pedidos de IA
function fetchComIA(analise, ia) {
  const pedidos = [];
  const f = async (url, opts) => {
    if (url.includes("/api/ia/")) {
      pedidos.push(JSON.parse(opts.body));
      return typeof ia === "function" ? ia() : ia;
    }
    return { status: 200, json: async () => analise };
  };
  return { f, pedidos };
}
const iaOk = (explicacao) => ({ status: 200, json: async () => ({ recebido: true, gerado_por_ia: true, modelo: "llama3.2", explicacao }) });

test("IA: cada token da tabela tem botão e o pedido leva o código analisado e o índice do token", async () => {
  const { f, pedidos } = fetchComIA(corpoComAst(), iaOk("Um identificador nomeia uma variável."));
  const { ids } = montar(f);
  await ids["btn-analisar"].click();
  const bt = botoesIA(ids.resultado).filter((b) => /token 10/.test(b.getAttribute("aria-label")));
  assert.equal(bt.length, 1);
  ids.codigo.input("outro = 1"); // editar depois de analisar não muda o que é enviado
  await bt[0].click();
  assert.deepEqual(pedidos, [{ tipo: "token", codigo: "x = 10\nprint(x)\n", indice: 2 }]);
  assert.equal(ids["ia-resposta"].dataset.estado, "sucesso");
  assert.match(ids["ia-resposta"].textContent, /Um identificador nomeia/);
  assert.match(ids["ia-resposta"].textContent, /gerada por IA/i);
});

test("IA: texto devolvido pelo modelo é exibido como texto, nunca como HTML", async () => {
  const { f } = fetchComIA(corpoComAst(), iaOk("<img src=x onerror=alert(1)>"));
  const { ids } = montar(f);
  await ids["btn-analisar"].click();
  await botoesIA(ids.resultado)[0].click();
  assert.match(ids["ia-resposta"].textContent, /<img src=x/);
  assert.equal(achar(ids["ia-resposta"], (e) => e.tag === "img").length, 0);
});

test("IA indisponível: mostra mensagem, não altera tokens/AST e reabilita os botões", async () => {
  const { f } = fetchComIA(corpoComAst(), async () => { throw new TypeError("Failed to fetch"); });
  const { ids } = montar(async (u, o) => (u.includes("/api/ia/") ? f(u, o) : f(u, o)));
  await ids["btn-analisar"].click();
  const antes = ids.resultado.textContent;
  const b = botoesIA(ids.resultado)[0];
  await b.click();
  assert.equal(ids["ia-resposta"].dataset.estado, "erro");
  assert.match(ids["ia-resposta"].textContent, /não está disponível|Não foi possível/);
  assert.equal(ids.resultado.textContent, antes);
  assert.equal(b.disabled, false);
  assert.equal(ids["btn-ia-perguntar"].disabled, false);
});

test("IA: erro sintático ganha botão 'Entender erro com IA' que envia origem e índice", async () => {
  const sint = { sucesso: false, ast: null, erros: [{ tipo: "ERRO_SINTATICO", linha: 1, coluna: 9, mensagem: "Fim inesperado.", esperado: ["literal"], encontrado: null }] };
  const analise = { ...corpoComAst(), analise_sintatica: sint };
  const { f, pedidos } = fetchComIA(analise, iaOk("Falta um valor depois do operador."));
  const { ids } = montar(f);
  await ids["btn-analisar"].click();
  const be = botoesIA(ids.resultado).filter((b) => /erro sintático/.test(b.getAttribute("aria-label")));
  assert.equal(be.length, 1);
  await be[0].click();
  assert.deepEqual(pedidos, [{ tipo: "erro", origem: "sintatico", codigo: "x = 10\nprint(x)\n", indice: 0 }]);
});

test("IA: pergunta vazia não chama o servidor; pergunta com análise prévia envia o código analisado", async () => {
  const { f, pedidos } = fetchComIA(corpoComAst(), iaOk("AST é a árvore simplificada."));
  const { ids } = montar(f);
  await ids["btn-ia-perguntar"].click();
  assert.equal(pedidos.length, 0);
  assert.match(ids["ia-resposta"].textContent, /Escreva uma pergunta/);
  ids["ia-pergunta"].value = "O que é AST?";
  await ids["btn-ia-perguntar"].click();
  assert.deepEqual(pedidos[0], { tipo: "pergunta", pergunta: "O que é AST?", codigo: null }); // ainda sem análise
  await ids["btn-analisar"].click();
  ids["ia-pergunta"].value = "Por que a árvore é assim?";
  await ids["btn-ia-perguntar"].click();
  assert.deepEqual(pedidos[1], { tipo: "pergunta", pergunta: "Por que a árvore é assim?", codigo: "x = 10\nprint(x)\n" });
});

test("IA: nova análise descarta a explicação anterior e Limpar também", async () => {
  const { f } = fetchComIA(corpoComAst(), iaOk("Explicação antiga."));
  const { ids } = montar(f);
  await ids["btn-analisar"].click();
  await botoesIA(ids.resultado)[0].click();
  assert.match(ids["ia-resposta"].textContent, /Explicação antiga/);
  await ids["btn-analisar"].click();
  assert.equal(ids["ia-resposta"].dataset.estado, "inicial");
  await botoesIA(ids.resultado)[0].click();
  await ids["btn-limpar"].click();
  assert.equal(ids["ia-resposta"].dataset.estado, "inicial");
});

test("IA: a análise léxica/sintática funciona normalmente mesmo sem nenhuma resposta da IA", async () => {
  const { f, pedidos } = fetchComIA(corpoComAst(), async () => { throw new Error("sem IA"); });
  const { ids } = montar(f);
  await ids["btn-analisar"].click();
  assert.equal(ids.resultado.dataset.estado, "sucesso");
  assert.match(ids.arvore.textContent, /Atribuicao: x/);
  assert.equal(pedidos.length, 0);
});
