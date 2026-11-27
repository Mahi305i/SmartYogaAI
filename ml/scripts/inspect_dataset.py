
from pathlib import Path
from collections import Counter

DATASET_PATH = Path("dataset/raw")

image_extensions = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

if not DATASET_PATH.exists():
    print("Dataset folder not found!")
    raise SystemExit

images = [
    path for path in DATASET_PATH.rglob("*")
    if path.is_file() and path.suffix.lower() in image_extensions
]

print("\nTotal image files:", len(images))

print("\nTop-level folders:")
for item in sorted(DATASET_PATH.iterdir()):
    if item.is_dir():
        print(" -", item.name)

print("\nImage counts by parent folder:")
counts = Counter(path.parent.relative_to(DATASET_PATH).as_posix() for path in images)

for folder, count in sorted(counts.items()):
    print(f"{folder}: {count}")

print("\nSample image paths:")
for path in images[:15]:
    print(path)
