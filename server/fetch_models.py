"""Download the local faster-whisper models from Hugging Face."""
import sys
from pathlib import Path
from huggingface_hub import snapshot_download

MODELS = {
    "whisper-small": "Systran/faster-whisper-small",
    "telugu-small": "ukta-app/whisper-telugu-ct2",
}


def main():
    target_root = Path(sys.argv[1] if len(sys.argv) > 1 else "models")
    for folder, repo_id in MODELS.items():
        dest = target_root / folder
        if (dest / "model.bin").exists():
            print(f"Skipping {folder}: already present at {dest}")
            continue
        print(f"Downloading {repo_id} -> {dest}")
        snapshot_download(repo_id=repo_id, local_dir=str(dest))


if __name__ == "__main__":
    main()
