# Atlas · Enterprise RAG Knowledge Assistant

Ask a question, narrow the search to one document and open numbered citations to inspect the original passages. Six fictional policies, procedures and technical guides are included.

| Mode | Retrieval and answers | Storage |
| --- | --- | --- |
| Static demo | Browser keyword matching with verbatim passages | Current tab until refresh |
| FastAPI default | Python keyword matching with verbatim passages | SQLite on disk |
| FastAPI with Azure | Hybrid keyword and vector retrieval, then LangChain and Azure OpenAI synthesis | SQLite, Azure AI Search and Redis |

## Run locally

Use Python 3.11 or 3.12 from the project root.

~~~bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m unittest -v
python -m uvicorn main:app --host 127.0.0.1 --port 8000
~~~

On Windows PowerShell activate with `.venv\\Scripts\\Activate.ps1`. Open [Atlas](http://127.0.0.1:8000/) or [API documentation](http://127.0.0.1:8000/docs). Ask “How do I handle a P1 incident?” and verify the first update deadline of 15 minutes against the SOP.

Upload a UTF-8 TXT or Markdown file, text PDF or DOCX up to 10 MB. Each name must be unique. Upload selects the new file. Choose All sources to search across documents. PDF citations use page numbers and offsets. Word and text files use one logical page. Scans require external OCR. Each question is independent.

~~~bash
curl -F 'file=@manual.pdf' http://127.0.0.1:8000/api/upload
curl -H 'Content-Type: application/json' -d '{"question":"How do I connect to VPN?","name":"VPN Setup Guide"}' http://127.0.0.1:8000/api/ask
~~~

For a standalone static copy, use Node 22 with npm, run `python setup_pdf.py` to install Mozilla PDF.js, then `python -m http.server 8080 --bind 127.0.0.1 --directory dist`. The hosted demo bundles PDF.js. Static mode accepts PDF, TXT and Markdown. FastAPI uses pypdf directly and requires no Node installation.

## Enable Azure RAG

1. Create a dedicated Azure AI Search index name, an Azure OpenAI chat deployment supporting temperature 0, a text-embedding-3-small deployment with 1536 dimensions and a private Redis instance.
2. Install `python -m pip install -r cloud.txt`. Copy .env.example to .env. Fill in the two HTTPS resource endpoints without paths, API keys, deployment names, supported API version and Redis URL. Use a Search admin key for index creation and writes. Keep secrets out of Git.
3. Export settings into your shell before running Python scripts. For Bash with shell-quoted values use `set -a && source .env && set +a`. Set ATLAS_CLOUD=1. Run `python azure_rag.py` once to provision the dedicated index, then start Uvicorn as above.
4. Ask a question. First use of each corpus snapshot embeds and uploads all passages in batches. Search indexing may take time to become visible. Retry after indexing. Redis stores indexing markers for a day and scoped responses for five minutes.

The service filters by corpus snapshot and optional filename, retrieves up to five passages and passes numbered evidence to the model. Invalid citation numbers trigger abstention. Citation validation checks numbering only. Review passages before relying on generated statements.

## SharePoint and evaluation

Set GRAPH_DRIVE_ID, GRAPH_ITEM_ID and GRAPH_TOKEN for a Microsoft Graph access token with permission to read the selected file. Run `python sharepoint.py` from the same directory as the server and reload the UI. This imports a single snapshot using the drive item content endpoint. Changes and SharePoint permissions do not sync.

With cloud settings loaded, run `python evaluate.py` on a fresh sample database. RAGAS evaluates faithfulness and context recall against three sample questions using the cited passages. This calls paid services. No benchmark scores are assumed.

## Deployment boundaries

This is a single-user reference project. Local tests cover sample retrieval, upload, scope, duplicates, Word parsing, invalid input and missing evidence. Real cloud calls require independent verification. Keep the API on loopback. All documents are returned by /api/info. Use trusted sample files only. Before team use add authentication, permission-aware retrieval and caching, upload isolation, quotas, auditing and a retention policy. Cloud mode transmits document text to Azure and caches answers in Redis. Old snapshots remain in Search. Reset local data by stopping the server and removing atlas.db after backup. Purge the dedicated cloud index and cache separately.
