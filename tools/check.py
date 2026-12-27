"""Stops anything but the lab's code and the invented sample family from being published.

Run in the repository:  python3 tools/check.py
Only files named here may be in the repository, and sample/ has to be exactly what tools/make_sample.py
writes. A new kind of file has to be added to ALLOWED on purpose.
"""
import filecmp, re, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ALLOWED = [
    r"(index\.html|config\.js|gedcom\.js|lab\.js|map-data\.js|README\.md|AGENTS\.md|CONTRIBUTING\.md|LICENSE|HOW-TO-ADD-A-CHART\.md|\.gitignore)",
    r"views/[a-z][a-z0-9-]*\.js", r"tools/(check|make_sample|make_weather)\.py", r"tools/make_card\.cjs", r"icons/(favicon\.svg|apple-touch-icon\.png|card\.png)", r"map/make_map\.py",
    r"lib/(d3\.min\.js|d3-LICENSE\.txt|kindred-LICENSE\.txt|storigin-LICENSE\.txt|tracery-LICENSE\.txt)", r"climate/seasons\.js", r"history/events\.js", r"fonts/schibsted-grotesk-[a-z-]+\.woff2", r"fonts/schibsted-grotesk-LICENSE\.txt",
    r"sample/(family\.ged|notes\.json)", r"sample/pages/(small/)?page-\d\d\.svg", r"docs/lab-(light|dark)\.png",
    r"\.github/(workflows/pages\.yml|FUNDING\.yml|pull_request_template\.md|ISSUE_TEMPLATE/[a-z0-9-]+\.yml)",
]
problems = []
files = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, check=True, capture_output=True, text=True).stdout.split("\0")[:-1]
for f in files:
    if not any(re.fullmatch(a, f) for a in ALLOWED): problems.append(f"{f}: this file is not on the list of files that may be published")
    elif f != "sample/family.ged" and f != "tools/make_sample.py" and f.endswith((".js", ".json", ".md", ".html", ".py", ".svg")):
        if re.search(r"^0 @[^@\n]+@ (INDI|FAM)\b", (ROOT / f).read_text("utf-8"), re.M): problems.append(f"{f}: holds GEDCOM records")

with tempfile.TemporaryDirectory() as fresh:
    subprocess.run([sys.executable, ROOT / "tools" / "make_sample.py", fresh], check=True, stdout=subprocess.DEVNULL)
    made = {str(p.relative_to(fresh)) for p in Path(fresh).rglob("*") if p.is_file()}
    here = {f.removeprefix("sample/") for f in files if f.startswith("sample/")}
    for f in sorted(made ^ here): problems.append(f"sample/{f}: missing, or not made by tools/make_sample.py")
    for f in sorted(made & here):
        if not filecmp.cmp(Path(fresh) / f, ROOT / "sample" / f, shallow=False): problems.append(f"sample/{f}: differs from what tools/make_sample.py writes")

print("\n".join(problems) or f"{len(files)} files checked, nothing but code and the invented sample.")
sys.exit(bool(problems))
