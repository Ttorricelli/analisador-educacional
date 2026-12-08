"""Contrato HTTP das cinco linguagens e dos oito idiomas."""
import pytest
from fastapi.testclient import TestClient

import ia
import main

client = TestClient(main.app)


def analisar(codigo, linguagem=None):
    corpo = {"codigo": codigo}
    if linguagem is not None:
        corpo["linguagem"] = linguagem
    return client.post("/api/analisar", json=corpo)


def test_sem_linguagem_o_padrao_e_python():
    r = analisar("x = 1")
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["linguagem"] == "python" and corpo["analise_sintatica"]["sucesso"] is True


@pytest.mark.parametrize("linguagem,codigo,esperado", [
    ("python", "x = 10 + 5\nprint(x)", ["Atribuicao", "Chamada"]),
    ("c", '#include <stdio.h>\nint x = 10;\nprintf("%d", x);', ["Diretiva", "Declaracao", "Chamada"]),
    ("java", "int x = 10;\nSystem.out.println(x);", ["Declaracao", "Chamada"]),
    ("cpp", "int x = 10;\nstd::cout << x << std::endl;", ["Declaracao", "Chamada"]),
    ("csharp", "int x = 10;\nConsole.WriteLine(x);", ["Declaracao", "Chamada"]),
])
def test_analisa_cada_linguagem(linguagem, codigo, esperado):
    r = analisar(codigo, linguagem)
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["linguagem"] == linguagem and corpo["sucesso"] is True
    assert [n["tipo"] for n in corpo["analise_sintatica"]["ast"]["filhos"]] == esperado


def test_codigo_de_uma_linguagem_em_outra_gera_erro_sintatico_com_codigo_e_params():
    corpo = analisar("int x = 10;", "python").json()
    assert corpo["sucesso"] is True  # o léxico passa: 'int' é identificador em Python
    erro = corpo["analise_sintatica"]["erros"][0]
    assert erro["codigo"] == "esperado_encontrado" and erro["params"]["esperado"] == ["="]


def test_erro_lexico_traz_codigo_e_params():
    erro = analisar("int x = 5 @ 2;", "c").json()["erros"][0]
    assert erro["codigo"] == "caractere_nao_reconhecido" and erro["params"] == {"caractere": "@"}


@pytest.mark.parametrize("ruim", ["ruby", "", "PYTHON", "c++"])
def test_linguagem_desconhecida_devolve_422(ruim):
    r = analisar("x = 1", ruim)
    assert r.status_code == 422
    corpo = r.json()
    assert corpo["recebido"] is False and corpo["erro"]["tipo"] == "linguagem_invalida"


def test_linguagem_de_tipo_errado_devolve_422_generico():
    r = client.post("/api/analisar", json={"codigo": "x = 1", "linguagem": 7})
    assert r.status_code == 422 and r.json()["erro"]["tipo"] == "requisicao_invalida"


def test_validacao_do_codigo_vem_antes_da_linguagem():
    assert analisar("", "ruby").json()["erro"]["tipo"] == "entrada_vazia"


# ---------- IA ----------
def _ia_falsa(monkeypatch):
    cap = {}

    def falsa(mensagens):
        cap["mensagens"] = mensagens
        return "Explicação."

    monkeypatch.setattr(ia, "chamar_ollama", falsa)
    return cap


def test_ia_recebe_linguagem_e_idioma(monkeypatch):
    cap = _ia_falsa(monkeypatch)
    r = client.post("/api/ia/explicar", json={
        "tipo": "no", "codigo": "int x = 10 + 5;", "caminho": [0, 1], "linguagem": "java", "idioma": "hi"})
    assert r.status_code == 200
    sistema, usuario = cap["mensagens"][0]["content"], cap["mensagens"][1]["content"]
    assert "subconjunto de Java" in sistema and "Hindi" in sistema
    assert "Binaria: +" in usuario and usuario.rstrip().endswith("(Responda em Hindi.)")


def test_ia_sem_linguagem_e_idioma_mantem_o_comportamento_antigo(monkeypatch):
    cap = _ia_falsa(monkeypatch)
    r = client.post("/api/ia/explicar", json={"tipo": "pergunta", "pergunta": "O que é um token?"})
    assert r.status_code == 200
    assert cap["mensagens"][0]["content"] == ia.SYSTEM_PROMPT


@pytest.mark.parametrize("campo,valor,tipo", [("linguagem", "ruby", "linguagem_invalida"), ("idioma", "klingon", "idioma_invalido")])
def test_ia_rejeita_linguagem_e_idioma_desconhecidos(monkeypatch, campo, valor, tipo):
    _ia_falsa(monkeypatch)
    r = client.post("/api/ia/explicar", json={"tipo": "pergunta", "pergunta": "oi", campo: valor})
    assert r.status_code == 422 and r.json()["erro"]["tipo"] == tipo


def test_erro_da_ia_com_params_e_devolvido_no_corpo(monkeypatch):
    def sem_modelo(_):
        raise ia.ErroIA(503, "modelo_indisponivel", "Modelo ausente.", {"modelo": "llama3.2"})

    monkeypatch.setattr(ia, "chamar_ollama", sem_modelo)
    r = client.post("/api/ia/explicar", json={"tipo": "pergunta", "pergunta": "oi"})
    assert r.status_code == 503
    assert r.json()["erro"] == {"tipo": "modelo_indisponivel", "mensagem": "Modelo ausente.", "params": {"modelo": "llama3.2"}}
