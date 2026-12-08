/* Regras de validação, mensagens localizadas e comunicação com o backend (sem acesso ao DOM). */
(function (raiz) {
  const I18n = typeof require !== "undefined" ? require("./i18n.js") : raiz.I18n;
  const t = (chave, params) => I18n.t(chave, params);

  const LIMITE_CARACTERES = 20000; // mesmo limite aplicado pelo backend

  // Mensagens que dependem do idioma atual: lidas a cada uso (getters), nunca guardadas.
  const MENSAGENS = {};
  for (const nome of ["entradaVazia", "apenasEspacos", "falhaComunicacao", "erroInesperado", "entradaRejeitada"]) {
    Object.defineProperty(MENSAGENS, nome, { enumerable: true, get: () => t(nome) });
  }
  Object.defineProperty(MENSAGENS, "entradaMuitoGrande", {
    enumerable: true, get: () => t("entradaMuitoGrande", { limite: LIMITE_CARACTERES }),
  });

  const ESTADOS = {
    SUCESSO: "sucesso",
    ENTRADA_INVALIDA: "entrada_invalida",
    FALHA_COMUNICACAO: "falha_comunicacao",
    ERRO_INESPERADO: "erro_inesperado",
  };

  const URL_ANALISE = "/api/analisar";

  function validarCodigo(codigo) {
    if (typeof codigo !== "string" || codigo.length === 0) {
      return { valido: false, mensagem: MENSAGENS.entradaVazia };
    }
    if (codigo.trim() === "") {
      return { valido: false, mensagem: MENSAGENS.apenasEspacos };
    }
    if (codigo.length > LIMITE_CARACTERES) {
      return { valido: false, mensagem: MENSAGENS.entradaMuitoGrande };
    }
    return { valido: true, mensagem: "" };
  }

  // tipo de erro do backend -> chave de tradução (o resto usa a mensagem do backend em português).
  const TIPOS_ERRO_ENTRADA = { entrada_vazia: "entradaVazia", entrada_somente_espacos: "apenasEspacos", entrada_muito_grande: "entradaMuitoGrande" };
  const TIPOS_REJEICAO = new Set(["requisicao_invalida", "linguagem_invalida", "idioma_invalido"]);

  function mensagemErroEntrada(erro) {
    const tipo = erro && erro.tipo;
    if (TIPOS_ERRO_ENTRADA[tipo]) return t(TIPOS_ERRO_ENTRADA[tipo], { limite: LIMITE_CARACTERES });
    if (TIPOS_REJEICAO.has(tipo) && I18n.idioma() !== "pt") return t("entradaRejeitada");
    return erro && typeof erro.mensagem === "string" ? erro.mensagem : t("entradaRejeitada");
  }

  /**
   * Envia o código ao backend e devolve sempre um objeto { estado, mensagem, dados }.
   * Nunca lança exceção: a interface decide o que mostrar a partir de `estado`.
   */
  async function enviarCodigo(codigo, fetchFn, url, linguagem) {
    const f = fetchFn || (typeof fetch !== "undefined" ? fetch : null);
    const destino = url || URL_ANALISE;

    let resposta;
    try {
      resposta = await f(destino, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(linguagem ? { codigo, linguagem } : { codigo }),
      });
    } catch (_) {
      return { estado: ESTADOS.FALHA_COMUNICACAO, mensagem: MENSAGENS.falhaComunicacao, dados: null };
    }

    // Proxy sem backend por trás (nginx devolve 502/503/504): é falha de comunicação.
    if ([502, 503, 504].includes(resposta.status)) {
      return { estado: ESTADOS.FALHA_COMUNICACAO, mensagem: MENSAGENS.falhaComunicacao, dados: null };
    }

    let dados = null;
    try {
      dados = await resposta.json();
    } catch (_) {
      return { estado: ESTADOS.ERRO_INESPERADO, mensagem: MENSAGENS.erroInesperado, dados: null };
    }

    if (resposta.status >= 200 && resposta.status < 300 && dados && dados.recebido === true) {
      return { estado: ESTADOS.SUCESSO, mensagem: t("mRecebido"), dados };
    }

    if (resposta.status >= 400 && resposta.status < 500) {
      return { estado: ESTADOS.ENTRADA_INVALIDA, mensagem: mensagemErroEntrada(dados && dados.erro), dados };
    }

    // 5xx ou resposta fora do contrato: mensagem genérica, sem expor o corpo do servidor.
    return { estado: ESTADOS.ERRO_INESPERADO, mensagem: MENSAGENS.erroInesperado, dados: null };
  }

  // ---------- Erros do compilador no idioma atual ----------
  // O backend manda `codigo` e `params`; sem eles (ou com código desconhecido) vale a mensagem em português.
  const NOMES_CHAVES_ESPERADO = { literal: "k_literal", identificador: "k_identificador", tipo: "k_tipo", "fim da instrução": "k_fim_instrucao" };

  /** Traduz um item de "esperado": palavras-chave conhecidas viram texto; símbolos ficam entre aspas. */
  function itemEsperado(item) {
    const chave = NOMES_CHAVES_ESPERADO[item];
    return chave ? t(chave) : `'${item}'`;
  }
  function listaEsperado(lista) { return I18n.listaOu((lista || []).map(itemEsperado)); }

  function mensagemErroLexico(erro) {
    const p = erro.params || {};
    const chave = erro.codigo ? `le_${erro.codigo}` : "";
    if (!chave || !I18n.tem(chave)) return erro.mensagem || "";
    return t(chave, p);
  }

  function inicioDe(p) {
    return t(p.declara ? "inicioDecl" : "inicioSem", { saida: p.saida });
  }
  function instrucaoDe(p) {
    return t(p.declara ? "instrDecl" : "instrSem", { saida: p.saida });
  }

  function mensagemErroSintatico(erro) {
    const p = erro.params || {};
    switch (erro.codigo) {
      case "fim_inesperado": return t("se_fim_inesperado", { lista: listaEsperado(p.esperado) });
      case "esperado_encontrado": return t("se_esperado_encontrado", { lista: listaEsperado(p.esperado), encontrado: p.encontrado });
      case "reservada_em_expressao": return t("se_reservada_em_expressao", p);
      case "reservada_inicio": return t("se_reservada_inicio", { encontrado: p.encontrado, linguagem: p.linguagem, inicio: inicioDe(p) });
      case "instrucao_nao_reconhecida": return t("se_instrucao_nao_reconhecida", { encontrado: p.encontrado, inicio: instrucaoDe(p) });
      case "token_apos_fim": return t("se_token_apos_fim", p);
      default: return erro.mensagem || "";
    }
  }

  /** "Esperado: ..." / "Encontrado: ..." mostrados depois da mensagem de um erro sintático. */
  function detalhesErroSintatico(erro) {
    const lista = (erro.params && erro.params.esperado) || erro.esperado;
    const esperado = Array.isArray(lista) && lista.length ? " " + t("esperado", { lista: erro.params && erro.params.esperado ? listaEsperado(lista) : I18n.listaOu(lista.map(itemEsperado)) }) : "";
    const encontrado = erro.encontrado !== null && erro.encontrado !== undefined ? " " + t("encontrado", { x: erro.encontrado }) : "";
    return esperado + encontrado;
  }

  /**
   * Gera dicas de correção a partir dos erros devolvidos pelo backend.
   * Devolve { estado: "sucesso" | "erro" | "inicial", dicas: [string] }.
   */
  function gerarSugestoes(dados) {
    if (!dados || !Array.isArray(dados.erros)) return { estado: "inicial", dicas: [] };
    const dicas = [];
    for (const e of dados.erros) {
      dicas.push(t("dLex", { linha: e.linha, lexema: e.lexema }));
    }
    const sint = dados.analise_sintatica;
    for (const e of (sint && sint.erros) || []) {
      const m = e.mensagem || "";
      const p = e.params || {};
      const esperadoLista = Array.isArray(p.esperado) ? p.esperado : (Array.isArray(e.esperado) ? e.esperado : []);
      const esperado = esperadoLista.join(" ");
      const achou = e.encontrado !== null && e.encontrado !== undefined ? e.encontrado : (p.encontrado !== null && p.encontrado !== undefined ? p.encontrado : "");
      const tem = (x) => esperadoLista.includes(x);
      const temValor = /literal|identificador|tipo/.test(esperado);
      const cod = e.codigo || "";
      let dica;
      if (cod === "reservada_inicio" || cod === "reservada_em_expressao" || /palavra reservada/.test(m)) {
        const lingua = p.linguagem || "Python";
        dica = t("dReservada", { x: achou, linguagem: lingua, inicio: p.saida !== undefined ? inicioDe(p) : t("inicioSem", { saida: "print" }) });
      } else if (tem(")") && !temValor) dica = t("dParen");
      else if (tem(";") && !temValor) dica = t("dPV");
      else if (tem("=") && !temValor) dica = t("dAtrib");
      else if (cod === "instrucao_nao_reconhecida" || /Instrução não reconhecida/.test(m)) {
        dica = t(p.declara ? "dInstrDecl" : "dInstrSem", { saida: p.saida || "print" });
      } else if (cod === "token_apos_fim" || /após o fim da instrução/.test(m)) dica = t("dSobra", { x: achou });
      else if (cod === "fim_inesperado" || /Fim inesperado/.test(m)) dica = esperadoLista.length === 1 && tem("identificador") ? t("dNome") : t("dFim");
      else if (esperadoLista.length === 1 && tem("identificador")) dica = t("dNome");
      else if (temValor) dica = achou ? t("dValorAchou", { x: achou }) : t("dValorSem");
      else dica = t("dGeneric");
      dicas.push(`${t("linhaN", { linha: e.linha })}: ${dica}`);
    }
    if (dicas.length) return { estado: "erro", dicas };
    return { estado: "sucesso", dicas: [t("dOk")] };
  }

  // ---------- Grafo da AST ----------
  const GRAFO = { alturaNo: 30, passoLinha: 46, folga: 56, margem: 18, larguraChar: 8, maxRotulo: 22 };
  const CHAVES_BINARIOS = { "+": "rotSoma", "-": "rotSub", "*": "rotMul", "/": "rotDiv", "%": "rotMod" };

  function descreverPosicao(no) {
    if (no.linha == null || no.coluna == null) return "";
    const inicio = t("posNo", { linha: no.linha, coluna: no.coluna });
    const fim = no.linha_fim != null && no.coluna_fim != null ? t("posNoFim", { linha_fim: no.linha_fim, coluna_fim: no.coluna_fim }) : "";
    return inicio + fim;
  }

  function rotuloDoNo(no) {
    switch (no.tipo) {
      case "Programa": return { rotulo: t("lePrograma"), categoria: "programa" };
      case "Atribuicao": return { rotulo: t("rotAtrib"), categoria: "operacao" };
      case "Declaracao": return { rotulo: t("rotDecl"), categoria: "operacao" };
      case "Tipo": return { rotulo: String(no.valor), categoria: "tipo" };
      case "Diretiva": return { rotulo: String(no.valor), categoria: "programa" };
      case "Chamada": return { rotulo: `( ) ${no.valor}`, categoria: "operacao" };
      case "Binaria": return { rotulo: CHAVES_BINARIOS[no.valor] ? t(CHAVES_BINARIOS[no.valor]) : String(no.valor), categoria: "operacao" };
      case "Unario": return { rotulo: no.valor === "-" ? t("rotNeg") : t("rotPos"), categoria: "operacao" };
      case "Literal": return { rotulo: String(no.valor), categoria: "literal" };
      case "Identificador": return { rotulo: String(no.valor), categoria: "identificador" };
      default: return { rotulo: `${no.tipo}${no.valor != null ? " " + no.valor : ""}`, categoria: "operacao" };
    }
  }

  /**
   * Converte a AST em um grafo posicionado: folhas à esquerda, raiz à direita,
   * cada nó à direita dos seus filhos. O nome da variável de uma atribuição ou declaração
   * vira uma folha própria (mesma posição do token), como em um diagrama de fluxo de dados.
   */
  function montarGrafoAST(ast) {
    if (!ast) return null;
    let seq = 0;
    function converter(no, prof, caminho = [], alvoAtribuicao = false) {
      const { rotulo, categoria } = rotuloDoNo(no);
      const curto = rotulo.length > GRAFO.maxRotulo ? rotulo.slice(0, GRAFO.maxRotulo - 1) + "…" : rotulo;
      const valor = no.valor === null || no.valor === undefined ? "" : `: ${no.valor}`;
      const pos = descreverPosicao(no);
      const item = {
        id: seq++, tipo: no.tipo, categoria, rotulo: curto, prof, filhos: [],
        // Posição do nó na AST real (índices de filhos a partir da raiz); o backend usa isto
        // para localizar o nó na AST que ELE mesmo reproduz, sem confiar em dados do navegador.
        caminho, alvoAtribuicao,
        titulo: `${no.tipo}${valor}${pos ? " — " + pos : ""}`,
      };
      if (no.tipo === "Atribuicao" || no.tipo === "Declaracao") {
        // Atribuição: o nome está no início do nó. Declaração: depois do tipo (posição exata não é enviada).
        const declaracao = no.tipo === "Declaracao";
        item.filhos.push(converter({
          tipo: "Identificador", valor: no.valor,
          linha: declaracao ? null : no.linha, coluna: declaracao ? null : no.coluna,
          linha_fim: declaracao ? null : no.linha,
          coluna_fim: declaracao || no.coluna == null ? null : no.coluna + String(no.valor).length, filhos: [],
        }, prof + 1, caminho, true));
      }
      (no.filhos || []).forEach((f, i) => item.filhos.push(converter(f, prof + 1, caminho.concat(i))));
      return item;
    }
    const raiz = converter(ast, 0);

    const nos = [];
    let proxima = 0, maxProf = 0;
    (function posicionar(n) {
      nos.push(n);
      maxProf = Math.max(maxProf, n.prof);
      if (!n.filhos.length) { n.linhaGrade = proxima++; return; }
      n.filhos.forEach(posicionar);
      n.linhaGrade = (n.filhos[0].linhaGrade + n.filhos[n.filhos.length - 1].linhaGrade) / 2;
    })(raiz);

    const largurasColuna = Array(maxProf + 1).fill(0);
    for (const n of nos) {
      n.coluna = maxProf - n.prof;
      n.w = Math.max(40, n.rotulo.length * GRAFO.larguraChar + 24);
      n.h = GRAFO.alturaNo;
      largurasColuna[n.coluna] = Math.max(largurasColuna[n.coluna], n.w);
    }
    const xColuna = [];
    let x = GRAFO.margem;
    for (let c = 0; c <= maxProf; c++) { xColuna[c] = x; x += largurasColuna[c] + GRAFO.folga; }
    const arestas = [];
    for (const n of nos) {
      n.x = xColuna[n.coluna];
      n.y = GRAFO.margem + n.linhaGrade * GRAFO.passoLinha;
      for (const f of n.filhos) arestas.push({ de: f.id, para: n.id });
    }
    return {
      nos, arestas,
      largura: x - GRAFO.folga + GRAFO.margem,
      altura: GRAFO.margem * 2 + (proxima - 1) * GRAFO.passoLinha + GRAFO.alturaNo,
    };
  }

  function escaparXml(texto) {
    return String(texto).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  /** Gera o SVG do grafo como texto; todo conteúdo vindo do código do usuário é escapado. */
  function svgDaArvore(grafo) {
    const porId = new Map(grafo.nos.map((n) => [n.id, n]));
    const linhas = grafo.arestas.map(({ de, para }) => {
      const a = porId.get(de), b = porId.get(para);
      const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, xm = (x1 + x2) / 2;
      return `<path class="aresta" d="M${x1},${y1} C${xm},${y1} ${xm},${y2} ${x2},${y2}"/>`;
    });
    const caixas = grafo.nos.map((n) => {
      const raio = n.categoria === "literal" ? n.h / 2 : n.categoria === "identificador" ? 8 : 3;
      return `<g class="no no-${n.categoria}" data-no="${n.id}" tabindex="0" role="button" aria-label="${escaparXml(n.titulo)}"><title>${escaparXml(n.titulo)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${raio}"/>`
        + `<text x="${n.x + n.w / 2}" y="${n.y + n.h / 2}" text-anchor="middle" dominant-baseline="central">${escaparXml(n.rotulo)}</text></g>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="${escaparXml(t("svgAria"))}" `
      + `width="${grafo.largura}" height="${grafo.altura}" viewBox="0 0 ${grafo.largura} ${grafo.altura}" `
      + `style="width:100%;height:auto;max-width:${grafo.largura}px;min-width:${Math.round(grafo.largura * 0.7)}px">${linhas.join("")}${caixas.join("")}</svg>`;
  }


  // ---------- Assistente de IA (opcional; nunca interfere na análise) ----------
  const URL_IA = "/api/ia/explicar";
  const LIMITE_PERGUNTA_IA = 500;
  const MENSAGENS_IA = {};
  Object.defineProperties(MENSAGENS_IA, {
    perguntaVazia: { enumerable: true, get: () => t("perguntaVazia") },
    perguntaGrande: { enumerable: true, get: () => t("perguntaGrande", { limite: LIMITE_PERGUNTA_IA }) },
    indisponivel: { enumerable: true, get: () => t("iaIndisponivel") },
    inesperado: { enumerable: true, get: () => t("iaInesperado") },
  });

  function validarPerguntaIA(texto) {
    const tx = typeof texto === "string" ? texto.trim() : "";
    if (!tx) return { valido: false, mensagem: MENSAGENS_IA.perguntaVazia };
    if (tx.length > LIMITE_PERGUNTA_IA) return { valido: false, mensagem: MENSAGENS_IA.perguntaGrande };
    return { valido: true, mensagem: "", pergunta: tx };
  }

  // tipo de erro do backend -> chave de tradução; os demais usam a mensagem do backend (português).
  const ERROS_IA_TRADUZIDOS = {
    modelo_indisponivel: "eModelo", ia_ocupada: "eOcupada", ia_timeout: "eTimeout", sem_ast: "eSemAst",
    no_invalido: "eObsoleto", token_invalido: "eObsoleto", erro_invalido: "eObsoleto",
    ia_indisponivel: "iaIndisponivel", ia_erro: "iaInesperado", ia_resposta_invalida: "iaInesperado", ia_resposta_vazia: "iaInesperado",
    pergunta_vazia: "perguntaVazia", pergunta_muito_grande: "perguntaGrande",
    entrada_vazia: "entradaVazia", entrada_somente_espacos: "apenasEspacos", entrada_muito_grande: "entradaMuitoGrande",
  };

  function mensagemErroIA(erro) {
    const chave = ERROS_IA_TRADUZIDOS[erro && erro.tipo];
    if (chave) return t(chave, Object.assign({ limite: erro.tipo === "pergunta_muito_grande" ? LIMITE_PERGUNTA_IA : LIMITE_CARACTERES }, erro.params || {}));
    return erro && typeof erro.mensagem === "string" ? erro.mensagem : "";
  }

  /**
   * Pede uma explicação ao backend. Devolve sempre { ok, explicacao, modelo, mensagem }; nunca lança.
   * `pedido` segue o contrato de POST /api/ia/explicar ({ tipo, codigo, pergunta, indice, caminho, linguagem, idioma, ... }).
   */
  async function explicarComIA(pedido, fetchFn, url) {
    const f = fetchFn || (typeof fetch !== "undefined" ? fetch : null);
    let resposta;
    try {
      resposta = await f(url || URL_IA, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pedido),
      });
    } catch (_) {
      return { ok: false, mensagem: MENSAGENS_IA.indisponivel };
    }
    let dados = null;
    try { dados = await resposta.json(); } catch (_) { dados = null; }
    if (resposta.status >= 200 && resposta.status < 300 && dados && dados.recebido === true && typeof dados.explicacao === "string" && dados.explicacao.trim()) {
      return { ok: true, explicacao: dados.explicacao, modelo: dados.modelo || "", mensagem: "" };
    }
    const msgBackend = dados && dados.erro ? mensagemErroIA(dados.erro) : "";
    if (msgBackend) return { ok: false, mensagem: msgBackend };
    if ([502, 503, 504].includes(resposta.status)) return { ok: false, mensagem: MENSAGENS_IA.indisponivel };
    return { ok: false, mensagem: MENSAGENS_IA.inesperado };
  }

  // ---------- Leitura em voz alta ----------
  const MAX_TOKENS_LIDOS = 40;
  const CHAVES_OPERADOR = { "+": ["opPos", "opSoma"], "-": ["opNeg", "opSub"], "*": [null, "opMul"], "/": [null, "opDiv"], "%": [null, "opMod"] };

  function narrarNo(no) {
    if (no.tipo === "Binaria" || no.tipo === "Unario") {
      const chave = (CHAVES_OPERADOR[no.valor] || [])[no.tipo === "Unario" ? 0 : 1];
      return t(`nt_${no.tipo}`, { valor: chave ? t(chave) : String(no.valor) });
    }
    const chave = `nt_${no.tipo}`;
    return I18n.tem(chave) ? t(chave, { valor: no.valor }) : `${no.tipo}${no.valor != null ? " " + no.valor : ""}`;
  }

  /** Descreve a AST em frases, nível a nível, para quem não enxerga o desenho do grafo. */
  function narrarArvore(ast) {
    const frases = [t("lnArvore", { n: (ast.filhos || []).length })];
    (function percorrer(no, nivel) {
      if (nivel > 0) frases.push(`${t("lnNivel", { n: nivel })}: ${narrarNo(no)}.`);
      for (const f of no.filhos || []) percorrer(f, nivel + 1);
    })(ast, 0);
    return frases;
  }

  /**
   * Frases lidas em voz alta para uma resposta de /api/analisar: resumo, tokens, erros,
   * dicas de correção e árvore descrita em palavras. Devolve [] quando não há análise.
   */
  function textoParaLeitura(dados, opcoes) {
    if (!dados || !Array.isArray(dados.tokens) || !Array.isArray(dados.erros)) return [];
    const nomeLinguagem = (opcoes && opcoes.nomeLinguagem) || "";
    const posicao = (e) => t("linhaColuna", { linha: e.linha, coluna: e.coluna });
    const frases = [`${dados.sucesso ? t("lexOk") : t("lexErros")}.`, t("resumoTokens", { tokens: dados.tokens.length, erros: dados.erros.length })];

    if (dados.tokens.length) {
      frases.push(t("lnTokens", { n: dados.tokens.length }));
      dados.tokens.slice(0, MAX_TOKENS_LIDOS).forEach((tk, i) => frases.push(t("lnToken", { n: i + 1, tipo: I18n.tem(`tk_${tk.tipo}`) ? t(`tk_${tk.tipo}`) : String(tk.tipo).replace(/_/g, " ").toLowerCase(), lexema: tk.lexema })));
      if (dados.tokens.length > MAX_TOKENS_LIDOS) frases.push(t("lnMaisTokens", { n: dados.tokens.length - MAX_TOKENS_LIDOS }));
    }
    if (dados.erros.length) {
      frases.push(`${t("errosLexTitulo")}.`);
      for (const e of dados.erros) frases.push(`${posicao(e)}: ${mensagemErroLexico(e)}`);
    }

    const sint = dados.analise_sintatica;
    frases.push(`${t("sintTitulo")}.`);
    if (!dados.sucesso) frases.push(t("sintNaoExec"));
    else if (sint && sint.sucesso) frases.push(t("sintOk", { linguagem: nomeLinguagem }));
    else frases.push(t("sintErros", { n: ((sint && sint.erros) || []).length }));
    for (const e of (sint && sint.erros) || []) frases.push(`${posicao(e)}: ${mensagemErroSintatico(e)}`);

    const dicas = gerarSugestoes(dados);
    if (dicas.dicas.length) frases.push(`${t("sugestaoTitulo")}.`, ...dicas.dicas);

    if (sint && sint.sucesso && sint.ast) frases.push(...narrarArvore(sint.ast));
    return frases;
  }

  /** Aviso curto para leitores de tela (região aria-live): só o essencial, sem repetir a tela inteira. */
  function anuncioDaAnalise(dados) {
    if (!dados || !Array.isArray(dados.tokens) || !Array.isArray(dados.erros)) return "";
    const sint = dados.analise_sintatica;
    const erros = dados.erros.length + ((sint && sint.erros) || []).length;
    return erros ? t("anuncioErros", { erros }) : t("anuncioOk", { tokens: dados.tokens.length });
  }

  /** Divide um texto longo (resposta da IA) em frases curtas: vozes do navegador cortam falas muito longas. */
  function dividirEmFrases(texto) {
    return String(texto || "").split(/(?<=[.!?。！？।؟])\s+|\n+/).map((f) => f.trim()).filter(Boolean);
  }

  const PERGUNTAS_SUGERIDAS_IA = {};
  Object.defineProperty(PERGUNTAS_SUGERIDAS_IA, "lista", { enumerable: false, get: () => ["sug1", "sug2", "sug3", "sug4", "sug5"].map((k) => t(k)) });
  const perguntasSugeridasIA = () => PERGUNTAS_SUGERIDAS_IA.lista;

  const api = { MENSAGENS, ESTADOS, URL_ANALISE, LIMITE_CARACTERES, validarCodigo, enviarCodigo, gerarSugestoes, montarGrafoAST, svgDaArvore,
    mensagemErroLexico, mensagemErroSintatico, detalhesErroSintatico, listaEsperado,
    textoParaLeitura, anuncioDaAnalise, narrarArvore, dividirEmFrases,
    URL_IA, LIMITE_PERGUNTA_IA, MENSAGENS_IA, perguntasSugeridasIA, validarPerguntaIA, explicarComIA };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Logica = api;
})(typeof window !== "undefined" ? window : globalThis);
