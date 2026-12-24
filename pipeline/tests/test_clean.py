import pandas as pd
import pytest

from arpent.clean import clean_sales, round_position


def row(**over):
    base = dict(
        id_mutation="m1", date_mutation="2024-03-15", nature_mutation="Vente", valeur_fonciere=400000.0,
        adresse_numero="10", code_postal="75004", adresse_nom_voie="RUE DE RIVOLI", id_parcelle="75104000AB0001", lot1_numero="12",
        type_local="Appartement", surface_reelle_bati=40.0, nombre_pieces_principales=2.0,
        longitude=2.36041, latitude=48.8555,
    )
    return {**base, **over}


def table(*rows):
    return pd.DataFrame(rows)


def flat(**over):
    return table(row(**over))


def test_keeps_simple_flat_sale():
    sale = clean_sales(flat()).iloc[0]
    assert (sale.price, sale.surface, sale.rooms, sale.ppm2) == (400000, 40, 2, 10000)
    assert sale.parcel_id == "75104000AB0001"


def test_month_zero_is_july_2021():
    assert clean_sales(flat(date_mutation="2021-07-01")).month.iloc[0] == 0
    assert clean_sales(flat(date_mutation="2024-03-15")).month.iloc[0] == 32


def test_duplicate_rows_count_once():
    assert len(clean_sales(table(row(), row(), row()))) == 1


def test_cellar_is_not_a_second_flat():
    cellar = row(type_local="Dépendance", surface_reelle_bati=None, lot1_numero="40")
    assert len(clean_sales(table(row(), cellar))) == 1


def test_drops_two_flats():
    assert clean_sales(table(row(), row(lot1_numero="13"))).empty


@pytest.mark.parametrize("kind", ["Maison", "Local industriel. commercial ou assimilé"])
def test_drops_sale_with_other_building(kind):
    assert clean_sales(table(row(), row(type_local=kind, lot1_numero="1"))).empty


def test_drops_non_vente():
    assert clean_sales(flat(nature_mutation="Echange")).empty


def test_drops_below_9m2():
    assert clean_sales(flat(surface_reelle_bati=8.0, valeur_fonciere=80000.0)).empty


@pytest.mark.parametrize("ppm2", [3000, 40000])
def test_price_bounds_are_strict(ppm2):
    assert clean_sales(flat(surface_reelle_bati=10.0, valeur_fonciere=ppm2 * 10.0)).empty


@pytest.mark.parametrize("field", ["longitude", "valeur_fonciere", "surface_reelle_bati"])
def test_drops_missing_values(field):
    assert clean_sales(flat(**{field: None})).empty


def test_position_is_rounded_and_street_has_no_number():
    sale = clean_sales(flat()).iloc[0]
    assert (sale.lon, sale.lat) == round_position(2.36041, 48.8555)
    assert abs(sale.lon - 2.36041) <= 0.0002 and abs(sale.lat - 48.8555) <= 0.00015
    assert sale.street == "Rue de Rivoli"


@pytest.mark.parametrize("raw,shown", [
    ("AV DE L'OPERA", "Avenue de l'Opera"), ("BD SAINT-MICHEL", "Boulevard Saint-Michel"),
    ("RUE DU FBG SAINT DENIS", "Rue du Faubourg Saint Denis"), ("PL D ITALIE", "Place d'Italie"),
])
def test_street_names_are_readable(raw, shown):
    assert clean_sales(flat(adresse_nom_voie=raw)).street.iloc[0] == shown
