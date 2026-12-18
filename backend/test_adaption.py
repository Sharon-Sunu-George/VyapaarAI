from dotenv import load_dotenv

from app.services.adaption_client import extract_order_with_adaption

load_dotenv()

if __name__ == "__main__":
    sample = "2kg chini, 1 amul butter 100g, 5 maggi"
    items, source = extract_order_with_adaption(sample)
    print(f"Source: {source}")
    for item in items:
        print(f"  - {item}")
