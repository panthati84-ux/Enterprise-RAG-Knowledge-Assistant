"""Import one explicitly selected SharePoint drive item."""
import os
import httpx
from main import ingest


def run():
    env = os.environ
    url = "https://graph.microsoft.com/v1.0/drives/{GRAPH_DRIVE_ID}/items/{GRAPH_ITEM_ID}".format_map(env)
    headers = {"Authorization": "Bearer " + env["GRAPH_TOKEN"]}
    with httpx.Client(timeout=60) as client:
        meta = client.get(url, headers=headers).raise_for_status().json()
        if meta["size"] > 10_000_000:
            raise ValueError("File exceeds 10 MB")
        response = client.get(url+"/content", headers=headers, follow_redirects=True)
        response.raise_for_status()
        print(len(ingest(meta["name"], response.content)), "passages imported")


if __name__ == "__main__":
    run()
