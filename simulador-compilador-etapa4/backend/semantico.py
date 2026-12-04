"""Analisador semântico do subconjunto estático didático.

Cada primeira atribuição declara um identificador. A tabela é global, pois
o parser atual não representa blocos nem funções. Reatribuições preservam
o tipo inferido na primeira atribuição.
"""
from copy import deepcopy


def analisar_semantico(ast):
    simbolos = {}
    erros = []

    def erro(no, regra, mensagem):
        erros.append({
            "tipo": "ERRO_SEMANTICO",
            "linha": no.get("linha"),
            "coluna": no.get("coluna"),
            "regra": regra,
            "mensagem": mensagem,
        })

    def expressao(no):
        tipo = no.get("tipo")
        valor = no.get("valor")
        filhos = no.get("filhos") or []
        if tipo == "Literal":
            texto = str(valor)
            if texto.startswith(("'", '"')):
                return "string"
            return "float" if "." in texto else "int"
        if tipo == "Identificador":
            nome = str(valor)
            if nome not in simbolos:
                erro(no, "IDENTIFICADOR_NAO_DECLARADO",
                     f"O identificador '{nome}' foi usado na linha {no.get('linha')}, coluna {no.get('coluna')}, mas ainda não foi declarado. Faça uma atribuição a '{nome}' antes de utilizá-lo.")
                return None
            simbolos[nome]["usado"] = True
            return simbolos[nome]["tipo"]
        if tipo == "Unario":
            t = expressao(filhos[0])
            if t is not None and t not in ("int", "float"):
                erro(no, "OPERANDO_NAO_NUMERICO",
                     f"O operador unário '{valor}' exige um valor numérico, mas recebeu '{t}'.")
                return None
            return t
        if tipo == "Binaria":
            a = expressao(filhos[0])
            b = expressao(filhos[1])
            if a is None or b is None:
                return None
            if valor in ("+", "-", "*", "/", "%"):
                if valor == "+" and a == b == "string":
                    return "string"
                if a not in ("int", "float") or b not in ("int", "float"):
                    erro(no, "OPERANDOS_INCOMPATIVEIS",
                         f"O operador '{valor}' exige operandos numéricos (ou duas strings com '+'), mas recebeu '{a}' e '{b}'.")
                    return None
                return "float" if "float" in (a, b) or valor == "/" else "int"
        return None

    for instrucao in (ast or {}).get("filhos", []):
        tipo = instrucao.get("tipo")
        if tipo == "Atribuicao":
            nome = str(instrucao.get("valor"))
            expr = (instrucao.get("filhos") or [None])[0]
            tipo_expr = expressao(expr) if expr else None
            if nome not in simbolos:
                if tipo_expr is not None:
                    simbolos[nome] = {
                        "nome": nome, "tipo": tipo_expr, "escopo": "global",
                        "linha": instrucao.get("linha"), "coluna": instrucao.get("coluna"),
                        "inicializado": True, "usado": False,
                    }
            elif tipo_expr is not None and tipo_expr != simbolos[nome]["tipo"]:
                esperado = simbolos[nome]["tipo"]
                erro(instrucao, "ATRIBUICAO_TIPO_INCOMPATIVEL",
                     f"A variável '{nome}' foi inicialmente definida como '{esperado}', mas recebeu uma expressão do tipo '{tipo_expr}'. Mantenha o tipo ou ajuste o valor atribuído.")
        elif tipo == "Chamada":
            for arg in instrucao.get("filhos") or []:
                expressao(arg)

    return {
        "sucesso": len(erros) == 0,
        "tabela_simbolos": list(simbolos.values()),
        "erros": erros,
    }
