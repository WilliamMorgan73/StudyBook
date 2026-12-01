"""Table rows to and from JSON, for anything that stores rows outside the database and puts them back
through SQLAlchemy Core with their original values (backups, delete undo).

`encode_value` turns a column value into JSON; `decode_row` turns a JSON row back into the values Core
expects for that table.
"""

from datetime import date, datetime, time
from decimal import Decimal
from enum import Enum
from typing import Any

from sqlalchemy import JSON, Date, DateTime, Numeric, Table, Time, null
from sqlalchemy import Enum as SAEnum


class RowDecodeError(ValueError):
    """A stored row that doesn't fit its table, e.g. "bad value for modules.credits"."""


def encode_value(value: Any) -> Any:
    if isinstance(value, Enum):
        return value.name  # SQLAlchemy's Enum stores (and accepts) member names
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return str(value)
    return value


def encode_row(row: dict[str, Any]) -> dict[str, Any]:
    return {key: encode_value(value) for key, value in row.items()}


def _decoder(column_type: Any):
    if isinstance(column_type, DateTime):
        return datetime.fromisoformat
    if isinstance(column_type, Date):
        return date.fromisoformat
    if isinstance(column_type, Time):
        return time.fromisoformat
    if isinstance(column_type, SAEnum):
        return str
    if isinstance(column_type, Numeric):
        return Decimal if column_type.asdecimal else float
    return None


def decode_row(table: Table, row: Any, *, drop_unknown: bool = False) -> dict[str, Any]:
    """`row` decoded for `table`. Columns the table doesn't have are dropped with `drop_unknown`, and
    raise `RowDecodeError` otherwise."""
    if not isinstance(row, dict):
        raise RowDecodeError(f"a row in {table.name} isn't an object")
    decoded: dict[str, Any] = {}
    for name, value in row.items():
        if name not in table.columns:
            if drop_unknown:
                continue
            raise RowDecodeError(f"{table.name} has an unknown column {name!r}")
        column_type = table.columns[name].type
        if value is None and isinstance(column_type, JSON):
            # Plain None would be stored as the JSON text 'null', not SQL NULL.
            decoded[name] = null()
            continue
        decode = _decoder(column_type)
        if value is not None and decode is not None:
            try:
                value = decode(value)
            except (TypeError, ValueError, ArithmeticError) as exc:
                raise RowDecodeError(f"bad value for {table.name}.{name}") from exc
        decoded[name] = value
    return decoded
