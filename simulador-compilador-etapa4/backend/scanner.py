"""Scanner léxico do simulador (Python, C, Java, C++ e C#).

O scanner é genérico: palavras reservadas, operadores, comentários e literais vêm
da descrição da linguagem em ``linguagens.py``. Cada erro léxico traz, além da
mensagem em português, um ``codigo`` e ``params`` para que a interface o exiba no
idioma escolhido pelo estudante.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict, field

from linguagens import ID_PADRAO, obter_linguagem


@dataclass
class Token:
    tipo: str
    lexema: str
    linha: int
    coluna: int

    def para_dict(self):
        return asdict(self)


@dataclass
class ErroLexico:
    tipo: str
    lexema: str
    linha: int
    coluna: int
    mensagem: str
    codigo: str = ""
    params: dict = field(default_factory=dict)

    def para_dict(self):
        return asdict(self)


_ESCAPE = set("abfnrtv\\'\"")
_ESCAPE_CARACTERE_LONGO = set("xuU0123456789N")


def _caractere_valido(lexema: str) -> bool:
    """Literal de caractere ('a', '\\n', '\\u0041'): exatamente um caractere ou um escape."""
    conteudo = lexema[1:-1]
    if len(conteudo) == 1:
        return conteudo != "\\"
    return len(conteudo) >= 2 and conteudo[0] == "\\" and (
        len(conteudo) == 2 or conteudo[1] in _ESCAPE_CARACTERE_LONGO
    )


def analisar_lexico(codigo: str, linguagem: str = ID_PADRAO) -> dict:
    """Tokeniza o código e acumula erros léxicos sem interromper a leitura."""
    lang = obter_linguagem(linguagem)
    tokens: list[Token] = []
    erros: list[ErroLexico] = []
    i, linha, coluna = 0, 1, 1
    n = len(codigo)

    def avancar():
        nonlocal i, linha, coluna
        c = codigo[i]
        i += 1
        if c == "\n":
            linha += 1
            coluna = 1
        else:
            coluna += 1
        return c

    def erro(lexema, l, c, mensagem, cod, params=None):
        erros.append(ErroLexico("ERRO_LEXICO", lexema, l, c, mensagem, cod, params or {}))

    while i < n:
        c = codigo[i]
        if c in " \t\r\f\v":
            avancar()
            continue
        if c == "\n":
            avancar()
            continue

        # Comentário de linha (# em Python, // nas demais).
        if codigo.startswith(lang.comentario_linha, i):
            while i < n and codigo[i] != "\n":
                avancar()
            continue

        # Comentário de bloco /* ... */ (família C).
        if lang.comentario_bloco and codigo.startswith(lang.comentario_bloco[0], i):
            abre, fecha = lang.comentario_bloco
            ini_l, ini_c = linha, coluna
            for _ in abre:
                avancar()
            while i < n and not codigo.startswith(fecha, i):
                avancar()
            if i >= n:
                erro(abre, ini_l, ini_c,
                     "Comentário de bloco não terminado antes do fim do arquivo.",
                     "comentario_nao_terminado")
            else:
                for _ in fecha:
                    avancar()
            continue

        inicio_i, inicio_l, inicio_c = i, linha, coluna

        # Diretiva do pré-processador (#include ...), só no início da linha.
        if lang.diretivas and c == "#" and not (tokens and tokens[-1].linha == linha):
            while i < n and codigo[i] != "\n":
                avancar()
            texto = codigo[inicio_i:i]
            cortes = [p for p in (texto.find("//"), texto.find("/*")) if p >= 0]
            lexema = (texto[:min(cortes)] if cortes else texto).rstrip()
            tokens.append(Token("DIRETIVA", lexema, inicio_l, inicio_c))
            continue

        # Identificadores e palavras reservadas.
        if c == "_" or c.isalpha():
            avancar()
            while i < n and (codigo[i] == "_" or codigo[i].isalnum()):
                avancar()
            lexema = codigo[inicio_i:i]
            tipo = "PALAVRA_RESERVADA" if lexema in lang.palavras_reservadas else "IDENTIFICADOR"
            tokens.append(Token(tipo, lexema, inicio_l, inicio_c))
            continue

        # Literais numéricos: inteiros, reais decimais e, na família C, hexadecimais e sufixos.
        if c.isdigit():
            tipo = "LITERAL_INTEIRO"
            hexa = lang.hexadecimal and c == "0" and i + 1 < n and codigo[i + 1] in "xX"
            if hexa:
                avancar()
                avancar()
                while i < n and codigo[i] in "0123456789abcdefABCDEF":
                    avancar()
                digitos_hex = i - inicio_i - 2
            else:
                while i < n and codigo[i].isdigit():
                    avancar()
                if i < n and codigo[i] == "." and i + 1 < n and codigo[i + 1].isdigit():
                    avancar()
                    while i < n and codigo[i].isdigit():
                        avancar()
                    tipo = "LITERAL_REAL"
            # Sufixo de tipo (10L, 1.5f, 3u): só vale se terminar o literal.
            if lang.sufixos_numericos:
                j = i
                while j < n and codigo[j] in lang.sufixos_numericos:
                    j += 1
                if j > i and not (j < n and (codigo[j].isalnum() or codigo[j] == "_")):
                    sufixo = codigo[i:j]
                    if not hexa and any(s in "fFdDmM" for s in sufixo):
                        tipo = "LITERAL_REAL"
                    while i < j:
                        avancar()
            # Dígitos seguidos de letras (ou 0x sem dígitos) formam um literal malformado.
            malformado = (i < n and (codigo[i].isalpha() or codigo[i] == "_")) or (hexa and digitos_hex == 0)
            if malformado:
                while i < n and (codigo[i].isalnum() or codigo[i] == "_"):
                    avancar()
                lexema = codigo[inicio_i:i]
                erro(lexema, inicio_l, inicio_c, f"Literal numérico malformado: '{lexema}'.",
                     "literal_numerico_malformado", {"lexema": lexema})
            else:
                lexema = codigo[inicio_i:i]
                tokens.append(Token(tipo, lexema, inicio_l, inicio_c))
            continue

        # Strings e (na família C) caracteres. Os escapes são lidos, mas não decodificados.
        if c in lang.aspas:
            aspas = c
            tipo_literal = lang.aspas[c]
            eh_caractere = tipo_literal == "LITERAL_CARACTERE"
            avancar()
            fechado = False
            while i < n:
                atual = codigo[i]
                if atual == aspas:
                    avancar()
                    fechado = True
                    break
                if atual == "\n":
                    break
                if atual == "\\":
                    avancar()
                    if i >= n or codigo[i] == "\n":
                        break
                    escape = codigo[i]
                    if escape not in _ESCAPE and not escape.isdigit() and escape not in "xuUN":
                        # Continua lendo o literal, mas registra o escape inválido.
                        erro("\\" + escape, linha, coluna, f"Sequência de escape inválida: '\\{escape}'.",
                             "escape_invalido", {"escape": "\\" + escape})
                    avancar()
                    continue
                avancar()
            lexema = codigo[inicio_i:i]
            if not fechado:
                if eh_caractere:
                    erro(lexema, inicio_l, inicio_c,
                         "Literal de caractere não terminado antes do fim da linha ou do arquivo.",
                         "caractere_nao_terminado")
                else:
                    erro(lexema, inicio_l, inicio_c,
                         "Literal de string não terminado antes do fim da linha ou do arquivo.",
                         "string_nao_terminada")
            elif eh_caractere and not _caractere_valido(lexema):
                erro(lexema, inicio_l, inicio_c,
                     f"Literal de caractere inválido: {lexema}. Use exatamente um caractere entre aspas simples.",
                     "caractere_invalido", {"lexema": lexema})
            else:
                tokens.append(Token(tipo_literal, lexema, inicio_l, inicio_c))
            continue

        # Operadores: o mais longo primeiro.
        operador = next((op for op in lang.operadores if codigo.startswith(op, i)), None)
        if operador:
            for _ in operador:
                avancar()
            tokens.append(Token("OPERADOR", operador, inicio_l, inicio_c))
            continue

        if c in lang.delimitadores:
            avancar()
            tokens.append(Token("DELIMITADOR", c, inicio_l, inicio_c))
            continue

        avancar()
        erro(c, inicio_l, inicio_c,
             f"Caractere não reconhecido: '{c}'. Verifique se ele faz parte do subconjunto suportado.",
             "caractere_nao_reconhecido", {"caractere": c})

    return {
        "sucesso": len(erros) == 0,
        "tokens": [t.para_dict() for t in tokens],
        "erros": [e.para_dict() for e in erros],
    }
