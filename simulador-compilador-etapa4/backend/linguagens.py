"""Linguagens de programação aceitas pelo simulador.

Cada linguagem é descrita por dados (palavras reservadas, operadores, comentários,
tipos, funções de saída...). O scanner e o parser são genéricos e consultam esta
descrição; por isso, incluir uma nova linguagem é, na maior parte, acrescentar uma
entrada em ``LINGUAGENS``.

As cinco linguagens atuais são as cinco primeiras do índice TIOBE de novembro de
2026: Python, C, Java, C++ e C#.

Subconjunto reconhecido (igual em todas, adaptado à sintaxe de cada uma):
declaração de variável com tipo (exceto Python), atribuição simples, chamada da
função de saída padrão, diretivas de importação (``#include``, ``using``,
``import``) e expressões aritméticas com ``+ - * / %``, parênteses e operadores
unários ``+`` e ``-``.
"""
from __future__ import annotations

import keyword
from dataclasses import dataclass

ID_PADRAO = "python"

ESTILO_LINHA = "linha"                  # uma instrução por linha (Python)
ESTILO_PONTO_VIRGULA = "ponto_virgula"  # instruções terminadas por ';' (família C)


class LinguagemDesconhecida(ValueError):
    """O identificador de linguagem recebido não existe em ``LINGUAGENS``."""


@dataclass(frozen=True)
class Linguagem:
    id: str
    nome: str
    estilo: str
    palavras_reservadas: frozenset
    operadores: tuple                      # do mais longo para o mais curto
    delimitadores: frozenset
    comentario_linha: str
    comentario_bloco: tuple | None
    aspas: dict                            # caractere de aspas -> tipo do token literal
    saidas: dict                           # nome qualificado -> "chamada" | "fluxo"
    separadores_qualificados: tuple = (".",)
    tipos: frozenset = frozenset()         # tipos usados em declarações
    modificadores: frozenset = frozenset() # const, final, static...
    manipuladores: frozenset = frozenset() # std::endl (só nos fluxos de saída)
    diretivas: bool = False                # linhas '#include ...'
    importacoes: frozenset = frozenset()   # using namespace std; / using System; / import java.util.*;
    hexadecimal: bool = False
    sufixos_numericos: str = ""

    @property
    def declara_tipos(self) -> bool:
        return bool(self.tipos)


def _ordenar(operadores):
    """Mais longo primeiro (a ordem relativa dos de mesmo tamanho é mantida)."""
    return tuple(sorted(operadores, key=lambda op: -len(op)))


# ---------------------------------------------------------------- Python
_PYTHON_OPERADORES = (
    "**=", "//=", ">>=", "<<=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=",
    "==", "!=", "<=", ">=", "**", "//", "<<", ">>",
    "+", "-", "*", "/", "%", "=", "<", ">", "&", "|", "^", "~",
)

PYTHON = Linguagem(
    id="python",
    nome="Python",
    estilo=ESTILO_LINHA,
    palavras_reservadas=frozenset(keyword.kwlist) | {"True", "False", "None"},
    operadores=_PYTHON_OPERADORES,
    delimitadores=frozenset("()[]{}.,:;"),
    comentario_linha="#",
    comentario_bloco=None,
    aspas={"'": "LITERAL_STRING", '"': "LITERAL_STRING"},
    saidas={"print": "chamada"},
)

# ---------------------------------------------------------------- família C
_DELIM_C = frozenset("()[]{}.,:;")

C = Linguagem(
    id="c",
    nome="C",
    estilo=ESTILO_PONTO_VIRGULA,
    palavras_reservadas=frozenset("""
        auto break case char const continue default do double else enum extern float for goto
        if inline int long register restrict return short signed sizeof static struct switch
        typedef union unsigned void volatile while
        _Alignas _Alignof _Atomic _Bool _Complex _Generic _Imaginary _Noreturn _Static_assert
        _Thread_local
    """.split()),
    operadores=_ordenar((
        "<<=", ">>=", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=",
        "==", "!=", "<=", ">=", "&&", "||", "<<", ">>", "->",
        "+", "-", "*", "/", "%", "=", "<", ">", "!", "&", "|", "^", "~", "?",
    )),
    delimitadores=_DELIM_C,
    comentario_linha="//",
    comentario_bloco=("/*", "*/"),
    aspas={'"': "LITERAL_STRING", "'": "LITERAL_CARACTERE"},
    saidas={"printf": "chamada", "puts": "chamada"},
    tipos=frozenset({"int", "long", "short", "char", "float", "double", "signed", "unsigned"}),
    modificadores=frozenset({"const", "static", "volatile", "register", "extern"}),
    diretivas=True,
    hexadecimal=True,
    sufixos_numericos="uUlLfF",
)

CPP = Linguagem(
    id="cpp",
    nome="C++",
    estilo=ESTILO_PONTO_VIRGULA,
    palavras_reservadas=frozenset("""
        alignas alignof and and_eq asm auto bitand bitor bool break case catch char char8_t
        char16_t char32_t class compl concept const consteval constexpr constinit const_cast
        continue co_await co_return co_yield decltype default delete do double dynamic_cast else
        enum explicit export extern false float for friend goto if inline int long mutable
        namespace new noexcept not not_eq nullptr operator or or_eq private protected public
        register reinterpret_cast requires return short signed sizeof static static_assert
        static_cast struct switch template this thread_local throw true try typedef typeid
        typename union unsigned using virtual void volatile wchar_t while xor xor_eq
    """.split()),
    operadores=_ordenar((
        "<<=", ">>=", "->*", "<=>", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=",
        "==", "!=", "<=", ">=", "&&", "||", "<<", ">>", "->", "::",
        "+", "-", "*", "/", "%", "=", "<", ">", "!", "&", "|", "^", "~", "?",
    )),
    delimitadores=_DELIM_C,
    comentario_linha="//",
    comentario_bloco=("/*", "*/"),
    aspas={'"': "LITERAL_STRING", "'": "LITERAL_CARACTERE"},
    saidas={"printf": "chamada", "puts": "chamada", "std::cout": "fluxo", "cout": "fluxo"},
    separadores_qualificados=("::",),
    tipos=frozenset({"int", "long", "short", "char", "float", "double", "signed", "unsigned",
                     "auto", "string", "std::string"}),
    modificadores=frozenset({"const", "static", "volatile", "register", "extern", "constexpr"}),
    manipuladores=frozenset({"std::endl", "endl"}),
    diretivas=True,
    importacoes=frozenset({"using"}),
    hexadecimal=True,
    sufixos_numericos="uUlLfF",
)

JAVA = Linguagem(
    id="java",
    nome="Java",
    estilo=ESTILO_PONTO_VIRGULA,
    palavras_reservadas=frozenset("""
        abstract assert boolean break byte case catch char class const continue default do
        double else enum extends final finally float for goto if implements import instanceof
        int interface long native new package private protected public return short static
        strictfp super switch synchronized this throw throws transient try void volatile while
        true false null
    """.split()),
    operadores=_ordenar((
        ">>>=", "<<=", ">>=", ">>>", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=",
        "==", "!=", "<=", ">=", "&&", "||", "<<", ">>", "->", "::",
        "+", "-", "*", "/", "%", "=", "<", ">", "!", "&", "|", "^", "~", "?",
    )),
    delimitadores=_DELIM_C,
    comentario_linha="//",
    comentario_bloco=("/*", "*/"),
    aspas={'"': "LITERAL_STRING", "'": "LITERAL_CARACTERE"},
    saidas={"System.out.println": "chamada", "System.out.print": "chamada"},
    tipos=frozenset({"int", "long", "short", "byte", "char", "float", "double", "String", "var"}),
    modificadores=frozenset({"final"}),
    importacoes=frozenset({"import", "package"}),
    hexadecimal=True,
    sufixos_numericos="lLfFdD",
)

CSHARP = Linguagem(
    id="csharp",
    nome="C#",
    estilo=ESTILO_PONTO_VIRGULA,
    palavras_reservadas=frozenset("""
        abstract as base bool break byte case catch char checked class const continue decimal
        default delegate do double else enum event explicit extern false finally fixed float for
        foreach goto if implicit in int interface internal is lock long namespace new null object
        operator out override params private protected public readonly ref return sbyte sealed
        short sizeof stackalloc static string struct switch this throw true try typeof uint ulong
        unchecked unsafe ushort using virtual void volatile while
    """.split()),
    operadores=_ordenar((
        "??=", "<<=", ">>=", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=",
        "==", "!=", "<=", ">=", "&&", "||", "<<", ">>", "->", "=>", "??", "?.", "::",
        "+", "-", "*", "/", "%", "=", "<", ">", "!", "&", "|", "^", "~", "?",
    )),
    delimitadores=_DELIM_C,
    comentario_linha="//",
    comentario_bloco=("/*", "*/"),
    aspas={'"': "LITERAL_STRING", "'": "LITERAL_CARACTERE"},
    saidas={"Console.WriteLine": "chamada", "Console.Write": "chamada"},
    tipos=frozenset({"int", "long", "short", "byte", "sbyte", "uint", "ulong", "ushort",
                     "char", "float", "double", "decimal", "string", "var"}),
    modificadores=frozenset({"const"}),
    importacoes=frozenset({"using"}),
    hexadecimal=True,
    sufixos_numericos="uUlLfFdDmM",
)

# A ordem é a exibida na interface (ranking TIOBE, novembro de 2026).
LINGUAGENS: dict[str, Linguagem] = {l.id: l for l in (PYTHON, C, JAVA, CPP, CSHARP)}


def obter_linguagem(id_linguagem: str | None) -> Linguagem:
    """Devolve a linguagem pelo id; ``None`` significa a linguagem padrão (Python)."""
    chave = ID_PADRAO if id_linguagem is None else id_linguagem
    try:
        return LINGUAGENS[chave]
    except (KeyError, TypeError):
        raise LinguagemDesconhecida(f"Linguagem não suportada: {id_linguagem!r}.") from None


def ids_linguagens() -> list[str]:
    return list(LINGUAGENS)
