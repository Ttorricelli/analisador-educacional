"""API do Simulador Educacional de Compiladores (subconjunto de Python).

Recebe e valida o código-fonte, executa a análise léxica e, quando não há
erros léxicos, executa a análise sintática e devolve a AST serializável.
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

from validacao import validar_codigo
from scanner import analisar_lexico
from parser import analisar_sintatico
from semantico import analisar_semantico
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
    linguagem: Optional[Literal["python", "javascript", "java", "c", "cpp"]] = "python"


class ExplicacaoRequest(BaseModel):
    """Pedido de explicação à IA. O backend reanalisa ``codigo``: tokens/AST do cliente não são usados."""
    tipo: Literal["token", "no", "erro", "pergunta"]
    codigo: Optional[str] = None
    pergunta: Optional[str] = None
    indice: Optional[int] = None            # token ou erro selecionado
    caminho: Optional[list[int]] = None     # nó da AST: índices de filhos a partir da raiz
    alvo_atribuicao: bool = False           # folha "nome da variável" desenhada sob a Atribuicao
    origem: Optional[Literal["lexico", "sintatico"]] = None  # de onde vem o erro (tipo "erro")


def _erro(status: int, tipo: str, mensagem: str) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"recebido": False, "erro": {"tipo": tipo, "mensagem": mensagem}},
    )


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

    codigo = requisicao.codigo
    resultado = analisar_lexico(codigo)
    resultado_sintatico = analisar_sintatico(resultado["tokens"]) if resultado["sucesso"] else {"sucesso": False, "erros": [], "ast": None}
    # A análise semântica só recebe uma AST integralmente válida.
    if not resultado["sucesso"]:
        resultado_semantico = {"sucesso": False, "tabela_simbolos": [], "erros": [], "executada": False,
                               "motivo": "Não executada porque foram encontrados erros léxicos."}
    elif not resultado_sintatico["sucesso"]:
        resultado_semantico = {"sucesso": False, "tabela_simbolos": [], "erros": [], "executada": False,
                               "motivo": "Não executada porque foram encontrados erros sintáticos."}
    else:
        resultado_semantico = analisar_semantico(resultado_sintatico["ast"])
        resultado_semantico["executada"] = True
        resultado_semantico["motivo"] = None
    return {
        "recebido": True,
        "mensagem": "Código recebido com sucesso.",
        "linhas": len(codigo.splitlines()),
        "caracteres": len(codigo),
        "linguagem": requisicao.linguagem,
        "aviso_escopo": "A análise semântica aplica o modelo estático didático documentado; o seletor de linguagem não implica suporte à gramática completa da linguagem escolhida.",
        **resultado,
        "analise_sintatica": resultado_sintatico,
        "analise_semantica": resultado_semantico,
    }


# ---------- Diferencial: explicações com IA (Ollama + Llama 3.2) ----------
# Opcional: se o Ollama estiver fora do ar, apenas estes endpoints respondem com erro;
# /api/analisar não depende da IA.
@app.get("/api/ia/status")
def ia_status():
    return ia.consultar_status()


@app.post("/api/ia/explicar")
def ia_explicar(requisicao: ExplicacaoRequest):
    try:
        return ia.explicar(
            requisicao.tipo,
            codigo=requisicao.codigo,
            pergunta=requisicao.pergunta,
            indice=requisicao.indice,
            caminho=requisicao.caminho,
            alvo_atribuicao=requisicao.alvo_atribuicao,
            origem=requisicao.origem,
        )
    except ia.ErroIA as erro:
        return _erro(erro.status, erro.tipo, erro.mensagem)
