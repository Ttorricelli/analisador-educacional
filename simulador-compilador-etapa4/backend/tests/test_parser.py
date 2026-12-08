from scanner import analisar_lexico
from parser import analisar_sintatico

def analisar(codigo):
    lexico = analisar_lexico(codigo)
    assert lexico['sucesso']
    return analisar_sintatico(lexico['tokens'])

def test_aceita_atribuicao_e_print():
    r = analisar('x = 10 + 5\nprint(x)')
    assert r['sucesso'] is True
    assert [n['tipo'] for n in r['ast']['filhos']] == ['Atribuicao', 'Chamada']

def test_precedencia_multiplicacao_antes_da_soma():
    r = analisar('resultado = 2 + 3 * 4')
    expr = r['ast']['filhos'][0]['filhos'][0]
    assert expr['tipo'] == 'Binaria' and expr['valor'] == '+'
    assert expr['filhos'][1]['valor'] == '*'

def test_aceita_parenteses():
    assert analisar('x = (2 + 3) * 4')['sucesso'] is True

def test_rejeita_operador_sem_operando():
    r = analisar('x = 10 +')
    assert r['sucesso'] is False
    assert r['erros'][0]['tipo'] == 'ERRO_SINTATICO'

def test_rejeita_print_sem_fechamento():
    assert analisar('print(x')['sucesso'] is False

def test_rejeita_atribuicao_sem_valor():
    assert analisar('x =')['sucesso'] is False

def test_rejeita_tokens_extras():
    assert analisar('x = 1 2')['sucesso'] is False


def test_ast_guarda_posicoes_de_inicio_e_fim():
    r = analisar("resultado = 2 + 3 * 4")
    atribuicao = r["ast"]["filhos"][0]
    expressao = atribuicao["filhos"][0]
    assert atribuicao["linha"] == 1
    assert atribuicao["coluna"] == 1
    assert atribuicao["linha_fim"] == 1
    assert atribuicao["coluna_fim"] == 22
    assert expressao["tipo"] == "Binaria"
    assert expressao["filhos"][1]["valor"] == "*"


def test_erro_sintatico_informa_esperado_e_encontrado():
    r = analisar("x = 1 + )")
    erro = r["erros"][0]
    assert erro["tipo"] == "ERRO_SINTATICO"
    assert erro["esperado"] == ["literal", "identificador", "("]
    assert erro["encontrado"] == ")"


def test_parser_acumula_erros_em_linhas_independentes():
    r = analisar("x = 1 +\ny = 2 *\nz = 3")
    assert r["sucesso"] is False
    assert len(r["erros"]) == 2
    assert [e["linha"] for e in r["erros"]] == [1, 2]
    assert r["ast"] is None


def test_codigo_vazio_ou_somente_comentarios_produz_programa_vazio():
    assert analisar("# comentário")["ast"]["tipo"] == "Programa"


def test_associatividade_a_esquerda_na_subtracao():
    r = analisar("x = 10 - 3 - 2")
    expr = r["ast"]["filhos"][0]["filhos"][0]
    assert expr["valor"] == "-"
    assert expr["filhos"][0]["tipo"] == "Binaria"
    assert expr["filhos"][0]["valor"] == "-"


def test_palavra_reservada_no_inicio_da_instrucao_tem_mensagem_propria():
    r = analisar("if = 3")
    erro = r["erros"][0]
    assert r["sucesso"] is False and r["ast"] is None
    assert "palavra reservada" in erro["mensagem"]
    assert erro["encontrado"] == "if" and erro["linha"] == 1 and erro["coluna"] == 1
    assert erro["esperado"] == ["identificador", "print"]


def test_palavra_reservada_dentro_de_expressao_tem_mensagem_propria():
    r = analisar("x = 1 + while")
    erro = r["erros"][0]
    assert "palavra reservada" in erro["mensagem"]
    assert erro["encontrado"] == "while" and erro["coluna"] == 9


def test_operadores_consecutivos_apontam_o_segundo_operador():
    r = analisar("x = 1 + * 2")
    erro = r["erros"][0]
    assert erro["encontrado"] == "*" and erro["coluna"] == 9
    assert erro["esperado"] == ["literal", "identificador", "("]


def test_codigo_vazio_ou_so_comentario_gera_programa_sem_instrucoes():
    r = analisar("# apenas um comentario")
    assert r["sucesso"] is True and r["ast"]["filhos"] == []


def test_associatividade_a_esquerda_da_subtracao():
    r = analisar("x = 20 - 5 - 3")
    expr = r["ast"]["filhos"][0]["filhos"][0]
    assert expr["valor"] == "-"
    assert expr["filhos"][0]["tipo"] == "Binaria"      # (20 - 5) - 3
    assert expr["filhos"][1]["valor"] == "3"


def test_parenteses_alteram_a_estrutura_da_ast():
    r = analisar("x = (10 + 5) * 2")
    expr = r["ast"]["filhos"][0]["filhos"][0]
    assert expr["valor"] == "*"
    assert expr["filhos"][0]["valor"] == "+"


def test_consistencia_entre_tokens_e_posicoes_da_ast():
    """Cada folha da AST corresponde a um token do scanner, com a mesma posição."""
    codigo = "resultado = 10 + 5 * 2\nprint(resultado, 3)"
    lexico = analisar_lexico(codigo)
    r = analisar_sintatico(lexico["tokens"])
    por_posicao = {(t["linha"], t["coluna"]): t["lexema"] for t in lexico["tokens"]}

    folhas = []
    def coletar(no):
        if no["tipo"] in ("Literal", "Identificador"):
            folhas.append(no)
        for f in no["filhos"]:
            coletar(f)
    coletar(r["ast"])

    assert folhas
    for no in folhas:
        assert por_posicao[(no["linha"], no["coluna"])] == no["valor"]
    tokens = lexico["tokens"]
    def e_alvo_de_atribuicao(i):
        return i + 1 < len(tokens) and tokens[i + 1]["lexema"] == "="
    esperados = [t["lexema"] for i, t in enumerate(tokens)
                 if t["tipo"].startswith("LITERAL_")
                 or (t["tipo"] == "IDENTIFICADOR" and t["lexema"] != "print" and not e_alvo_de_atribuicao(i))]
    assert sorted(n["valor"] for n in folhas) == sorted(esperados)
