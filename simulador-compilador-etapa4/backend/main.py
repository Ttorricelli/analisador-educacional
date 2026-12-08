"""API do Simulador Educacional de Compiladores (Python, C, Java, C++ e C#).

Recebe e valida o código-fonte e a linguagem escolhida (Python por padrão),
executa a análise léxica e, quando não há erros léxicos, executa a análise
sintática e devolve a AST serializável. Os erros trazem ``codigo`` e ``params``
para a interface exibi-los no idioma do estudante.
O simulador não executa o programa nem realiza análise semântica.
"""
import logging
import os

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from typing import Literal, Optional

from pydantic import BaseModel

from validacao import validar_codigo, validar_idioma, validar_linguagem
from linguagens import ID_PADRAO
from idiomas import IDIOMA_PADRAO
from scanner import analisar_lexico
from parser import analisar_sintatico
import ia

logger = logging.getLogger("simulador")

app = FastAPI(title="Simulador Educacional de Compiladores")

# Em produção o nginx já faz proxy de /api (mesma origem). O CORS continua
# configurável por variável de ambiente para uso em desenvolvimento.
_origens = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origens,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class AnaliseRequest(BaseModel):
    codigo: str
    linguagem: Optional[str] = None  # python (padrão), c, java, cpp ou csharp


class ExplicacaoRequest(BaseModel):
    """Pedido de explicação à IA. O backend reanalisa ``codigo``: tokens/AST do cliente não são usados."""
    tipo: Literal["token", "no", "erro", "pergunta"]
    codigo: Optional[str] = None
    pergunta: Optional[str] = None
    indice: Optional[int] = None            # token ou erro selecionado
    caminho: Optional[list[int]] = None     # nó da AST: índices de filhos a partir da raiz
    alvo_atribuicao: bool = False           # folha "nome da variável" desenhada sob a Atribuicao
    origem: Optional[Literal["lexico", "sintatico"]] = None  # de onde vem o erro (tipo "erro")
    linguagem: Optional[str] = None         # linguagem do código (padrão: python)
    idioma: Optional[str] = None            # idioma da resposta da IA (padrão: pt)


def _erro(status: int, tipo: str, mensagem: str, params: Optional[dict] = None) -> JSONResponse:
    erro = {"tipo": tipo, "mensagem": mensagem}
    if params:
        erro["params"] = params
    return JSONResponse(status_code=status, content={"recebido": False, "erro": erro})


@app.exception_handler(RequestValidationError)
async def requisicao_invalida(request: Request, exc: RequestValidationError):
    # Não devolvemos exc.errors() para não expor detalhes internos.
    if request.url.path.startswith("/api/ia/"):
        return _erro(
            422,
            "requisicao_invalida",
            "Requisição inválida para o assistente de IA. Verifique o tipo do pedido e os campos enviados.",
        )
    return _erro(
        422,
        "requisicao_invalida",
        'Requisição inválida. Envie um JSON no formato {"codigo": "<texto>"}.',
    )


@app.exception_handler(Exception)
async def erro_inesperado(request: Request, exc: Exception):
    logger.exception("Erro inesperado ao processar %s", request.url.path)
    return _erro(
        500,
        "erro_interno",
        "Ocorreu um erro inesperado ao processar o código. Tente novamente em instantes.",
    )


@app.get("/api/saude")
def saude():
    return {"status": "ok"}


@app.get("/api/hello")
def read_hello():
    # Mantido da etapa 1 (teste de regressão).
    return {"message": "Hello, World! Comunicação Backend -> Frontend funcionando!"}


@app.post("/api/analisar")
def analisar(requisicao: AnaliseRequest):
    erro = validar_codigo(requisicao.codigo)
    if erro:
        return _erro(erro.status_http, erro.tipo, erro.mensagem)

    erro = validar_linguagem(requisicao.linguagem)
    if erro:
        return _erro(erro.status_http, erro.tipo, erro.mensagem)

    codigo = requisicao.codigo
    linguagem = requisicao.linguagem or ID_PADRAO
    resultado = analisar_lexico(codigo, linguagem)
    resultado_sintatico = analisar_sintatico(resultado["tokens"], linguagem) if resultado["sucesso"] else {"sucesso": False, "erros": [], "ast": None}
    return {
        "recebido": True,
        "mensagem": "Código recebido com sucesso.",
        "linguagem": linguagem,
        "linhas": len(codigo.splitlines()),
        "caracteres": len(codigo),
        **resultado,
        "analise_sintatica": resultado_sintatico,
    }


# ---------- Diferencial: explicações com IA (Ollama + Llama 3.2) ----------
# Opcional: se o Ollama estiver fora do ar, apenas estes endpoints respondem com erro;
# /api/analisar não depende da IA.
@app.get("/api/ia/status")
def ia_status():
    return ia.consultar_status()


@app.post("/api/ia/explicar")
def ia_explicar(requisicao: ExplicacaoRequest):
    for erro in (validar_linguagem(requisicao.linguagem), validar_idioma(requisicao.idioma)):
        if erro:
            return _erro(erro.status_http, erro.tipo, erro.mensagem)
    try:
        return ia.explicar(
            requisicao.tipo,
            codigo=requisicao.codigo,
            pergunta=requisicao.pergunta,
            indice=requisicao.indice,
            caminho=requisicao.caminho,
            alvo_atribuicao=requisicao.alvo_atribuicao,
            origem=requisicao.origem,
            linguagem=requisicao.linguagem or ID_PADRAO,
            idioma=requisicao.idioma or IDIOMA_PADRAO,
        )
    except ia.ErroIA as erro:
        return _erro(erro.status, erro.tipo, erro.mensagem, erro.params)
