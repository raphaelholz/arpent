import pytest

from arpent.run import GateFailure, check_gates, publish


def meta(n=1000, err=0.10, baseline=0.13):
    return {"nSales": n, "metrics": {"median_ape": err, "baseline_median_ape": baseline}}


def test_first_run_has_no_previous():
    assert check_gates(meta(), None) == []


def test_gate_sales_drop_over_20_percent():
    assert check_gates(meta(n=799), meta(n=1000))
    assert check_gates(meta(n=800), meta(n=1000)) == []


def test_gate_error_rise_over_2_points():
    assert check_gates(meta(err=0.1201), meta(err=0.10))
    assert check_gates(meta(err=0.12), meta(err=0.10)) == []


@pytest.mark.parametrize("err", [0.13, 0.14])
def test_gate_model_must_beat_baseline(err):
    assert check_gates(meta(err=err, baseline=0.13), None)


def test_failed_gate_leaves_published_files_untouched(tmp_path):
    out = tmp_path / "data"
    out.mkdir()
    (out / "meta.json").write_text("ancien")
    with pytest.raises(GateFailure):
        publish({"meta.json": meta(err=0.5)}, out, previous=None)
    assert [p.name for p in out.iterdir()] == ["meta.json"]
    assert (out / "meta.json").read_text() == "ancien"


def test_publish_replaces_everything(tmp_path):
    out = tmp_path / "data"
    out.mkdir()
    (out / "perime.json").write_text("x")
    publish({"meta.json": meta(), "buildings/7510401.json": []}, out, previous=None)
    assert sorted(p.relative_to(out).as_posix() for p in out.rglob("*.json")) == ["buildings/7510401.json", "meta.json"]
