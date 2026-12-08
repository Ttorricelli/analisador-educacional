const test = require("node:test");
const assert = require("node:assert/strict");
const I18n = require("../js/i18n.js");
const Exemplos = require("../js/exemplos.js");
const Logica = require("../js/logica.js");

const placeholders = (s) => (s.match(/\{\w+\}/g) || []).sort();

test("são exatamente os 8 idiomas com mais falantes, com português como padrão", () => {
  assert.deepEqual(I18n.IDIOMAS.map((i) => i.id), ["pt", "en", "zh", "hi", "es", "ar", "fr", "bn"]);
  assert.equal(I18n.IDIOMA_PADRAO, "pt");
  assert.deepEqual(I18n.IDIOMAS.filter((i) => i.dir === "rtl").map((i) => i.id), ["ar"]);
});

test("todos os dicionários têm as mesmas chaves e os mesmos {parâmetros} do português", () => {
  const base = I18n.DICIONARIO.pt;
  for (const { id } of I18n.IDIOMAS) {
    const d = I18n.DICIONARIO[id];
    assert.deepEqual(Object.keys(d).sort(), Object.keys(base).sort(), `chaves de ${id}`);
    for (const k of Object.keys(base)) {
      assert.ok(typeof d[k] === "string" && d[k].trim() !== "", `${id}.${k} vazio`);
      assert.deepEqual(placeholders(d[k]), placeholders(base[k]), `${id}.${k}: parâmetros diferentes`);
    }
  }
});

test("os textos fora do português estão realmente traduzidos (não são cópias do português)", () => {
  const base = I18n.DICIONARIO.pt;
  // Escritas idênticas por natureza em português e espanhol (mesmo radical latino).
  const iguais = ["contador", "tokensTitulo", "k_identificador", "subconjunto", "altoContraste", "fonteMais", "nt_Literal", "lnTokens", "lnToken", "tk_IDENTIFICADOR"];
  for (const id of ["en", "zh", "hi", "es", "ar", "fr", "bn"]) {
    const copias = Object.keys(base).filter((k) => I18n.DICIONARIO[id][k] === base[k] && base[k].length > 12 && !iguais.includes(k));
    assert.deepEqual(copias, [], `${id} repete o português`);
  }
});

test("t(): troca parâmetros, cai no português e, por fim, na própria chave", () => {
  I18n.definirIdioma("en");
  assert.equal(I18n.t("contador", { n: "5", max: "10" }), "5 / 10 characters");
  assert.equal(I18n.t("chave_inexistente"), "chave_inexistente");
  assert.equal(I18n.t("dLex", { linha: 3 }).includes("{lexema}"), true); // parâmetro ausente permanece visível
  I18n.definirIdioma("xx");
  assert.equal(I18n.idioma(), "pt");
  assert.equal(I18n.t("limpar"), "Limpar");
});

test("detectarIdioma: salvo > navegador > padrão", () => {
  const arm = (v) => ({ getItem: () => v });
  assert.equal(I18n.detectarIdioma(arm("es"), { languages: ["fr"] }), "es");
  assert.equal(I18n.detectarIdioma(arm("klingon"), { languages: ["zh-CN"] }), "zh");
  assert.equal(I18n.detectarIdioma(null, { languages: ["ar-EG"], language: "ar-EG" }), "ar");
  assert.equal(I18n.detectarIdioma(null, { language: "pt-BR" }), "pt");
  assert.equal(I18n.detectarIdioma({ getItem() { throw new Error("bloqueado"); } }, { language: "bn-BD" }), "bn");
  assert.equal(I18n.detectarIdioma(null, null), "pt");
});

test("listaOu usa o conectivo do idioma", () => {
  I18n.definirIdioma("pt");
  assert.equal(I18n.listaOu(["a", "b"]), "a ou b");
  I18n.definirIdioma("en");
  assert.equal(I18n.listaOu(["a", "b", "c"]), "a, b, or c");
  I18n.definirIdioma("pt");
});

test("cada linguagem tem 4 exemplos com títulos e descrições traduzidos nos 8 idiomas", () => {
  assert.deepEqual(Exemplos.LINGUAGENS, ["python", "c", "java", "cpp", "csharp"]);
  for (const { id } of I18n.IDIOMAS) {
    I18n.definirIdioma(id);
    for (const l of Exemplos.LINGUAGENS) {
      const lista = Exemplos.exemplosDe(l);
      assert.equal(lista.length, 4);
      for (const e of lista) assert.ok(e.titulo && e.descricao && e.codigo && !e.titulo.startsWith("ex_"));
    }
  }
  I18n.definirIdioma("pt");
});

test("cada linguagem usa a saída padrão e a sintaxe dela nos exemplos", () => {
  const regras = { python: /print\(/, c: /printf\(/, java: /System\.out\.println\(/, cpp: /std::cout <</, csharp: /Console\.WriteLine\(/ };
  for (const [l, re] of Object.entries(regras)) {
    for (const codigo of Exemplos.CODIGOS[l]) assert.match(codigo, re);
    assert.match(Exemplos.CODIGO_PADRAO[l], re);
  }
  assert.doesNotMatch(Exemplos.CODIGOS.python.join(""), /;|int /);
  for (const l of ["c", "java", "cpp", "csharp"]) assert.match(Exemplos.CODIGOS[l][0], /int x = 10;/);
});

// ---------- mensagens de erro a partir de código + params ----------
test("erros sintáticos e léxicos são montados no idioma atual a partir de codigo e params", () => {
  const fim = { codigo: "fim_inesperado", params: { esperado: [";"] }, mensagem: "pt" };
  const enc = { codigo: "esperado_encontrado", params: { esperado: ["literal", "identificador", "("], encontrado: ";" }, mensagem: "pt" };
  const lex = { codigo: "caractere_nao_reconhecido", params: { caractere: "@" }, mensagem: "pt" };
  I18n.definirIdioma("fr");
  assert.equal(Logica.mensagemErroSintatico(fim), "Fin inattendue de l’instruction : ';' attendu.");
  assert.equal(Logica.mensagemErroSintatico(enc), "littéral, identifiant ou '(' attendu, mais ';' trouvé.");
  assert.match(Logica.mensagemErroLexico(lex), /Caractère non reconnu : '@'/);
  I18n.definirIdioma("en");
  assert.equal(Logica.mensagemErroSintatico(enc), "Expected literal, identifier, or '(', but found ';'.");
  I18n.definirIdioma("pt");
  assert.equal(Logica.mensagemErroSintatico(enc), "Era esperado literal, identificador ou '(', mas foi encontrado ';'.");
});

test("sem codigo (backend antigo) ou com código desconhecido vale a mensagem em português do backend", () => {
  I18n.definirIdioma("es");
  assert.equal(Logica.mensagemErroSintatico({ mensagem: "Mensagem do backend." }), "Mensagem do backend.");
  assert.equal(Logica.mensagemErroSintatico({ codigo: "novo_codigo", params: {}, mensagem: "Outra." }), "Outra.");
  assert.equal(Logica.mensagemErroLexico({ codigo: "novo", mensagem: "Léxico." }), "Léxico.");
  I18n.definirIdioma("pt");
});

test("reservada_inicio e instrucao_nao_reconhecida dependem da linguagem (com e sem declaração de tipo)", () => {
  I18n.definirIdioma("en");
  const c = { codigo: "reservada_inicio", params: { encontrado: "if", linguagem: "Java", saida: "System.out.println", declara: true } };
  assert.match(Logica.mensagemErroSintatico(c), /'if' is a reserved word in Java.*expected a type, a variable name \(assignment\) or 'System\.out\.println'/);
  const py = { codigo: "instrucao_nao_reconhecida", params: { encontrado: "5", saida: "print", declara: false } };
  assert.match(Logica.mensagemErroSintatico(py), /expected an assignment or a call to 'print', but found '5'/);
  I18n.definirIdioma("pt");
});

test("dicas de correção: ';' ausente, nome ausente e palavra reservada em outra linguagem", () => {
  const dados = (erros) => ({ erros: [], analise_sintatica: { sucesso: false, erros } });
  const pv = Logica.gerarSugestoes(dados([{ linha: 2, coluna: 5, mensagem: "x", codigo: "fim_inesperado", params: { esperado: [";"] }, esperado: [";"], encontrado: null }]));
  assert.match(pv.dicas[0], /^Linha 2: Falta o ';' no fim da instrução\./);
  const nome = Logica.gerarSugestoes(dados([{ linha: 1, coluna: 5, mensagem: "x", codigo: "esperado_encontrado", params: { esperado: ["identificador"], encontrado: "=" }, esperado: ["identificador"], encontrado: "=" }]));
  assert.match(nome.dicas[0], /Falta o nome da variável/);
  const res = Logica.gerarSugestoes(dados([{ linha: 1, coluna: 1, mensagem: "x", codigo: "reservada_inicio", params: { encontrado: "boolean", linguagem: "Java", saida: "System.out.println", declara: true } }]));
  assert.match(res.dicas[0], /'boolean' é palavra reservada do Java/);
  I18n.definirIdioma("ar");
  assert.match(Logica.gerarSugestoes(dados([{ linha: 2, codigo: "fim_inesperado", params: { esperado: [";"] }, esperado: [";"] }])).dicas[0], /^السطر 2: /);
  I18n.definirIdioma("pt");
});

test("grafo: Declaracao vira operação 'declaração' com folhas para o tipo e para o nome da variável", () => {
  const ast = { tipo: "Programa", valor: null, linha: 1, coluna: 1, linha_fim: 1, coluna_fim: 11, filhos: [
    { tipo: "Declaracao", valor: "x", linha: 1, coluna: 1, linha_fim: 1, coluna_fim: 11, filhos: [
      { tipo: "Tipo", valor: "int", linha: 1, coluna: 1, linha_fim: 1, coluna_fim: 4, filhos: [] },
      { tipo: "Literal", valor: "10", linha: 1, coluna: 9, linha_fim: 1, coluna_fim: 11, filhos: [] } ] } ] };
  const g = Logica.montarGrafoAST(ast);
  const por = (r) => g.nos.find((n) => n.rotulo === r);
  assert.equal(por("declaração").categoria, "operacao");
  assert.equal(por("int").categoria, "tipo");
  const alvo = g.nos.find((n) => n.categoria === "identificador");
  assert.equal(alvo.rotulo, "x");
  assert.equal(alvo.alvoAtribuicao, true);
  assert.deepEqual(alvo.caminho, [0]);
  assert.deepEqual(g.nos.find((n) => n.rotulo === "int").caminho, [0, 0]);
  assert.match(Logica.svgDaArvore(g), /no-tipo/);
});

// ---------- leitura em voz alta ----------
test("a narração de uma análise com erros lê posição, mensagem e dica, e não descreve árvore inexistente", () => {
  const dados = { sucesso: true, tokens: [{ tipo: "PALAVRA_RESERVADA", lexema: "int", linha: 1, coluna: 1 }], erros: [],
    analise_sintatica: { sucesso: false, ast: null, erros: [{ linha: 1, coluna: 11, mensagem: "x", codigo: "fim_inesperado", params: { esperado: [";"] }, esperado: [";"], encontrado: null }] } };
  I18n.definirIdioma("en");
  const frases = Logica.textoParaLeitura(dados, { nomeLinguagem: "C" });
  assert.ok(frases.includes("Line 1, column 11: Unexpected end of statement: expected ';'."));
  assert.ok(frases.includes("Line 1: The ';' at the end of the statement is missing."));
  assert.ok(frases.includes("Token 1: reserved word, text int."));
  assert.ok(!frases.some((f) => f.startsWith("Syntax tree")));
  assert.match(Logica.anuncioDaAnalise(dados), /Analysis completed with 1 error\(s\)/);
  I18n.definirIdioma("pt");
});

test("a narração limita os tokens lidos e é vazia sem análise", () => {
  const tokens = Array.from({ length: 60 }, (_, i) => ({ tipo: "OPERADOR", lexema: "+", linha: 1, coluna: i + 1 }));
  const frases = Logica.textoParaLeitura({ sucesso: true, tokens, erros: [], analise_sintatica: { sucesso: false, erros: [], ast: null } });
  assert.equal(frases.filter((f) => f.startsWith("Token ")).length, 40);
  assert.ok(frases.includes("E mais 20 tokens, não lidos aqui."));
  assert.deepEqual(Logica.textoParaLeitura(null), []);
  assert.equal(Logica.anuncioDaAnalise({}), "");
});

test("dividirEmFrases separa por pontuação de vários idiomas e por quebras de linha", () => {
  assert.deepEqual(Logica.dividirEmFrases("Um. Dois? Três!\nQuatro"), ["Um.", "Dois?", "Três!", "Quatro"]);
  assert.deepEqual(Logica.dividirEmFrases("你好。 再见。"), ["你好。", "再见。"]);
  assert.deepEqual(Logica.dividirEmFrases("एक। दो।"), ["एक।", "दो।"]);
  assert.deepEqual(Logica.dividirEmFrases(""), []);
});
