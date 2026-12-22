"""Public EN/DE/ES/FR spoken room-code vocabulary & forgiving normalization helpers (REQ-002)."""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass


@dataclass(frozen=True)
class LocaleVocabulary:
    locale: str
    order: str  # 'adj-noun' or 'noun-adj'
    adjectives: frozenset[str]
    nouns: frozenset[str]


LOCALE_VOCABULARIES: dict[str, LocaleVocabulary] = {
    "en": LocaleVocabulary(
        locale="en",
        order="adj-noun",
        adjectives=frozenset(
            {
                "AMBER", "ARCTIC", "ASTRO", "AZURE", "BLAZE", "BOLD", "BRAVE", "BRIGHT",
                "BRISK", "CALM", "CLEAR", "COBALT", "COOL", "CORAL", "COSMIC", "CRISP",
                "CYBER", "DEEP", "ECHO", "EMBER", "EPIC", "FAST", "FROST", "GENTLE",
                "GLOW", "GOLD", "GRAND", "GREEN", "HAPPY", "HYPER", "INDIGO", "IVORY",
                "JADE", "JOLLY", "KEEN", "KIND", "LASER", "LILAC", "LIVELY", "LUCKY",
                "LUNA", "MAGIC", "MAPLE", "MERRY", "MINT", "MISTY", "NEON", "NOBLE",
                "NORTH", "NOVA", "OCEAN", "OLIVE", "ONYX", "OPAL", "ORBIT", "PEACH",
                "PEARL", "PIXEL", "PLUM", "POLAR", "PRISM", "PROUD", "PULSE", "PURE",
                "QUARTZ", "QUICK", "QUIET", "RAPID", "RED", "ROYAL", "RUBY", "SAGE",
                "SHARP", "SHINY", "SILK", "SILVER", "SKY", "SMART", "SMOOTH", "SNOWY",
                "SOLAR", "SONIC", "SPARK", "STAR", "STEADY", "STORM", "SUNNY", "SUPER",
                "SWEET", "SWIFT", "TEAL", "TIDAL", "TOPAZ", "TURBO", "ULTRA", "VELVET",
                "VIOLET", "VIVID", "WARM", "WILD",
            }
        ),
        nouns=frozenset(
            {
                "ACORN", "ALPACA", "ANCHOR", "APPLE", "ARROW", "BADGER", "BEACON", "BEAR",
                "BERRY", "BISON", "BLOOM", "BOBCAT", "BREEZE", "BRIDGE", "BROOK", "CACTUS",
                "CANYON", "CASTLE", "CEDAR", "CLOUD", "CLOVER", "COMET", "CONDOR", "COUGAR",
                "CRANE", "CROWN", "DAISY", "DEER", "DOLPHIN", "DRAGON", "EAGLE", "FALCON",
                "FERN", "FINCH", "FLAME", "FOREST", "FOX", "FROG", "GALAXY", "GARDEN",
                "GECKO", "GLACIER", "GRIFFIN", "HARBOR", "HAWK", "HERON", "HORNET", "ISLAND",
                "JAGUAR", "JASMINE", "KESTREL", "KOALA", "LAGOON", "LANTERN", "LEMUR", "LION",
                "LOTUS", "LYNX", "MAGPIE", "MANGO", "MEADOW", "METEOR", "MOOSE", "NEBULA",
                "ORCHID", "OSPREY", "OTTER", "OWL", "PANDA", "PEBBLE", "PELICAN", "PENGUIN",
                "PHOENIX", "PINE", "PLANET", "PUFFIN", "PUMA", "QUAIL", "RABBIT", "RAVEN",
                "REEF", "RIVER", "ROBIN", "ROCKET", "SALMON", "SEAL", "SHARK", "SPARROW",
                "SPHINX", "STAR", "SUMMIT", "SWAN", "TIGER", "TIMBER", "TOUCAN", "TULIP",
                "TURTLE", "WALRUS", "WHALE", "WOLF",
            }
        ),
    ),
    "de": LocaleVocabulary(
        locale="de",
        order="adj-noun",
        adjectives=frozenset(
            {
                "ALPEN", "BLAU", "BUNT", "EDEL", "EISIG", "FEIN", "FEST", "FLINK", "FREI",
                "FRISCH", "FROH", "GELB", "GLATT", "GOLD", "GOLDIG", "HEITER", "HELL", "HOCH",
                "JUNG", "KALT", "KLAR", "KLEIN", "KLUG", "KRAFT", "KURZ", "LANG", "LASER",
                "LEICHT", "LEISE", "LICHT", "LILA", "LUNA", "LUSTIG", "MILD", "MINT", "MOND",
                "MUNTER", "MUTIG", "NEBEL", "NEBLIG", "NEON", "NETT", "NEU", "NORD", "NOVA",
                "OLIV", "OPAL", "OST", "PERL", "PIXEL", "POLAR", "PRISMA", "PUR", "RASCH",
                "REIN", "ROSA", "ROT", "RUBIN", "RUHIG", "SAMT", "SANFT", "SCHARF", "SCHLAU",
                "SCHNELL", "SILBER", "SOLAR", "SONNIG", "STARK", "STERN", "STILL", "STOLZ",
                "STURM", "SUPER", "TIEF", "TREU", "TURBO", "WACH", "WARM", "WILD", "ZART",
            }
        ),
        nouns=frozenset(
            {
                "ADLER", "AHORN", "ALPAKA", "ANKER", "APFEL", "BACH", "BEERE", "BERG",
                "BIBER", "BIRKE", "BISON", "BLITZ", "BLUME", "BURG", "DACHS", "DELFIN",
                "DISTEL", "DRACHE", "EICHE", "ELCH", "EULE", "FALKE", "FARN", "FELS",
                "FINK", "FLAMME", "FLUSS", "FROSCH", "FUCHS", "FUNKE", "GARTEN", "GECKO",
                "GEPARD", "GIPFEL", "GLUT", "GREIF", "HASE", "HIRSCH", "HUND", "IGEL",
                "INSEL", "JAGUAR", "KATER", "KIEFER", "KLEE", "KOALA", "KOMET", "KRANICH",
                "KRISTALL", "KRONE", "LAMA", "LUCHS", "MANGO", "METEOR", "OTTER", "PANDA",
                "PERLE", "PFERD", "PINGUIN", "PLANET", "PUMA", "RABE", "RAKETE", "REGEN",
                "REH", "ROBBE", "ROSE", "SCHNEE", "SCHWAN", "SEGEL", "SPATZ", "STORCH",
                "TANNE", "TEICH", "TIGER", "TULPE", "TURM", "WAL", "WALD", "WIESE", "WOLF",
            }
        ),
    ),
    "es": LocaleVocabulary(
        locale="es",
        order="noun-adj",
        nouns=frozenset(
            {
                "ACERO", "ALCE", "ARCO", "ARROYO", "ASTRO", "BISONTE", "BOSQUE", "BROTE",
                "CABALLO", "CACTUS", "CAMPO", "CASTOR", "CEDRO", "CIELO", "CIERVO", "CISNE",
                "CLAVEL", "COHETE", "COMETA", "CONEJO", "CORAL", "COYOTE", "CRISTAL", "CUARZO",
                "CUERVO", "DESTELLO", "DRAGO", "ECO", "ERIZO", "ESCUDO", "FARO", "FUEGO",
                "GALLO", "GATO", "GECKO", "GLACIAR", "GRIFO", "GUEPARDO", "HIELO", "HORIZONTE",
                "JAGUAR", "KOALA", "LAGO", "LAUREL", "LINCE", "LIRIO", "LOBO", "LORO", "LOTO",
                "LUCERO", "MANGO", "MAPACHE", "MAR", "METEORO", "MONTE", "MUNDO", "NIDO",
                "NORTE", "OLIVO", "OSO", "PANDA", "PATO", "PERRO", "PINO", "PLANETA", "PRADO",
                "PUENTE", "PUERTO", "PULPO", "PUMA", "RAYO", "ROBLE", "SAUCE", "SOL", "TESORO",
                "TIGRE", "TORO", "TRUENO", "VALLE", "VIENTO", "ZORRO",
            }
        ),
        adjectives=frozenset(
            {
                "ACTIVO", "AGUDO", "ALEGRE", "ALPINO", "ALTO", "AMABLE", "AMPLIO", "ANTIGUO",
                "ARDIENTE", "ASTRAL", "ASTUTO", "ATENTO", "AUDAZ", "AZUL", "BLANCO", "BRAVO",
                "BREVE", "BRILLANTE", "BUENO", "CALMO", "CELESTE", "CIERTO", "CLARO", "CORAL",
                "CREATIVO", "DIESTRO", "DIGNO", "DORADO", "DULCE", "ETERNO", "EXACTO", "FELIZ",
                "FEROZ", "FIEL", "FINO", "FIRME", "FLUIDO", "FRANCO", "FRESCO", "FUERTE",
                "GENIAL", "GENTIL", "GRANDE", "GRATO", "HEROICO", "HONDO", "JOVEN", "JUSTO",
                "LEAL", "LIBRE", "LIGERO", "LIMPIO", "LISTO", "LUNAR", "MANSO", "MARINO",
                "MAYOR", "MODERNO", "MORADO", "NEGRO", "NOBLE", "NUEVO", "OCRE", "OSADO",
                "PARDO", "PLATA", "PLENO", "POLAR", "PRONTO", "PURO", "RADIANTE", "REAL",
                "RECTO", "ROJO", "SABIO", "SAGAZ", "SALVAJE", "SEGURO", "SERENO", "SILVESTRE",
                "SIMPLE", "SOLAR", "SUAVE", "SUTIL", "TENAZ", "TIERNO", "VELOZ", "VERDE",
                "VIBRANTE", "VIVO",
            }
        ),
    ),
    "fr": LocaleVocabulary(
        locale="fr",
        order="noun-adj",
        nouns=frozenset(
            {
                "AIGLE", "ALPAGA", "ARBRE", "ARC", "ASTRE", "BISON", "BLAIREAU", "BOIS",
                "CACTUS", "CASTOR", "CERF", "CHAT", "CHEVAL", "CHIEN", "CIEL", "COLIBRI",
                "CORAIL", "CORBEAU", "CRISTAL", "CYGNE", "DAUPHIN", "DRAGON", "FAUCON", "FEU",
                "FLEUVE", "GALET", "GECKO", "GIVRE", "GLACIER", "GLAND", "GRIFFON", "HIBOU",
                "IRIS", "JAGUAR", "JARDIN", "JASMIN", "KOALA", "LAC", "LAMA", "LAPIN",
                "LAURIER", "LILAS", "LION", "LOTUS", "LOUP", "LYNX", "MERLE", "MOINEAU",
                "MONT", "MORSE", "MOUTON", "NAVIRE", "NUAGE", "OLIVIER", "ORAGE", "ORME",
                "OURS", "PALMIER", "PANDA", "PHARE", "PHOQUE", "PIN", "PINGOUIN", "PONT",
                "PORT", "PRISME", "PUMA", "QUARTZ", "RAYON", "RENARD", "REQUIN", "ROCHER",
                "RUBIS", "SAULE", "SAUMON", "SOLEIL", "SOMMET", "SPHINX", "TIGRE", "TOUCAN",
                "VENT",
            }
        ),
        adjectives=frozenset(
            {
                "ACTIF", "AGILE", "ALPIN", "ANTIQUE", "ARDENT", "ASTRAL", "AZUR", "BLANC",
                "BLEU", "BRAVE", "BRILLANT", "CALME", "CLAIR", "CORAIL", "COSMIQUE", "DOUX",
                "DROIT", "EXACT", "FERME", "FIER", "FIN", "FLUIDE", "FORT", "FRANC", "FROID",
                "GENTIL", "GRAND", "HARDI", "HAUT", "INDIGO", "IVOIRE", "JADE", "JAUNE",
                "JEUNE", "JOLI", "JOYEUX", "JUSTE", "LIBRE", "LIMPIDE", "LISSE", "LONG",
                "LOYAL", "LUCIDE", "LUNAIRE", "MAGIQUE", "MALIN", "MARIN", "MAUVE", "MYSTIQUE",
                "NEUF", "NOBLE", "NOIR", "OCRE", "OLIVE", "PETIT", "POLAIRE", "PROMPT",
                "PROPRE", "PUR", "RAPIDE", "ROBUSTE", "ROSE", "ROUGE", "ROYAL", "SAGE",
                "SAUVAGE", "SEREIN", "SIMPLE", "SOLAIRE", "SOLIDE", "SOUPLE", "STABLE",
                "SUBTIL", "TENDRE", "TURBO", "VAILLANT", "VERT", "VIF", "VIVANT", "VRAI",
            }
        ),
    ),
}

ROOM_CODE_RE = re.compile(r"^[A-Z]{2,}-[A-Z]{2,}(?:-\d{2})?$")


def normalize_room_code(raw: str) -> str:
    """Reference forgiving room-code normalization per REQ-002."""
    text = raw.strip().replace("ß", "ss")
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = text.upper()
    text = re.sub(r"[\s_]+", "-", text)
    text = re.sub(r"-+", "-", text)
    text = text.strip("-")
    text = re.sub(r"[^A-Z0-9-]", "", text)
    return text


def assert_code_matches_locale(code: str, locale: str) -> None:
    """Assert that a generated word-pair room code obeys the locale's vocabulary & word order."""
    if not ROOM_CODE_RE.match(code):
        raise AssertionError(
            f"Room code {code!r} does not match ASCII word-pair format [A-Z]+-[A-Z]+(-NN)?"
        )
    vocab = LOCALE_VOCABULARIES.get(locale, LOCALE_VOCABULARIES["en"])
    parts = code.split("-")
    first, second = parts[0], parts[1]
    if vocab.order == "adj-noun":
        if first not in vocab.adjectives or second not in vocab.nouns:
            raise AssertionError(
                f"Room code {code!r} does not match {locale!r} adj-noun vocabulary "
                f"(first={first!r} in adj={first in vocab.adjectives}, "
                f"second={second!r} in noun={second in vocab.nouns})"
            )
    else:
        if first not in vocab.nouns or second not in vocab.adjectives:
            raise AssertionError(
                f"Room code {code!r} does not match {locale!r} noun-adj vocabulary "
                f"(first={first!r} in noun={first in vocab.nouns}, "
                f"second={second!r} in adj={second in vocab.adjectives})"
            )


def make_forgiving_variants(code: str) -> list[str]:
    """Generate realistic forgiving user-entry variants for an existing canonical code."""
    parts = code.split("-")
    first, second = parts[0], parts[1]
    rest = "-" + "-".join(parts[2:]) if len(parts) > 2 else ""

    # Replace common vowels with diacritic variants to verify NFD stripping.
    accent_map = str.maketrans({"a": "á", "e": "é", "o": "ö", "u": "ü", "i": "í"})
    accented = f"{first.lower().translate(accent_map)} {second.lower()}{rest}"

    variants = [
        f"  {first.lower()} {second.lower()}{rest}  ",
        f"{first.lower()}_{second.upper()}{rest}",
        f"{first}---{second}{rest}",
        accented,
        f"{first.lower()}{second.lower()}{rest.replace('-', '')}",
        f"  {first.upper()}{second.upper()}{rest.replace('-', '')}  ",
    ]
    # Include German eszett variant if the code contains SS.
    if "SS" in code:
        variants.append(code.lower().replace("ss", "ß"))
    return variants
