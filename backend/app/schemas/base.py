from pydantic import BaseModel, ConfigDict


class ApiModel(BaseModel):
    """Base for every request and response body. In response schemas a field with a default is still
    marked required, because responses always include it. That keeps the frontend's generated types
    (`pnpm gen:api`) exact: `x: T | null`, not `x?: T | null`. Request schemas are unaffected."""

    model_config = ConfigDict(json_schema_serialization_defaults_required=True)
