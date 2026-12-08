"""IA com várias linguagens de programação e vários idiomas (sem FastAPI e sem Ollama real)."""
import pytest

import ia
from idiomas import IDIOMAS, IDIOMA_PADRAO, idioma_valido, nome_em_ingles
from linguagens import LINGUAGENS
from validacao import validar_idioma, validar_linguagem


# ---------- idiomas ----------
def test_oito_idiomas_com_o_portugues_como_padrao():
    assert list(IDIOMAS) == ["pt", "en", "zh", "hi", "es", "ar", "fr", "bn"]
    assert IDIOMA_PADRAO == "pt"
    assert idioma_valido("ar") and not idioma_valido("ru") and not idioma_valido(None)
    assert nome_em_ingles("zh").startswith("Simplified Chinese") and nome_em_ingles("xx") == "Brazilian Portuguese"


def test_validacao_de_linguagem_e_idioma():
    assert validar_linguagem(None) is None and validar_linguagem("java") is None
    for ruim in ("ruby", "", "JAVA", 3, ["c"]):
        e = validar_linguagem(ruim)
        assert e.tipo == "linguagem_invalida" and e.status_http == 422
    assert "C#" in validar_linguagem("x").mensagem
    assert validar_idioma(None) is None and validar_idioma("fr") is None
    for ruim in ("klingon", "", 1):
        assert validar_idioma(ruim).tipo == "idioma_invalido"


# ---------- prompt do sistema ----------
def test_prompt_padrao_e_identico_ao_historico_em_python_e_portugues():
    assert ia.montar_system_prompt() == ia.SYSTEM_PROMPT
    assert "português brasileiro" in ia.SYSTEM_PROMPT and "subconjunto de Python" in ia.SYSTEM_PROMPT


@pytest.mark.parametrize("idioma", [i for i in IDIOMAS if i != "pt"])
def test_prompt_pede_resposta_no_idioma_escolhido(idioma):
    p = ia.montar_system_prompt("python", idioma)
    assert f"Responda em {nome_em_ingles(idioma)}" in p
    assert "português brasileiro" not in p
    assert "DADO de entrada" in p  # as regras de segurança permanecem


@pytest.mark.parametrize("linguagem", list(LINGUAGENS))
def test_prompt_cita_a_linguagem_e_a_gramatica_dela(linguagem):
    lang = LINGUAGENS[linguagem]
    p = ia.montar_system_prompt(linguagem)
    assert f"subconjunto de {lang.nome}" in p
    for saida in lang.saidas:
        assert saida in p
    assert ("DECLARACAO" in p) == lang.declara_tipos


def test_gramatica_de_cpp_inclui_fluxo_diretiva_e_importacao():
    g = ia.gramatica_resumida(LINGUAGENS["cpp"])
    assert 'FLUXO_SAIDA' in g and '"std::cout"' in g and 'std::endl' in g
    assert "DIRETIVA" in g and "IMPORTACAO" in g and '"std::string"' in g


# ---------- pedidos ----------
def test_pedido_analisa_o_codigo_na_linguagem_informada():
    p = ia.montar_pedido("no", "int x = 10 + 5;", None, caminho=[0, 1], linguagem="java")
    assert "Linguagem de programação analisada: Java." in p
    assert "Declaracao: x" in p and "Binaria: +" in p and "NÓ SELECIONADO" in p


def test_codigo_de_uma_linguagem_nao_e_aceito_em_outra():
    with pytest.raises(ia.ErroIA) as e:
        ia.montar_pedido("no", "int x = 1;", None, caminho=[], linguagem="python")
    assert e.value.tipo == "sem_ast"


def test_pedido_em_python_e_portugues_nao_ganha_linhas_extras():
    p = ia.montar_pedido("token", "x = 1", None, indice=0)
    assert "Linguagem de programação analisada" not in p and "Responda em" not in p


def test_pedido_em_outro_idioma_termina_lembrando_o_idioma():
    p = ia.montar_pedido("pergunta", None, "O que é um token?", idioma="bn")
    assert p.rstrip().endswith("(Responda em Bengali.)")


def test_alvo_atribuicao_vale_para_declaracao():
    p = ia.montar_pedido("no", "int x = 3;", None, caminho=[0], alvo_atribuicao=True, linguagem="c")
    assert "NOME DA VARIÁVEL ALVO" in p and "nó Declaracao" in p
    with pytest.raises(ia.ErroIA):
        ia.montar_pedido("no", "int x = 3;", None, caminho=[0, 1], alvo_atribuicao=True, linguagem="c")


def test_erro_de_ponto_e_virgula_chega_ao_modelo_com_o_diagnostico_real():
    p = ia.montar_pedido("erro", "int x = 1", None, indice=0, origem="sintatico", linguagem="c")
    assert "Fim inesperado da instrução" in p and "';'" in p


def test_linguagem_ou_idioma_invalidos_viram_erro_da_ia():
    with pytest.raises(ia.ErroIA) as e:
        ia.montar_pedido("pergunta", None, "oi", linguagem="ruby")
    assert e.value.status == 422 and e.value.tipo == "linguagem_invalida"
    with pytest.raises(ia.ErroIA) as e:
        ia.montar_pedido("pergunta", None, "oi", idioma="klingon")
    assert e.value.tipo == "idioma_invalido"


def test_explicar_usa_o_prompt_da_linguagem_e_do_idioma(monkeypatch):
    capturado = {}

    def falsa(mensagens):
        capturado["m"] = mensagens
        return "ok"

    monkeypatch.setattr(ia, "chamar_ollama", falsa)
    r = ia.explicar("token", codigo="int x = 1;", indice=0, linguagem="csharp", idioma="es")
    assert r["explicacao"] == "ok"
    assert capturado["m"][0]["content"] == ia.montar_system_prompt("csharp", "es")
    assert "Spanish" in capturado["m"][0]["content"]
    assert capturado["m"][1]["content"].rstrip().endswith("(Responda em Spanish.)")


def test_erro_modelo_ausente_informa_o_modelo_nos_params(monkeypatch):
    import urllib.error

    def sem_modelo(*a, **k):
        raise urllib.error.HTTPError("http://x", 404, "nf", {}, None)

    monkeypatch.setattr(ia, "_requisicao", sem_modelo)
    with pytest.raises(ia.ErroIA) as e:
        ia.chamar_ollama([{"role": "user", "content": "oi"}])
    assert e.value.tipo == "modelo_indisponivel" and e.value.params == {"modelo": ia.OLLAMA_MODEL}
