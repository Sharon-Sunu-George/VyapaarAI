"""Shared product model for the kirana catalogue seed data.

The catalogue is authored as plain Python data so it stays reviewable in git and
can be validated before it ever touches the database.

Field mapping onto the existing ``inventory_items`` schema:

===============  ==========================================================
Catalogue field  Database column
===============  ==========================================================
name             canonical_name (includes brand + pack size where relevant)
brand            brand
subcategory      subcategory
unit             unit
price            unit_price  (indicative Indian retail, INR)
pack_sizes       pack_sizes  (comma separated common pack sizes)
keywords         search_keywords (comma separated extra search terms)
aliases          merchant_aliases.raw_alias rows (local names, spellings)
===============  ==========================================================

Prices are deliberately indicative shelf prices for a neighbourhood kirana in
India (2024-25 levels). They are seed defaults for a merchant to correct, not
verified live prices.
"""

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Product:
    name: str
    subcategory: str
    unit: str
    price: float
    brand: str = ""
    pack_sizes: str = ""
    keywords: tuple[str, ...] = ()
    aliases: tuple[str, ...] = ()
    stock: float = 20.0
    low_stock: float = 5.0
    # Name of a product that already exists in the database under a different
    # name. When set, the seeder reuses that row instead of creating a duplicate.
    existing_name: str | None = None
    sku: str = ""


def P(
    name: str,
    subcategory: str,
    unit: str,
    price: float,
    brand: str = "",
    pack_sizes: str = "",
    keywords: tuple[str, ...] | list[str] = (),
    aliases: tuple[str, ...] | list[str] = (),
    stock: float = 20.0,
    low_stock: float = 5.0,
    existing_name: str | None = None,
) -> Product:
    """Terse constructor used by the category data modules."""
    return Product(
        name=name.strip(),
        subcategory=subcategory.strip(),
        unit=unit.strip(),
        price=float(price),
        brand=brand.strip(),
        pack_sizes=pack_sizes.strip(),
        keywords=tuple(k.strip().lower() for k in keywords if k.strip()),
        aliases=tuple(a.strip().lower() for a in aliases if a.strip()),
        stock=float(stock),
        low_stock=float(low_stock),
        existing_name=existing_name,
    )


def normalize(text: str) -> str:
    """Lowercase, strip punctuation and collapse whitespace for comparisons."""
    cleaned = []
    for ch in text.lower():
        cleaned.append(ch if ch.isalnum() or ch.isspace() else " ")
    return " ".join("".join(cleaned).split())


def slugify(text: str, limit: int = 40) -> str:
    return normalize(text).replace(" ", "-")[:limit].strip("-")
