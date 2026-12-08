/* Verificações estáticas do HTML: elementos exigidos pela especificação. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

test("identifica o sistema e a linguagem escolhida", () => {
  assert.match(html, /<h1 id="titulo-sistema"[^>]*>[^<]*Compiladores/);
  assert.match(html, /<select id="seletor-linguagem">\s*<option value="python">Python<\/option>/);
});

for (const id of ["codigo", "btn-analisar", "btn-limpar", "exemplos", "resultado", "descricao-exemplo", "arvore", "sugestao", "aba-explicacao", "aba-arvore", "painel-explicacao", "painel-arvore", "ia-resposta", "ia-pergunta", "ia-sugestoes", "btn-ia-perguntar", "seletor-idioma", "seletor-linguagem"]) {
  test(`contém o elemento #${id}`, () => assert.match(html, new RegExp(`id="${id}"`)));
}

test("campo de código é textarea com rótulo associado", () => {
  assert.match(html, /<textarea[^>]*id="codigo"/);
  assert.match(html, /<label for="codigo"/);
});

test("avisos a leitores de tela vêm de uma região curta (aria-live), não da área de resultados inteira", () => {
  assert.match(html, /id="anuncio"[^>]*aria-live="polite"/);
  assert.match(html, /id="resultado"[^>]*role="region"/);
  assert.doesNotMatch(html, /id="resultado"[^>]*aria-live/);
});

test("há link para pular ao conteúdo, alvo focável e barra de acessibilidade", () => {
  assert.match(html, /<a class="pular" href="#conteudo"/);
  assert.match(html, /<main id="conteudo"[^>]*tabindex="-1"/);
  for (const id of ["btn-ouvir", "btn-parar", "chk-leitura-auto", "btn-contraste", "btn-fonte-mais", "btn-fonte-menos"]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /id="btn-contraste"[^>]*aria-pressed="false"/);
});

test("scripts carregados na ordem correta (dados, lógica, interface)", () => {
  const ordem = [...html.matchAll(/<script src="js\/([\w.]+)(?:\?[^"]*)?"/g)].map((m) => m[1]);
  assert.deepEqual(ordem, ["i18n.js", "exemplos.js", "logica.js", "app.js"]);
});

test("não depende de endereço localhost no código do navegador", () => {
  const js = fs.readdirSync(path.join(__dirname, "..", "js"))
    .map((f) => fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8")).join("\n");
  assert.doesNotMatch(html + js, /localhost|127\.0\.0\.1/);
});
