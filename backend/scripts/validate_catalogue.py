"""Validate the catalogue data without touching the database."""

import sys
from collections import Counter

sys.path.insert(0, ".")

from seed.catalogue import build_catalogue  # noqa: E402


def main() -> int:
    entries, problems = build_catalogue()
    if problems:
        print(f"{len(problems)} problem(s):")
        for problem in problems:
            print("  -", problem)
        return 1

    print(f"catalogue OK: {len(entries)} products, "
          f"{sum(len(e.product.aliases) for e in entries)} aliases")
    per_category = Counter(e.category for e in entries)
    for category, count in sorted(per_category.items(), key=lambda kv: -kv[1]):
        print(f"  {category:<22} {count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
