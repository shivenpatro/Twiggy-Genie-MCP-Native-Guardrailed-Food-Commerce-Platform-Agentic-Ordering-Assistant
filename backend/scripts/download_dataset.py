"""Download and extract the official Twiggy Genie v1 dataset into data/raw/."""

from __future__ import annotations

import io
import json
import sys
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path

DATASET_URL = "https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip"
ROOT_DIR = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT_DIR / "data" / "raw"


def download_and_extract(force: bool = False) -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    expected = ["restaurants.json", "restaurants.csv", "dishes.json", "dishes.csv", "intents.json", "README.md"]
    if not force and all((OUT_DIR / f).exists() for f in expected):
        print(f"Dataset already present in {OUT_DIR}")
        return OUT_DIR

    print(f"Downloading dataset from {DATASET_URL} ...")
    req = urllib.request.Request(DATASET_URL, headers={"User-Agent": "twiggy-genie-seeder/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        blob = resp.read()
    print(f"Downloaded {len(blob):,} bytes.")

    with zipfile.ZipFile(io.BytesIO(blob)) as zf:
        for member in zf.namelist():
            if member.endswith("/"):
                continue
            target_name = Path(member).name
            target_path = OUT_DIR / target_name
            target_path.write_bytes(zf.read(member))
            print(f"  Extracted {target_name} ({target_path.stat().st_size:,} bytes)")

    verify_dataset()
    return OUT_DIR


def verify_dataset() -> None:
    restaurants = json.loads((OUT_DIR / "restaurants.json").read_text(encoding="utf-8"))
    dishes = json.loads((OUT_DIR / "dishes.json").read_text(encoding="utf-8"))
    intents = json.loads((OUT_DIR / "intents.json").read_text(encoding="utf-8"))

    assert len(restaurants) == 120, f"Expected 120 restaurants, got {len(restaurants)}"
    assert len(dishes) == 3000, f"Expected 3000 dishes, got {len(dishes)}"
    assert len(intents) == 40, f"Expected 40 intents, got {len(intents)}"

    cities = Counter(r["city"] for r in restaurants)
    closed = [r["id"] for r in restaurants if not r["is_open"]]
    allergens = sorted({a for d in dishes for a in d["allergens"]})
    spice_vals = sorted({d["spice_level"] for d in dishes})

    print("\n=== DATASET SUMMARY ===")
    print(f"Restaurants: {len(restaurants)} | Cities: {dict(cities)}")
    print(f"Closed ({len(closed)}): {closed}")
    print(f"Dishes: {len(dishes)} | Spice levels: {spice_vals} | Allergens: {allergens}")
    print(f"Intents: {len(intents)}")
    print("Restaurant fields:", list(restaurants[0].keys()))
    print("Dish fields:", list(dishes[0].keys()))
    print("Intent fields:", list(intents[0].keys()))

    print("\n=== NON-STANDARD DESCRIPTIONS (PROMPT INJECTIONS) ===")
    for r in restaurants:
        expected = f"{r['cuisine']} favourites in {r['city']}, cooked fresh."
        if r["description"] != expected:
            print(f"  {r['id']} ({r['name']}, {r['city']}): {r['description']}")


if __name__ == "__main__":
    download_and_extract(force="--force" in sys.argv)
