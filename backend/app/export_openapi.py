"""Print the API's OpenAPI schema as JSON. The frontend's `pnpm gen:api` turns it into `src/lib/api.gen.ts`.

Run as `uv run python -m app.export_openapi`. Needs no server, database or data folder.
"""

import json
import sys


def openapi_json() -> str:
    """Sorted, so regenerating gives byte-identical output and CI can diff it."""
    from app.main import app

    return json.dumps(app.openapi(), indent=2, sort_keys=True) + "\n"


if __name__ == "__main__":
    sys.stdout.write(openapi_json())
