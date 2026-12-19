"""Other Essentials: legally permitted tobacco, seasonal and miscellaneous items.

Only products that may lawfully be sold by a licensed kirana are listed here.
Chewing tobacco and pan masala are excluded because they are banned in many states.
"""

from .base import P

CATEGORY = "Other Essentials"

PRODUCTS = [
    # ---------------- Tobacco (adults only) ----------------
    P("Gold Flake Kings (Choti Gold) 10s", "Tobacco (Adults 18+)", "pkt", 110,
      brand="Gold Flake", pack_sizes="10 sticks, 20 sticks",
      aliases=["gold flake", "choti gold", "gold flake kings", "cigarette", "cigarettes"],
      keywords=["cigarette", "gold flake"]),
    P("Wills Navy Cut 10s", "Tobacco (Adults 18+)", "pkt", 120,
      brand="Wills Navy Cut", pack_sizes="10 sticks, 20 sticks",
      aliases=["wills", "navy cut", "wills navy cut"],
      keywords=["cigarette", "wills"]),
    P("Bidi Bundle 25 pcs", "Tobacco (Adults 18+)", "pkt", 40,
      pack_sizes="25 pcs",
      aliases=["bidi", "beedi", "bidi bundle"],
      keywords=["bidi"]),

    # ---------------- Seasonal & festive ----------------
    P("Umbrella 1 pc", "Seasonal & Festive", "pcs", 350,
      pack_sizes="1 pc",
      aliases=["umbrella", "chhatri", "kode", "rain umbrella"],
      keywords=["umbrella"]),
    P("Raincoat 1 pc", "Seasonal & Festive", "pcs", 300,
      pack_sizes="1 pc",
      aliases=["raincoat", "rain coat", "rain jacket"],
      keywords=["raincoat"]),
    P("Diwali Diya Pack 12 pcs", "Seasonal & Festive", "pkt", 60,
      pack_sizes="12 pcs",
      aliases=["diwali diya", "diya pack", "festival diya"],
      keywords=["diwali", "diya"]),
    P("Rakhi 1 pc", "Seasonal & Festive", "pcs", 40,
      pack_sizes="1 pc",
      aliases=["rakhi", "rakhi thread", "raksha bandhan rakhi"],
      keywords=["rakhi"]),
    P("Amul Vanilla Ice Cream 700ml", "Seasonal & Festive", "pkt", 220,
      brand="Amul", pack_sizes="700 ml, 1.5 L",
      aliases=["ice cream", "vanilla ice cream", "amul ice cream"],
      keywords=["ice cream"]),

    # ---------------- Household misc ----------------
    P("Vinegar 500ml", "Household Misc", "bottle", 45,
      pack_sizes="500 ml, 1 L",
      aliases=["vinegar", "sirka", "white vinegar"],
      keywords=["vinegar"]),
    P("Soy Sauce 200ml", "Household Misc", "bottle", 55,
      pack_sizes="200 ml",
      aliases=["soy sauce", "soya sauce"],
      keywords=["soy sauce"]),
    P("Sewing Thread Reel 1 pc", "Household Misc", "pcs", 15,
      pack_sizes="1 pc, 6 pcs",
      aliases=["sewing thread", "thread reel", "dhaaga"],
      keywords=["sewing thread"]),
    P("Safety Pins 1 Box", "Household Misc", "pkt", 15,
      pack_sizes="1 box",
      aliases=["safety pins", "safety pin"],
      keywords=["safety pins"]),
    P("Rubber Bands 1 Pack", "Household Misc", "pkt", 20,
      pack_sizes="1 pack",
      aliases=["rubber bands", "rubber band"],
      keywords=["rubber bands"]),
    P("Padlock 1 pc", "Household Misc", "pcs", 120,
      pack_sizes="1 pc",
      aliases=["padlock", "lock", "talna"],
      keywords=["padlock"]),
    P("Cycle Pump 1 pc", "Household Misc", "pcs", 250,
      pack_sizes="1 pc",
      aliases=["cycle pump", "bicycle pump", "air pump"],
      keywords=["cycle pump"]),
    P("Shoe Polish 40g", "Household Misc", "pcs", 55,
      pack_sizes="40 g",
      aliases=["shoe polish", "boot polish"],
      keywords=["shoe polish"]),
    P("Carry Bags (Cloth) 1 pc", "Household Misc", "pcs", 25,
      pack_sizes="1 pc",
      aliases=["cloth bag", "carry bag", "shopping bag"],
      keywords=["cloth bag"]),
]
