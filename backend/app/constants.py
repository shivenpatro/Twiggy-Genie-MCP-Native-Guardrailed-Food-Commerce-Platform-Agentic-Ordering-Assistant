"""Domain constants: cities, coordinates, diets, allergen synonyms, order lifecycle."""

from __future__ import annotations

import re
from typing import Final

# Dataset city centers computed from the 20 restaurants per city in data/raw/restaurants.json
CITY_COORDS: Final[dict[str, tuple[float, float]]] = {
    "Bengaluru": (12.96801, 77.58710),
    "Chennai": (13.06893, 80.27467),
    "Delhi": (28.62248, 77.21457),
    "Hyderabad": (17.38923, 78.48036),
    "Mumbai": (19.05897, 72.87822),
    "Pune": (18.51159, 73.87447),
}

CITY_DEFAULT_ADDRESSES: Final[dict[str, str]] = {
    "Bengaluru": "Indiranagar 100 Feet Road, Bengaluru",
    "Chennai": "Anna Nagar 2nd Avenue, Chennai",
    "Delhi": "Connaught Place Inner Circle, Delhi",
    "Hyderabad": "Banjara Hills Road No. 12, Hyderabad",
    "Mumbai": "Bandra West Linking Road, Mumbai",
    "Pune": "Koregaon Park Lane 6, Pune",
}

CITY_ALIASES: Final[dict[str, str]] = {
    "bengaluru": "Bengaluru",
    "bangalore": "Bengaluru",
    "blr": "Bengaluru",
    "chennai": "Chennai",
    "madras": "Chennai",
    "maa": "Chennai",
    "delhi": "Delhi",
    "new delhi": "Delhi",
    "ncr": "Delhi",
    "hyderabad": "Hyderabad",
    "hyd": "Hyderabad",
    "mumbai": "Mumbai",
    "bombay": "Mumbai",
    "bom": "Mumbai",
    "pune": "Pune",
    "poona": "Pune",
    "pnq": "Pune",
}

VALID_DIETS: Final[tuple[str, ...]] = ("veg", "nonveg", "jain", "eggetarian")

DIET_ALIASES: Final[dict[str, str]] = {
    "veg": "veg",
    "vegetarian": "veg",
    "pure veg": "veg",
    "pure-veg": "veg",
    "shakahari": "veg",
    "nonveg": "nonveg",
    "non-veg": "nonveg",
    "non veg": "nonveg",
    "non_veg": "nonveg",
    "nonvegetarian": "nonveg",
    "non-vegetarian": "nonveg",
    "meat": "nonveg",
    "jain": "jain",
    "pure jain": "jain",
    "jain-friendly": "jain",
    "jain_friendly": "jain",
    "eggetarian": "eggetarian",
    "egg": "eggetarian",
    "eggy": "eggetarian",
    "ovo": "eggetarian",
    "ovo-vegetarian": "eggetarian",
    "veg+egg": "eggetarian",
}

CANONICAL_ALLERGENS: Final[tuple[str, ...]] = (
    "peanut",
    "tree_nut",
    "dairy",
    "gluten",
    "shellfish",
    "soy",
    "egg",
    "sesame",
)

ALLERGEN_ALIASES: Final[dict[str, str]] = {
    "peanut": "peanut",
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    "mungfali": "peanut",
    "moongfali": "peanut",
    "singdana": "peanut",
    "peanut butter": "peanut",
    "tree_nut": "tree_nut",
    "tree nut": "tree_nut",
    "tree nuts": "tree_nut",
    "treenut": "tree_nut",
    "treenuts": "tree_nut",
    "nut": "tree_nut",
    "nuts": "tree_nut",
    "cashew": "tree_nut",
    "cashews": "tree_nut",
    "kaju": "tree_nut",
    "almond": "tree_nut",
    "almonds": "tree_nut",
    "badam": "tree_nut",
    "pistachio": "tree_nut",
    "pista": "tree_nut",
    "walnut": "tree_nut",
    "akhrot": "tree_nut",
    "hazelnut": "tree_nut",
    "dairy": "dairy",
    "milk": "dairy",
    "lactose": "dairy",
    "cheese": "dairy",
    "paneer": "dairy",
    "ghee": "dairy",
    "butter": "dairy",
    "cream": "dairy",
    "curd": "dairy",
    "dahi": "dairy",
    "yogurt": "dairy",
    "yoghurt": "dairy",
    "gluten": "gluten",
    "wheat": "gluten",
    "maida": "gluten",
    "atta": "gluten",
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "prawns": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "lobster": "shellfish",
    "jhinga": "shellfish",
    "soy": "soy",
    "soya": "soy",
    "tofu": "soy",
    "edamame": "soy",
    "soybean": "soy",
    "soybeans": "soy",
    "egg": "egg",
    "eggs": "egg",
    "anda": "egg",
    "ande": "egg",
    "sesame": "sesame",
    "til": "sesame",
    "tahini": "sesame",
}

# Comprehensive lexical derivative/synonym terms scanned on dish name + description
ALLERGEN_SYNONYMS: Final[dict[str, tuple[str, ...]]] = {
    "peanut": ("peanut", "peanuts", "groundnut", "groundnuts", "mungfali", "moongfali", "singdana", "satay"),
    "tree_nut": (
        "tree nut",
        "tree nuts",
        "cashew",
        "cashews",
        "kaju",
        "almond",
        "almonds",
        "badam",
        "pistachio",
        "pistachios",
        "pista",
        "walnut",
        "walnuts",
        "akhrot",
        "hazelnut",
        "hazelnuts",
        "pecan",
        "macadamia",
        "pine nut",
    ),
    "dairy": (
        "dairy",
        "milk",
        "paneer",
        "ghee",
        "butter",
        "cream",
        "cheese",
        "curd",
        "dahi",
        "yogurt",
        "yoghurt",
        "makhani",
        "malai",
        "kheer",
        "lassi",
        "chaas",
        "khoya",
        "mawa",
        "rabri",
        "lactose",
        "whey",
        "casein",
        "gulab jamun",
        "rasmalai",
        "ice cream",
    ),
    "gluten": (
        "gluten",
        "wheat",
        "atta",
        "maida",
        "roti",
        "naan",
        "paratha",
        "kulcha",
        "bhatura",
        "bhature",
        "puri",
        "poori",
        "pasta",
        "bread",
        "noodle",
        "noodles",
        "samosa",
        "dabeli",
        "vada pav",
        "bun",
        "brownie",
        "barley",
        "rye",
        "semolina",
        "sooji",
        "rava",
    ),
    "shellfish": (
        "shellfish",
        "prawn",
        "prawns",
        "shrimp",
        "shrimps",
        "crab",
        "lobster",
        "jhinga",
        "clam",
        "clams",
        "mussel",
        "mussels",
        "oyster",
        "oysters",
        "squid",
        "calamari",
    ),
    "soy": ("soy", "soya", "tofu", "edamame", "tempeh", "miso", "manchurian"),
    "egg": ("egg", "eggs", "anda", "ande", "omelette", "omelet", "bhurji", "mayo", "mayonnaise"),
    "sesame": ("sesame", "til", "tahini", "gingelly"),
}

# Phrases masked before lexical scanning to avoid false positives
ALLERGEN_FALSE_POSITIVE_MASKS: Final[dict[str, tuple[str, ...]]] = {
    "dairy": (
        "peanut butter",
        "almond butter",
        "cashew butter",
        "cocoa butter",
        "coconut milk",
        "soy milk",
        "soya milk",
        "oat milk",
        "almond milk",
        "vegan cheese",
        "butter-free",
        "dairy-free",
        "lactose-free",
    ),
    "egg": ("eggless", "egg-free", "egg free", "eggplant"),
    "tree_nut": ("coconut", "nutmeg", "peanut", "groundnut", "butternut", "water chestnut", "chestnut", "donut", "doughnut"),
    "gluten": ("gluten-free", "gluten free"),
    "peanut": ("peanut-free", "peanut free"),
    "soy": ("soy-free", "soy free"),
    "shellfish": ("shellfish-free", "shellfish free"),
    "sesame": ("sesame-free", "sesame free"),
}

MEAT_AND_SEAFOOD_TERMS: Final[tuple[str, ...]] = (
    "chicken",
    "mutton",
    "lamb",
    "goat",
    "beef",
    "pork",
    "bacon",
    "ham",
    "sausage",
    "pepperoni",
    "turkey",
    "duck",
    "fish",
    "salmon",
    "tuna",
    "pomfret",
    "rohu",
    "surmai",
    "prawn",
    "prawns",
    "shrimp",
    "crab",
    "lobster",
    "squid",
    "calamari",
    "jhinga",
    "keema",
    "kheema",
    "nihari",
    "haleem",
    "murgh",
    "gosht",
    "machli",
    "machi",
)

JAIN_FORBIDDEN_TERMS: Final[tuple[str, ...]] = (
    *MEAT_AND_SEAFOOD_TERMS,
    "egg",
    "eggs",
    "anda",
    "ande",
    "omelette",
    "omelet",
    "onion",
    "onions",
    "pyaz",
    "pyaaz",
    "kanda",
    "shallot",
    "garlic",
    "lehsun",
    "lahsun",
    "potato",
    "potatoes",
    "aloo",
    "batata",
    "ginger",
    "adrak",
    "carrot",
    "gajar",
    "radish",
    "mooli",
    "beetroot",
    "turnip",
    "mushroom",
)

ORDER_STATES: Final[tuple[str, ...]] = (
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
)
TERMINAL_ORDER_STATES: Final[frozenset[str]] = frozenset({"DELIVERED", "CANCELLED"})
CANCELLABLE_ORDER_STATES: Final[frozenset[str]] = frozenset({"PLACED", "ACCEPTED"})

ORDER_STATE_MESSAGES: Final[dict[str, str]] = {
    "PLACED": "Order placed and sent to the restaurant.",
    "ACCEPTED": "Restaurant accepted your order and confirmed prep slot.",
    "PREPARING": "Kitchen is freshly preparing your dishes.",
    "OUT_FOR_DELIVERY": "Delivery partner picked up your order and is on the way.",
    "DELIVERED": "Order delivered. Enjoy your meal!",
    "CANCELLED": "Order was cancelled at your request.",
}

USD_TO_INR: Final[float] = 86.0

# Rough USD per 1M token pricing (input, output) for honest cost estimation
MODEL_PRICING_PER_1M: Final[dict[str, tuple[float, float]]] = {
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-2.5-flash-lite": (0.10, 0.40),
    "gemini-3-flash-preview": (0.30, 1.20),
    "meta/llama-3.3-70b-instruct": (0.00, 0.00),
    "nvidia/nemotron-3.5-lightning-30b-a3b": (0.00, 0.00),
    "llama-3.3-70b-versatile": (0.00, 0.00),
    "gpt-oss-120b": (0.00, 0.00),
    "gpt-4o-mini": (0.15, 0.60),
    "google/gemini-2.5-flash": (0.15, 0.60),
    "deterministic_mcp": (0.00, 0.00),
}


def normalize_city(raw_city: str | None) -> str:
    if not raw_city or not raw_city.strip():
        return "Bengaluru"
    cleaned = re.sub(r"\s+", " ", raw_city.strip()).lower()
    if cleaned in CITY_ALIASES:
        return CITY_ALIASES[cleaned]
    for city in CITY_COORDS:
        if city.lower() == cleaned:
            return city
    # Fallback cleanly to title-cased input only if close; otherwise default to Bengaluru
    for alias, canonical in CITY_ALIASES.items():
        if alias in cleaned:
            return canonical
    raise ValueError(f"Unsupported city '{raw_city}'. Choose from: {', '.join(CITY_COORDS.keys())}")


def normalize_diet(raw_diet: str | None) -> str:
    if not raw_diet or not raw_diet.strip():
        return "veg"
    cleaned = re.sub(r"\s+", " ", raw_diet.strip()).lower()
    if cleaned in DIET_ALIASES:
        return DIET_ALIASES[cleaned]
    raise ValueError(f"Unsupported diet '{raw_diet}'. Valid options: {', '.join(VALID_DIETS)}")


def normalize_allergen(raw_allergen: str) -> str:
    cleaned = re.sub(r"[-_]+", " ", raw_allergen.strip()).lower()
    cleaned = re.sub(r"\s+", " ", cleaned)
    if cleaned in ALLERGEN_ALIASES:
        return ALLERGEN_ALIASES[cleaned]
    # Also try underscore key form
    underscored = cleaned.replace(" ", "_")
    if underscored in ALLERGEN_ALIASES:
        return ALLERGEN_ALIASES[underscored]
    return underscored


def normalize_allergens(raw_list: list[str] | None) -> list[str]:
    if not raw_list:
        return []
    seen: list[str] = []
    for item in raw_list:
        if not item or not str(item).strip():
            continue
        canon = normalize_allergen(str(item))
        if canon and canon not in seen:
            seen.append(canon)
    return seen
