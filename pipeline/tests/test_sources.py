import gzip
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pandas as pd
import pytest

from arpent.sources import DvfRelease, IncompleteDownload, download_paris, latest_dvf_from

CSV = (
    "id_mutation,adresse_nom_voie,code_departement\n"
    '1,"RUE A, B",75\n'
    "2,RUE 75,13\n"
    '3,"X,75,Y",92\n'
    "4,RUE C,75\n"
)


@pytest.fixture
def serve():
    servers = []

    def start(body: bytes, announced: int):
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200)
                self.send_header("Content-Length", str(announced))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *args):
                pass

        server = HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        servers.append(server)
        return DvfRelease(f"http://127.0.0.1:{server.server_port}/dvf.csv.gz", "2026-10-21", announced)

    yield start
    for server in servers:
        server.shutdown()
        server.server_close()


def test_picks_single_file_resource():
    payload = {"resources": [
        {"url": "https://x/20261020/full-2025.csv.gz", "last_modified": "2026-10-20", "filesize": 1},
        {"url": "https://x/20261021/dvf.csv.gz", "last_modified": "2026-10-21T08:58:04", "filesize": 9},
    ]}
    release = latest_dvf_from(payload)
    assert release == DvfRelease("https://x/20261021/dvf.csv.gz", "2026-10-21T08:58:04", 9)


def test_keeps_only_paris_rows(serve, tmp_path):
    body = gzip.compress(CSV.encode())
    path = download_paris(serve(body, len(body)), tmp_path)
    rows = pd.read_csv(path, dtype=str)
    assert rows.id_mutation.tolist() == ["1", "4"]
    assert [p.name for p in tmp_path.iterdir()] == [path.name]


def test_truncated_download_raises(serve, tmp_path):
    body = gzip.compress(CSV.encode())
    with pytest.raises(IncompleteDownload):
        download_paris(serve(body[:-10], len(body)), tmp_path)
    assert list(tmp_path.iterdir()) == []


def test_corrupt_archive_raises(serve, tmp_path):
    body = gzip.compress(CSV.encode())[:-10]
    with pytest.raises(IncompleteDownload):
        download_paris(serve(body, len(body)), tmp_path)
    assert list(tmp_path.iterdir()) == []
