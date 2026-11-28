"""
Cached HTTP/JSON access to the public structural and sequence databases used by this
pipeline. Every network read goes through here so that (a) results are reproducible from
the on-disk cache and (b) provenance for each number can be traced to a specific endpoint.

Public data only. No authentication, no proprietary sources.
"""
from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

REPO = Path(__file__).resolve().parents[2]
CACHE_ROOT = REPO / "data" / "external" / "accession_cache"

USER_AGENT = "zona-slex-pipeline/0.1 (structural-bioinformatics; public-data-verification)"

# --- endpoints -------------------------------------------------------------
RCSB_ENTRY = "https://data.rcsb.org/rest/v1/core/entry/{pdb_id}"
RCSB_POLYMER = "https://data.rcsb.org/rest/v1/core/polymer_entity/{pdb_id}/{entity_id}"
RCSB_ASSEMBLY = "https://data.rcsb.org/rest/v1/core/assembly/{pdb_id}/{assembly_id}"
RCSB_SEARCH = "https://search.rcsb.org/rcsbsearch+v2/query".replace("+", "/")
EMDB_ENTRY = "https://www.ebi.ac.uk/emdb/api/entry/{emdb_id}"
EMDB_SEARCH = "https://www.ebi.ac.uk/emdb/api/search/{query}?rows=100"
UNIPROT_ENTRY = "https://rest.uniprot.org/uniprotkb/{acc}.json"
UNIPROT_SEARCH = "https://rest.uniprot.org/uniprotkb/search?query={query}&format=json&size=25"
EPMC_SEARCH = ("https://www.ebi.ac.uk/europepmc/webservices/rest/search"
               "?query={query}&resultType=core&format=json&pageSize=25")
EPMC_FULLTEXT = "https://www.ebi.ac.uk/europepmc/webservices/rest/{pmcid}/fullTextXML"


def dig(d: Any, *path: str, default: Any = None) -> Any:
    """Safe nested lookup through dicts."""
    cur = d
    for k in path:
        if isinstance(cur, dict) and k in cur:
            cur = cur[k]
        else:
            return default
    return cur


def _cache_path(key: str) -> Path:
    return CACHE_ROOT / f"{urllib.parse.quote(key, safe='')}.json"


def fetch_json(url: str, *, cache_key: str, refresh: bool = False,
               post: dict | None = None) -> Any | None:
    """
    GET or POST JSON with an on-disk cache.

    Returns None when the resource does not exist (HTTP 404) -- for an accession lookup
    that is the authoritative "no such entry" answer, and is cached as such so that a
    NOT FOUND verdict is reproducible.
    """
    cp = _cache_path(cache_key)
    if cp.exists() and not refresh:
        txt = cp.read_text()
        return None if txt == "__404__" else json.loads(txt)

    cp.parent.mkdir(parents=True, exist_ok=True)
    data = json.dumps(post).encode() if post is not None else None
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if post is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers)

    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read().decode()
            payload = json.loads(raw)
            cp.write_text(json.dumps(payload))
            return payload
        except urllib.error.HTTPError as e:
            if e.code == 404:
                cp.write_text("__404__")
                return None
            if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                time.sleep(2 ** attempt)
                continue
            print(f"  ! HTTP {e.code} for {url}", file=sys.stderr)
            return None
        except json.JSONDecodeError:
            # RCSB's search service answers with a non-JSON body when it throttles.
            # Treat it as transient rather than as an empty result set, otherwise a
            # throttled query would be silently recorded as "no structures exist".
            if attempt < 3:
                time.sleep(3 * (attempt + 1))
                continue
            print(f"  ! non-JSON response from {url} after retries", file=sys.stderr)
            return None
        except (urllib.error.URLError, TimeoutError) as e:
            if attempt < 3:
                time.sleep(2 ** attempt)
                continue
            print(f"  ! network error for {url}: {e}", file=sys.stderr)
            return None
    return None


def fetch_text(url: str, *, cache_key: str, refresh: bool = False) -> str | None:
    """Fetch a text/XML resource with the same caching discipline."""
    cp = CACHE_ROOT / f"{urllib.parse.quote(cache_key, safe='')}.txt"
    if cp.exists() and not refresh:
        txt = cp.read_text()
        return None if txt == "__404__" else txt
    cp.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                txt = r.read().decode(errors="replace")
            cp.write_text(txt)
            return txt
        except urllib.error.HTTPError as e:
            if e.code == 404:
                cp.write_text("__404__")
                return None
            if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                time.sleep(2 ** attempt)
                continue
            print(f"  ! HTTP {e.code} for {url}", file=sys.stderr)
            return None
        except (urllib.error.URLError, TimeoutError) as e:
            if attempt < 3:
                time.sleep(2 ** attempt)
                continue
            print(f"  ! network error for {url}: {e}", file=sys.stderr)
            return None
    return None
