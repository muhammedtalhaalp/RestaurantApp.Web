"""config.json okuma / yazma. Bu dosyalar parola içerdiği için her araçta gitignore'dadır."""

import json
import sys
from pathlib import Path


def load_config(path, required=True):
    path = Path(path)
    if not path.exists():
        if not required:
            return {}
        sys.exit(f"Ayar dosyası bulunamadı: {path}\n"
                 f"config.example.json dosyasını config.json adıyla kopyalayıp doldurun.")
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def save_config(path, config):
    with Path(path).open("w", encoding="utf-8") as f:
        json.dump(config, f, ensure_ascii=False, indent=2)
