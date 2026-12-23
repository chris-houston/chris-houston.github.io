"""Downloads the full-size store pictures listed in docs/app-preview-sources.json, as <dir>/<slug>/preview-N.

usage: python3 -I scripts/fetch-store-originals.py <store-archive-dir>
"""
import json, os, sys, urllib.request

here = os.path.dirname(os.path.abspath(__file__))
sources = json.load(open(os.path.join(here, '..', 'docs', 'app-preview-sources.json')))
for asset in sources['assets']:
    name = os.path.splitext(os.path.basename(asset['local_path']))[0]
    path = os.path.join(sys.argv[1], asset['slug'], name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if not os.path.exists(path): urllib.request.urlretrieve(asset['source_url'], path)
    print(asset['slug'], name)
