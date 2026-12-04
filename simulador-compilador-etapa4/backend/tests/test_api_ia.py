"""Testes dos endpoints de IA (contrato HTTP) e de regressão: a análise não depende da IA."""
from fastapi.testclient import TestClient

import ia
import main

client = TestClient(main.app)


def _ia_falsa(monkeypatch, texto="Explicação."):
    capturado = {}

    def falsa(mensagens):
        capturado["mensagens"] = mensagens
        return texto

    monkeypatch.setattr(ia, "chamar_ollama", falsa)
    return capturado


def test_explicar_pergunta_conceitual(monkeypatch):
    cap = _ia_falsa(monkeypatch, "Um parser verifica a gramática.")
    r = client.post("/api/ia/explicar", json={"tipo": "pergunta", "pergunta": "O que é um parser?"})
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["recebido"] is True and corpo["gerado_por_ia"] is True
    assert corpo["explicacao"] == "Um parser verifica a gramática."
    assert corpo["modelo"] == ia.OLLAMA_MODEL
    assert cap["mensagens"][0]["role"] == "system"


def test_explicar_no_usa_a_ast_reproduzida_pelo_backend(monkeypatch):
    cap = _ia_falsa(monkeypatch)
    r = client.post("/api/ia/explicar", json={"tipo": "no", "codigo": "resultado = 10 + 5 * 2", "caminho": [0, 0, 1]})
    assert r.status_code == 200
    usuario = cap["mensagens"][1]["content"]
    assert "Binaria: *" in usuario and "NÓ SELECIONADO" in usuario


def test_explicar_token_e_erro(monkeypatch):
    cap = _ia_falsa(monkeypatch)
    assert client.post("/api/ia/explicar", json={"tipo": "token", "codigo": "x = 1", "indice": 0}).status_code == 200
    r = client.post("/api/ia/explicar", json={"tipo": "erro", "origem": "sintatico", "codigo": "x = 10 +", "indice": 0})
    assert r.status_code == 200
    assert "Fim inesperado da instrução" in cap["mensagens"][1]["content"]


def test_dados_enviados_pelo_cliente_alem_do_contrato_sao_ignorados(monkeypatch):
    cap = _ia_falsa(monkeypatch)
    r = client.post("/api/ia/explicar", json={
        "tipo": "token", "codigo": "x = 1", "indice": 0,
        "contexto": {"ast": {"tipo": "FORJADA"}}, "tokens": ["FORJADO"],
    })
    assert r.status_code == 200
    assert "FORJAD" not in cap["mensagens"][1]["content"]


def test_ollama_indisponivel_devolve_503_no_formato_de_erro(monkeypatch):
    def fora(_):
        raise ia.ErroIA(503, "ia_indisponivel", "O assistente de IA (Ollama) não está disponível agora.")

    monkeypatch.setattr(ia, "chamar_ollama", fora)
    r = client.post("/api/ia/explicar", json={"tipo": "pergunta", "pergunta": "oi"})
    assert r.status_code == 503
    assert r.json() == {"recebido": False, "erro": {"tipo": "ia_indisponivel", "mensagem": "O assistente de IA (Ollama) não está disponível agora."}}


def test_timeout_devolve_504(monkeypatch):
    def lento(_):
        raise ia.ErroIA(504, "ia_timeout", "demorou")

    monkeypatch.setattr(ia, "chamar_ollama", lento)
    assert client.post("/api/ia/explicar", json={"tipo": "pergunta", "pergunta": "oi"}).status_code == 504


def test_requisicoes_invalidas(monkeypatch):
    _ia_falsa(monkeypatch)
    for corpo in ({}, {"tipo": "executar"}, {"tipo": "token", "codigo": "x = 1", "indice": "a"}, {"tipo": "erro", "origem": "semantico", "codigo": "x=1", "indice": 0}):
        r = client.post("/api/ia/explicar", json=corpo)
        assert r.status_code == 422, corpo
        assert r.json()["erro"]["tipo"] == "requisicao_invalida"
        assert r.json()["erro"]["mensagem"].startswith("Requisição inválida para o assistente de IA")
    r = client.post("/api/ia/explicar", content="{tipo", headers={"Content-Type": "application/json"})
    assert r.status_code == 422


def test_regras_de_dominio_pedido_sem_codigo_pergunta_vazia_e_limites(monkeypatch):
    _ia_falsa(monkeypatch)
    assert client.post("/api/ia/explicar", json={"tipo": "token", "indice": 0}).status_code == 422
    assert client.post("/api/ia/explicar", json={"tipo": "token", "codigo": "", "indice": 0}).json()["erro"]["tipo"] == "entrada_vazia"
    assert client.post("/api/ia/explicar", json={"tipo": "pergunta", "pergunta": ""}).status_code == 422
    assert client.post("/api/ia/explicar", json={"tipo": "pergunta", "pergunta": "a" * 501}).status_code == 413
    assert client.post("/api/ia/explicar", json={"tipo": "token", "codigo": "x" * 20001, "indice": 0}).status_code == 413
    assert client.post("/api/ia/explicar", json={"tipo": "no", "codigo": "x = 1", "caminho": [7]}).status_code == 422


def test_erro_inesperado_nao_expoe_detalhes(monkeypatch):
    def quebra(_):
        raise RuntimeError("segredo interno /app/x.py")

    monkeypatch.setattr(ia, "chamar_ollama", quebra)
    cliente = TestClient(main.app, raise_server_exceptions=False)
    r = cliente.post("/api/ia/explicar", json={"tipo": "pergunta", "pergunta": "oi"})
    assert r.status_code == 500 and "segredo" not in r.text


def test_status_ia_nunca_falha(monkeypatch):
    monkeypatch.setattr(ia, "OLLAMA_BASE_URL", "http://127.0.0.1:9")  # porta sem serviço
    r = client.get("/api/ia/status")
    assert r.status_code == 200
    assert r.json()["disponivel"] is False


# ---------- regressão: a IA é opcional ----------
def test_analise_funciona_sem_ollama_e_nao_chama_a_ia(monkeypatch):
    def proibido(_):
        raise AssertionError("/api/analisar não pode chamar a IA")

    monkeypatch.setattr(ia, "chamar_ollama", proibido)
    monkeypatch.setattr(ia, "OLLAMA_BASE_URL", "http://127.0.0.1:9")
    r = client.post("/api/analisar", json={"codigo": "x = 10 + 5 * 2"})
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["recebido"] is True and corpo["sucesso"] is True
    assert corpo["analise_sintatica"]["sucesso"] is True
    assert corpo["analise_sintatica"]["ast"]["tipo"] == "Programa"
    assert set(corpo) >= {"recebido", "mensagem", "linhas", "caracteres", "sucesso", "tokens", "erros", "analise_sintatica"}


def test_mensagem_422_do_analisar_continua_a_mesma():
    r = client.post("/api/analisar", json={})
    assert r.status_code == 422
    assert r.json()["erro"]["mensagem"] == 'Requisição inválida. Envie um JSON no formato {"codigo": "<texto>"}.'
