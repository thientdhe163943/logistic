import csv
import io
import re
import unicodedata
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from zipfile import ZipFile

import openpyxl
import xlrd

MAX_ROWS = 10_000
MAX_COLUMNS = 256
OWNERS = {
    "sanko": ("三幸", 2, 8, 9, 24, 26, (62, 64), 0),
    "sanyo": ("サンヨー", 3, 6, 7, 0, 11, (2, 8), 4),
    "ace": ("エース", 2, 6, 7, 34, 39, (), 0),
    "otsuka": ("大塚", 2, 28, 29, 41, 48, (33, 34), 8),
}


def workbook_value(value, format_code):
    if isinstance(value, (int, float)) and re.fullmatch(r"0+", format_code or "") and int(value) == value:
        return str(int(value)).zfill(len(format_code))
    return value


def bounded_rows(rows):
    result = []
    for row in rows:
        if len(result) == MAX_ROWS or len(row) > MAX_COLUMNS:
            raise ValueError("spreadsheet_limits_exceeded")
        result.append(row)
    return result


def read_rows(filename, content):
    suffix = Path(filename).suffix.lower()
    if suffix == ".xlsx":
        with ZipFile(io.BytesIO(content)) as archive:
            if len(archive.infolist()) > 512 or sum(f.file_size for f in archive.infolist()) > 32 * 1024 * 1024:
                raise ValueError("spreadsheet_limits_exceeded")
        book = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        try:
            if not book.worksheets:
                raise ValueError("spreadsheet_has_no_worksheet")
            sheet = book.worksheets[0]
            if (sheet.max_row or 0) > MAX_ROWS or (sheet.max_column or 0) > MAX_COLUMNS:
                raise ValueError("spreadsheet_limits_exceeded")
            return bounded_rows([workbook_value(cell.value, cell.number_format) for cell in row]
                                for row in sheet.iter_rows()), "xlsx"
        finally:
            book.close()
    if suffix == ".xls":
        book = xlrd.open_workbook(file_contents=content, on_demand=True, formatting_info=True)
        try:
            if not book.nsheets:
                raise ValueError("spreadsheet_has_no_worksheet")
            sheet = book.sheet_by_index(0)
            if sheet.nrows > MAX_ROWS or sheet.ncols > MAX_COLUMNS:
                raise ValueError("spreadsheet_limits_exceeded")

            def xls_value(row, col):
                cell = sheet.cell(row, col)
                if cell.ctype == xlrd.XL_CELL_DATE:
                    return xlrd.xldate_as_datetime(cell.value, book.datemode)
                code = book.format_map.get(book.xf_list[sheet.cell_xf_index(row, col)].format_key)
                return workbook_value(cell.value, code.format_str if code else "")

            return [[xls_value(r, c) for c in range(sheet.ncols)] for r in range(sheet.nrows)], "xls"
        finally:
            book.release_resources()
    if suffix not in {".csv", ".tsv"}:
        raise ValueError("unsupported_file_type")
    try:
        text = content.decode("utf-8-sig")
        encoding = "utf-8-sig" if content.startswith(b"\xef\xbb\xbf") else "utf-8"
    except UnicodeDecodeError:
        text, encoding = content.decode("cp932"), "cp932"
    delimiter = "\t" if suffix == ".tsv" or "\t" in (text.splitlines() or [""])[0] else ","
    return bounded_rows(csv.reader(io.StringIO(text), delimiter=delimiter, strict=True)), encoding


def delivery_date(value):
    if isinstance(value, datetime):
        return value.date().isoformat()
    normalized = unicodedata.normalize("NFKC", str(value)).strip()
    normalized = re.sub(r"[年月./]", "-", normalized).removesuffix("日")
    if re.fullmatch(r"\d{8}", normalized):
        normalized = f"{normalized[:4]}-{normalized[4:6]}-{normalized[6:]}"
    parts = normalized.split("-")
    if len(parts) != 3 or len(parts[0]) != 4:
        raise ValueError("invalid_delivery_date")
    try:
        return date(*(int(part) for part in parts)).isoformat()
    except ValueError as exc:
        raise ValueError("invalid_delivery_date") from exc


def number(value):
    normalized = unicodedata.normalize("NFKC", str(value)).replace(",", "").strip()
    try:
        result = Decimal(normalized)
    except InvalidOperation as exc:
        raise ValueError("invalid_number") from exc
    if not result.is_finite() or abs(result) > Decimal("1000000000000"):
        raise ValueError("invalid_number")
    return result


def code(value, padding):
    return value.zfill(padding) if re.fullmatch(r"[0-9]+", value) else value


def lot_expiry(raw):
    try:
        return delivery_date(raw)
    except ValueError:
        return None


def parse_rows(owner, rows, selected_date):
    _, first, store, store_name, item, quantity, address, date_col = OWNERS[owner]
    result, issues = [], []
    first_row = rows[0] if rows else []
    expiry_header = str(first_row[54]) if len(first_row) >= 55 else ""
    sublot = "サブロット" in unicodedata.normalize("NFKC", expiry_header)
    for index, row in enumerate(rows[first - 1:], first):
        def at(col):
            value = row[col - 1] if 0 < col <= len(row) else None
            if isinstance(value, float) and value.is_integer():
                return str(int(value))
            return "" if value is None else str(value).strip()

        if not any(at(col) for col in (store, item, quantity)):
            continue
        if owner == "ace" and unicodedata.normalize("NFKC", at(1)) != "売上":
            continue
        if owner == "otsuka" and (at(13) != "11" or at(52) not in {"ラック千秋倉庫レトルト", "ラック千秋レトルト"}):
            continue
        original_store = at(store)
        original_item = at(item)
        if not original_store or (item and not original_item):
            issues.append({"row": index, "code": "missing_store_or_product_code"})
            continue
        try:
            qty = number(at(quantity))
            if qty <= 0:
                raise ValueError("nonpositive_quantity")
            raw_date = row[date_col - 1] if date_col and date_col <= len(row) else None
            day = delivery_date(raw_date) if date_col else selected_date
            weight = str(number(at(10 if owner == "sanyo" else 73))) if (
                owner in {"sanyo", "otsuka"} and at(10 if owner == "sanyo" else 73)
            ) else None
            kanzan = str(number(at(13))) if owner == "sanyo" and at(13) else None
            if any(value is not None and Decimal(value) < 0 for value in (weight, kanzan)):
                raise ValueError("negative_shipment_measure")
        except ValueError as exc:
            issues.append({"row": index, "code": str(exc)})
            continue
        otsuka = owner == "otsuka"
        result.append({
            "row": index, "date": day, "store_code": code(original_store, 7 if otsuka else 0),
            "original_store_code": original_store, "store_name": at(store_name) + (at(30) if otsuka else ""),
            "product_code": code(original_item, 8 if otsuka else 0) if item else "(合計)",
            "original_product_code": original_item, "quantity": str(qty), "weight": weight, "kanzan": kanzan,
            "address": "".join(at(col) for col in address),
            "vendor": at(17) if otsuka else "", "district": at(32) if otsuka else "",
            "product_name": at(44) if otsuka else "", "lot": at(54) if otsuka else "",
            "lot_expiry_raw": at(55) if otsuka else "",
            "lot_expiry": lot_expiry(at(55)) if otsuka and not sublot else None,
            "dimensions_raw": [at(col) for col in (69, 70, 71)] if otsuka else [],
        })
    return result, issues
