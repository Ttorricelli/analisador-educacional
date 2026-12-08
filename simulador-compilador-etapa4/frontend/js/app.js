/* Ligação entre o DOM e as regras de js/logica.js, com troca de idioma e de linguagem. */
(function () {
  const { validarCodigo, enviarCodigo, gerarSugestoes, montarGrafoAST, svgDaArvore, ESTADOS, LIMITE_CARACTERES,
    validarPerguntaIA, explicarComIA, perguntasSugeridasIA, mensagemErroLexico, mensagemErroSintatico, detalhesErroSintatico,
    textoParaLeitura, anuncioDaAnalise, dividirEmFrases } = window.Logica;
  const I18n = window.I18n;
  const t = (chave, params) => I18n.t(chave, params);

  const campo = document.getElementById("codigo");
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

  // Seletores de idioma da interface e de linguagem de programação (ausentes nos testes mínimos).
  const seletorIdioma = document.getElementById("seletor-idioma");
  const seletorLinguagem = document.getElementById("seletor-linguagem");

  // Acessibilidade (todos opcionais: ausentes nos testes mínimos).
  const botaoOuvir = document.getElementById("btn-ouvir");
  const botaoParar = document.getElementById("btn-parar");
  const caixaLeituraAuto = document.getElementById("chk-leitura-auto");
  const botaoContraste = document.getElementById("btn-contraste");
  const botaoFonteMais = document.getElementById("btn-fonte-mais");
  const botaoFonteMenos = document.getElementById("btn-fonte-menos");
  const regiaoAnuncio = document.getElementById("anuncio");

  const armazenamento = (() => { try { return window.localStorage || null; } catch (_) { return null; } })();
  const CHAVE_LINGUAGEM = "simulador.linguagem";
  const NOMES_LINGUAGENS = window.NOMES_LINGUAGENS;

  // Textos iniciais escritos no HTML (em português): usados enquanto o idioma for o português.
  const INICIAL_PT = { resultado: resultado.innerHTML, arvore: arvore.innerHTML, sugestao: sugestao.innerHTML, ia: iaResposta.innerHTML };
  const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const inicial = (chave, capturado) => (I18n.idioma() === "pt" ? capturado : `<p>${escapar(t(chave))}</p>`);
  const textoInicial = () => inicial("resultadoInicial", INICIAL_PT.resultado);
  const arvoreInicial = () => inicial("arvoreInicial", INICIAL_PT.arvore);
  const sugestaoInicial = () => inicial("sugestaoInicial", INICIAL_PT.sugestao);
  const iaInicial = () => inicial("iaInicial", INICIAL_PT.ia);

  let linguagem = "python";
  let exemploAtivo = null;      // id do exemplo carregado (para marcá-lo e traduzi-lo)
  let renderAtual = null;       // redesenha o painel de resultado no idioma atual
  let iaAtual = null;           // estado do painel de IA (para redesenhar o título e a nota)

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
    iaAtual = null;
    iaResposta.dataset.estado = "inicial";
    iaResposta.innerHTML = iaInicial();
  }

  function atualizarBotoesIA() {
    for (const b of botoesIA) b.disabled = iaOcupada;
    botaoIaPerguntar.disabled = iaOcupada;
  }

  function desenharIA() {
    const { estado, titulo, texto, nota } = iaAtual;
    iaResposta.dataset.estado = estado;
    iaResposta.replaceChildren();
    const h = document.createElement("h3");
    h.textContent = titulo();
    const p = document.createElement("p");
    p.className = "texto-ia";
    p.textContent = texto(); // sempre como texto: a saída do modelo nunca é interpretada como HTML
    iaResposta.append(h, p);
    if (nota) {
      const n = document.createElement("p");
      n.className = "nota-ia";
      n.textContent = nota();
      iaResposta.append(n);
    }
    if (estado === "sucesso" && falaDisponivel()) {
      const ouvir = document.createElement("button");
      ouvir.type = "button";
      ouvir.className = "btn-ia btn-ouvir-ia";
      ouvir.textContent = t("ouvirIA");
      ouvir.addEventListener("click", () => falar(dividirEmFrases(texto())));
      iaResposta.append(ouvir);
    }
  }

  // `titulo`, `texto` e `nota` são funções para poderem ser refeitos quando o idioma muda.
  function mostrarIA(estado, titulo, texto, nota) {
    iaAtual = { estado, titulo, texto, nota };
    desenharIA();
    if (typeof iaResposta.scrollIntoView === "function") iaResposta.scrollIntoView({ block: "nearest", behavior: menosMovimento() ? "auto" : "smooth" });
  }

  async function pedirIA(pedido) {
    if (iaOcupada) return;
    iaOcupada = true;
    atualizarBotoesIA();
    const minhaGeracao = geracaoIA;
    mostrarIA("carregando", () => t("iaConsultando"), () => t("iaConsultandoTexto"));
    try {
      // A resposta da IA vem na linguagem de programação e no idioma escolhidos.
      const r = await explicarComIA({ ...pedido, linguagem, idioma: I18n.idioma() });
      if (minhaGeracao !== geracaoIA) return; // uma nova análise começou: descarta a resposta antiga
      if (r.ok) {
        mostrarIA("sucesso", () => t("iaExplicacaoTitulo"), () => r.explicacao,
          () => t("iaNota", { modelo: r.modelo ? ` (${r.modelo} / Ollama)` : "" }));
      } else {
        mostrarIA("erro", () => t("iaFalhaTitulo"), () => r.mensagem);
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

  function formatarNumero(n) {
    try { return n.toLocaleString(I18n.infoIdioma().html + "-u-nu-latn"); }
    catch (_) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  }

  function atualizarContador() {
    const n = campo.value.length;
    contador.textContent = t("contador", { n: formatarNumero(n), max: formatarNumero(LIMITE_CARACTERES) }) + (n > LIMITE_CARACTERES ? t("contadorAcima") : "");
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
    pararLeitura(false); // um novo resultado (ou limpar) interrompe a leitura do anterior
    arvore.dataset.estado = "inicial";
    arvore.innerHTML = arvoreInicial();
    sugestao.dataset.estado = "inicial";
    sugestao.innerHTML = sugestaoInicial();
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

  function desenharMensagem(estado, { titulo, mensagem, detalhes }) {
    resultado.dataset.estado = estado;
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

  // `spec` é uma função que devolve { titulo, mensagem, detalhes } no idioma atual.
  function mostrar(estado, spec) {
    restaurarPaineisAuxiliares();
    renderAtual = () => desenharMensagem(estado, spec());
    renderAtual();
    const { titulo, mensagem } = spec();
    anunciar(`${titulo}. ${mensagem}`);
    if (estado !== "carregando") focarResultado();
  }

  function legendaChip(classe, texto) {
    const s = document.createElement("span");
    s.className = `chip ${classe}`;
    s.textContent = texto;
    return s;
  }

  function desenharAnalise(dados, codigoAnalisado) {
    botoesIA = [];
    const sintFalhou = !!(dados.analise_sintatica && dados.analise_sintatica.sucesso === false && dados.sucesso);
    resultado.dataset.estado = dados.sucesso && !sintFalhou ? "sucesso" : "analise_com_erros";
    resultado.replaceChildren();

    const h = document.createElement("h3");
    h.textContent = dados.sucesso ? t("lexOk") : t("lexErros");
    const p = document.createElement("p");
    p.textContent = t("resumoTokens", { tokens: dados.tokens.length, erros: dados.erros.length });
    resultado.append(h, p);

    const explicacao = document.createElement("p");
    explicacao.textContent = t("explicToken");
    resultado.append(explicacao);

    const subtitulo = document.createElement("h4");
    subtitulo.textContent = t("tokensTitulo");
    resultado.append(subtitulo);
    if (!dados.tokens.length) {
      const vazio = document.createElement("p");
      vazio.textContent = t("nenhumToken");
      resultado.append(vazio);
    } else {
      const tabela = document.createElement("table");
      tabela.className = "tabela-tokens";
      const legendaTabela = document.createElement("caption");
      legendaTabela.className = "visualmente-oculto";
      legendaTabela.textContent = t("tokensTitulo");
      tabela.append(legendaTabela);
      const thead = document.createElement("thead");
      const linhaCabecalho = document.createElement("tr");
      for (const nome of [t("cTipo"), t("cLexema"), t("cLinha"), t("cColuna"), t("cIA")]) {
        const th = document.createElement("th");
        th.setAttribute("scope", "col");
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
        tdIa.append(criarBotaoIA(t("btnExplicar"), t("ariaToken", { lexema: token.lexema }),
          () => pedirIA({ tipo: "token", codigo: codigoAnalisado, indice })));
        tr.append(tdIa);
        tbody.append(tr);
      });
      tabela.append(tbody);
      resultado.append(tabela);
    }

    const errosTitulo = document.createElement("h4");
    errosTitulo.textContent = t("errosLexTitulo");
    resultado.append(errosTitulo);
    if (!dados.erros.length) {
      const semErros = document.createElement("p");
      semErros.textContent = t("nenhumErroLex");
      resultado.append(semErros);
    } else {
      const lista = document.createElement("ul");
      lista.className = "lista-erros";
      dados.erros.forEach((erro, indice) => {
        const item = document.createElement("li");
        item.textContent = `${t("linhaColuna", { linha: erro.linha, coluna: erro.coluna })}: ${mensagemErroLexico(erro)} (${t("trecho", { lexema: erro.lexema })})`;
        item.append(criarBotaoIA(t("btnEntender"), t("ariaErroLex", { linha: erro.linha }),
          () => pedirIA({ tipo: "erro", origem: "lexico", codigo: codigoAnalisado, indice })));
        lista.append(item);
      });
      resultado.append(lista);
    }

    // Resultado sintático e representação hierárquica da AST.
    const sint = dados.analise_sintatica;
    const sintTitulo = document.createElement("h4");
    sintTitulo.textContent = t("sintTitulo");
    resultado.append(sintTitulo);
    const sintResumo = document.createElement("p");
    if (!dados.sucesso) {
      sintResumo.textContent = t("sintNaoExec");
    } else if (sint && sint.sucesso) {
      sintResumo.textContent = t("sintOk", { linguagem: NOMES_LINGUAGENS[dados.linguagem || linguagem] || "" });
    } else {
      sintResumo.textContent = t("sintErros", { n: (sint?.erros || []).length });
    }
    resultado.append(sintResumo);
    if (sint && sint.erros && sint.erros.length) {
      const ul = document.createElement("ul"); ul.className = "lista-erros";
      sint.erros.forEach((erro, indice) => {
        const li = document.createElement("li");
        li.textContent = `${t("linhaColuna", { linha: erro.linha, coluna: erro.coluna })}: ${mensagemErroSintatico(erro)}${detalhesErroSintatico(erro)}`;
        li.append(criarBotaoIA(t("btnEntender"), t("ariaErroSint", { linha: erro.linha }),
          () => pedirIA({ tipo: "erro", origem: "sintatico", codigo: codigoAnalisado, indice })));
        ul.append(li);
      });
      resultado.append(ul);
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
      textoNo.textContent = t("nenhumaSelecao");
      let noSelecionado = null;
      const botaoNo = criarBotaoIA(t("btnNo"), t("ariaNo"), () => {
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
        textoNo.textContent = t("noSelecionado", { titulo: n.titulo });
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
      legenda.append(legendaChip("chip-identificador", t("leVar")), legendaChip("chip-literal", t("leValor")),
        legendaChip("chip-operacao", t("leOp")), legendaChip("chip-tipo", t("leTipo")), legendaChip("chip-programa", t("lePrograma")));

      const detalhes = document.createElement("details");
      detalhes.className = "texto-ast";
      const resumo = document.createElement("summary");
      resumo.textContent = t("verTexto");
      detalhes.append(resumo, pre);

      arvore.dataset.estado = "sucesso";
      arvore.replaceChildren(grafo, painelNo, legenda, detalhes);
    } else {
      const vazio = document.createElement("p");
      vazio.textContent = t("nenhumaArvore");
      arvore.dataset.estado = "inicial";
      arvore.replaceChildren(vazio);
    }
  }

  function mostrarAnaliseLexica(dados, codigoAnalisado) {
    restaurarPaineisAuxiliares();
    ultimaAnalise = { codigo: codigoAnalisado, dados };
    renderAtual = () => desenharAnalise(dados, codigoAnalisado);
    renderAtual();
    anunciar(anuncioDaAnalise(dados));
    focarResultado();
    if (config.auto) ouvirResultado();
  }

  // ---------- exemplos ----------
  function selecionarExemplo(exemplo, botao) {
    campo.value = exemplo.codigo;
    exemploAtivo = exemplo.id;
    descricaoExemplo.textContent = exemplo.descricao;
    for (const b of listaExemplos.querySelectorAll("button")) {
      b.setAttribute("aria-pressed", String(b === botao));
    }
    atualizarContador();
    campo.focus();
  }

  function renderizarExemplos() {
    listaExemplos.replaceChildren();
    for (const exemplo of window.exemplosDe(linguagem)) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "exemplo";
      b.dataset.exemplo = exemplo.id;
      b.setAttribute("aria-pressed", String(exemplo.id === exemploAtivo));
      b.textContent = exemplo.titulo;
      b.addEventListener("click", () => selecionarExemplo(exemplo, b));
      listaExemplos.append(b);
      if (exemplo.id === exemploAtivo) descricaoExemplo.textContent = exemplo.descricao;
    }
  }

  function desmarcarExemplo() {
    exemploAtivo = null;
    descricaoExemplo.textContent = "";
    for (const b of listaExemplos.querySelectorAll("button")) b.setAttribute("aria-pressed", "false");
  }

  // Editar o texto desfaz a associação visual com o exemplo escolhido.
  campo.addEventListener("input", () => {
    desmarcarExemplo();
    atualizarContador();
  });

  function limparResultados() {
    resultado.dataset.estado = "inicial";
    resultado.innerHTML = textoInicial();
    renderAtual = null;
    restaurarPaineisAuxiliares();
    selecionarAba("explicacao");
  }

  botaoLimpar.addEventListener("click", () => {
    campo.value = "";
    desmarcarExemplo();
    limparResultados();
    atualizarContador();
    campo.focus();
  });

  // ---------- professor virtual ----------
  async function perguntarAoProfessor() {
    const v = validarPerguntaIA(iaPergunta.value);
    if (!v.valido) { mostrarIA("erro", () => t("iaPerguntaInvalida"), () => validarPerguntaIA(iaPergunta.value).mensagem); iaPergunta.focus(); return; }
    await pedirIA({ tipo: "pergunta", pergunta: v.pergunta, codigo: ultimaAnalise ? ultimaAnalise.codigo : null });
  }
  botaoIaPerguntar.addEventListener("click", perguntarAoProfessor);

  function renderizarSugestoesIA() {
    iaSugestoes.replaceChildren();
    for (const texto of perguntasSugeridasIA()) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = texto;
      b.addEventListener("click", () => { iaPergunta.value = texto; return perguntarAoProfessor(); });
      iaSugestoes.append(b);
    }
  }

  // ---------- acessibilidade ----------
  const CHAVE_ACESSIBILIDADE = "simulador.acessibilidade";
  const TAMANHOS_TEXTO = [100, 115, 130, 150, 175, 200]; // % do tamanho padrão
  const config = { contraste: false, fonte: 0, auto: false };
  let geracaoFala = 0;

  function menosMovimento() {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (_) { return false; }
  }

  /** Aviso curto para leitores de tela (região aria-live), sem repetir a tela inteira. */
  function anunciar(texto) {
    if (!regiaoAnuncio) return;
    regiaoAnuncio.textContent = "";
    // Esvaziar antes garante que o mesmo aviso seja lido de novo.
    setTimeout(() => { regiaoAnuncio.textContent = texto; }, 50);
  }

  /** Leva o foco ao título do resultado: leitores de tela passam a ler dali, sem rolar a página. */
  function focarResultado() {
    const alvo = resultado.children && resultado.children[0];
    if (!alvo || typeof alvo.focus !== "function") return;
    alvo.setAttribute("tabindex", "-1");
    alvo.focus({ preventScroll: false });
  }

  const sintetizador = () => (typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance !== "undefined" ? window.speechSynthesis : null);
  function falaDisponivel() { return !!sintetizador(); }

  function escolherVoz(sint, tag) {
    const vozes = (typeof sint.getVoices === "function" ? sint.getVoices() : []) || [];
    const base = tag.split("-")[0].toLowerCase();
    return vozes.find((v) => v.lang && v.lang.toLowerCase().replace("_", "-") === tag.toLowerCase())
      || vozes.find((v) => v.lang && v.lang.toLowerCase().replace("_", "-").startsWith(base)) || null;
  }

  function atualizarBotoesLeitura(lendo) {
    if (botaoParar) botaoParar.disabled = !lendo;
  }

  function pararLeitura(avisar) {
    geracaoFala++;
    const sint = sintetizador();
    if (!sint) return;
    sint.cancel();
    atualizarBotoesLeitura(false);
    if (avisar) anunciar(t("leituraParada"));
  }

  /** Lê as frases em voz alta, uma fala por frase, na voz do idioma da interface. */
  function falar(frases) {
    const sint = sintetizador();
    if (!sint) { anunciar(t("semVozes")); return; }
    if (!frases.length) return;
    const minha = ++geracaoFala;
    sint.cancel();
    const tag = I18n.infoIdioma().html;
    const voz = escolherVoz(sint, tag);
    atualizarBotoesLeitura(true);
    frases.forEach((frase, i) => {
      const u = new window.SpeechSynthesisUtterance(frase);
      u.lang = tag;
      if (voz) u.voice = voz;
      if (i === frases.length - 1) {
        const fim = () => { if (minha === geracaoFala) atualizarBotoesLeitura(false); };
        u.onend = fim;
        u.onerror = fim;
      }
      sint.speak(u);
    });
  }

  function ouvirResultado() {
    if (!ultimaAnalise) { falar([t("nadaParaLer")]); anunciar(t("nadaParaLer")); return; }
    falar(textoParaLeitura(ultimaAnalise.dados, { nomeLinguagem: NOMES_LINGUAGENS[ultimaAnalise.dados.linguagem || linguagem] || "" }));
  }

  function salvarAcessibilidade() {
    if (!armazenamento) return;
    try { armazenamento.setItem(CHAVE_ACESSIBILIDADE, JSON.stringify(config)); } catch (_) { /* ignora */ }
  }

  function aplicarAcessibilidade() {
    const raizHtml = document.documentElement;
    if (raizHtml) {
      if (config.contraste) raizHtml.setAttribute("data-contraste", "alto"); else raizHtml.removeAttribute("data-contraste");
      raizHtml.style.fontSize = `${TAMANHOS_TEXTO[config.fonte]}%`;
    }
    if (botaoContraste) botaoContraste.setAttribute("aria-pressed", String(config.contraste));
    if (botaoFonteMenos) botaoFonteMenos.disabled = config.fonte <= 0;
    if (botaoFonteMais) botaoFonteMais.disabled = config.fonte >= TAMANHOS_TEXTO.length - 1;
    if (caixaLeituraAuto) caixaLeituraAuto.checked = config.auto;
  }

  function carregarAcessibilidade() {
    let salvo = null;
    try { salvo = armazenamento && JSON.parse(armazenamento.getItem(CHAVE_ACESSIBILIDADE) || "null"); } catch (_) { salvo = null; }
    if (salvo && typeof salvo === "object") {
      config.contraste = salvo.contraste === true;
      config.auto = salvo.auto === true;
      if (Number.isInteger(salvo.fonte) && salvo.fonte >= 0 && salvo.fonte < TAMANHOS_TEXTO.length) config.fonte = salvo.fonte;
    } else {
      // Sem escolha salva: respeita a preferência do sistema por mais contraste.
      try { config.contraste = !!(window.matchMedia && window.matchMedia("(prefers-contrast: more)").matches); } catch (_) { /* ignora */ }
    }
    if (!falaDisponivel()) config.auto = false;
  }

  if (botaoOuvir) botaoOuvir.addEventListener("click", ouvirResultado);
  if (botaoParar) botaoParar.addEventListener("click", () => pararLeitura(true));
  if (caixaLeituraAuto) caixaLeituraAuto.addEventListener("change", () => { config.auto = caixaLeituraAuto.checked; salvarAcessibilidade(); });
  if (botaoContraste) botaoContraste.addEventListener("click", () => { config.contraste = !config.contraste; aplicarAcessibilidade(); salvarAcessibilidade(); });
  if (botaoFonteMais) botaoFonteMais.addEventListener("click", () => { config.fonte = Math.min(config.fonte + 1, TAMANHOS_TEXTO.length - 1); aplicarAcessibilidade(); salvarAcessibilidade(); });
  if (botaoFonteMenos) botaoFonteMenos.addEventListener("click", () => { config.fonte = Math.max(config.fonte - 1, 0); aplicarAcessibilidade(); salvarAcessibilidade(); });
  // Esc interrompe a leitura em qualquer ponto da página.
  if (typeof document.addEventListener === "function") {
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") pararLeitura(true); });
  }

  // ---------- idioma da interface ----------
  function traduzirEstatico() {
    if (typeof document.querySelectorAll !== "function") return;
    for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.getAttribute("data-i18n"));
    for (const el of document.querySelectorAll("[data-i18n-attr]")) {
      for (const par of el.getAttribute("data-i18n-attr").split(";")) {
        const [atributo, chave] = par.split(":");
        if (atributo && chave) el.setAttribute(atributo.trim(), t(chave.trim()));
      }
    }
  }

  function aplicarIdioma(id, salvar) {
    pararLeitura(false);
    const idioma = I18n.definirIdioma(id);
    const info = I18n.infoIdioma(idioma);
    if (document.documentElement) {
      document.documentElement.setAttribute("lang", info.html);
      document.documentElement.setAttribute("dir", info.dir);
    }
    if (seletorIdioma) seletorIdioma.value = idioma;
    if (salvar) I18n.salvarIdioma(armazenamento, idioma);
    document.title = `${t("titulo")} — ${NOMES_LINGUAGENS[linguagem]}`;
    traduzirEstatico();
    if (!falaDisponivel()) {
      for (const el of [botaoOuvir, caixaLeituraAuto]) if (el) el.setAttribute("title", t("semVozes"));
    }
    atualizarContador();
    renderizarExemplos();
    renderizarSugestoesIA();
    if (resultado.dataset.estado === "inicial") resultado.innerHTML = textoInicial();
    if (arvore.dataset.estado === "inicial" && !renderAtual) arvore.innerHTML = arvoreInicial();
    if (sugestao.dataset.estado === "inicial" && !renderAtual) sugestao.innerHTML = sugestaoInicial();
    if (iaResposta.dataset.estado === "inicial") iaResposta.innerHTML = iaInicial();
    if (renderAtual) renderAtual();
    if (iaAtual) desenharIA();
  }

  // ---------- linguagem de programação ----------
  function definirLinguagem(id, salvar) {
    if (!NOMES_LINGUAGENS[id]) return;
    const anterior = linguagem;
    if (id !== anterior) {
      // O código padrão e os exemplos acompanham a linguagem; o código do estudante é mantido.
      const valor = campo.value;
      const indice = window.CODIGOS[anterior].indexOf(valor);
      if (valor === window.CODIGO_PADRAO[anterior]) campo.value = window.CODIGO_PADRAO[id];
      else if (indice >= 0) campo.value = window.CODIGOS[id][indice];
      linguagem = id;
      limparResultados();
      atualizarContador();
    }
    if (seletorLinguagem) seletorLinguagem.value = id;
    if (salvar && armazenamento) { try { armazenamento.setItem(CHAVE_LINGUAGEM, id); } catch (_) { /* ignora */ } }
    document.title = `${t("titulo")} — ${NOMES_LINGUAGENS[linguagem]}`;
    renderizarExemplos();
  }

  if (seletorIdioma) seletorIdioma.addEventListener("change", () => aplicarIdioma(seletorIdioma.value, true));
  if (seletorLinguagem) seletorLinguagem.addEventListener("change", () => definirLinguagem(seletorLinguagem.value, true));

  // ---------- análise ----------
  botaoAnalisar.addEventListener("click", async () => {
    const codigo = campo.value;
    const validacao = validarCodigo(codigo);
    if (!validacao.valido) {
      mostrar("entrada_invalida", () => ({ titulo: t("tEntradaInvalida"), mensagem: validarCodigo(codigo).mensagem }));
      campo.focus();
      return;
    }

    botaoAnalisar.disabled = true;
    mostrar("carregando", () => ({ titulo: t("tEnviando"), mensagem: t("mEnviando") }));
    try {
      const r = await enviarCodigo(codigo, undefined, undefined, linguagem);
      if (r.estado === ESTADOS.SUCESSO) {
        if (r.dados && Array.isArray(r.dados.tokens) && Array.isArray(r.dados.erros)) {
          mostrarAnaliseLexica(r.dados, codigo);
        } else {
          mostrar("sucesso", () => ({
            titulo: t("tRecebido"), mensagem: t("mRecebido"),
            detalhes: [[t("lLinhas"), String(r.dados.linhas)], [t("lCaracteres"), String(r.dados.caracteres)]],
          }));
        }
      } else if (r.estado === ESTADOS.ENTRADA_INVALIDA) {
        mostrar("entrada_invalida", () => ({ titulo: t("tEntradaInvalida"), mensagem: r.mensagem }));
      } else if (r.estado === ESTADOS.FALHA_COMUNICACAO) {
        mostrar("falha_comunicacao", () => ({ titulo: t("tServidor"), mensagem: t("falhaComunicacao") }));
      } else {
        mostrar("erro_inesperado", () => ({ titulo: t("tErroInesperado"), mensagem: t("erroInesperado") }));
      }
    } finally {
      botaoAnalisar.disabled = false;
    }
  });

  // ---------- inicialização ----------
  carregarAcessibilidade();
  aplicarAcessibilidade();
  if (!falaDisponivel()) {
    for (const el of [botaoOuvir, caixaLeituraAuto]) if (el) el.disabled = true;
  }
  atualizarBotoesLeitura(false);
  renderizarExemplos();
  atualizarContador();
  renderizarSugestoesIA();
  const idiomaInicial = I18n.detectarIdioma(armazenamento, typeof navigator !== "undefined" ? navigator : null);
  let linguagemSalva = null;
  try { linguagemSalva = armazenamento && armazenamento.getItem(CHAVE_LINGUAGEM); } catch (_) { /* ignora */ }
  if (linguagemSalva && NOMES_LINGUAGENS[linguagemSalva]) definirLinguagem(linguagemSalva, false);
  aplicarIdioma(idiomaInicial, false);
})();
