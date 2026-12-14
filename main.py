"""Single-user document assistant. Run from the repository root."""
import hashlib
import io
import json
import os
import re
import sqlite3
from pathlib import Path

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

app = FastAPI(title="Atlas")
cloud = os.getenv("ATLAS_CLOUD") == "1"
db = os.getenv("ATLAS_DB", "atlas.db")


def documents():
    rows = [dict(name=n, location=l, text=t)
            for n, l, t in json.loads(Path("dist/samples.json").read_text())]
    with sqlite3.connect(db) as conn:
        conn.execute("CREATE TABLE IF NOT EXISTS files(name TEXT PRIMARY KEY, passages TEXT)")
        for (data,) in conn.execute("SELECT passages FROM files ORDER BY name"):
            rows.extend(json.loads(data))
    return rows


def parse(name, data):
    suffix = Path(name).suffix.lower()
    if len(data) > 10_000_000 or suffix not in {".pdf", ".docx", ".txt", ".md"}:
        raise HTTPException(400, "Expected PDF, DOCX, TXT or MD up to 10 MB")
    try:
        if suffix == ".pdf":
            from pypdf import PdfReader
            pages = [p.extract_text() for p in PdfReader(io.BytesIO(data)).pages]
        elif suffix == ".docx":
            from docx import Document
            doc = Document(io.BytesIO(data))
            pages = ["\n".join([p.text for p in doc.paragraphs] +
                                [" | ".join(c.text for c in r.cells)
                                 for table in doc.tables for r in table.rows])]
        else:
            pages = [data.decode("utf-8-sig")]
    except Exception as exc:
        raise HTTPException(400, "Unreadable document") from exc
    rows = []
    for page, text in enumerate(pages, 1):
        start = 0
        while start < len(text):
            end = min(start + 1200, len(text))
            if end < len(text):
                end = max(end - 150, text.rfind(" ", end - 150, end))
            passage = text[start:end].strip()
            if passage:
                rows.append(dict(name=name, location=f"Page {page} · Offset {start}", text=passage))
            if end == len(text):
                break
            start = end - 150
    if not rows:
        raise HTTPException(422, "No readable text")
    return rows


def ingest(name, data):
    rows = parse(name, data)
    if any(d["name"] == name for d in documents()):
        raise HTTPException(409, "Duplicate filename")
    with sqlite3.connect(db) as conn:
        conn.execute("INSERT INTO files VALUES (?,?)", (name, json.dumps(rows)))
    return rows


@app.post("/api/upload")
def upload(file: UploadFile):
    return ingest(file.filename or "", file.file.read(10_000_001))


@app.get("/api/info")
def info():
    return dict(atlas=True, mode="Azure RAG" if cloud else "Local search", docs=documents())


class Query(BaseModel):
    question: str = Field(min_length=1, max_length=800)
    name: str = ""


def digest(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True).encode()).hexdigest()


def words(s):
    stop = set("the what when where which are how do does is to of for my our with can from and about in we on have should this me tell please".split())
    return {w.removesuffix("s") for w in re.findall(r"\w{2,}", s.lower()) if w not in stop}


@app.post("/api/ask")
def ask(query: Query):
    rows = documents()
    if cloud:
        import azure_rag
        return azure_rag.answer(query.question, query.name, rows)
    terms = words(query.question)
    hits = [(len(terms & words(d["name"] + " " + d["text"])), d)
            for d in rows if not query.name or d["name"] == query.name]
    best = max((score for score, _ in hits), default=0)
    sources = [d for score, d in hits if score and score == best][:3]
    answer = "\n\n".join(f"{d['text']} [{i}]" for i, d in enumerate(sources, 1))
    return dict(answer=answer or "No matching passage found.", sources=sources)


app.mount("/", StaticFiles(directory="dist", html=True), name="ui")
