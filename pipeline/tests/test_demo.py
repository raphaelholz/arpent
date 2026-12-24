from arpent.clean import COLUMNS, MAX_PPM2, MIN_PPM2, MIN_SURFACE, round_position
from arpent.demo import invented_sales


def test_invented_sales_look_like_clean_sales():
    sales = invented_sales(4000)
    assert list(sales.columns) == [*COLUMNS, "floor"] and len(sales) == 4000
    assert sales.month.min() == 0 and sales.month.max() == 59
    assert sales.surface.min() >= MIN_SURFACE and sales.ppm2.between(MIN_PPM2, MAX_PPM2).all()
    lon, lat = round_position(sales.lon, sales.lat)
    assert (lon == sales.lon).all() and (lat == sales.lat).all()


def test_streets_say_they_are_invented():
    assert invented_sales(100).street.str.contains("inventée").all()
