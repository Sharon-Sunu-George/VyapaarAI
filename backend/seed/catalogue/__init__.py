"""Assembles and validates the kirana catalogue.

Each category module exposes ``CATEGORY`` and ``PRODUCTS``. This package stitches
them together, generates deterministic SKUs and enforces the rules that keep the
catalogue clean (no duplicate names, no alias owned by two products).
"""

from dataclasses import dataclass

from . import (
    baby,
    beverages,
    dairy_bakery,
    fruits,
    groceries,
    home_kitchen,
    household,
    oils_ghee,
    other,
    personal_care,
    pet,
    pooja,
    snacks,
    spices,
    stationery,
    vegetables,
)
from .base import Product, normalize, slugify

# (sku code, module) in the order aliases are claimed.
MODULES = [
    ("GRO", groceries),
    ("OIL", oils_ghee),
    ("SPC", spices),
    ("SNK", snacks),
    ("BEV", beverages),
    ("DRY", dairy_bakery),
    ("VEG", vegetables),
    ("FRT", fruits),
    ("HHC", household),
    ("PRC", personal_care),
    ("HMK", home_kitchen),
    ("POO", pooja),
    ("BAB", baby),
    ("STA", stationery),
    ("PET", pet),
    ("OTH", other),
]


@dataclass(frozen=True)
class CatalogueEntry:
    sku: str
    category: str
    product: Product

    @property
    def aliases(self) -> tuple[str, ...]:
        return self.product.aliases


def build_catalogue() -> tuple[list[CatalogueEntry], list[str]]:
    """Return (entries, problems). ``problems`` is empty when the data is valid."""
    entries: list[CatalogueEntry] = []
    problems: list[str] = []

    seen_names: dict[str, str] = {}
    seen_aliases: dict[str, str] = {}
    used_skus: set[str] = set()

    for code, module in MODULES:
        category = module.CATEGORY
        for product in module.PRODUCTS:
            # --- duplicate product name ---
            name_key = normalize(product.name)
            if name_key in seen_names:
                problems.append(
                    f"duplicate product name: '{product.name}' ({category}) "
                    f"already defined in {seen_names[name_key]}"
                )
                continue
            seen_names[name_key] = category

            # --- aliases must belong to exactly one product ---
            for alias in product.aliases:
                alias_key = normalize(alias)
                if not alias_key:
                    problems.append(f"empty alias on '{product.name}'")
                    continue
                owner = seen_aliases.get(alias_key)
                if owner is not None:
                    problems.append(
                        f"duplicate alias '{alias}' on '{product.name}' "
                        f"already claimed by '{owner}'"
                    )
            for alias in product.aliases:
                seen_aliases.setdefault(normalize(alias), product.name)

            # --- deterministic unique SKU ---
            base = f"KIR-{code}-{slugify(product.name)}"
            sku = base
            suffix = 2
            while sku in used_skus:
                sku = f"{base}-{suffix}"
                suffix += 1
            used_skus.add(sku)

            entries.append(
                CatalogueEntry(
                    sku=sku[:64],
                    category=category,
                    product=product,
                )
            )

    return entries, problems


def load_catalogue() -> list[CatalogueEntry]:
    """Build the catalogue, raising on any data problem."""
    entries, problems = build_catalogue()
    if problems:
        raise ValueError(
            "Catalogue validation failed:\n  - " + "\n  - ".join(problems)
        )
    return entries
