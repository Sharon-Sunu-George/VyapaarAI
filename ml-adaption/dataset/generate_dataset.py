"""
Reproducible dataset generator for VyapaarAI (Indian kirana order extraction).

Generates:
  - dataset/train_seed.jsonl (250 unique examples, including 4 gold behavioral anchors)
  - dataset/eval.jsonl (50 completely disjoint examples)

Usage:
  python ml-adaption/dataset/generate_dataset.py
  python ml-adaption/dataset/generate_dataset.py --seed 42 --train-count 250 --eval-count 50
"""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path
from typing import Any

# ---------------------------------------------------------------------------
# 1. Rich Catalog: 80+ Indian kirana items across 7 categories
# ---------------------------------------------------------------------------
# Each item: (product_name, category, aliases, default_units, is_ambiguous_by_default)
CATALOG: list[tuple[str, str, list[str], list[str], bool]] = [
    # 1. Staples & Grains (19)
    ("Rice", "staples_grains", ["chawal", "chavl", "rice", "sada chawal", "akki"], ["kg", "g", "bori"], False),
    ("Basmati Rice", "staples_grains", ["basmati", "basmati chawal", "india gate basmati"], ["kg", "g"], False),
    ("Aashirvaad Atta", "staples_grains", ["ashirvad atta", "aashirvaad atta", "ashirwaad aata"], ["kg", "packet"], False),
    ("Chakki Atta", "staples_grains", ["atta", "aata", "gehu atta", "chakki aata", "godhi hittu"], ["kg", "bori"], False),
    ("Besan", "staples_grains", ["besan", "chana besan", "besan packet"], ["kg", "g", "packet"], False),
    ("Maida", "staples_grains", ["maida", "meda"], ["kg", "g"], False),
    ("Sooji", "staples_grains", ["sooji", "suji", "rava"], ["kg", "g", "packet"], False),
    ("Poha", "staples_grains", ["poha", "chivda", "poha packet"], ["kg", "g", "packet"], False),
    ("Toor Dal", "staples_grains", ["toor dal", "arhar dal", "tuvar dal", "togari bele", "bele"], ["kg", "g"], False),
    ("Moong Dal", "staples_grains", ["moong dal", "mung dal", "pili moong"], ["kg", "g"], False),
    ("Chana Dal", "staples_grains", ["chana dal", "channa dal"], ["kg", "g"], False),
    ("Urad Dal", "staples_grains", ["urad dal", "kali dal", "urad"], ["kg", "g"], False),
    ("Masoor Dal", "staples_grains", ["masoor dal", "lal masoor"], ["kg", "g"], False),
    ("Rajma", "staples_grains", ["rajma", "lal rajma"], ["kg", "g"], False),
    ("Kabuli Chana", "staples_grains", ["kabuli chana", "safed chana", "chole"], ["kg", "g"], False),
    ("Sugar", "staples_grains", ["sugar", "cheeni", "chini", "shakkar", "sakkare"], ["kg", "g", "bori"], False),
    ("Jaggery", "staples_grains", ["gud", "jaggery", "gur"], ["kg", "g"], False),
    ("Tata Salt", "staples_grains", ["tata namak", "tata salt", "namak tata"], ["packet", "kg"], False),
    ("Rock Salt", "staples_grains", ["sendha namak", "rock salt", "uppu"], ["g", "packet"], False),

    # 2. Oils & Ghee (10)
    ("Fortune Sunflower Oil", "oils_ghee", ["fortun sunflwr", "fortune oil", "fortune sunflower"], ["L", "ml", "packet", "tin"], False),
    ("Mustard Oil", "oils_ghee", ["sarson tel", "sarso oil", "mustard oil"], ["L", "ml", "bottle"], False),
    ("Groundnut Oil", "oils_ghee", ["moongfali tel", "groundnut oil"], ["L", "tin"], False),
    ("Coconut Oil", "oils_ghee", ["nariyal tel", "parachute oil", "coconut oil"], ["ml", "bottle"], False),
    ("Amul Ghee", "oils_ghee", ["amul ghee", "amul desi ghee"], ["L", "ml", "tin"], False),
    ("Cow Ghee", "oils_ghee", ["gai ka ghee", "cow ghee", "desi ghee", "tuppa"], ["L", "ml", "g"], False),
    ("Dalda Vanaspati", "oils_ghee", ["dalda", "vanaspati ghee"], ["kg", "g", "packet"], False),
    ("Soyabean Oil", "oils_ghee", ["soyabean oil", "soya oil"], ["L", "packet"], False),
    ("Olive Oil", "oils_ghee", ["olive oil", "jaitun tel"], ["ml", "bottle"], False),
    ("Cooking Oil", "oils_ghee", ["oil packet", "tel", "cooking oil", "enne", "enne packet"], ["L", "packet"], True),

    # 3. Spices & Masalas (14)
    ("Turmeric Powder", "spices_masalas", ["haldi", "haldi powder", "turmeric", "arishina"], ["g", "packet"], False),
    ("Red Chilli Powder", "spices_masalas", ["lal mirch", "mirchi powder", "chilli powder", "menasinakayi pudi"], ["g", "packet"], False),
    ("Coriander Powder", "spices_masalas", ["dhaniya powder", "dhania", "coriander powder"], ["g", "packet"], False),
    ("Cumin Seeds", "spices_masalas", ["jeera", "jira", "cumin", "jeerige"], ["g", "kg"], False),
    ("Garam Masala", "spices_masalas", ["garam masala", "grm masala"], ["g", "packet"], False),
    ("Mustard Seeds", "spices_masalas", ["rai", "sarson dana", "mustard seeds"], ["g"], False),
    ("Black Pepper", "spices_masalas", ["kali mirch", "black pepper"], ["g"], False),
    ("Hing", "spices_masalas", ["hing", "asafoetida", "everest hing"], ["g", "dabbi"], False),
    ("Everest Pav Bhaji Masala", "spices_masalas", ["pav bhaji masala", "everest pav bhaji"], ["packet", "g"], False),
    ("MDH Chana Masala", "spices_masalas", ["chana masala", "mdh chana masala"], ["packet", "g"], False),
    ("Maggi Magic Masala", "spices_masalas", ["maggi masala", "magic masala"], ["packet", "pcs"], False),
    ("Cardamom", "spices_masalas", ["elaichi", "hari elaichi", "cardamom"], ["g", "packet"], False),
    ("Cloves", "spices_masalas", ["laung", "long", "cloves"], ["g"], False),
    ("Bay Leaf", "spices_masalas", ["tej patta", "bay leaf"], ["g", "packet"], False),

    # 4. Packaged Snacks & Biscuits (14)
    ("Parle-G", "packaged_snacks_biscuits", ["parle g", "parleg", "parle-g"], ["packet", "peti", "pcs"], False),
    ("Good Day", "packaged_snacks_biscuits", ["good day", "goodday biscuit"], ["packet", "pcs"], False),
    ("Marie Gold", "packaged_snacks_biscuits", ["marie gold", "marie biscuit"], ["packet", "pcs"], False),
    ("Bourbon", "packaged_snacks_biscuits", ["bourbon", "bourbon biscuit"], ["packet", "pcs"], False),
    ("Oreo", "packaged_snacks_biscuits", ["oreo", "oreo biscuit"], ["packet", "pcs"], False),
    ("Maggi Noodles", "packaged_snacks_biscuits", ["maggi", "maggie", "maggi noodle"], ["packet", "pcs", "peti"], False),
    ("Yippee Noodles", "packaged_snacks_biscuits", ["yippee", "yippee noodles"], ["packet", "pcs"], False),
    ("Kurkure", "packaged_snacks_biscuits", ["kurkure", "kurkure packet"], ["packet", "pcs"], False),
    ("Lays Chips", "packaged_snacks_biscuits", ["lays", "lays chips", "blue lays"], ["packet", "pcs"], False),
    ("Haldiram Bhujia", "packaged_snacks_biscuits", ["bhujia", "haldiram bhujia", "aloo bhujia"], ["packet", "g"], False),
    ("Namkeen Mixture", "packaged_snacks_biscuits", ["namkeen", "mixture", "khatta meetha"], ["packet", "g"], False),
    ("Rusk", "packaged_snacks_biscuits", ["rusk", "toast", "suji rusk"], ["packet", "kg"], False),
    ("Bread", "packaged_snacks_biscuits", ["bread", "brown bread", "pav"], ["packet", "pcs"], False),
    ("Biscuits", "packaged_snacks_biscuits", ["biscuits", "biskut", "biskoot", "biskattu"], ["packet"], True),

    # 5. Dairy & Beverages (17)
    ("Amul Taaza Milk", "dairy_beverages", ["amul milk blue", "amul taaza", "taaza dudh", "haalu"], ["packet", "L"], False),
    ("Amul Gold Milk", "dairy_beverages", ["amul gold", "full cream milk", "lal amul"], ["packet", "L"], False),
    ("Curd", "dairy_beverages", ["dahi", "curd", "amul dahi", "mosaru"], ["packet", "g", "kg"], False),
    ("Paneer", "dairy_beverages", ["paneer", "amul paneer", "fresh paneer"], ["g", "kg", "packet"], False),
    ("Amul Butter", "dairy_beverages", ["amul butter", "makhan", "butter"], ["g", "packet"], False),
    ("Cheese Slices", "dairy_beverages", ["cheese", "amul cheese", "cheese slice"], ["packet", "pcs"], False),
    ("Tata Tea", "dairy_beverages", ["tata tea", "tata chai", "chai patti"], ["g", "kg", "packet"], False),
    ("Red Label Tea", "dairy_beverages", ["red label", "red label chai"], ["g", "packet"], False),
    ("Nescafe Coffee", "dairy_beverages", ["nescafe", "coffee", "nescafe pouch"], ["g", "packet", "bottle"], False),
    ("Bru Coffee", "dairy_beverages", ["bru", "bru coffee"], ["g", "packet"], False),
    ("Bournvita", "dairy_beverages", ["bournvita", "bornvita"], ["g", "jar"], False),
    ("Horlicks", "dairy_beverages", ["horlicks", "horlics"], ["g", "jar"], False),
    ("Thums Up", "dairy_beverages", ["thumbs up", "thums up", "thumps up"], ["bottle", "peti", "L"], False),
    ("Coca-Cola", "dairy_beverages", ["coke", "coca cola", "kok"], ["bottle", "peti", "L"], False),
    ("Sprite", "dairy_beverages", ["sprite", "sprit"], ["bottle", "peti", "L"], False),
    ("Maaza", "dairy_beverages", ["maaza", "maza"], ["bottle", "peti", "packet"], False),
    ("Bisleri Water", "dairy_beverages", ["bisleri", "pani bottle", "water bottle"], ["bottle", "peti"], False),

    # 6. Soaps & Detergents (14)
    ("Lux Soap", "soaps_detergents", ["lux soap", "lux", "lux saboon", "soapu"], ["pcs", "dozen", "packet"], False),
    ("Lifebuoy Soap", "soaps_detergents", ["lifebuoy", "lifeboy soap"], ["pcs", "dozen"], False),
    ("Dettol Soap", "soaps_detergents", ["dettol soap", "detol"], ["pcs", "packet"], False),
    ("Dove Soap", "soaps_detergents", ["dove", "dove soap"], ["pcs", "packet"], False),
    ("Surf Excel", "soaps_detergents", ["surf excel", "surf", "surf packet"], ["kg", "g", "packet"], False),
    ("Tide Detergent", "soaps_detergents", ["tide", "tide powder"], ["kg", "g", "packet"], False),
    ("Ariel Detergent", "soaps_detergents", ["ariel", "ariel powder"], ["kg", "g"], False),
    ("Rin Bar", "soaps_detergents", ["rin", "rin saboon", "rin bar"], ["pcs", "dozen"], False),
    ("Vim Bar", "soaps_detergents", ["vim bar", "vim saboon", "vim"], ["pcs", "packet"], False),
    ("Vim Liquid", "soaps_detergents", ["vim liquid", "vim gel"], ["ml", "bottle"], False),
    ("Harpic", "soaps_detergents", ["harpic", "harpic bottle"], ["ml", "bottle"], False),
    ("Lizol", "soaps_detergents", ["lizol", "floor cleaner"], ["ml", "L", "bottle"], False),
    ("Colgate Toothpaste", "soaps_detergents", ["colgate", "paste", "colgate paste"], ["g", "pcs"], False),
    ("Clinic Plus Shampoo", "soaps_detergents", ["clinic plus", "shampoo", "clinic plus pouch"], ["pcs", "bottle", "packet"], False),

    # 7. Bulk / Produce Items (10)
    ("Onion", "bulk_items", ["onion", "pyaz", "kanda", "eerulli"], ["kg", "bori"], False),
    ("Potato", "bulk_items", ["potato", "aloo", "alu"], ["kg", "bori"], False),
    ("Tomato", "bulk_items", ["tomato", "tamatar"], ["kg"], False),
    ("Garlic", "bulk_items", ["garlic", "lahsun", "lasan", "bellulli"], ["g", "kg"], False),
    ("Ginger", "bulk_items", ["ginger", "adrak"], ["g", "kg"], False),
    ("Green Chilli", "bulk_items", ["hari mirch", "green chilli"], ["g"], False),
    ("Dry Red Chilli", "bulk_items", ["sukhi mirch", "dry chilli"], ["g", "kg"], False),
    ("Peanuts", "bulk_items", ["moongfali", "singdana", "peanuts"], ["g", "kg"], False),
    ("Makhana", "bulk_items", ["makhana", "fox nuts"], ["g", "packet"], False),
    ("Cashews", "bulk_items", ["kaju", "cashews"], ["g", "kg"], False),
]

assert len(CATALOG) >= 80, f"Expected 80+ items, got {len(CATALOG)}"

CUSTOMERS = [
    "Ramesh", "Suresh Store", "Anita", "Vijay", "Pooja", "Manoj", "Deepak",
    "Kavita", "Rajesh", "Sunita", "Sharma Ji", "Gupta Kirana", "Neha", "Amit",
    "Kiran", "Mohan", "Sita", "Vikram", "Ritu", "Prakash", "Alok", "Meena",
    "Santosh", "Rahul", "Priya", "Babu", "Ganesh", "Lakshmi", "Arjun", "rekha",
]

PAYMENT_PENDING_CUES_HINGLISH = [
    "udhaar likh lena",
    "khata mein dal dena",
    "baaki likh lo",
    "baad mein dunga",
    "credit pe rakhna",
    "udhar h",
    "hisab mein likh lena",
]

PAYMENT_PENDING_CUES_KANGLISH = [
    "baki ide",
    "udri",
    "account ge haki",
    "mundhe kodtini",
]

PAYMENT_PENDING_CUES_ENGLISH = [
    "add to credit",
    "will pay later",
    "keep on account",
]

PAYMENT_PAID_CUES_HINGLISH = [
    "gpay kr diya hai",
    "upi kar diya",
    "cash de diya hai",
    "paytm done",
    "paise de diye",
    "phonepe kr diya",
]

PAYMENT_PAID_CUES_KANGLISH = [
    "gpay madidini",
    "cash kottidini",
    "paid agide",
]

PAYMENT_PAID_CUES_ENGLISH = [
    "paid via gpay",
    "paid cash",
    "upi payment done",
]

NOTES_MAP_HINGLISH = [
    ("sham ko bhej dena", "Deliver in the evening"),
    ("subah bhej dena", "Deliver in the morning"),
    ("ghar pe bhej dena", "Deliver to home"),
    ("jaldi chahiye", "Urgent delivery"),
    ("bill bana dena", "Prepare bill"),
    ("accha wala dena", "Provide good quality"),
    ("pack karke rakhna", "Keep packed for pickup"),
    ("bachhe ko de dena", "Hand over to child"),
]

NOTES_MAP_KANGLISH = [
    ("sanje kalisi", "Deliver in the evening"),
    ("beligge kalisi", "Deliver in the morning"),
    ("manege kalisi", "Deliver to home"),
    ("bega beku", "Urgent delivery"),
    ("bill madi", "Prepare bill"),
]

NOTES_MAP_ENGLISH = [
    ("deliver in the evening", "Deliver in the evening"),
    ("send by morning", "Deliver in the morning"),
    ("send home", "Deliver to home"),
    ("urgent please", "Urgent delivery"),
    ("keep packed", "Keep packed for pickup"),
]

HINGLISH_FRACTIONS: list[tuple[str, float, str]] = [
    ("aadha", 0.5, "kg"),
    ("adha", 0.5, "kg"),
    ("paune", 0.75, "kg"),
    ("sawa", 1.25, "kg"),
    ("dedh", 1.5, "kg"),
    ("dhai", 2.5, "kg"),
    ("1 pao", 250, "g"),
    ("ek pao", 250, "g"),
    ("2 pao", 500, "g"),
]

KANGLISH_FRACTIONS: list[tuple[str, float, str]] = [
    ("ardha", 0.5, "kg"),
    ("kaalu", 250, "g"),
    ("mukkalu", 0.75, "kg"),
    ("onduvare", 1.5, "kg"),
    ("eraduvare", 2.5, "kg"),
]

KANGLISH_NUMBERS: dict[int, str] = {
    1: "ondu",
    2: "eradu",
    3: "mooru",
    4: "naalku",
    5: "aidu",
}

# ---------------------------------------------------------------------------
# 2. Gold Examples (exact behavioral standard)
# ---------------------------------------------------------------------------
GOLD_EXAMPLES: list[dict[str, Any]] = [
    {
        "prompt": "Ramesh bhai - dhai kilo chawal, 1 pao jeera, aur ek tata namak packet. udhaar likh lena",
        "completion": {
            "customer_name": "Ramesh",
            "payment_status": "pending",
            "notes": None,
            "items": [
                {"raw_term": "dhai kilo chawal", "product_name": "Rice", "quantity": 2.5, "unit": "kg", "status": "clear", "resolved_via_memory": False, "memory_note": None},
                {"raw_term": "1 pao jeera", "product_name": "Cumin Seeds", "quantity": 250, "unit": "g", "status": "clear", "resolved_via_memory": False, "memory_note": None},
                {"raw_term": "ek tata namak packet", "product_name": "Tata Salt", "quantity": 1, "unit": "packet", "status": "clear", "resolved_via_memory": False, "memory_note": None},
            ],
        },
    },
    {
        "prompt": "2 kg sugar, one oil packet, thoda haldi, biscuits",
        "completion": {
            "customer_name": None,
            "payment_status": "unknown",
            "notes": None,
            "items": [
                {"raw_term": "2 kg sugar", "product_name": "Sugar", "quantity": 2, "unit": "kg", "status": "clear", "resolved_via_memory": False, "memory_note": None},
                {"raw_term": "one oil packet", "product_name": "Cooking Oil", "quantity": None, "unit": None, "status": "ambiguous", "resolved_via_memory": False, "memory_note": None},
                {"raw_term": "thoda haldi", "product_name": "Turmeric Powder", "quantity": None, "unit": None, "status": "ambiguous", "resolved_via_memory": False, "memory_note": None},
                {"raw_term": "biscuits", "product_name": "Biscuits", "quantity": None, "unit": None, "status": "ambiguous", "resolved_via_memory": False, "memory_note": None},
            ],
        },
    },
    {
        "prompt": "5kg ashirvad atta, 2ltr fortun sunflwr, gpay kr diya hai sham ko bhej dena",
        "completion": {
            "customer_name": None,
            "payment_status": "paid",
            "notes": "Deliver in the evening",
            "items": [
                {"raw_term": "5kg ashirvad atta", "product_name": "Aashirvaad Atta", "quantity": 5, "unit": "kg", "status": "clear", "resolved_via_memory": False, "memory_note": None},
                {"raw_term": "2ltr fortun sunflwr", "product_name": "Fortune Sunflower Oil", "quantity": 2, "unit": "L", "status": "clear", "resolved_via_memory": False, "memory_note": None},
            ],
        },
    },
    {
        "prompt": "Suresh Store: 2 bori onion, 3 peti thumbs up, 1 darjan lux soap",
        "completion": {
            "customer_name": "Suresh Store",
            "payment_status": "unknown",
            "notes": None,
            "items": [
                {"raw_term": "2 bori onion", "product_name": "Onion", "quantity": 2, "unit": "bori", "status": "clear", "resolved_via_memory": False, "memory_note": None},
                {"raw_term": "3 peti thumbs up", "product_name": "Thums Up", "quantity": 3, "unit": "peti", "status": "clear", "resolved_via_memory": False, "memory_note": None},
                {"raw_term": "1 darjan lux soap", "product_name": "Lux Soap", "quantity": 1, "unit": "dozen", "status": "clear", "resolved_via_memory": False, "memory_note": None},
            ],
        },
    },
    {
        "prompt": "swalpa arishina, ondu enne packet, biskattu",
        "completion": {
            "customer_name": None,
            "payment_status": "unknown",
            "notes": None,
            "items": [
                {"raw_term": "swalpa arishina", "product_name": "Turmeric Powder", "quantity": None, "unit": None, "status": "ambiguous", "resolved_via_memory": False, "memory_note": None},
                {"raw_term": "ondu enne packet", "product_name": "Cooking Oil", "quantity": None, "unit": None, "status": "ambiguous", "resolved_via_memory": False, "memory_note": None},
                {"raw_term": "biskattu", "product_name": "Biscuits", "quantity": None, "unit": None, "status": "ambiguous", "resolved_via_memory": False, "memory_note": None},
            ],
        },
    },
]

STYLES = [
    "whatsapp_multiline",
    "comma_runon",
    "voice_to_text",
    "shorthand_abbrev",
    "typos_noisy",
    "hinglish_fractions",
    "customer_prefixed",
    "mixed_clear_ambiguous",
    "payment_pending_cues",
    "payment_paid_cues",
    "delivery_notes_style",
    "wholesale_bulk",
]


def _format_clear_item(rng: random.Random, item: tuple[str, str, list[str], list[str], bool], style: str, lang: str) -> dict[str, Any]:
    product_name, _cat, aliases, units, _amb = item
    alias = rng.choice(aliases)
    unit = rng.choice(units)

    if lang == "kanglish" and "kg" in units and rng.random() < 0.45:
        frac_word, qty, frac_unit = rng.choice(KANGLISH_FRACTIONS)
        if frac_unit == "g":
            raw_term = f"{frac_word} {alias}"
            return {
                "raw_term": raw_term,
                "product_name": product_name,
                "quantity": qty,
                "unit": "g",
                "status": "clear",
                "resolved_via_memory": False,
                "memory_note": None,
            }
        raw_term = f"{frac_word} kg {alias}"
        return {
            "raw_term": raw_term,
            "product_name": product_name,
            "quantity": qty,
            "unit": "kg",
            "status": "clear",
            "resolved_via_memory": False,
            "memory_note": None,
        }

    if lang == "hinglish" and style == "hinglish_fractions" and "kg" in units and rng.random() < 0.7:
        frac_word, qty, frac_unit = rng.choice(HINGLISH_FRACTIONS)
        if frac_unit == "g":
            raw_term = f"{frac_word} {alias}"
            return {
                "raw_term": raw_term,
                "product_name": product_name,
                "quantity": qty,
                "unit": "g",
                "status": "clear",
                "resolved_via_memory": False,
                "memory_note": None,
            }
        unit_word = rng.choice(["kilo", "kg"])
        raw_term = f"{frac_word} {unit_word} {alias}"
        return {
            "raw_term": raw_term,
            "product_name": product_name,
            "quantity": qty,
            "unit": "kg",
            "status": "clear",
            "resolved_via_memory": False,
            "memory_note": None,
        }

    # Choose quantity based on unit
    if unit == "g":
        qty: int | float = rng.choice([50, 100, 200, 250, 500])
        unit_str = rng.choice(["g", "gm", "gram"])
    elif unit == "ml":
        qty = rng.choice([100, 200, 250, 500])
        unit_str = "ml"
    elif unit == "kg":
        qty = rng.choice([1, 2, 3, 5, 10, 0.5, 1.5])
        unit_str = rng.choice(["kg", "kilo"])
    elif unit == "L":
        qty = rng.choice([1, 2, 5])
        unit_str = rng.choice(["ltr", "L", "litre"])
    elif unit == "dozen":
        qty = rng.choice([1, 2, 3])
        unit_str = rng.choice(["darjan", "dozen", "dz"])
    elif unit in ("bori", "peti"):
        qty = rng.choice([1, 2, 3, 4, 5])
        unit_str = unit
    elif unit in ("tin", "jar", "bottle", "dabbi"):
        qty = rng.choice([1, 2, 3, 4, 6])
        unit_str = unit
        unit = "piece"
    else:
        qty = rng.choice([1, 2, 3, 4, 6])
        if unit == "pcs":
            unit = "piece"
        if style == "shorthand_abbrev":
            unit_str = {"packet": "pkt", "piece": "pcs"}.get(unit, unit)
        else:
            unit_str = "pcs" if unit == "piece" and rng.random() < 0.5 else unit

    if lang == "kanglish" and isinstance(qty, int) and qty in KANGLISH_NUMBERS and rng.random() < 0.55:
        qty_str = KANGLISH_NUMBERS[qty]
        raw_term = f"{qty_str} {unit_str} {alias}"
    elif style == "shorthand_abbrev":
        raw_term = f"{qty}{unit_str} {alias}"
    elif lang == "hinglish" and rng.random() < 0.35 and qty == 1 and unit_str in ("packet", "bottle", "pkt"):
        raw_term = f"ek {alias} {unit_str}"
    else:
        raw_term = f"{qty} {unit_str} {alias}"

    return {
        "raw_term": raw_term,
        "product_name": product_name,
        "quantity": qty,
        "unit": unit,
        "status": "clear",
        "resolved_via_memory": False,
        "memory_note": None,
    }


def _format_ambiguous_item(rng: random.Random, item: tuple[str, str, list[str], list[str], bool], lang: str) -> dict[str, Any]:
    product_name, _cat, aliases, _units, _amb = item
    alias = rng.choice(aliases)
    if lang == "kanglish":
        vague_prefix = rng.choice(["swalpa", "ondu", ""])
    elif lang == "english":
        vague_prefix = rng.choice(["some", "one", ""])
    else:
        vague_prefix = rng.choice(["thoda", "kuch", "1", "ek", ""])
    raw_term = f"{vague_prefix} {alias}".strip()
    return {
        "raw_term": raw_term,
        "product_name": product_name,
        "quantity": None,
        "unit": None,
        "status": "ambiguous",
        "resolved_via_memory": False,
        "memory_note": None,
    }


def generate_example(rng: random.Random, style: str, lang: str) -> dict[str, Any]:
    num_items = rng.randint(2, 5)
    chosen = rng.sample(CATALOG, num_items)

    items: list[dict[str, Any]] = []
    for idx, cat_item in enumerate(chosen):
        if cat_item[4] or (style == "mixed_clear_ambiguous" and idx == num_items - 1):
            items.append(_format_ambiguous_item(rng, cat_item, lang))
        else:
            items.append(_format_clear_item(rng, cat_item, style, lang))

    customer_name: str | None = None
    if style == "customer_prefixed" or rng.random() < 0.3:
        customer_name = rng.choice(CUSTOMERS)

    pending_pool = {
        "english": PAYMENT_PENDING_CUES_ENGLISH,
        "hinglish": PAYMENT_PENDING_CUES_HINGLISH,
        "kanglish": PAYMENT_PENDING_CUES_KANGLISH,
    }[lang]
    paid_pool = {
        "english": PAYMENT_PAID_CUES_ENGLISH,
        "hinglish": PAYMENT_PAID_CUES_HINGLISH,
        "kanglish": PAYMENT_PAID_CUES_KANGLISH,
    }[lang]
    notes_pool = {
        "english": NOTES_MAP_ENGLISH,
        "hinglish": NOTES_MAP_HINGLISH,
        "kanglish": NOTES_MAP_KANGLISH,
    }[lang]

    payment_status = "unknown"
    payment_cue = ""
    if style == "payment_pending_cues" or (style != "payment_paid_cues" and rng.random() < 0.22):
        payment_status = "pending"
        payment_cue = rng.choice(pending_pool)
    elif style == "payment_paid_cues" or rng.random() < 0.22:
        payment_status = "paid"
        payment_cue = rng.choice(paid_pool)

    notes: str | None = None
    note_cue = ""
    if style == "delivery_notes_style" or rng.random() < 0.25:
        note_cue, notes = rng.choice(notes_pool)

    raw_terms = [it["raw_term"] for it in items]

    if style == "whatsapp_multiline":
        bullet = rng.choice(["- ", "* ", ""])
        body = "\n".join(f"{bullet}{t}" for t in raw_terms)
    elif style == "voice_to_text":
        joiner = {"english": " and ", "hinglish": rng.choice([" aur ", " phir "]), "kanglish": rng.choice([" matte ", " "])}[lang]
        body = joiner.join(raw_terms)
    else:
        if len(raw_terms) >= 2 and rng.random() < 0.4:
            conj = {"english": ", and ", "hinglish": ", aur ", "kanglish": ", matte "}[lang]
            body = ", ".join(raw_terms[:-1]) + conj + raw_terms[-1]
        else:
            body = ", ".join(raw_terms)

    prefix = ""
    if customer_name:
        sep = {"english": ": ", "hinglish": rng.choice([" bhai - ", " ji: ", " - "]), "kanglish": rng.choice([" anna - ", " avare: ", ": "])}[lang]
        prefix = f"{customer_name}{sep}"

    suffix_parts = [p for p in (payment_cue, note_cue) if p]
    suffix = ""
    if suffix_parts:
        sep = "\n" if style == "whatsapp_multiline" else rng.choice([". ", ", ", " "])
        suffix = sep + " ".join(suffix_parts)

    prompt = f"{prefix}{body}{suffix}".strip()

    completion = {
        "customer_name": customer_name,
        "payment_status": payment_status,
        "notes": notes,
        "items": items,
    }
    return {"prompt": prompt, "completion": completion}


def serialize_record(example: dict[str, Any]) -> str:
    record = {
        "prompt": example["prompt"],
        "completion": json.dumps(example["completion"], separators=(",", ":"), ensure_ascii=False),
    }
    return json.dumps(record, ensure_ascii=False)


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate VyapaarAI train_seed.jsonl and eval.jsonl")
    parser.add_argument("--seed", type=int, default=42, help="Random seed for reproducibility")
    parser.add_argument("--train-count", type=int, default=300, help="Number of training examples")
    parser.add_argument("--eval-count", type=int, default=60, help="Number of evaluation examples")
    args = parser.parse_args()

    rng = random.Random(args.seed)
    out_dir = Path(__file__).resolve().parent

    seen_prompts: set[str] = set()
    train_examples: list[dict[str, Any]] = []

    # Include the 5 gold examples in train_seed.jsonl
    for g in GOLD_EXAMPLES:
        if g["prompt"] not in seen_prompts:
            seen_prompts.add(g["prompt"])
            train_examples.append(g)

    languages = ["english", "hinglish", "kanglish"]
    style_idx = 0
    while len(train_examples) < args.train_count:
        lang = languages[len(train_examples) % len(languages)]
        style = STYLES[style_idx % len(STYLES)]
        style_idx += 1
        ex = generate_example(rng, style, lang)
        if ex["prompt"] not in seen_prompts:
            seen_prompts.add(ex["prompt"])
            train_examples.append(ex)

    eval_examples: list[dict[str, Any]] = []
    while len(eval_examples) < args.eval_count:
        lang = languages[len(eval_examples) % len(languages)]
        style = STYLES[style_idx % len(STYLES)]
        style_idx += 1
        ex = generate_example(rng, style, lang)
        if ex["prompt"] not in seen_prompts:
            seen_prompts.add(ex["prompt"])
            eval_examples.append(ex)

    train_path = out_dir / "train_seed.jsonl"
    eval_path = out_dir / "eval.jsonl"

    train_path.write_text("\n".join(serialize_record(e) for e in train_examples) + "\n", encoding="utf-8")
    eval_path.write_text("\n".join(serialize_record(e) for e in eval_examples) + "\n", encoding="utf-8")

    print(f"Generated {len(train_examples)} examples -> {train_path}")
    print(f"Generated {len(eval_examples)} disjoint examples -> {eval_path}")


if __name__ == "__main__":
    main()
