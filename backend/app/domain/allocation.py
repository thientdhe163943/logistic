from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from functools import cmp_to_key


@dataclass(frozen=True)
class StockLot:
    id: str
    lot_number: str
    quantity: Decimal
    expires_on: date | None
    received_on: date
    position_sequence: int
    loose: bool


@dataclass(frozen=True)
class Pick:
    stock_id: str
    quantity: Decimal
    mode: str


@dataclass(frozen=True)
class Allocation:
    picks: tuple[Pick, ...]
    shortage: Decimal
    designated_lot_shortage: Decimal


def compare_stock(left, right):
    if left.expires_on is not None and right.expires_on is not None and left.expires_on != right.expires_on:
        return -1 if left.expires_on < right.expires_on else 1
    fifo_left = (left.received_on, left.position_sequence)
    fifo_right = (right.received_on, right.position_sequence)
    return (fifo_left > fifo_right) - (fifo_left < fifo_right)


def allocate_pick(stock, quantity, *, cases_per_pallet=Decimal(0), designated_lot=""):
    """Preview one owner/product pick from already scoped stock. Do not write inventory."""
    if quantity <= 0 or cases_per_pallet < 0:
        raise ValueError("invalid_pick_quantity")
    ordered = sorted((lot for lot in stock if lot.quantity > 0), key=cmp_to_key(compare_stock))
    remaining = {lot.id: lot.quantity for lot in ordered}
    if len(remaining) != len(ordered):
        raise ValueError("duplicate_stock_identity")
    loose = [lot for lot in ordered if lot.loose]
    pallets = [lot for lot in ordered if not lot.loose]
    picks = []
    designated_shortage = Decimal(0)

    def take(candidates, demand, mode):
        for lot in candidates:
            if demand == 0:
                break
            amount = min(remaining[lot.id], demand)
            if amount > 0:
                remaining[lot.id] -= amount
                demand -= amount
                picks.append(Pick(lot.id, amount, mode))
        return demand

    needed = quantity
    if designated_lot:
        designated = [lot for lot in ordered if lot.lot_number == designated_lot]
        needed = take(designated, needed, "designated")
        designated_shortage = needed

    def take_fallback(candidates, demand, mode):
        return take(candidates, demand, "different_lot" if designated_lot else mode)

    if cases_per_pallet:
        whole = (needed // cases_per_pallet) * cases_per_pallet
        remainder = needed - whole
        whole = take_fallback(pallets, whole, "pallet")
        whole = take_fallback(loose, whole, "loose")
        remainder = take_fallback(loose, remainder, "loose")
        remainder = take_fallback(pallets, remainder, "break_pallet")
        needed = whole + remainder
    else:
        needed = take_fallback(loose, needed, "loose")
        needed = take_fallback(pallets, needed, "pallet")
    return Allocation(tuple(picks), needed, designated_shortage)
