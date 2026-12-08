"""Parser descendente recursivo do simulador (Python, C, Java, C++ e C#).

Python: cada instrução ocupa uma linha (atribuição ou ``print(...)``).
Família C: instruções terminadas por ``;`` (diretiva ``#include``, declaração com
tipo, atribuição e chamada da saída padrão da linguagem).

As expressões são as mesmas em todas as linguagens: literais, identificadores,
parênteses, ``+``/``-`` unários e ``* / %`` e ``+ -`` binários com a precedência usual.

O parser consome os tokens do scanner, sem uma segunda análise léxica. Cada erro
traz a mensagem em português, ``codigo`` e ``params``: a interface usa estes dois
últimos para exibir o erro no idioma escolhido.
"""
from ast_nodes import NoAST
from linguagens import ESTILO_LINHA, ID_PADRAO, obter_linguagem

# Chaves de "esperado" que a interface sabe traduzir; qualquer outro valor é um símbolo.
CHAVES_EXPRESSAO = ["literal", "identificador", "("]
_TIPOS_NOME = ("IDENTIFICADOR", "PALAVRA_RESERVADA")


class ErroSintatico(Exception):
    def __init__(self, mensagem, linha, coluna, esperado=None, encontrado=None, codigo="", params=None):
        super().__init__(mensagem)
        self.mensagem = mensagem
        self.linha = linha
        self.coluna = coluna
        self.esperado = esperado or []
        self.encontrado = encontrado
        self.codigo = codigo
        self.params = params or {}


class ParserLinha:
    """Analisa UMA instrução (uma linha em Python; um trecho até ';' na família C)."""

    def __init__(self, tokens, linguagem=None):
        self.tokens = tokens
        self.pos = 0
        self.lang = linguagem if linguagem is not None else obter_linguagem(ID_PADRAO)

    # ------------------------------------------------------------ utilidades
    def atual(self):
        return self.tokens[self.pos] if self.pos < len(self.tokens) else None

    def _posicao_fim(self):
        if self.tokens:
            ultimo = self.tokens[-1]
            return ultimo["linha"], ultimo["coluna"] + len(ultimo["lexema"])
        return 1, 1

    def _fim_inesperado(self, descricao, esperado, chaves, linha=None, coluna=None):
        if linha is None:
            linha, coluna = self._posicao_fim()
        return ErroSintatico(
            f"Fim inesperado da instrução: era esperado {descricao}.",
            linha, coluna, esperado, None, "fim_inesperado", {"esperado": chaves},
        )

    def consumir(self, lexema=None, esperado=None, chaves=None):
        token = self.atual()
        if token is None:
            descricao = f"'{lexema}'" if lexema else (esperado or "mais um elemento")
            raise self._fim_inesperado(
                descricao, [lexema or esperado or "expressão"],
                [lexema] if lexema else list(chaves or CHAVES_EXPRESSAO),
            )
        if lexema is not None and token["lexema"] != lexema:
            anterior = self.tokens[self.pos - 1] if self.pos > 0 else None
            if lexema == ";" and anterior and token["linha"] > anterior["linha"]:
                # O ';' faltou no fim de uma linha: aponta o fim dela, como fazem os compiladores.
                raise self._fim_inesperado(
                    "';'", [";"], [";"], anterior["linha"], anterior["coluna"] + len(anterior["lexema"]),
                )
            raise ErroSintatico(
                f"Era esperado '{lexema}', mas foi encontrado '{token['lexema']}'.",
                token["linha"], token["coluna"], [lexema], token["lexema"],
                "esperado_encontrado", {"esperado": [lexema], "encontrado": token["lexema"]},
            )
        self.pos += 1
        return token

    @staticmethod
    def no(tipo, valor, filhos, inicio, fim=None):
        fim = fim or inicio
        return NoAST(
            tipo, valor, filhos, inicio["linha"], inicio["coluna"],
            fim["linha"], fim["coluna"] + len(fim["lexema"]),
        )

    # ------------------------------------------------------------ expressões
    def primario(self):
        token = self.atual()
        if token is None:
            self.consumir(esperado="literal, identificador ou '('")
        if token["lexema"] == "(" and token["tipo"] == "DELIMITADOR":
            inicio = self.consumir("(")
            expressao = self.expressao()
            fim = self.consumir(")")
            # Parênteses organizam a expressão, mas não criam nó próprio na AST.
            expressao.linha = inicio["linha"]
            expressao.coluna = inicio["coluna"]
            expressao.linha_fim = fim["linha"]
            expressao.coluna_fim = fim["coluna"] + 1
            return expressao
        if token["tipo"].startswith("LITERAL_"):
            self.consumir()
            return self.no("Literal", token["lexema"], [], token)
        if token["tipo"] == "IDENTIFICADOR":
            self.consumir()
            return self.no("Identificador", token["lexema"], [], token)
        if token["tipo"] == "PALAVRA_RESERVADA":
            raise ErroSintatico(
                f"A palavra reservada '{token['lexema']}' não faz parte das expressões deste subconjunto: "
                "era esperado um literal, identificador ou '('.",
                token["linha"], token["coluna"],
                ["literal", "identificador", "("], token["lexema"],
                "reservada_em_expressao", {"encontrado": token["lexema"]},
            )
        raise ErroSintatico(
            f"Era esperado um literal, identificador ou '(', mas foi encontrado '{token['lexema']}'.",
            token["linha"], token["coluna"],
            ["literal", "identificador", "("], token["lexema"],
            "esperado_encontrado", {"esperado": list(CHAVES_EXPRESSAO), "encontrado": token["lexema"]},
        )

    def fator(self):
        token = self.atual()
        if token and token["tipo"] == "OPERADOR" and token["lexema"] in ("+", "-"):
            operador = self.consumir()
            filho = self.fator()
            return NoAST("Unario", operador["lexema"], [filho],
                         operador["linha"], operador["coluna"],
                         filho.linha_fim, filho.coluna_fim)
        return self.primario()

    def termo(self):
        no = self.fator()
        while self.atual() and self.atual()["tipo"] == "OPERADOR" and self.atual()["lexema"] in ("*", "/", "%"):
            operador = self.consumir()
            direita = self.fator()
            no = NoAST("Binaria", operador["lexema"], [no, direita],
                       no.linha, no.coluna, direita.linha_fim, direita.coluna_fim)
        return no

    def expressao(self):
        no = self.termo()
        while self.atual() and self.atual()["tipo"] == "OPERADOR" and self.atual()["lexema"] in ("+", "-"):
            operador = self.consumir()
            direita = self.termo()
            no = NoAST("Binaria", operador["lexema"], [no, direita],
                       no.linha, no.coluna, direita.linha_fim, direita.coluna_fim)
        return no

    def _argumentos(self):
        argumentos = []
        if self.atual() and self.atual()["lexema"] != ")":
            argumentos.append(self.expressao())
            while self.atual() and self.atual()["lexema"] == ",":
                self.consumir(",")
                argumentos.append(self.expressao())
        return argumentos

    # ------------------------------------------------------------ erros de início de instrução
    @property
    def _saida_principal(self):
        return next(iter(self.lang.saidas))

    def _esperado_inicio(self):
        if self.lang.declara_tipos:
            return ["tipo", "identificador", self._saida_principal]
        return ["identificador", self._saida_principal]

    def _erro_palavra_reservada_inicio(self, token):
        saida = self._saida_principal
        if self.lang.declara_tipos:
            esperado_txt = f"um tipo (declaração), um nome de variável (atribuição) ou '{saida}'"
        else:
            esperado_txt = f"um nome de variável (atribuição) ou '{saida}'"
        return ErroSintatico(
            f"'{token['lexema']}' é palavra reservada {'do' if self.lang.id == 'python' else 'de'} "
            f"{self.lang.nome} e não pode iniciar uma instrução neste subconjunto: era esperado {esperado_txt}.",
            token["linha"], token["coluna"], self._esperado_inicio(), token["lexema"],
            "reservada_inicio",
            {"encontrado": token["lexema"], "linguagem": self.lang.nome, "saida": saida,
             "declara": self.lang.declara_tipos},
        )

    def _erro_instrucao_desconhecida(self, token):
        saida = self._saida_principal
        if self.lang.declara_tipos:
            esperado_txt = f"uma declaração, atribuição ou chamada de '{saida}'"
        else:
            esperado_txt = f"uma atribuição ou chamada de '{saida}'"
        return ErroSintatico(
            f"Instrução não reconhecida: era esperado {esperado_txt}, mas foi encontrado '{token['lexema']}'.",
            token["linha"], token["coluna"], self._esperado_inicio(), token["lexema"],
            "instrucao_nao_reconhecida",
            {"encontrado": token["lexema"], "saida": saida, "declara": self.lang.declara_tipos},
        )

    # ------------------------------------------------------------ instruções
    def instrucao(self):
        """Devolve a lista de nós da instrução (vazia para instrução vazia)."""
        if self.atual() is None:
            return []
        if self.lang.estilo == ESTILO_LINHA:
            return self._instrucao_linha()
        return self._instrucao_ponto_virgula()

    def _instrucao_linha(self):
        """Python: atribuição ou print(...), uma por linha."""
        primeiro = self.atual()
        if primeiro["lexema"] in self.lang.saidas:
            inicio = self.consumir(primeiro["lexema"])
            self.consumir("(")
            argumentos = self._argumentos()
            fim = self.consumir(")")
            return [self.no("Chamada", inicio["lexema"], argumentos, inicio, fim)]
        if primeiro["tipo"] == "IDENTIFICADOR":
            return [self._atribuicao()]
        if primeiro["tipo"] == "PALAVRA_RESERVADA":
            raise self._erro_palavra_reservada_inicio(primeiro)
        raise self._erro_instrucao_desconhecida(primeiro)

    def _atribuicao(self):
        nome = self.consumir()
        self.consumir("=", esperado="operador de atribuição '='")
        expressao = self.expressao()
        return NoAST("Atribuicao", nome["lexema"], [expressao],
                     nome["linha"], nome["coluna"],
                     expressao.linha_fim, expressao.coluna_fim)

    # ---- família C
    def _nome_qualificado_em(self, pos):
        """Lê ``a.b.c`` (ou ``a::b``) a partir de ``pos``: devolve (nome, posição seguinte) ou None."""
        t = self.tokens
        if pos >= len(t) or t[pos]["tipo"] not in _TIPOS_NOME:
            return None
        nome = t[pos]["lexema"]
        pos += 1
        while (pos + 1 < len(t) and t[pos]["lexema"] in self.lang.separadores_qualificados
               and t[pos + 1]["tipo"] in _TIPOS_NOME):
            nome += t[pos]["lexema"] + t[pos + 1]["lexema"]
            pos += 2
        return nome, pos

    def _ler_tipo(self):
        """Se a instrução começa por um tipo, devolve (palavras, posição seguinte); senão None."""
        pos, palavras = self.pos, []
        while True:
            lido = self._nome_qualificado_em(pos)
            if not lido or not (lido[0] in self.lang.tipos or lido[0] in self.lang.modificadores):
                break
            palavras.append(lido[0])
            pos = lido[1]
        return (palavras, pos) if palavras else None

    def _instrucao_ponto_virgula(self):
        primeiro = self.atual()
        if primeiro["tipo"] == "DIRETIVA":
            self.consumir()
            return [self.no("Diretiva", primeiro["lexema"], [], primeiro)]
        if primeiro["tipo"] == "DELIMITADOR" and primeiro["lexema"] == ";":
            self.consumir(";")  # instrução vazia
            return []

        if primeiro["lexema"] in self.lang.importacoes and primeiro["tipo"] == "PALAVRA_RESERVADA":
            return self._importacao()

        tipo = self._ler_tipo()
        if tipo:
            return self._declaracao(*tipo)

        lido = self._nome_qualificado_em(self.pos)
        if lido and lido[0] in self.lang.saidas:
            return self._saida(lido[0], lido[1], self.lang.saidas[lido[0]])

        if primeiro["tipo"] == "IDENTIFICADOR":
            no = self._atribuicao()
            self.consumir(";")
            return [no]
        if primeiro["tipo"] == "PALAVRA_RESERVADA":
            raise self._erro_palavra_reservada_inicio(primeiro)
        raise self._erro_instrucao_desconhecida(primeiro)

    def _importacao(self):
        """``using namespace std;`` / ``using System;`` / ``import java.util.*;`` (vira um nó Diretiva)."""
        inicio = self.consumir()
        partes, ultimo = [inicio["lexema"]], inicio
        while self.atual():
            t = self.atual()
            nome = t["tipo"] in _TIPOS_NOME
            if not (nome or t["lexema"] in (".", "::", "*")):
                break
            if nome and partes[-1] not in (".", "::", "*") and len(partes) > 0:
                partes.append(" ")
            partes.append(t["lexema"])
            ultimo = self.consumir()
        if len(partes) == 1:
            token = self.atual()
            if token is None:
                raise self._fim_inesperado("um nome", ["identificador"], ["identificador"])
            raise ErroSintatico(
                f"Era esperado um nome após '{inicio['lexema']}', mas foi encontrado '{token['lexema']}'.",
                token["linha"], token["coluna"], ["identificador"], token["lexema"],
                "esperado_encontrado", {"esperado": ["identificador"], "encontrado": token["lexema"]},
            )
        self.consumir(";")
        return [self.no("Diretiva", "".join(partes), [], inicio, ultimo)]

    def _declaracao(self, palavras, pos_apos_tipo):
        """``[modificadores] tipo nome [= expressão] {, nome [= expressão]} ;``"""
        inicio = self.atual()
        ultimo_do_tipo = self.tokens[pos_apos_tipo - 1]
        if not any(p in self.lang.tipos for p in palavras):
            # Só modificadores (ex.: "const x = 1;"): falta o tipo.
            self.pos = pos_apos_tipo
            token = self.atual()
            if token is None:
                raise self._fim_inesperado("um tipo", ["tipo"], ["tipo"])
            raise ErroSintatico(
                f"Era esperado um tipo, mas foi encontrado '{token['lexema']}'.",
                token["linha"], token["coluna"], ["tipo"], token["lexema"],
                "esperado_encontrado", {"esperado": ["tipo"], "encontrado": token["lexema"]},
            )
        nome_tipo = " ".join(palavras)
        self.pos = pos_apos_tipo
        nos = []
        while True:
            ident = self.atual()
            if ident is None:
                raise self._fim_inesperado("um nome de variável", ["identificador"], ["identificador"])
            if ident["tipo"] != "IDENTIFICADOR":
                raise ErroSintatico(
                    f"Era esperado um nome de variável após o tipo '{nome_tipo}', "
                    f"mas foi encontrado '{ident['lexema']}'.",
                    ident["linha"], ident["coluna"], ["identificador"], ident["lexema"],
                    "esperado_encontrado", {"esperado": ["identificador"], "encontrado": ident["lexema"]},
                )
            self.consumir()
            filhos = [self.no("Tipo", nome_tipo, [], inicio, ultimo_do_tipo)]
            fim_l, fim_c = ident["linha"], ident["coluna"] + len(ident["lexema"])
            if self.atual() and self.atual()["lexema"] == "=":
                self.consumir("=")
                expressao = self.expressao()
                filhos.append(expressao)
                fim_l, fim_c = expressao.linha_fim, expressao.coluna_fim
            nos.append(NoAST("Declaracao", ident["lexema"], filhos,
                             inicio["linha"], inicio["coluna"], fim_l, fim_c))
            if self.atual() and self.atual()["lexema"] == ",":
                self.consumir(",")
                continue
            break
        self.consumir(";")
        return nos

    def _item_fluxo(self):
        lido = self._nome_qualificado_em(self.pos)
        if lido and lido[0] in self.lang.manipuladores:
            inicio, fim = self.atual(), self.tokens[lido[1] - 1]
            self.pos = lido[1]
            return self.no("Identificador", lido[0], [], inicio, fim)
        return self.expressao()

    def _saida(self, nome, pos_apos_nome, forma):
        """``printf(...);`` / ``System.out.println(...);`` ou ``std::cout << ... ;``"""
        inicio = self.atual()
        self.pos = pos_apos_nome
        if forma == "chamada":
            self.consumir("(")
            argumentos = self._argumentos()
            fim = self.consumir(")")
            no = self.no("Chamada", nome, argumentos, inicio, fim)
        else:
            self.consumir("<<")
            argumentos = [self._item_fluxo()]
            while self.atual() and self.atual()["lexema"] == "<<":
                self.consumir("<<")
                argumentos.append(self._item_fluxo())
            ultimo = argumentos[-1]
            no = NoAST("Chamada", nome, argumentos, inicio["linha"], inicio["coluna"],
                       ultimo.linha_fim, ultimo.coluna_fim)
        self.consumir(";")
        return [no]


def _agrupar_por_linha(tokens):
    """Como o scanner não emite quebras de linha, as linhas originais separam as instruções."""
    por_linha = {}
    for token in tokens:
        por_linha.setdefault(token["linha"], []).append(token)
    return [por_linha[n] for n in sorted(por_linha)]


def _agrupar_por_terminador(tokens):
    """Família C: cada instrução termina em ';'. Diretivas (#include) ocupam a linha toda."""
    grupos, atual = [], []
    for token in tokens:
        if token["tipo"] == "DIRETIVA":
            if atual:
                grupos.append(atual)
                atual = []
            grupos.append([token])
            continue
        atual.append(token)
        if token["tipo"] == "DELIMITADOR" and token["lexema"] == ";":
            grupos.append(atual)
            atual = []
    if atual:
        grupos.append(atual)  # última instrução sem ';'
    return grupos


def analisar_sintatico(tokens, linguagem=ID_PADRAO):
    """Retorna AST somente quando todas as instruções forem sintaticamente válidas.

    A recuperação é feita por instrução: um erro não impede o diagnóstico das
    seguintes (por linha em Python; por ';' nas demais linguagens).
    """
    lang = obter_linguagem(linguagem)
    grupos = _agrupar_por_linha(tokens) if lang.estilo == ESTILO_LINHA else _agrupar_por_terminador(tokens)

    nos, erros = [], []
    for grupo in grupos:
        parser = ParserLinha(grupo, lang)
        try:
            novos = parser.instrucao()
            if parser.atual():
                token = parser.atual()
                raise ErroSintatico(
                    f"Token inesperado '{token['lexema']}' após o fim da instrução.",
                    token["linha"], token["coluna"], ["fim da instrução"], token["lexema"],
                    "token_apos_fim", {"encontrado": token["lexema"]},
                )
            nos.extend(novos)
        except ErroSintatico as exc:
            erros.append({
                "tipo": "ERRO_SINTATICO",
                "mensagem": exc.mensagem,
                "linha": exc.linha,
                "coluna": exc.coluna,
                "esperado": exc.esperado,
                "encontrado": exc.encontrado,
                "codigo": exc.codigo,
                "params": exc.params,
            })

    if erros:
        return {"sucesso": False, "erros": erros, "ast": None}

    ultimo = nos[-1] if nos else None
    arvore = NoAST("Programa", None, nos, 1, 1,
                   ultimo.linha_fim if ultimo else None,
                   ultimo.coluna_fim if ultimo else None).para_dict()
    return {"sucesso": True, "erros": [], "ast": arvore}
