"""Rebuild the five fixed V2 oracles independently of the Java mapping. Never call production code."""
from copy import deepcopy
import hashlib
import json
from pathlib import Path
from uuid import UUID

ROOT = Path(__file__).resolve().parents[1] / "resources" / "approval"


def uid(n):
    return str(UUID(int=n, version=4))


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8")


def digest(obj):
    return hashlib.sha256(encode(obj)).hexdigest()


def vector(name, serial):
    data = json.loads((ROOT / "v2-published.json").read_bytes())
    terms = data["materialTerms"]
    source, dest = terms["source"], terms["destination"]
    candidate = terms["candidate"]
    prior = terms["sourceRevision"]
    manifest = terms["manifest"]
    if name != "move":
        data.update(requestId=uid(serial), targetId=uid(serial + 1))
        candidate["id"] = uid(serial + 2)
        terms["destinationSelectionAfter"]["id"] = candidate["id"]
        terms["reason"] = "Review " + name
    if name in ("amount", "account"):
        terms.update(historical=False, historicalPermissionGrantId=None)
        manifest.update(closings=[], reports=[])
    if name in ("slot", "first"):
        manifest["closings"] = manifest["closings"][:1]
    if name == "amount":
        # The last submission (2) was rejected. The first revision remains effective.
        terms.update(mode="AMOUNT", recorderPersonId=uid(81), reason="Recount ₹ / 审核")
        prior.update(id=uid(82), revision=2, amount="994.50")
        candidate.update(revision=3, predecessor={"id": uid(82), "revision": 2}, amount="995.25")
        data["targetRevision"] = terms["destinationSelectionAfter"]["revision"] = 3
    elif name == "account":
        terms["mode"] = "MOVE_ACCOUNT"
        dest["slot"] = source["slot"]
        terms["sourceSelectionAfter"] = deepcopy(source["effective"])
        prior.update(id=uid(83), revision=3)
        source["effective"] = {"id": uid(83), "revision": 3}
    elif name == "slot":
        terms["mode"] = "MOVE_SLOT"
        for key in ("accountId", "policyId", "policyRevision"):
            dest[key] = source[key]
        prior.update(id=uid(84), revision=2)
        terms["sourceSelectionAfter"] = deepcopy(source["effective"])
    elif name == "first":
        terms.update(mode="HISTORICAL_FIRST_ENTRY", sourceRevision=None,
                     lateAuthorityApplicationId=source["slotAuthorityApplicationId"])
        source["effective"] = None
        candidate["amount"] = "0.00"
    if name in ("amount", "first"):
        terms.update(destination=deepcopy(source), sourceSelectionAfter=deepcopy(terms["destinationSelectionAfter"]))
    manifest["closings"].sort(key=lambda c: (c["dayId"], c["statementId"], c["snapshotId"]))
    manifest["reports"].sort(key=lambda r: (r["runId"], r["reportRevision"], r["snapshotId"]))
    terms["manifestDigest"] = digest(manifest)
    return data


if __name__ == "__main__":
    for index, mode in enumerate(("move", "amount", "account", "slot", "first")):
        envelope = vector(mode, 100 + index * 10)
        raw = encode(envelope)
        path = ROOT / ("v2-" + mode + ".json")
        if path.read_bytes() != raw:
            raise SystemExit(f"Unexpected canonical bytes in {path.name}")
        print(mode, len(raw), digest(envelope), envelope["materialTerms"]["manifestDigest"])
