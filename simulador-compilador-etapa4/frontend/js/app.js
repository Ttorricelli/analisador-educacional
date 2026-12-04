/* Ligação entre o DOM e as regras de js/logica.js. */
(function () {
  const { validarCodigo, enviarCodigo, gerarSugestoes, montarGrafoAST, svgDaArvore, ESTADOS, LIMITE_CARACTERES,
    validarPerguntaIA, explicarComIA, PERGUNTAS_SUGERIDAS_IA } = window.Logica;

  const campo = document.getElementById("codigo");
  const seletorLinguagem = document.getElementById("seletor-linguagem");
  const seletorIdioma = document.getElementById("seletor-idioma");
  const nomeLinguagem = document.getElementById("linguagem");
  const textosIdioma = {
    pt: {analisar:"Analisar código", limpar:"Limpar", idioma:"Idioma do site:", linguagem:"Linguagem de programação:", explicacao:"Explicação", arvore:"Árvore", sugestao:"Sugestão para solucionar", assistente:"Assistente de IA", perguntar:"Perguntar à IA", placeholder:"Escreva ou cole um programa aqui, ou carregue um exemplo acima."},
    en: {analisar:"Analyze code", limpar:"Clear", idioma:"Site language:", linguagem:"Programming language:", explicacao:"Explanation", arvore:"Tree", sugestao:"Suggested solution", assistente:"AI Assistant", perguntar:"Ask AI", placeholder:"Write or paste a program here, or load an example above."},
    zh: {analisar:"分析代码", limpar:"清除", idioma:"网站语言：", linguagem:"编程语言：", explicacao:"解释", arvore:"语法树", sugestao:"解决建议", assistente:"人工智能助手", perguntar:"询问人工智能", placeholder:"在此编写或粘贴程序，或加载上方示例。"},
    hi: {analisar:"कोड का विश्लेषण करें", limpar:"साफ़ करें", idioma:"साइट की भाषा:", linguagem:"प्रोग्रामिंग भाषा:", explicacao:"व्याख्या", arvore:"वृक्ष", sugestao:"समाधान सुझाव", assistente:"AI सहायक", perguntar:"AI से पूछें", placeholder:"यहाँ प्रोग्राम लिखें या ऊपर दिया गया उदाहरण चुनें।"},
    es: {analisar:"Analizar código", limpar:"Limpiar", idioma:"Idioma del sitio:", linguagem:"Lenguaje de programación:", explicacao:"Explicación", arvore:"Árbol", sugestao:"Sugerencia para solucionar", assistente:"Asistente de IA", perguntar:"Preguntar a la IA", placeholder:"Escribe o pega un programa aquí, o carga un ejemplo arriba."},
    fr: {analisar:"Analyser le code", limpar:"Effacer", idioma:"Langue du site :", linguagem:"Langage de programmation :", explicacao:"Explication", arvore:"Arbre", sugestao:"Suggestion de solution", assistente:"Assistant IA", perguntar:"Demander à l’IA", placeholder:"Écrivez ou collez un programme ici, ou chargez un exemple ci-dessus."},
    ar: {analisar:"تحليل الشفرة", limpar:"مسح", idioma:"لغة الموقع:", linguagem:"لغة البرمجة:", explicacao:"شرح", arvore:"الشجرة", sugestao:"اقتراح للحل", assistente:"مساعد الذكاء الاصطناعي", perguntar:"اسأل الذكاء الاصطناعي", placeholder:"اكتب برنامجًا هنا أو الصقْه، أو حمّل مثالًا أعلاه."},
    bn: {analisar:"কোড বিশ্লেষণ করুন", limpar:"মুছুন", idioma:"সাইটের ভাষা:", linguagem:"প্রোগ্রামিং ভাষা:", explicacao:"ব্যাখ্যা", arvore:"ট্রি", sugestao:"সমাধানের পরামর্শ", assistente:"এআই সহকারী", perguntar:"এআই-কে জিজ্ঞাসা করুন", placeholder:"এখানে কোড লিখুন বা পেস্ট করুন, অথবা উপরের উদাহরণটি লোড করুন।"}
  };
  function aplicarIdioma() {
    const idioma = seletorIdioma ? seletorIdioma.value : "pt";
    const t = textosIdioma[idioma] || textosIdioma.pt;
    const definirTexto = (id, valor) => {
      const elemento = document.getElementById(id);
      if (elemento) elemento.textContent = valor;
    };
    definirTexto("btn-analisar", t.analisar);
    definirTexto("btn-limpar", t.limpar);
    definirTexto("aba-explicacao", t.explicacao);
    definirTexto("aba-arvore", t.arvore);
    definirTexto("rotulo-sugestao", t.sugestao);
    definirTexto("rotulo-ia", t.assistente);
    definirTexto("btn-ia-perguntar", t.perguntar);
    if (campo) campo.placeholder = t.placeholder;
    if (document.documentElement) {
      document.documentElement.lang = ({pt:"pt-BR",en:"en",zh:"zh",hi:"hi",es:"es",fr:"fr",ar:"ar",bn:"bn"})[idioma];
      document.documentElement.dir = idioma === "ar" ? "rtl" : "ltr";
    }
  }
  if (seletorIdioma) seletorIdioma.addEventListener("change", aplicarIdioma);
  if (seletorLinguagem) seletorLinguagem.addEventListener("change", () => {
    if (nomeLinguagem && seletorLinguagem.options) {
      nomeLinguagem.textContent = seletorLinguagem.options[seletorLinguagem.selectedIndex].text + " — subconjunto didático";
    }
    restaurarPaineisAuxiliares();
  });
  aplicarIdioma();
  const botaoAnalisar = document.getElementById("btn-analisar");
  const botaoLimpar = document.getElementById("btn-limpar");
  const listaExemplos = document.getElementById("exemplos");
  const resultado = document.getElementById("resultado");
  const descricaoExemplo = document.getElementById("descricao-exemplo");

  const contador = document.getElementById("contador");
  const arvore = document.getElementById("arvore");
  const sugestao = document.getElementById("sugestao");
  const abaExplicacao = document.getElementById("aba-explicacao");
  const abaArvore = document.getElementById("aba-arvore");
  const painelExplicacao = document.getElementById("painel-explicacao");
  const painelArvore = document.getElementById("painel-arvore");

  // Assistente de IA (complemento opcional: a análise nunca depende dele).
  const iaResposta = document.getElementById("ia-resposta");
  const iaPergunta = document.getElementById("ia-pergunta");
  const iaSugestoes = document.getElementById("ia-sugestoes");
  const botaoIaPerguntar = document.getElementById("btn-ia-perguntar");

  const TEXTO_INICIAL = resultado.innerHTML;
  const ARVORE_INICIAL = arvore.innerHTML;
  const SUGESTAO_INICIAL = sugestao.innerHTML;
  const IA_INICIAL = iaResposta.innerHTML;

  // Última análise exibida: os pedidos à IA usam ESTE código (não o texto atual do editor,
  // que o estudante pode ter alterado depois), para o backend reanalisar o mesmo programa.
  let ultimaAnalise = null;
  let iaOcupada = false;
  let geracaoIA = 0;
  let botoesIA = [];

  function restaurarIA() {
    geracaoIA++;
    ultimaAnalise = null;
    botoesIA = [];
    iaResposta.dataset.estado = "inicial";
    iaResposta.innerHTML = IA_INICIAL;
  }

  function atualizarBotoesIA() {
    for (const b of botoesIA) b.disabled = iaOcupada;
    botaoIaPerguntar.disabled = iaOcupada;
  }

  function mostrarIA(estado, titulo, texto, nota) {
    iaResposta.dataset.estado = estado;
    iaResposta.replaceChildren();
    const h = document.createElement("h3");
    h.textContent = titulo;
    const p = document.createElement("p");
    p.className = "texto-ia";
    p.textContent = texto; // sempre como texto: a saída do modelo nunca é interpretada como HTML
    iaResposta.append(h, p);
    if (nota) {
      const n = document.createElement("p");
      n.className = "nota-ia";
      n.textContent = nota;
      iaResposta.append(n);
    }
    if (typeof iaResposta.scrollIntoView === "function") iaResposta.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  async function pedirIA(pedido) {
    if (iaOcupada) return;
    iaOcupada = true;
    atualizarBotoesIA();
    const minhaGeracao = geracaoIA;
    mostrarIA("carregando", "Consultando o assistente de IA...",
      "O Llama 3.2 está preparando a explicação. Na primeira pergunta o modelo precisa ser carregado e isso pode levar um tempo.");
    try {
      const r = await explicarComIA(pedido);
      if (minhaGeracao !== geracaoIA) return; // uma nova análise começou: descarta a resposta antiga
      if (r.ok) {
        mostrarIA("sucesso", "Explicação do assistente de IA", r.explicacao,
          `Gerada por IA${r.modelo ? " (" + r.modelo + " via Ollama)" : ""}. É um apoio ao estudo e pode conter erros: o resultado oficial é o do scanner e do parser.`);
      } else {
        mostrarIA("erro", "Não foi possível obter a explicação", r.mensagem);
      }
    } finally {
      iaOcupada = false;
      atualizarBotoesIA();
    }
  }

  function criarBotaoIA(texto, descricaoAcessivel, aoClicar) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-ia";
    b.textContent = texto;
    b.setAttribute("aria-label", descricaoAcessivel);
    b.disabled = iaOcupada;
    b.addEventListener("click", aoClicar);
    botoesIA.push(b);
    return b;
  }

  function atualizarContador() {
    const n = campo.value.length;
    const fmt = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    contador.textContent = `${fmt(n)} / ${fmt(LIMITE_CARACTERES)} caracteres` + (n > LIMITE_CARACTERES ? " — acima do limite" : "");
    contador.dataset.estado = n > LIMITE_CARACTERES ? "excedido" : "normal";
  }

  function selecionarAba(nome) {
    const arv = nome === "arvore";
    abaExplicacao.setAttribute("aria-selected", String(!arv));
    abaArvore.setAttribute("aria-selected", String(arv));
    painelExplicacao.hidden = arv;
    painelArvore.hidden = !arv;
  }
  abaExplicacao.addEventListener("click", () => selecionarAba("explicacao"));
  abaArvore.addEventListener("click", () => selecionarAba("arvore"));

  function restaurarPaineisAuxiliares() {
    arvore.dataset.estado = "inicial";
    arvore.innerHTML = ARVORE_INICIAL;
    sugestao.dataset.estado = "inicial";
    sugestao.innerHTML = SUGESTAO_INICIAL;
    restaurarIA();
  }

  function mostrarSugestoes(dados) {
    const s = gerarSugestoes(dados);
    sugestao.dataset.estado = s.estado;
    sugestao.replaceChildren();
    if (s.dicas.length === 1) {
      const p = document.createElement("p");
      p.textContent = s.dicas[0];
      sugestao.append(p);
    } else {
      const ul = document.createElement("ul");
      for (const d of s.dicas) { const li = document.createElement("li"); li.textContent = d; ul.append(li); }
      sugestao.append(ul);
    }
  }

  function mostrar(estado, titulo, mensagem, detalhes) {
    restaurarPaineisAuxiliares();
    resultado.dataset.estado = estado;
    resultado.setAttribute("role", estado === "sucesso" || estado === "carregando" ? "status" : "alert");
    resultado.replaceChildren();
    const h = document.createElement("h3");
    h.textContent = titulo;
    const p = document.createElement("p");
    p.textContent = mensagem;
    resultado.append(h, p);
    if (detalhes) {
      const dl = document.createElement("dl");
      for (const [rotulo, valor] of detalhes) {
        const dt = document.createElement("dt");
        dt.textContent = rotulo;
        const dd = document.createElement("dd");
        dd.textContent = valor;
        dl.append(dt, dd);
      }
      resultado.append(dl);
    }
  }

  function mostrarAnaliseLexica(dados, codigoAnalisado) {
    restaurarPaineisAuxiliares();
    ultimaAnalise = { codigo: codigoAnalisado, dados };
    const sintFalhou = !!(dados.analise_sintatica && dados.analise_sintatica.sucesso === false && dados.sucesso);
    resultado.dataset.estado = dados.sucesso && !sintFalhou ? "sucesso" : "analise_com_erros";
    resultado.setAttribute("role", "status");
    resultado.replaceChildren();

    const h = document.createElement("h3");
    h.textContent = dados.sucesso ? "Análise léxica concluída" : "Análise léxica concluída com erros";
    const p = document.createElement("p");
    p.textContent = `Foram encontrados ${dados.tokens.length} token(s) e ${dados.erros.length} erro(s) léxico(s).`;
    resultado.append(h, p);

    const explicacao = document.createElement("p");
    explicacao.textContent = "Token é uma unidade reconhecida pelo scanner; lexema é o texto exato encontrado no código.";
    resultado.append(explicacao);

    const subtitulo = document.createElement("h4");
    subtitulo.textContent = "Tokens identificados";
    resultado.append(subtitulo);
    if (!dados.tokens.length) {
      const vazio = document.createElement("p");
      vazio.textContent = "Nenhum token reconhecido.";
      resultado.append(vazio);
    } else {
      const tabela = document.createElement("table");
      tabela.className = "tabela-tokens";
      const thead = document.createElement("thead");
      const linhaCabecalho = document.createElement("tr");
      for (const nome of ["Tipo", "Lexema", "Linha", "Coluna", "IA"]) {
        const th = document.createElement("th");
        th.textContent = nome;
        linhaCabecalho.append(th);
      }
      thead.append(linhaCabecalho);
      tabela.append(thead);
      const tbody = document.createElement("tbody");
      dados.tokens.forEach((token, indice) => {
        const tr = document.createElement("tr");
        for (const valor of [token.tipo, token.lexema, String(token.linha), String(token.coluna)]) {
          const td = document.createElement("td");
          td.textContent = valor;
          tr.append(td);
        }
        const tdIa = document.createElement("td");
        tdIa.append(criarBotaoIA("Explicar", `Explicar o token ${token.lexema} com IA`,
          () => pedirIA({ tipo: "token", codigo: codigoAnalisado, indice })));
        tr.append(tdIa);
        tbody.append(tr);
      });
      tabela.append(tbody);
      resultado.append(tabela);
    }

    const errosTitulo = document.createElement("h4");
    errosTitulo.textContent = "Erros léxicos";
    resultado.append(errosTitulo);
    if (!dados.erros.length) {
      const semErros = document.createElement("p");
      semErros.textContent = "Nenhum erro léxico encontrado.";
      resultado.append(semErros);
    } else {
      const lista = document.createElement("ul");
      lista.className = "lista-erros";
      dados.erros.forEach((erro, indice) => {
        const item = document.createElement("li");
        item.textContent = `Linha ${erro.linha}, coluna ${erro.coluna}: ${erro.mensagem} (trecho: ${erro.lexema})`;
        item.append(criarBotaoIA("Entender erro com IA", `Entender o erro léxico da linha ${erro.linha} com IA`,
          () => pedirIA({ tipo: "erro", origem: "lexico", codigo: codigoAnalisado, indice })));
        lista.append(item);
      });
      resultado.append(lista);
    }

    // Etapa 4: resultado sintático e representação hierárquica da AST.
    const sint = dados.analise_sintatica;
    const sintTitulo = document.createElement("h4");
    sintTitulo.textContent = "Análise sintática";
    resultado.append(sintTitulo);
    const sintResumo = document.createElement("p");
    if (!dados.sucesso) {
      sintResumo.textContent = "A análise sintática não foi executada porque existem erros léxicos.";
    } else if (sint && sint.sucesso) {
      sintResumo.textContent = "Código reconhecido pela gramática do subconjunto educacional de Python.";
    } else {
      sintResumo.textContent = `Foram encontrados ${(sint?.erros || []).length} erro(s) sintático(s).`;
    }
    resultado.append(sintResumo);
    if (sint && sint.erros && sint.erros.length) {
      const ul = document.createElement("ul"); ul.className = "lista-erros";
      sint.erros.forEach((erro, indice) => {
        const li = document.createElement("li");
        const esperado = Array.isArray(erro.esperado) && erro.esperado.length
          ? ` Esperado: ${erro.esperado.join(" ou ")}.`
          : "";
        const encontrado = erro.encontrado !== null && erro.encontrado !== undefined
          ? ` Encontrado: '${erro.encontrado}'.`
          : "";
        li.textContent = `Linha ${erro.linha}, coluna ${erro.coluna}: ${erro.mensagem}${esperado}${encontrado}`;
        li.append(criarBotaoIA("Entender erro com IA", `Entender o erro sintático da linha ${erro.linha} com IA`,
          () => pedirIA({ tipo: "erro", origem: "sintatico", codigo: codigoAnalisado, indice })));
        ul.append(li);
      });
      resultado.append(ul);
    }
    // Etapa 5: diagnósticos semânticos e tabela de símbolos no painel existente.
    const sem = dados.analise_semantica;
    if (sem) {
      const semTitulo = document.createElement("h4");
      semTitulo.textContent = "Análise semântica";
      resultado.append(semTitulo);
      const semResumo = document.createElement("p");
      if (sem.executada) {
        semResumo.textContent = sem.sucesso
          ? "Nenhuma violação semântica encontrada."
          : `Foram encontrados ${((sem.erros || []).length)} erro(s) semântico(s).`;
      } else {
        semResumo.textContent = sem.motivo || "A análise semântica não foi executada.";
      }
      resultado.append(semResumo);

      if (sem.erros && sem.erros.length) {
        const tituloErros = document.createElement("h4");
        tituloErros.textContent = "Erros semânticos";
        resultado.append(tituloErros);
        const listaSem = document.createElement("ul");
        listaSem.className = "lista-erros";
        sem.erros.forEach((erro) => {
          const item = document.createElement("li");
          item.className = "diagnostico-semantico";
          item.textContent = `Erro semântico — linha ${erro.linha}, coluna ${erro.coluna} [${erro.regra}]: ${erro.mensagem}`;
          listaSem.append(item);
        });
        resultado.append(listaSem);
      }

      const tabelaTitulo = document.createElement("h4");
      tabelaTitulo.textContent = "Tabela de símbolos";
      resultado.append(tabelaTitulo);
      if (sem.tabela_simbolos && sem.tabela_simbolos.length) {
        const tabelaSem = document.createElement("table");
        tabelaSem.className = "tabela-tokens";
        const cab = document.createElement("thead");
        const trCab = document.createElement("tr");
        ["Identificador", "Tipo", "Escopo", "Linha", "Coluna", "Inicializado", "Usado"].forEach((nome) => {
          const th = document.createElement("th"); th.textContent = nome; trCab.append(th);
        });
        cab.append(trCab); tabelaSem.append(cab);
        const corpo = document.createElement("tbody");
        sem.tabela_simbolos.forEach((simbolo) => {
          const tr = document.createElement("tr");
          [simbolo.nome, simbolo.tipo, simbolo.escopo, simbolo.linha, simbolo.coluna,
            simbolo.inicializado ? "Sim" : "Não", simbolo.usado ? "Sim" : "Não"].forEach((valor) => {
            const td = document.createElement("td"); td.textContent = String(valor); tr.append(td);
          });
          corpo.append(tr);
        });
        tabelaSem.append(corpo); resultado.append(tabelaSem);
      } else {
        const vazio = document.createElement("p");
        vazio.textContent = sem.executada ? "Nenhum símbolo declarado foi encontrado." : "Tabela indisponível porque a análise semântica não foi executada.";
        resultado.append(vazio);
      }
    }
    mostrarSugestoes(dados);

    if (sint && sint.ast && sint.sucesso) {
      const pre = document.createElement("pre"); pre.className = "ast-arvore";
      function desenhar(no, nivel) {
        const detalhe = no.valor === null || no.valor === undefined ? "" : `: ${no.valor}`;
        const fim = no.linha_fim != null && no.coluna_fim != null ? `–${no.linha_fim}:${no.coluna_fim}` : "";
        const pos = no.linha != null && no.coluna != null ? `  [${no.linha}:${no.coluna}${fim}]` : "";
        pre.textContent += `${"  ".repeat(nivel)}${no.tipo}${detalhe}${pos}\n`;
        for (const filho of (no.filhos || [])) desenhar(filho, nivel + 1);
      }
      desenhar(sint.ast, 0);

      const grafo = document.createElement("div");
      grafo.className = "grafo-ast";
      const dadosGrafo = montarGrafoAST(sint.ast);
      grafo.innerHTML = svgDaArvore(dadosGrafo);

      // Seleção de nó para "Explicar com IA".
      const painelNo = document.createElement("div");
      painelNo.className = "painel-no";
      const textoNo = document.createElement("span");
      textoNo.setAttribute("aria-live", "polite");
      textoNo.textContent = "Clique (ou use Tab e Enter) em um nó da árvore para selecioná-lo.";
      let noSelecionado = null;
      const botaoNo = criarBotaoIA("Explicar nó com IA", "Explicar o nó selecionado com IA", () => {
        if (!noSelecionado) return;
        pedirIA({ tipo: "no", codigo: codigoAnalisado, caminho: noSelecionado.caminho, alvo_atribuicao: noSelecionado.alvoAtribuicao });
      });
      painelNo.append(textoNo, botaoNo);
      function selecionarNo(elemento) {
        const id = Number(elemento.dataset.no);
        const n = dadosGrafo.nos.find((x) => x.id === id);
        if (!n) return;
        noSelecionado = n;
        if (typeof grafo.querySelectorAll === "function") {
          for (const g of grafo.querySelectorAll(".no.selecionado")) g.classList.remove("selecionado");
        }
        if (elemento.classList) elemento.classList.add("selecionado");
        textoNo.textContent = `Nó selecionado: ${n.titulo}`;
      }
      grafo.addEventListener("click", (e) => {
        const g = e.target && typeof e.target.closest === "function" ? e.target.closest("g.no") : null;
        if (g) selecionarNo(g);
      });
      grafo.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const g = e.target && typeof e.target.closest === "function" ? e.target.closest("g.no") : null;
        if (g) { e.preventDefault(); selecionarNo(g); }
      });

      const legenda = document.createElement("p");
      legenda.className = "legenda-ast";
      legenda.innerHTML = '<span class="chip chip-identificador">Variável</span>'
        + '<span class="chip chip-literal">Valor</span>'
        + '<span class="chip chip-operacao">Operação ou instrução</span>'
        + '<span class="chip chip-programa">Programa</span>';

      const detalhes = document.createElement("details");
      detalhes.className = "texto-ast";
      const resumo = document.createElement("summary");
      resumo.textContent = "Ver a árvore como texto";
      detalhes.append(resumo, pre);

      arvore.dataset.estado = "sucesso";
      arvore.replaceChildren(grafo, painelNo, legenda, detalhes);
    } else {
      const vazio = document.createElement("p");
      vazio.textContent = "Nenhuma árvore foi gerada: corrija os erros indicados na aba Explicação e analise novamente.";
      arvore.replaceChildren(vazio);
    }
  }

  function selecionarExemplo(exemplo, botao) {
    campo.value = exemplo.codigo;
    descricaoExemplo.textContent = exemplo.descricao;
    for (const b of listaExemplos.querySelectorAll("button")) {
      b.setAttribute("aria-pressed", String(b === botao));
    }
    atualizarContador();
    campo.focus();
  }

  for (const exemplo of window.EXEMPLOS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "exemplo";
    b.dataset.exemplo = exemplo.id;
    b.setAttribute("aria-pressed", "false");
    b.textContent = exemplo.titulo;
    b.addEventListener("click", () => selecionarExemplo(exemplo, b));
    listaExemplos.append(b);
  }

  // Editar o texto desfaz a associação visual com o exemplo escolhido.
  campo.addEventListener("input", () => {
    for (const b of listaExemplos.querySelectorAll("button")) b.setAttribute("aria-pressed", "false");
    descricaoExemplo.textContent = "";
    atualizarContador();
  });

  botaoLimpar.addEventListener("click", () => {
    campo.value = "";
    descricaoExemplo.textContent = "";
    for (const b of listaExemplos.querySelectorAll("button")) b.setAttribute("aria-pressed", "false");
    resultado.dataset.estado = "inicial";
    resultado.setAttribute("role", "status");
    resultado.innerHTML = TEXTO_INICIAL;
    restaurarPaineisAuxiliares();
    selecionarAba("explicacao");
    atualizarContador();
    campo.focus();
  });

  atualizarContador();

  // Professor virtual: perguntas livres ou sugeridas. Se já houve análise, o backend usa esse código como contexto.
  async function perguntarAoProfessor() {
    const v = validarPerguntaIA(iaPergunta.value);
    if (!v.valido) { mostrarIA("erro", "Pergunta inválida", v.mensagem); iaPergunta.focus(); return; }
    await pedirIA({ tipo: "pergunta", pergunta: v.pergunta, codigo: ultimaAnalise ? ultimaAnalise.codigo : null });
  }
  botaoIaPerguntar.addEventListener("click", perguntarAoProfessor);
  for (const texto of PERGUNTAS_SUGERIDAS_IA) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = texto;
    b.addEventListener("click", () => { iaPergunta.value = texto; return perguntarAoProfessor(); });
    iaSugestoes.append(b);
  }

  botaoAnalisar.addEventListener("click", async () => {
    const codigo = campo.value;
    const validacao = validarCodigo(codigo);
    if (!validacao.valido) {
      mostrar("entrada_invalida", "Entrada inválida", validacao.mensagem);
      campo.focus();
      return;
    }

    botaoAnalisar.disabled = true;
    mostrar("carregando", "Enviando", "Enviando o código para o servidor...");
    try {
      const r = await enviarCodigo(codigo, undefined, undefined, (seletorLinguagem && seletorLinguagem.value) || "python");
      if (r.estado === ESTADOS.SUCESSO) {
        if (r.dados && Array.isArray(r.dados.tokens) && Array.isArray(r.dados.erros)) {
          mostrarAnaliseLexica(r.dados, codigo);
        } else {
          mostrar("sucesso", "Código recebido", r.mensagem, [
            ["Linhas", String(r.dados.linhas)],
            ["Caracteres", String(r.dados.caracteres)],
          ]);
        }
      } else if (r.estado === ESTADOS.ENTRADA_INVALIDA) {
        mostrar("entrada_invalida", "Entrada inválida", r.mensagem);
      } else if (r.estado === ESTADOS.FALHA_COMUNICACAO) {
        mostrar("falha_comunicacao", "Servidor indisponível", r.mensagem);
      } else {
        mostrar("erro_inesperado", "Erro inesperado", r.mensagem);
      }
    } finally {
      botaoAnalisar.disabled = false;
    }
  });
})();
