/* Exemplos de cada linguagem: atribuição, aritmética básica, saída de texto e um erro intencional. */
(function (raiz) {
  // Exemplos do Python com os textos originais em português (mantidos por compatibilidade).
  const EXEMPLOS = [
    {
      id: "atribuicao",
      titulo: "Atribuição de variável",
      descricao: "Declaração e atribuição de variáveis, e saída com print().",
      codigo: "x = 10\nnome = \"Ana\"\nprint(x)\n",
    },
    {
      id: "aritmetica",
      titulo: "Operações aritméticas",
      descricao: "Operadores +, -, * e / com precedência e parênteses.",
      codigo: "a = 10\nb = 5\nresultado = a + b * 2\nmedia = (a + b) / 2\nprint(resultado)\nprint(media)\n",
    },
    {
      id: "expressoes",
      titulo: "Expressões encadeadas",
      descricao: "Uso de variáveis já definidas dentro de novas expressões.",
      codigo: "preco = 100\ndesconto = 15\ntotal = (preco - desconto) / 2\nprint(total)\n",
    },
    {
      id: "erro",
      titulo: "Código com erro intencional",
      descricao: "Operador sem operando e parêntese aberto. Será útil nas etapas de análise.",
      codigo: "x = 10 +\nprint(x\n",
    },
  ];

  const IDS = ["atribuicao", "aritmetica", "expressoes", "erro"];
  const LINGUAGENS = ["python", "c", "java", "cpp", "csharp"];
  const NOMES_LINGUAGENS = { python: "Python", c: "C", java: "Java", cpp: "C++", csharp: "C#" };

  // [declarações/atribuição, aritmética, encadeadas, erro intencional]
  const CODIGOS = {
    python: EXEMPLOS.map((e) => e.codigo),
    c: [
      "int x = 10;\nchar letra = 'A';\nprintf(\"%d\\n\", x);\n",
      "int a = 10;\nint b = 5;\nint resultado = a + b * 2;\ndouble media = (a + b) / 2.0;\nprintf(\"%d\\n\", resultado);\nprintf(\"%f\\n\", media);\n",
      "int preco = 100;\nint desconto = 15;\nint total = (preco - desconto) / 2;\nprintf(\"%d\\n\", total);\n",
      "int x = 10 +;\nprintf(\"%d\\n\", x\n",
    ],
    java: [
      "int x = 10;\nString nome = \"Ana\";\nSystem.out.println(x);\n",
      "int a = 10;\nint b = 5;\nint resultado = a + b * 2;\ndouble media = (a + b) / 2.0;\nSystem.out.println(resultado);\nSystem.out.println(media);\n",
      "int preco = 100;\nint desconto = 15;\nint total = (preco - desconto) / 2;\nSystem.out.println(total);\n",
      "int x = 10 +;\nSystem.out.println(x\n",
    ],
    cpp: [
      "int x = 10;\nstd::string nome = \"Ana\";\nstd::cout << x << std::endl;\n",
      "int a = 10;\nint b = 5;\nint resultado = a + b * 2;\ndouble media = (a + b) / 2.0;\nstd::cout << resultado << std::endl;\nstd::cout << media << std::endl;\n",
      "int preco = 100;\nint desconto = 15;\nint total = (preco - desconto) / 2;\nstd::cout << total << std::endl;\n",
      "int x = 10 +;\nstd::cout << x\n",
    ],
    csharp: [
      "int x = 10;\nstring nome = \"Ana\";\nConsole.WriteLine(x);\n",
      "int a = 10;\nint b = 5;\nint resultado = a + b * 2;\ndouble media = (a + b) / 2.0;\nConsole.WriteLine(resultado);\nConsole.WriteLine(media);\n",
      "int preco = 100;\nint desconto = 15;\nint total = (preco - desconto) / 2;\nConsole.WriteLine(total);\n",
      "int x = 10 +;\nConsole.WriteLine(x\n",
    ],
  };

  // Conteúdo inicial do editor em cada linguagem.
  const CODIGO_PADRAO = {
    python: "x = 10\nprint(x)\n",
    c: "int x = 10;\nprintf(\"%d\\n\", x);\n",
    java: "int x = 10;\nSystem.out.println(x);\n",
    cpp: "int x = 10;\nstd::cout << x << std::endl;\n",
    csharp: "int x = 10;\nConsole.WriteLine(x);\n",
  };

  function traducao() {
    if (typeof require !== "undefined") { try { return require("./i18n.js"); } catch (_) { /* sem i18n */ } }
    return raiz.I18n || null;
  }

  /** Exemplos da linguagem, com título e descrição no idioma atual. */
  function exemplosDe(linguagem) {
    const codigos = CODIGOS[linguagem] || CODIGOS.python;
    const i18n = traducao();
    return IDS.map((id, i) => ({
      id,
      titulo: i18n ? i18n.t(`ex_${id}_t`) : EXEMPLOS[i].titulo,
      descricao: i18n ? i18n.t(`ex_${id}_d`) : EXEMPLOS[i].descricao,
      codigo: codigos[i],
    }));
  }

  const api = { EXEMPLOS, LINGUAGENS, NOMES_LINGUAGENS, CODIGOS, CODIGO_PADRAO, IDS_EXEMPLOS: IDS, exemplosDe };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Object.assign(raiz, api);
})(typeof window !== "undefined" ? window : globalThis);
