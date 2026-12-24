import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

import pandas as pd
import pytest

from arpent import floors
from arpent.floors import add_floor, address, download_floors, floor_of
from arpent.sources import IncompleteDownload


@pytest.mark.parametrize("text, floor", [
    ("Bat. B2; Etage 7; Porte droite", 7), ("2ème étage 3ème porte", 2), ("1er étage gauche", 1), ("Étage : 4", 4),
    ("RDC sur cour", 0), ("Rez-de-chaussée", 0), ("5e et. droite", 5), ("étage 25", 11),
    ("porte 12", None), ("", None), (None, None), ("dernier étage", None), ("étage 75011", None),
])
def test_reads_floor(text, floor):
    found = floor_of(text)
    assert pd.isna(found) if floor is None else found == floor


def test_same_address_in_both_files():
    sales = address(pd.Series(["75116"]), pd.Series(["27"]), pd.Series(["AV DU PDT WILSON"]))
    dpe = address(pd.Series(["75016"]), pd.Series(["27 bis"]), pd.Series(["Avenue du Président Wilson"]))
    assert sales[0] == dpe[0]


def sale(**over):
    base = {"address": "75009|27|martyrs", "date": pd.Timestamp("2025-06-01"), "surface": 42.0}
    return pd.DataFrame([{**base, **over}])


def sheets(*rows):
    base = {"address": "75009|27|martyrs", "date": "2025-01-10", "surface": 42.4, "floor": 3.0}
    return pd.DataFrame([{**base, **row} for row in rows])


def linked(target, *rows):
    return add_floor(target, sheets(*rows)).floor.iloc[0]


def test_links_same_address_and_surface():
    assert linked(sale(), {}) == 3
    assert linked(sale(), {}, {"date": "2024-12-01"}) == 3


@pytest.mark.parametrize("other", [
    {"address": "75009|29|martyrs"}, {"surface": 45.0}, {"date": "2025-06-02"}, {"date": "2023-01-01"}])
def test_ignores_other_flats_and_later_sheets(other):
    assert pd.isna(linked(sale(), other))


def test_doubt_leaves_floor_unknown():
    assert pd.isna(linked(sale(), {}, {"floor": 5.0}))
    assert pd.isna(linked(sale(), {}, {"floor": None}))


def test_unknown_number_never_links():
    nowhere = address(pd.Series(["75009"]), pd.Series([None]), pd.Series(["Rue des Martyrs"]))[0]
    assert pd.isna(linked(sale(address=nowhere), {"address": nowhere}))


def test_keeps_every_sale_in_order():
    three = pd.concat([sale(), sale(surface=80.0), sale()], ignore_index=True)
    out = add_floor(three, sheets({}))
    assert out.floor.fillna(-1).tolist() == [3, -1, 3]
    assert out.drop(columns="floor").equals(three)


@pytest.fixture
def api(monkeypatch):
    """Deux pages par code postal ; `missing` retire des fiches de la seconde."""
    state = {"missing": 0}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            query = parse_qs(urlparse(self.path).query)
            row = {"date_etablissement_dpe": "2025-01-10", "surface_habitable_logement": 42.4, "code_postal_ban": "75009",
                   "complement_adresse_logement": "Etage 3", "numero_voie_ban": "27", "nom_rue_ban": "Rue des Martyrs", "_score": 1}
            first = "after" not in query
            body = {"results": [row] * (2 if first else 2 - state["missing"])}
            if first:
                body |= {"total": 4, "next": f"http://127.0.0.1:{self.server.server_port}/?after=1"}
            data = json.dumps(body).encode()
            self.send_response(200)
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setattr(floors, "DPE_API", f"http://127.0.0.1:{server.server_port}/")
    monkeypatch.setattr(floors, "POSTCODES", ["75009"])
    yield state
    server.shutdown()
    server.server_close()


def test_download_reads_every_page(api, tmp_path):
    table = floors.read_floors(download_floors(tmp_path))
    assert len(table) == 4
    assert table.iloc[0].to_dict() == {"address": "75009|27|martyrs", "date": "2025-01-10", "surface": 42.4, "floor": 3.0}


def test_missing_sheets_stop_everything(api, tmp_path):
    api["missing"] = 1
    with pytest.raises(IncompleteDownload):
        download_floors(tmp_path)
    assert list(tmp_path.iterdir()) == []
