import io
import unittest, tempfile
from docx import Document
from fastapi.testclient import TestClient
import main


class AtlasTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        main.cloud = False
        main.db = folder.name + "/test.db"
        self.client = TestClient(main.app)

    def test_sample(self):
        client = self.client
        assert client.get("/").status_code == 200
        assert len(client.get("/api/info").json()["docs"]) == 6
        r = client.post("/api/ask", json={"question": "P1 incident"}).json()
        assert "15 minutes" in r["answer"] and r["sources"][0]["name"] == "Incident Response SOP"


    def test_upload(self):
        client = self.client
        files = {"file": ("a.txt", b"Orchid releases every Monday")}
        assert client.post("/api/upload", files=files).status_code == 200
        assert client.post("/api/upload", files=files).status_code == 409
        for scope, count in [("a.txt", 1), ("Employee Handbook", 0)]:
            r = client.post("/api/ask", json={"question": "Orchid", "name": scope})
            assert len(r.json()["sources"]) == count


    def test_word(self):
        client = self.client
        f = io.BytesIO()
        doc = Document()
        doc.add_paragraph("Tulip")
        doc.save(f)
        assert client.post("/api/upload", files={"file": ("manual.docx", f.getvalue())}).json()[0]["text"] == "Tulip"


    def test_invalid(self):
        client = self.client
        for name in ["x.pdf", "x.exe", "x.txt"]:
            assert client.post("/api/upload", files={"file": (name, b"")}).status_code in (400, 422)
        assert not client.post("/api/ask", json={"question": "unicorn"}).json()["sources"]
