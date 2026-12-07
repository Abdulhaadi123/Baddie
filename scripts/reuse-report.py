#!/usr/bin/env python3
"""Measure how much of BADDIE's source is carried over from ToyTale.
    python3 scripts/reuse-report.py ../toytale/src src [-v]

For every BADDIE source file, find its best match among ToyTale files (same relative path first, otherwise the same
base name, otherwise the most similar file) and count how many of its non-blank lines also appear, verbatim after
trimming, in that match. Reported by area, in files and in lines. Read-only on both repos."""
import difflib, os, re, sys, collections, pathlib
if len(sys.argv) < 3:
    sys.exit("usage: reuse-report.py <path to ToyTale src> <path to BADDIE src> [-v]")
TT = pathlib.Path(sys.argv[1])
BD = pathlib.Path(sys.argv[2])
EXT = {".ts", ".tsx", ".css"}

def files(root):
    return {str(p.relative_to(root)): p for p in root.rglob("*") if p.is_file() and p.suffix in EXT}
def lines(p):
    out = []
    for l in p.read_text(errors="ignore").splitlines():
        s = l.strip()
        if s and s not in ("{", "}", "});", ");", "};", "}", "]", "],", "},", "),", ")", "/>", "</div>", "</>", "<>", "return (", "else {", "} else {"):
            out.append(s)
    return out

tt, bd = files(TT), files(BD)
tt_by_base = collections.defaultdict(list)
for rel, p in tt.items(): tt_by_base[p.name].append(rel)

GENERIC = {"page.tsx", "layout.tsx", "route.ts", "loading.tsx", "error.tsx", "not-found.tsx", "index.ts", "index.tsx", "types.ts"}
def best_match(rel, p):
    if rel in tt: return rel
    if p.name in GENERIC: return None          # a generic file name proves nothing: only the same path counts
    cands = tt_by_base.get(p.name, [])
    if len(cands) == 1: return cands[0]
    if cands:                                   # several files share the name: take the most similar by path
        return max(cands, key=lambda c: difflib.SequenceMatcher(None, c, rel).ratio())
    return None

rows = []
tt_line_cache = {}
for rel, p in sorted(bd.items()):
    bl = lines(p)
    if not bl: continue
    m = best_match(rel, p)
    shared = 0
    if m:
        tl = tt_line_cache.setdefault(m, collections.Counter(lines(tt[m])))
        pool = tl.copy()
        for s in bl:
            if pool[s] > 0:
                pool[s] -= 1; shared += 1
    rows.append((rel, m, len(bl), shared))

def area(rel):
    parts = rel.split("/")
    if parts[0] == "components" and len(parts) > 1: return "components/" + parts[1]
    if parts[0] == "app": return "app"
    return parts[0]

tot = sum(r[2] for r in rows); sh = sum(r[3] for r in rows)
print(f"BADDIE src: {len(rows)} files, {tot} non-trivial lines")
print(f"lines also present in the matching ToyTale file: {sh} ({sh/tot:.1%})")
cls = collections.Counter()
for rel, m, n, s in rows:
    ratio = s / n if n else 0
    if not m: cls["new (no ToyTale counterpart)"] += 1
    elif ratio >= 0.7: cls["carried over (>=70% of lines unchanged)"] += 1
    elif ratio >= 0.3: cls["adapted (30-70% unchanged)"] += 1
    else: cls["rewritten (<30% unchanged)"] += 1
print()
for k, v in sorted(cls.items(), key=lambda kv: -kv[1]): print(f"  {v:4d} files  {k}")
print()
byarea = collections.defaultdict(lambda: [0, 0, 0])
for rel, m, n, s in rows:
    a = byarea[area(rel)]; a[0] += 1; a[1] += n; a[2] += s
print(f"{'area':28} {'files':>5} {'lines':>6} {'shared':>6} {'%':>6}")
for k, (f, n, s) in sorted(byarea.items(), key=lambda kv: -kv[1][1]):
    print(f"{k:28} {f:5d} {n:6d} {s:6d} {s/n:6.0%}")
if "-v" in sys.argv:
    print()
    for rel, m, n, s in sorted(rows, key=lambda r: -r[3]/max(1, r[2]))[:60]:
        print(f"{s/max(1,n):5.0%} {n:5d}  {rel}  <-  {m}")

# ---- the other direction: how much of ToyTale's reusable plumbing lives on in BADDIE ----
INFRA = ("hooks/", "lib/", "store/", "components/ui/", "components/shell/", "types/")
bd_by_rel = {rel: p for rel, p in bd.items()}
rev_tot = rev_shared = 0
rev_files = rev_kept = 0
for rel, p in sorted(tt.items()):
    if not rel.startswith(INFRA): continue
    tl = lines(p)
    if not tl: continue
    rev_files += 1; rev_tot += len(tl)
    if rel in bd_by_rel:
        pool = collections.Counter(lines(bd_by_rel[rel])); got = 0
        for s in tl:
            if pool[s] > 0: pool[s] -= 1; got += 1
        rev_shared += got
        if got / len(tl) >= 0.3: rev_kept += 1
print()
print(f"ToyTale plumbing (hooks, lib, store, ui, shell, types): {rev_files} files, {rev_tot} lines")
print(f"  of which present in BADDIE at the same path: {rev_shared} lines ({rev_shared/rev_tot:.0%}); {rev_kept} files keep 30% or more")
print(f"ToyTale whole src: {len(tt)} files; BADDIE lines found in it: {sh} of {sum(len(lines(p)) for p in tt.values())} lines")
