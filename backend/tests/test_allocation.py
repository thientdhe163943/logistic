from datetime import date
from decimal import Decimal

from app.domain.allocation import Pick, StockLot, allocate_pick

DAY = date(2026, 11, 5)


def lot(identity, quantity, expires, *, loose=False, received=DAY):
    return StockLot(identity, identity, Decimal(quantity), expires, received, 1, loose)


def test_designated_lot_precedes_fefo_and_reports_fallback():
    old = lot("early", "5", DAY)
    designated = lot("requested", "3", date(2026, 12, 1))
    result = allocate_pick([old, designated], Decimal(10), designated_lot="requested")
    assert result.picks == (Pick("requested", Decimal(3), "designated"),
                            Pick("early", Decimal(5), "different_lot"))
    assert result.designated_lot_shortage == 7
    assert result.shortage == 2
    assert designated.quantity == 3


def test_whole_pallet_and_loose_quantities_follow_separate_preferences():
    pallet = lot("pallet", "12", DAY)
    loose = lot("loose", "5", DAY, loose=True)
    result = allocate_pick([loose, pallet], Decimal(13), cases_per_pallet=Decimal(10))
    assert result.picks == (Pick("pallet", Decimal(10), "pallet"), Pick("loose", Decimal(3), "loose"))
    assert result.shortage == 0


def test_uses_fifo_when_expiry_is_unavailable():
    older = lot("older", "5", None, loose=True, received=date(2026, 11, 1))
    newer = lot("newer", "5", DAY, loose=True)
    assert allocate_pick([newer, older], Decimal(3)).picks[0].stock_id == "older"
