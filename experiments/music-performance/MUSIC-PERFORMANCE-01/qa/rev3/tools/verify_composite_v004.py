#!/usr/bin/env python3
"""Read-only independent verifier for the exact local rev3 composite v004 payload."""

from __future__ import annotations

import verify_composite_v003 as verifier


verifier.EXPECTED.update({
    "tree": "f36321d146cc7774662fd749b8f403df0409d9bccacdbb9f2031b96acf25cbf6",
    "tar": "d8d207949e659c5be495196e5a8c88877ef136e53ce6e65fab487e47c3c8e8dd",
    "files": 303,
    "bytes": 35416004,
})


if __name__ == "__main__":
    raise SystemExit(verifier.main())
