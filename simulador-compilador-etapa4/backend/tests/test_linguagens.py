"""Testes do scanner e do parser nas cinco linguagens (Python, C, Java, C++ e C#)."""
import pytest

from linguagens import ID_PADRAO, LINGUAGENS, LinguagemDesconhecida, obter_linguagem
from parser import analisar_sintatico
from scanner import analisar_lexico


def analisar(codigo, linguagem):
    lexico = analisar_lexico(codigo, linguagem)
    assert lexico["sucesso"], lexico["erros"]
    return analisar_sintatico(lexico["tokens"], linguagem)


def tipos(no):
    return [(f["tipo"], f["valor"]) for f in no["filhos"]]


# ---------- cadastro ----------
def test_cinco_linguagens_na_ordem_do_ranking():
    assert list(LINGUAGENS) == ["python", "c", "java", "cpp", "csharp"]
    assert ID_PADRAO == "python"


def test_linguagem_desconhecida_e_rejeitada_e_none_vale_padrao():
    assert obter_linguagem(None).id == "python"
    with pytest.raises(LinguagemDesconhecida):
        obter_linguagem("ruby")
    with pytest.raises(LinguagemDesconhecida):
        obter_linguagem(["c"])


def test_python_continua_sendo_o_padrao_sem_o_parametro_linguagem():
    r = analisar_lexico("x = 1")
    assert [t["lexema"] for t in r["tokens"]] == ["x", "=", "1"]
    assert analisar_sintatico(r["tokens"])["sucesso"] is True


# ---------- léxico ----------
def test_palavras_reservadas_dependem_da_linguagem():
    assert analisar_lexico("int", "c")["tokens"][0]["tipo"] == "PALAVRA_RESERVADA"
    assert analisar_lexico("int", "python")["tokens"][0]["tipo"] == "IDENTIFICADOR"
    assert analisar_lexico("def", "java")["tokens"][0]["tipo"] == "IDENTIFICADOR"
    assert analisar_lexico("def", "python")["tokens"][0]["tipo"] == "PALAVRA_RESERVADA"
    assert analisar_lexico("string", "csharp")["tokens"][0]["tipo"] == "PALAVRA_RESERVADA"
    assert analisar_lexico("string", "java")["tokens"][0]["tipo"] == "IDENTIFICADOR"
    assert analisar_lexico("namespace", "cpp")["tokens"][0]["tipo"] == "PALAVRA_RESERVADA"


@pytest.mark.parametrize("linguagem", ["c", "java", "cpp", "csharp"])
def test_comentarios_de_linha_e_de_bloco_sao_ignorados(linguagem):
    r = analisar_lexico("int x; // fim\n/* varias\nlinhas */ int y;", linguagem)
    assert r["sucesso"] is True
    assert [t["lexema"] for t in r["tokens"]] == ["int", "x", ";", "int", "y", ";"]
    assert r["tokens"][3]["linha"] == 3


def test_hash_nao_e_comentario_fora_do_python_e_barras_nao_sao_comentario_no_python():
    assert analisar_lexico("# x", "java")["sucesso"] is False
    assert analisar_lexico("x = 4 // 2", "python")["sucesso"] is True  # // é divisão inteira
    assert analisar_lexico("x = 4 // 2", "c")["tokens"][-1]["lexema"] == "4"  # // inicia comentário


def test_comentario_de_bloco_nao_terminado_gera_erro_com_codigo():
    r = analisar_lexico("int x;\n/* aberto", "c")
    assert r["sucesso"] is False
    erro = r["erros"][0]
    assert erro["codigo"] == "comentario_nao_terminado" and (erro["linha"], erro["coluna"]) == (2, 1)


def test_aspas_simples_sao_caractere_na_familia_c_e_string_no_python():
    assert analisar_lexico("'a'", "c")["tokens"][0]["tipo"] == "LITERAL_CARACTERE"
    assert analisar_lexico("'a'", "python")["tokens"][0]["tipo"] == "LITERAL_STRING"
    assert analisar_lexico("'\\n'", "java")["sucesso"] is True
    assert analisar_lexico("'\\u0041'", "csharp")["sucesso"] is True


def test_literal_de_caractere_invalido_e_nao_terminado():
    r = analisar_lexico("char c = 'ab';", "c")
    assert r["erros"][0]["codigo"] == "caractere_invalido"
    assert r["erros"][0]["params"] == {"lexema": "'ab'"}
    assert analisar_lexico("char c = '';", "c")["sucesso"] is False
    assert analisar_lexico("char c = 'a", "c")["erros"][0]["codigo"] == "caractere_nao_terminado"


def test_hexadecimal_e_sufixos_numericos():
    r = analisar_lexico("0xFF 10L 1.5f 3u 7UL 2.0d 1.5m", "csharp")
    assert r["sucesso"] is True
    assert [(t["tipo"], t["lexema"]) for t in r["tokens"]] == [
        ("LITERAL_INTEIRO", "0xFF"), ("LITERAL_INTEIRO", "10L"), ("LITERAL_REAL", "1.5f"),
        ("LITERAL_INTEIRO", "3u"), ("LITERAL_INTEIRO", "7UL"), ("LITERAL_REAL", "2.0d"),
        ("LITERAL_REAL", "1.5m"),
    ]
    assert analisar_lexico("0xFFUL", "c")["tokens"][0]["lexema"] == "0xFFUL"


def test_literais_malformados_na_familia_c():
    assert analisar_lexico("0x", "c")["erros"][0]["codigo"] == "literal_numerico_malformado"
    assert analisar_lexico("123abc", "java")["erros"][0]["codigo"] == "literal_numerico_malformado"
    assert analisar_lexico("10L", "python")["sucesso"] is False  # sem sufixos em Python
    assert analisar_lexico("0x10", "python")["sucesso"] is False


def test_operadores_da_familia_c():
    r = analisar_lexico("a++ && b || !c -> d :: e", "cpp")
    assert [t["lexema"] for t in r["tokens"] if t["tipo"] == "OPERADOR"] == ["++", "&&", "||", "!", "->", "::"]
    assert analisar_lexico("a >>> b", "java")["tokens"][1]["lexema"] == ">>>"
    assert analisar_lexico("a ?? b", "csharp")["tokens"][1]["lexema"] == "??"


def test_diretiva_so_no_inicio_da_linha_e_so_em_c_e_cpp():
    r = analisar_lexico("#include <stdio.h> // io\nint x;", "c")
    assert r["tokens"][0] == {"tipo": "DIRETIVA", "lexema": "#include <stdio.h>", "linha": 1, "coluna": 1}
    assert analisar_lexico("int x; #define A", "c")["sucesso"] is False
    assert analisar_lexico("#include <a>", "java")["sucesso"] is False


def test_erros_lexicos_trazem_codigo_e_params():
    e = analisar_lexico("x = @", "python")["erros"][0]
    assert e["codigo"] == "caractere_nao_reconhecido" and e["params"] == {"caractere": "@"}
    e = analisar_lexico('s = "abc', "python")["erros"][0]
    assert e["codigo"] == "string_nao_terminada"
    e = analisar_lexico('s = "a\\qb"', "python")["erros"][0]
    assert e["codigo"] == "escape_invalido" and e["params"] == {"escape": "\\q"}


def test_interpolacao_e_literal_verbatim_do_csharp_nao_fazem_parte_do_subconjunto():
    assert analisar_lexico('var s = $"a";', "csharp")["sucesso"] is False
    assert analisar_lexico('var s = @"a";', "csharp")["sucesso"] is False


# ---------- sintaxe: declarações e atribuições ----------
@pytest.mark.parametrize("linguagem,tipo", [("c", "int"), ("java", "int"), ("cpp", "int"), ("csharp", "int")])
def test_declaracao_com_inicializador_gera_no_declaracao(linguagem, tipo):
    r = analisar(f"{tipo} x = 10 + 5 * 2;", linguagem)
    assert r["sucesso"] is True
    decl = r["ast"]["filhos"][0]
    assert decl["tipo"] == "Declaracao" and decl["valor"] == "x"
    assert tipos(decl)[0] == ("Tipo", "int")
    expr = decl["filhos"][1]
    assert expr["tipo"] == "Binaria" and expr["valor"] == "+" and expr["filhos"][1]["valor"] == "*"
    assert (decl["linha"], decl["coluna"], decl["linha_fim"], decl["coluna_fim"]) == (1, 1, 1, 19)


def test_declaracao_sem_inicializador_e_com_varios_declaradores():
    r = analisar("int a, b = 2, c;", "c")
    assert [(n["tipo"], n["valor"], len(n["filhos"])) for n in r["ast"]["filhos"]] == [
        ("Declaracao", "a", 1), ("Declaracao", "b", 2), ("Declaracao", "c", 1)]


def test_tipos_com_varias_palavras_e_modificadores():
    r = analisar("const unsigned long long n = 1;\nstatic double d = 2.5;", "c")
    assert [n["filhos"][0]["valor"] for n in r["ast"]["filhos"]] == ["const unsigned long long", "static double"]
    assert analisar("final String s = \"a\";", "java")["ast"]["filhos"][0]["filhos"][0]["valor"] == "final String"
    assert analisar("std::string s = \"a\";\nauto z = 1;", "cpp")["sucesso"] is True
    assert analisar("var v = 3;\nstring t = \"x\";\ndecimal m = 1.5m;", "csharp")["sucesso"] is True


def test_atribuicao_sem_tipo_continua_valida_na_familia_c():
    r = analisar("x = (1 + 2) * 3;", "java")
    assert r["ast"]["filhos"][0]["tipo"] == "Atribuicao"


def test_varias_instrucoes_na_mesma_linha_e_instrucao_vazia():
    r = analisar("int a = 1; int b = 2;;", "c")
    assert [n["valor"] for n in r["ast"]["filhos"]] == ["a", "b"]


def test_instrucao_pode_ocupar_varias_linhas_na_familia_c():
    r = analisar("int total =\n    1 +\n    2;", "java")
    assert r["sucesso"] is True and r["ast"]["filhos"][0]["linha_fim"] == 3


# ---------- sintaxe: saída padrão de cada linguagem ----------
@pytest.mark.parametrize("linguagem,chamada", [
    ("python", "print(x, 1)"),
    ("c", "printf(x, 1);"),
    ("c", "puts(x, 1);"),
    ("java", "System.out.println(x, 1);"),
    ("java", "System.out.print(x, 1);"),
    ("cpp", "printf(x, 1);"),
    ("csharp", "Console.WriteLine(x, 1);"),
    ("csharp", "Console.Write(x, 1);"),
])
def test_chamadas_de_saida(linguagem, chamada):
    r = analisar(chamada, linguagem)
    no = r["ast"]["filhos"][0]
    assert no["tipo"] == "Chamada" and no["valor"] == chamada.split("(")[0]
    assert [f["tipo"] for f in no["filhos"]] == ["Identificador", "Literal"]


def test_cout_encadeia_expressoes_e_manipuladores():
    r = analisar('std::cout << "x=" << (a + 1) << std::endl;\ncout << b;', "cpp")
    primeiro, segundo = r["ast"]["filhos"]
    assert primeiro["valor"] == "std::cout" and primeiro["tipo"] == "Chamada"
    assert tipos(primeiro) == [("Literal", '"x="'), ("Binaria", "+"), ("Identificador", "std::endl")]
    assert segundo["valor"] == "cout" and tipos(segundo) == [("Identificador", "b")]


def test_saida_de_outra_linguagem_nao_e_reconhecida():
    lexico = analisar_lexico('print("oi");', "c")
    r = analisar_sintatico(lexico["tokens"], "c")
    assert r["sucesso"] is False and r["erros"][0]["encontrado"] == "("


# ---------- sintaxe: diretivas e importações ----------
def test_diretivas_e_importacoes_viram_no_diretiva():
    r = analisar("#include <stdio.h>\n#define N 3\nint x = 1;", "c")
    assert tipos(r["ast"]) == [("Diretiva", "#include <stdio.h>"), ("Diretiva", "#define N 3"), ("Declaracao", "x")]
    assert tipos(analisar("using namespace std;", "cpp")["ast"]) == [("Diretiva", "using namespace std")]
    assert tipos(analisar("using System.Linq;", "csharp")["ast"]) == [("Diretiva", "using System.Linq")]
    assert tipos(analisar("import java.util.*;", "java")["ast"]) == [("Diretiva", "import java.util.*")]


def test_importacao_incompleta_gera_erro():
    assert analisar("using ;", "cpp")["sucesso"] is False
    assert analisar("using namespace std", "cpp")["erros"][0]["codigo"] == "fim_inesperado"


# ---------- sintaxe: erros ----------
def test_ponto_e_virgula_ausente_aponta_o_fim_da_linha():
    r = analisar("int x = 10\nint y = 2;", "c")
    assert r["sucesso"] is False and len(r["erros"]) == 1
    e = r["erros"][0]
    assert (e["linha"], e["coluna"]) == (1, 11)
    assert e["codigo"] == "fim_inesperado" and e["params"] == {"esperado": [";"]}


def test_ponto_e_virgula_ausente_no_fim_do_arquivo():
    e = analisar("System.out.println(1)", "java")["erros"][0]
    assert e["codigo"] == "fim_inesperado" and (e["linha"], e["coluna"]) == (1, 22)


def test_token_inesperado_no_lugar_do_ponto_e_virgula():
    e = analisar("int x = 10 20;", "c")["erros"][0]
    assert e["codigo"] == "esperado_encontrado"
    assert e["params"] == {"esperado": [";"], "encontrado": "20"} and e["encontrado"] == "20"


def test_erros_de_declaracao():
    e = analisar("int = 5;", "c")["erros"][0]
    assert e["params"] == {"esperado": ["identificador"], "encontrado": "="} and e["coluna"] == 5
    assert analisar("int", "c")["erros"][0]["codigo"] == "fim_inesperado"
    e = analisar("const x = 1;", "c")["erros"][0]
    assert e["params"]["esperado"] == ["tipo"]
    e = analisar("int x = ;", "java")["erros"][0]
    assert e["params"]["esperado"] == ["literal", "identificador", "("] and e["encontrado"] == ";"


def test_palavra_reservada_no_inicio_traz_linguagem_e_saida_nos_params():
    e = analisar("if (x) ;", "java")["erros"][0]
    assert e["codigo"] == "reservada_inicio"
    assert e["params"] == {"encontrado": "if", "linguagem": "Java", "saida": "System.out.println", "declara": True}
    assert e["esperado"] == ["tipo", "identificador", "System.out.println"]
    assert "palavra reservada de Java" in e["mensagem"]
    py = analisar("if = 3", "python")["erros"][0]
    assert py["params"]["declara"] is False and "palavra reservada do Python" in py["mensagem"]


def test_booleanos_e_blocos_estao_fora_do_subconjunto():
    assert analisar("boolean b = 1;", "java")["erros"][0]["codigo"] == "reservada_inicio"
    assert analisar("int main() { return 0; }", "c")["sucesso"] is False
    assert analisar("int x = true;", "java")["erros"][0]["codigo"] == "reservada_em_expressao"


def test_erros_em_instrucoes_independentes_sao_acumulados():
    r = analisar("int a = ;\nint b = 2;\nint c = 3 +;", "csharp")
    assert [e["linha"] for e in r["erros"]] == [1, 3]


def test_erros_do_python_ganham_codigo_e_params_sem_mudar_a_mensagem():
    e = analisar("x = 10 +", "python")["erros"][0]
    assert e["codigo"] == "fim_inesperado" and e["params"] == {"esperado": ["literal", "identificador", "("]}
    assert e["mensagem"] == "Fim inesperado da instrução: era esperado literal, identificador ou '('."
    e = analisar("print(x", "python")["erros"][0]
    assert e["codigo"] == "fim_inesperado" and e["params"] == {"esperado": [")"]}
    e = analisar("x = 1 2", "python")["erros"][0]
    assert e["codigo"] == "token_apos_fim" and e["params"] == {"encontrado": "2"}
    e = analisar("x = 1 + while", "python")["erros"][0]
    assert e["codigo"] == "reservada_em_expressao"
    e = analisar("5 = x", "python")["erros"][0]
    assert e["codigo"] == "instrucao_nao_reconhecida" and e["params"]["saida"] == "print"


def test_posicoes_da_ast_da_familia_c_coincidem_com_as_dos_tokens():
    codigo = "double media = (a + b) / 2;"
    lexico = analisar_lexico(codigo, "java")
    r = analisar_sintatico(lexico["tokens"], "java")
    decl = r["ast"]["filhos"][0]
    assert (decl["coluna"], decl["coluna_fim"]) == (1, len(codigo) + 1 - 1)
    tipo, expr = decl["filhos"]
    assert (tipo["coluna"], tipo["coluna_fim"]) == (1, 7)
    assert (expr["coluna"], expr["coluna_fim"]) == (16, 27)
    assert expr["filhos"][0]["valor"] == "+"
