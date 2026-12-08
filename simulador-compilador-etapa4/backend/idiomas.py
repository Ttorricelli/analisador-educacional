"""Idiomas da interface.

Os oito idiomas com mais falantes no mundo (total de falantes, nativos e não
nativos): inglês, chinês mandarim, hindi, espanhol, árabe padrão, francês,
bengali e português.

O backend não traduz mensagens de erro: devolve ``codigo`` e ``params`` e o
navegador monta o texto no idioma escolhido. O idioma só é usado aqui para pedir
ao assistente de IA que responda na língua do estudante.
"""

IDIOMA_PADRAO = "pt"

# id -> (nome na própria língua, nome em inglês usado na instrução ao modelo)
IDIOMAS: dict[str, tuple[str, str]] = {
    "pt": ("Português", "Brazilian Portuguese"),
    "en": ("English", "English"),
    "zh": ("中文", "Simplified Chinese (Mandarin)"),
    "hi": ("हिन्दी", "Hindi"),
    "es": ("Español", "Spanish"),
    "ar": ("العربية", "Modern Standard Arabic"),
    "fr": ("Français", "French"),
    "bn": ("বাংলা", "Bengali"),
}

IDIOMAS_DA_DIREITA_PARA_A_ESQUERDA = frozenset({"ar"})


def idioma_valido(idioma) -> bool:
    return isinstance(idioma, str) and idioma in IDIOMAS


def nome_em_ingles(idioma: str | None) -> str:
    return IDIOMAS[idioma if idioma_valido(idioma) else IDIOMA_PADRAO][1]
