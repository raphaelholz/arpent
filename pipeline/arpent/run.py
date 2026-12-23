"""Chaîne complète : télécharger, trier, entraîner, contrôler, publier."""
import json
import shutil
import tempfile
from pathlib import Path

MAX_SALES_DROP = 0.20
MAX_ERROR_RISE = 0.02


class GateFailure(RuntimeError):
    """Les nouveaux résultats ne sont pas publiables ; l'ancienne version reste en place."""


def check_gates(new: dict, previous: dict | None) -> list[str]:
    problems = []
    error, baseline = new["metrics"]["median_ape"], new["metrics"]["baseline_median_ape"]
    if error >= baseline:
        problems.append(f"Le modèle ({error:.1%}) ne bat pas le prix médian du quartier ({baseline:.1%}).")
    if previous:
        if new["nSales"] < previous["nSales"] * (1 - MAX_SALES_DROP):
            problems.append(f"{new['nSales']} ventes contre {previous['nSales']} auparavant.")
        if round(error - previous["metrics"]["median_ape"], 6) > MAX_ERROR_RISE:
            problems.append(f"L'erreur passe de {previous['metrics']['median_ape']:.1%} à {error:.1%}.")
    return problems


def publish(files: dict[str, object], out: Path, previous: dict | None) -> None:
    """Écrit tout à côté, contrôle, puis remplace le dossier d'un coup."""
    problems = check_gates(files["meta.json"], previous)
    if problems:
        raise GateFailure("\n".join(problems))
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        fresh = Path(tmp) / "data"
        for name, content in files.items():
            path = fresh / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
        if out.exists():
            shutil.rmtree(out)
        shutil.move(fresh, out)
