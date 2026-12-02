from pydantic import ConfigDict, Field

from app.schemas.base import ApiModel


class YearBase(ApiModel):
    name: str = Field(min_length=1, max_length=100)
    # Percent of the degree; null means this year isn't weighted. All years together are capped at 100.
    weighting: float | None = Field(default=None, ge=0, le=100)
    # Null means no credit limit.
    credit_cap: int | None = Field(default=None, ge=0)


class YearCreate(YearBase):
    pass


class YearUpdate(ApiModel):
    """Omit a field to leave it; for `weighting` and `credit_cap`, null clears it."""

    name: str | None = Field(default=None, min_length=1, max_length=100)
    weighting: float | None = Field(default=None, ge=0, le=100)
    credit_cap: int | None = Field(default=None, ge=0)


class YearOrder(ApiModel):
    """Every year's id, in the new order."""

    ids: list[int]


class YearRead(YearBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    position: int
    module_count: int = 0
    credits_used: int = 0
