"""Téléchargement de la livraison DVF géolocalisée, réduite à Paris."""
import csv
import gzip
import json
import tempfile
import urllib.request
import zlib
from dataclasses import dataclass
from pathlib import Path

DVF_API = "https://www.data.gouv.fr/api/1/datasets/demandes-de-valeurs-foncieres-geolocalisees/"
CHUNK = 1 << 20


class IncompleteDownload(RuntimeError):
    """Le fichier reçu est tronqué ou illisible."""


@dataclass(frozen=True)
class DvfRelease:
    url: str
    modified: str
    size: int


def latest_dvf_from(payload: dict) -> DvfRelease:
    found = [r for r in payload["resources"] if r["url"].endswith("/dvf.csv.gz")]
    if not found:
        raise LookupError("Aucun fichier dvf.csv.gz dans la fiche data.gouv.fr")
    latest = max(found, key=lambda r: r["last_modified"])
    return DvfRelease(latest["url"], latest["last_modified"], int(latest.get("filesize") or 0))


def latest_dvf() -> DvfRelease:
    with urllib.request.urlopen(DVF_API, timeout=60) as response:
        return latest_dvf_from(json.load(response))


def _fetch(url: str, target: Path) -> None:
    received = 0
    with urllib.request.urlopen(url, timeout=120) as response, target.open("wb") as out:
        expected = int(response.headers["Content-Length"])
        while chunk := response.read(CHUNK):
            out.write(chunk)
            received += len(chunk)
    if received != expected:
        raise IncompleteDownload(f"{received} octets reçus sur {expected}")


def filter_paris(source: Path, target: Path) -> None:
    with gzip.open(source, "rb") as lines, gzip.open(target, "wb", compresslevel=4) as out:
        header = next(lines)
        column = next(csv.reader([header.decode()])).index("code_departement")
        out.write(header)
        for line in lines:
            # Tri rapide sur les octets, puis lecture CSV exacte des seules lignes candidates.
            if b"75" in line and next(csv.reader([line.decode()]))[column] == "75":
                out.write(line)


def download_paris(release: DvfRelease, dest: Path) -> Path:
    dest.mkdir(parents=True, exist_ok=True)
    result = dest / "dvf-paris.csv.gz"
    with tempfile.TemporaryDirectory() as tmp:
        national = Path(tmp) / "dvf.csv.gz"
        _fetch(release.url, national)
        partial = result.with_suffix(".partial")
        try:
            filter_paris(national, partial)
            partial.replace(result)
        except (EOFError, zlib.error, gzip.BadGzipFile) as error:
            raise IncompleteDownload("Archive DVF illisible") from error
        finally:
            partial.unlink(missing_ok=True)
    return result
