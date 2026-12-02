import json

from app.export_openapi import openapi_json


def test_exports_the_schemas_the_frontend_generates_types_from():
    schemas = json.loads(openapi_json())["components"]["schemas"]

    assert "ModuleSummary" in schemas
    assert "AppSettingsRead" in schemas


def test_export_is_stable():
    assert openapi_json() == openapi_json()
