import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scanner import analisar_lexico
from parser import analisar_sintatico
from semantico import analisar_semantico


def analisar(codigo):
    lex = analisar_lexico(codigo)
    assert lex["sucesso"]
    sint = analisar_sintatico(lex["tokens"])
    assert sint["sucesso"]
    return analisar_semantico(sint["ast"])


def test_variaveis_declaradas_e_tipos_inferidos():
    r = analisar("x = 10\ny = x + 2.5\nprint(y)")
    assert r["sucesso"]
    assert [(s["nome"], s["tipo"]) for s in r["tabela_simbolos"]] == [("x", "int"), ("y", "float")]
    assert r["tabela_simbolos"][0]["usado"] is True


def test_identificador_nao_declarado():
    r = analisar("total = x + 5")
    assert not r["sucesso"]
    assert r["erros"][0]["regra"] == "IDENTIFICADOR_NAO_DECLARADO"
    assert r["erros"][0]["linha"] == 1


def test_atribuicao_com_tipo_incompativel():
    r = analisar('x = 10\nx = "texto"')
    assert not r["sucesso"]
    assert any(e["regra"] == "ATRIBUICAO_TIPO_INCOMPATIVEL" for e in r["erros"])


def test_operador_aritmetico_com_string_incompativel():
    r = analisar('x = "texto" - 2')
    assert not r["sucesso"]
    assert any(e["regra"] == "OPERANDOS_INCOMPATIVEIS" for e in r["erros"])


def test_soma_de_strings_e_permitida_no_subconjunto():
    assert analisar('x = "a" + "b"')["sucesso"]


def test_programa_vazio_nao_cria_simbolos():
    r = analisar_lexico("")
    sint = analisar_sintatico(r["tokens"])
    sem = analisar_semantico(sint["ast"])
    assert sem["sucesso"] and sem["tabela_simbolos"] == []
