/* Regras de validação e comunicação com o backend (sem acesso ao DOM). */
(function (raiz) {
  const LIMITE_CARACTERES = 20000; // mesmo limite aplicado pelo backend

  const MENSAGENS = {
    entradaVazia: "Informe um código-fonte antes de solicitar a análise.",
    apenasEspacos:
      "O código contém apenas espaços em branco. Escreva ao menos uma instrução para solicitar a análise.",
    falhaComunicacao:
      "Não foi possível comunicar com o servidor. Verifique a conexão e tente novamente.",
    erroInesperado:
      "Ocorreu um erro inesperado ao processar o código. Tente novamente em instantes.",
    entradaMuitoGrande:
      `O código excede o limite de ${LIMITE_CARACTERES} caracteres. Reduza o tamanho do programa e tente novamente.`,
    entradaRejeitada: "O servidor não aceitou o código informado. Revise a entrada e tente novamente.",
  };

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
        body: JSON.stringify({ codigo, linguagem: linguagem || "python" }),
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
      return { estado: ESTADOS.SUCESSO, mensagem: dados.mensagem || "Código recebido com sucesso.", dados };
    }

    if (resposta.status >= 400 && resposta.status < 500) {
      const msg = dados && dados.erro && typeof dados.erro.mensagem === "string" ? dados.erro.mensagem : MENSAGENS.entradaRejeitada;
      return { estado: ESTADOS.ENTRADA_INVALIDA, mensagem: msg, dados };
    }

    // 5xx ou resposta fora do contrato: mensagem genérica, sem expor o corpo do servidor.
    return { estado: ESTADOS.ERRO_INESPERADO, mensagem: MENSAGENS.erroInesperado, dados: null };
  }

  /**
   * Gera dicas de correção a partir dos erros devolvidos pelo backend.
   * Devolve { estado: "sucesso" | "erro" | "inicial", dicas: [string] }.
   */
  function gerarSugestoes(dados) {
    if (!dados || !Array.isArray(dados.erros)) return { estado: "inicial", dicas: [] };
    const dicas = [];
    for (const e of dados.erros) {
      dicas.push(`Linha ${e.linha}: o trecho '${e.lexema}' não faz parte da linguagem. Remova-o ou troque por um símbolo válido.`);
    }
    const sint = dados.analise_sintatica;
    for (const e of (sint && sint.erros) || []) {
      const m = e.mensagem || "";
      const esperado = Array.isArray(e.esperado) ? e.esperado.join(" ") : "";
      const achou = e.encontrado !== null && e.encontrado !== undefined ? e.encontrado : "";
      let dica;
      if (/palavra reservada/.test(m)) dica = `'${achou}' é palavra reservada do Python e não faz parte deste subconjunto. Use um nome de variável ou print(...).`;
      else if (/\)/.test(esperado) && !/literal/.test(esperado)) dica = "Falta fechar um parêntese. Confira se cada '(' tem o seu ')'.";
      else if (/=/.test(esperado) && !/literal/.test(esperado)) dica = "Depois do nome da variável use '=' para atribuir um valor.";
      else if (/Instrução não reconhecida/.test(m)) dica = "Cada linha deve começar com um nome de variável (atribuição) ou com print(...).";
      else if (/após o fim da instrução/.test(m)) dica = `Sobrou '${achou}' depois do fim da instrução. Mantenha uma instrução por linha.`;
      else if (/Fim inesperado/.test(m)) dica = "A instrução terminou antes da hora. Provavelmente falta um valor depois do operador.";
      else if (/literal|identificador/.test(esperado)) dica = achou ? `Há '${achou}' onde deveria haver um número, texto, variável ou '('. Revise a expressão.` : "Falta um valor, variável ou '(' neste ponto da expressão.";
      else dica = "Revise a sintaxe desta linha.";
      dicas.push(`Linha ${e.linha}: ${dica}`);
    }
    if (dicas.length) return { estado: "erro", dicas };
    return { estado: "sucesso", dicas: ["Nenhum problema encontrado. Experimente alterar o código para ver como a análise muda."] };
  }

  // ---------- Grafo da AST ----------
  const SIMBOLOS_BINARIOS = { "+": "+ soma", "-": "− subtração", "*": "× multiplicação", "/": "÷ divisão", "%": "% resto" };
  const GRAFO = { alturaNo: 30, passoLinha: 46, folga: 56, margem: 18, larguraChar: 8, maxRotulo: 22 };

  function descreverPosicao(no) {
    if (no.linha == null || no.coluna == null) return "";
    const fim = no.linha_fim != null && no.coluna_fim != null ? ` a linha ${no.linha_fim}, coluna ${no.coluna_fim}` : "";
    return `linha ${no.linha}, coluna ${no.coluna}${fim}`;
  }

  function rotuloDoNo(no) {
    switch (no.tipo) {
      case "Programa": return { rotulo: "Programa", categoria: "programa" };
      case "Atribuicao": return { rotulo: "= atribuição", categoria: "operacao" };
      case "Chamada": return { rotulo: `( ) ${no.valor}`, categoria: "operacao" };
      case "Binaria": return { rotulo: SIMBOLOS_BINARIOS[no.valor] || String(no.valor), categoria: "operacao" };
      case "Unario": return { rotulo: no.valor === "-" ? "− negativo" : "+ positivo", categoria: "operacao" };
      case "Literal": return { rotulo: String(no.valor), categoria: "literal" };
      case "Identificador": return { rotulo: String(no.valor), categoria: "identificador" };
      default: return { rotulo: `${no.tipo}${no.valor != null ? " " + no.valor : ""}`, categoria: "operacao" };
    }
  }

  /**
   * Converte a AST em um grafo posicionado: folhas à esquerda, raiz à direita,
   * cada nó à direita dos seus filhos. O nome da variável de uma atribuição vira
   * uma folha própria (mesma posição do token), como em um diagrama de fluxo de dados.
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
      if (no.tipo === "Atribuicao") {
        item.filhos.push(converter({
          tipo: "Identificador", valor: no.valor, linha: no.linha, coluna: no.coluna,
          linha_fim: no.linha, coluna_fim: no.coluna == null ? null : no.coluna + String(no.valor).length, filhos: [],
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
      return `<g class="no no-${n.categoria}" data-no="${n.id}" tabindex="0" role="button" aria-label="${escaparXml(n.titulo)}. Selecionar nó"><title>${escaparXml(n.titulo)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${raio}"/>`
        + `<text x="${n.x + n.w / 2}" y="${n.y + n.h / 2}" text-anchor="middle" dominant-baseline="central">${escaparXml(n.rotulo)}</text></g>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Árvore sintática abstrata em formato de grafo; cada nó pode ser selecionado; veja também a versão em texto" `
      + `width="${grafo.largura}" height="${grafo.altura}" viewBox="0 0 ${grafo.largura} ${grafo.altura}" `
      + `style="width:100%;height:auto;max-width:${grafo.largura}px;min-width:${Math.round(grafo.largura * 0.7)}px">${linhas.join("")}${caixas.join("")}</svg>`;
  }


  // ---------- Assistente de IA (opcional; nunca interfere na análise) ----------
  const URL_IA = "/api/ia/explicar";
  const LIMITE_PERGUNTA_IA = 500;
  const MENSAGENS_IA = {
    perguntaVazia: "Escreva uma pergunta para o professor virtual.",
    perguntaGrande: `A pergunta excede o limite de ${LIMITE_PERGUNTA_IA} caracteres.`,
    indisponivel: "O assistente de IA não está disponível agora. A análise léxica e sintática continua funcionando normalmente.",
    inesperado: "Não foi possível obter a explicação da IA. Tente novamente em instantes.",
  };

  function validarPerguntaIA(texto) {
    const t = typeof texto === "string" ? texto.trim() : "";
    if (!t) return { valido: false, mensagem: MENSAGENS_IA.perguntaVazia };
    if (t.length > LIMITE_PERGUNTA_IA) return { valido: false, mensagem: MENSAGENS_IA.perguntaGrande };
    return { valido: true, mensagem: "", pergunta: t };
  }

  /**
   * Pede uma explicação ao backend. Devolve sempre { ok, explicacao, modelo, mensagem }; nunca lança.
   * `pedido` segue o contrato de POST /api/ia/explicar ({ tipo, codigo, pergunta, indice, caminho, ... }).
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
    // O backend já devolve mensagens didáticas e sem detalhes internos (4xx/5xx do contrato).
    const msgBackend = dados && dados.erro && typeof dados.erro.mensagem === "string" ? dados.erro.mensagem : "";
    if (msgBackend) return { ok: false, mensagem: msgBackend };
    if ([502, 503, 504].includes(resposta.status)) return { ok: false, mensagem: MENSAGENS_IA.indisponivel };
    return { ok: false, mensagem: MENSAGENS_IA.inesperado };
  }

  const PERGUNTAS_SUGERIDAS_IA = [
    "Qual a diferença entre scanner e parser?",
    "O que são símbolos terminais e não terminais?",
    "Qual a diferença entre AST e árvore de derivação?",
    "Como funciona um parser descendente recursivo?",
    "Por que a multiplicação fica abaixo da soma na árvore?",
  ];

  const api = { MENSAGENS, ESTADOS, URL_ANALISE, LIMITE_CARACTERES, validarCodigo, enviarCodigo, gerarSugestoes, montarGrafoAST, svgDaArvore,
    URL_IA, LIMITE_PERGUNTA_IA, MENSAGENS_IA, PERGUNTAS_SUGERIDAS_IA, validarPerguntaIA, explicarComIA };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Logica = api;
})(typeof window !== "undefined" ? window : globalThis);
