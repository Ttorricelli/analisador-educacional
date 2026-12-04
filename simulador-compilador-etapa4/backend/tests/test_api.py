"""Testes dos endpoints (contrato HTTP) e de regressão da etapa 1."""
import pytest
from fastapi.testclient import TestClient

import main
from validacao import LIMITE_CARACTERES

client = TestClient(main.app)


# ---------- regressão (etapa 1) ----------
def test_hello_continua_funcionando():
    r = client.get("/api/hello")
    assert r.status_code == 200
    assert r.json() == {"message": "Hello, World! Comunicação Backend -> Frontend funcionando!"}


def test_saude():
    r = client.get("/api/saude")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_cors_preflight():
    r = client.options(
        "/api/analisar",
        headers={"Origin": "http://localhost:8080", "Access-Control-Request-Method": "POST"},
    )
    assert r.status_code == 200
    assert "access-control-allow-origin" in r.headers


# ---------- requisições válidas ----------
def test_codigo_valido():
    r = client.post("/api/analisar", json={"codigo": "x = 10\nprint(x)"})
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["recebido"] is True
    assert corpo["mensagem"] == "Código recebido com sucesso."
    assert corpo["linhas"] == 2
    assert corpo["caracteres"] == len("x = 10\nprint(x)")


def test_caracteres_especiais():
    codigo = 'texto = "ação ✓ 你好 \\n"  # comentário'
    r = client.post("/api/analisar", json={"codigo": codigo})
    assert r.status_code == 200
    assert r.json()["caracteres"] == len(codigo)


def test_codigo_com_erro_de_sintaxe_e_recebido():
    r = client.post("/api/analisar", json={"codigo": "x = 10 +\nprint(x"})
    assert r.status_code == 200
    assert r.json()["recebido"] is True


def test_limite_exato():
    r = client.post("/api/analisar", json={"codigo": "a" * LIMITE_CARACTERES})
    assert r.status_code == 200




# ---------- análise léxica (etapa 3) ----------
def test_analise_lexica_retorna_tokens_com_posicoes():
    r = client.post("/api/analisar", json={"codigo": "x = 10"})
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["sucesso"] is True
    assert corpo["erros"] == []
    assert [(t["tipo"], t["lexema"]) for t in corpo["tokens"]] == [
        ("IDENTIFICADOR", "x"), ("OPERADOR", "="), ("LITERAL_INTEIRO", "10")
    ]
    assert corpo["tokens"][2]["linha"] == 1
    assert corpo["tokens"][2]["coluna"] == 5


def test_analise_lexica_com_erro_retorna_tokens_e_erros():
    r = client.post("/api/analisar", json={"codigo": "x = @\ny = 2"})
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["sucesso"] is False
    assert len(corpo["erros"]) == 1
    assert corpo["erros"][0]["lexema"] == "@"
    assert corpo["erros"][0]["linha"] == 1
    assert any(t["lexema"] == "y" for t in corpo["tokens"])


def test_codigo_com_erro_sintatico_e_tokenizado_sem_parser():
    r = client.post("/api/analisar", json={"codigo": "x = 10 +\nprint(x"})
    assert r.status_code == 200
    assert r.json()["sucesso"] is True
    assert r.json()["erros"] == []


# ---------- entradas inválidas ----------
def _assert_erro(resposta, status, tipo):
    assert resposta.status_code == status
    corpo = resposta.json()
    assert corpo["recebido"] is False
    assert corpo["erro"]["tipo"] == tipo
    assert isinstance(corpo["erro"]["mensagem"], str) and corpo["erro"]["mensagem"]


def test_codigo_vazio():
    r = client.post("/api/analisar", json={"codigo": ""})
    _assert_erro(r, 422, "entrada_vazia")
    assert r.json()["erro"]["mensagem"] == "Informe um código-fonte antes de solicitar a análise."


@pytest.mark.parametrize("texto", ["   ", "\n\n", "\t \n"])
def test_codigo_somente_espacos(texto):
    r = client.post("/api/analisar", json={"codigo": texto})
    _assert_erro(r, 422, "entrada_somente_espacos")


def test_codigo_muito_grande():
    r = client.post("/api/analisar", json={"codigo": "a" * (LIMITE_CARACTERES + 1)})
    _assert_erro(r, 413, "entrada_muito_grande")


@pytest.mark.parametrize(
    "corpo",
    [
        {},                       # campo obrigatório ausente
        {"outro": "x = 1"},       # campo com nome errado
        {"codigo": None},         # nulo
        {"codigo": 123},          # tipo errado
        {"codigo": ["x = 1"]},    # tipo errado
        [],                       # JSON de tipo errado
    ],
)
def test_requisicao_invalida(corpo):
    r = client.post("/api/analisar", json=corpo)
    _assert_erro(r, 422, "requisicao_invalida")


def test_json_malformado():
    r = client.post(
        "/api/analisar", content="{codigo: sem aspas", headers={"Content-Type": "application/json"}
    )
    _assert_erro(r, 422, "requisicao_invalida")


def test_corpo_ausente():
    r = client.post("/api/analisar")
    _assert_erro(r, 422, "requisicao_invalida")


def test_requisicao_invalida_nao_expoe_detalhes_internos():
    r = client.post("/api/analisar", json={"codigo": 123})
    texto = r.text.lower()
    for proibido in ("traceback", "pydantic", "input_value", "/app/"):
        assert proibido not in texto


def test_metodo_nao_permitido():
    assert client.get("/api/analisar").status_code == 405


# ---------- erro inesperado ----------
def test_erro_inesperado_devolve_mensagem_generica(monkeypatch):
    def quebrar(_):
        raise RuntimeError("segredo interno /app/main.py senha=123")

    monkeypatch.setattr(main, "validar_codigo", quebrar)
    seguro = TestClient(main.app, raise_server_exceptions=False)
    r = seguro.post("/api/analisar", json={"codigo": "x = 1"})
    _assert_erro(r, 500, "erro_interno")
    assert "segredo" not in r.text and "senha" not in r.text and "/app/" not in r.text


def test_api_retorna_analise_sintatica_e_ast():
    r = client.post("/api/analisar", json={"codigo": "x = 2 + 3 * 4\nprint(x)"})
    corpo = r.json()
    assert r.status_code == 200
    assert corpo["analise_sintatica"]["sucesso"] is True
    assert corpo["analise_sintatica"]["ast"]["tipo"] == "Programa"
    assert len(corpo["analise_sintatica"]["ast"]["filhos"]) == 2

def test_api_identifica_erro_sintatico():
    r = client.post("/api/analisar", json={"codigo": "x = 10 +"})
    corpo = r.json()
    assert corpo["sucesso"] is True  # léxico válido
    assert corpo["analise_sintatica"]["sucesso"] is False
    assert corpo["analise_sintatica"]["erros"][0]["tipo"] == "ERRO_SINTATICO"


def test_api_erro_sintatico_retorna_ast_nula_e_diagnostico_completo():
    r = client.post("/api/analisar", json={"codigo": "x = 10 + )"})
    corpo = r.json()
    assert r.status_code == 200
    assert corpo["sucesso"] is True
    sintatico = corpo["analise_sintatica"]
    assert sintatico["sucesso"] is False
    assert sintatico["ast"] is None
    erro = sintatico["erros"][0]
    assert erro["tipo"] == "ERRO_SINTATICO"
    assert erro["linha"] == 1 and erro["coluna"] > 1
    assert erro["esperado"]
    assert erro["encontrado"] == ")"


# ---------- análise semântica (etapa 5) ----------
def test_api_retorna_tabela_de_simbolos_para_programa_valido():
    corpo = client.post("/api/analisar", json={"codigo": "x = 10\nprint(x)"}).json()
    assert corpo["analise_semantica"]["executada"] is True
    assert corpo["analise_semantica"]["sucesso"] is True
    assert corpo["analise_semantica"]["tabela_simbolos"][0]["nome"] == "x"


def test_api_retorna_erro_semantico_para_identificador_nao_declarado():
    corpo = client.post("/api/analisar", json={"codigo": "total = x + 5"}).json()
    sem = corpo["analise_semantica"]
    assert sem["executada"] is True and sem["sucesso"] is False
    assert sem["erros"][0]["regra"] == "IDENTIFICADOR_NAO_DECLARADO"


def test_api_nao_executa_semantica_com_erro_sintatico():
    corpo = client.post("/api/analisar", json={"codigo": "x = 10 +"}).json()
    assert corpo["analise_semantica"]["executada"] is False
    assert "sintáticos" in corpo["analise_semantica"]["motivo"]


def test_api_nao_executa_semantica_com_erro_lexico():
    corpo = client.post("/api/analisar", json={"codigo": "x = @"}).json()
    assert corpo["analise_semantica"]["executada"] is False
    assert "léxicos" in corpo["analise_semantica"]["motivo"]
