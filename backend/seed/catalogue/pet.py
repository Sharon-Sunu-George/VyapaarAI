"""Pet Supplies: pet food, treats and basic pet-care products.

Prices are indicative kirana/pet-shop shelf prices in INR (2024-25) for the listed pack.
"""

from .base import P

CATEGORY = "Pet Supplies"

PRODUCTS = [
    # ---------------- Pet food ----------------
    P("Pedigree Adult Chicken Dog Food 1.2kg", "Pet Food", "pkt", 380,
      brand="Pedigree", pack_sizes="1.2 kg, 3 kg, 10 kg",
      aliases=["pedigree", "dog food", "pedigree adult", "pedigree chicken"],
      keywords=["dog food", "pedigree"]),
    P("Pedigree Puppy Dog Food 1.2kg", "Pet Food", "pkt", 360,
      brand="Pedigree", pack_sizes="1.2 kg, 3 kg",
      aliases=["pedigree puppy", "puppy food", "puppy dog food"],
      keywords=["dog food", "puppy food"]),
    P("Drools Chicken & Egg Adult Dog Food 1.2kg", "Pet Food", "pkt", 320,
      brand="Drools", pack_sizes="1.2 kg, 4 kg",
      aliases=["drools", "drools dog food", "drools chicken egg"],
      keywords=["dog food", "drools"]),
    P("Whiskas Adult Chicken Cat Food 400g", "Pet Food", "pkt", 220,
      brand="Whiskas", pack_sizes="400 g, 1.1 kg",
      aliases=["whiskas", "cat food", "whiskas adult"],
      keywords=["cat food", "whiskas"]),
    P("Whiskas Kitten Ocean Fish 400g", "Pet Food", "pkt", 230,
      brand="Whiskas", pack_sizes="400 g",
      aliases=["whiskas kitten", "kitten food"],
      keywords=["cat food", "kitten food"]),
    P("Fish Food 100g", "Pet Food", "pkt", 80,
      pack_sizes="50 g, 100 g",
      aliases=["fish food", "aquarium food", "fish feed"],
      keywords=["fish food"]),
    P("Bird Feed (Mixed Grains) 500g", "Pet Food", "pkt", 90,
      pack_sizes="500 g, 1 kg",
      aliases=["bird feed", "bird food", "parrot feed"],
      keywords=["bird feed"]),

    # ---------------- Pet treats & care ----------------
    P("Dog Biscuits (Bone Shape) 500g", "Pet Treats & Care", "pkt", 120,
      pack_sizes="500 g, 1 kg",
      aliases=["dog biscuits", "dog treats", "dog bone biscuits"],
      keywords=["dog treats"]),
    P("Cat Treats (Temptations) 60g", "Pet Treats & Care", "pkt", 150,
      brand="Temptations", pack_sizes="60 g",
      aliases=["cat treats", "temptations", "cat snacks"],
      keywords=["cat treats"]),
    P("Dog Chew Stick 1 pc", "Pet Treats & Care", "pcs", 60,
      pack_sizes="1 pc, 4 pcs",
      aliases=["dog chew", "chew stick", "dog bone"],
      keywords=["dog chew"]),
    P("Cat Litter 5kg", "Pet Treats & Care", "pkt", 350,
      pack_sizes="5 kg, 10 kg",
      aliases=["cat litter", "litter", "cat sand"],
      keywords=["cat litter"]),
    P("Pet Shampoo 200ml", "Pet Treats & Care", "bottle", 220,
      pack_sizes="200 ml, 500 ml",
      aliases=["pet shampoo", "dog shampoo", "cat shampoo"],
      keywords=["pet shampoo"]),
    P("Pet Collar (Nylon) 1 pc", "Pet Treats & Care", "pcs", 120,
      pack_sizes="1 pc",
      aliases=["pet collar", "dog collar", "cat collar"],
      keywords=["pet collar"]),
    P("Pet Bowl (Steel) 1 pc", "Pet Treats & Care", "pcs", 150,
      pack_sizes="1 pc",
      aliases=["pet bowl", "dog bowl", "cat bowl"],
      keywords=["pet bowl"]),
]
