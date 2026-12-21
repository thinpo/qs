#!/usr/bin/env python3
"""Send a q source snippet to the qs bridge and print the reply."""
import json
import sys
import urllib.request

BASE = "http://127.0.0.1:7700"


def post(path: str, src: str):
    body = json.dumps({"src": src}).encode()
    req = urllib.request.Request(
        BASE + path, data=body, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=8) as res:
        return json.loads(res.read())


if __name__ == "__main__":
    print(json.dumps(post(sys.argv[1], sys.stdin.read()), indent=2))
