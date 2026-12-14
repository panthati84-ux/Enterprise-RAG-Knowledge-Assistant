"""Install the optional standalone browser PDF reader from npm."""
import shutil
import subprocess
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    subprocess.run([shutil.which("npm") or "npm", "install", "--prefix", tmp,
                    "--ignore-scripts", "--omit=optional", "pdfjs-dist@5.6.205"], check=True)
    for file in ("pdf.min.mjs", "pdf.worker.min.mjs"):
        shutil.copy(Path(tmp)/"node_modules"/"pdfjs-dist"/"build"/file, "dist")
