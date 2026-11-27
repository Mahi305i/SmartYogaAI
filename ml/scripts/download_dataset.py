
from pathlib import Path
import shutil
import kagglehub

print("Starting Yoga-82 dataset download...")

dataset_path = kagglehub.dataset_download("akashrayhan/yoga-82")

source = Path(dataset_path)
destination = Path("dataset/raw")

destination.mkdir(parents=True, exist_ok=True)

print("Downloaded location:", source)

shutil.copytree(source, destination, dirs_exist_ok=True)

print("Dataset copied successfully!")
print("Dataset location:", destination.resolve())
