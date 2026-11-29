"""Download everything the build needs into build/ (not committed).

  build/raw/       Torah text (Sefaria API, "Miqra according to the Masorah"), hebcal aliyot
  build/tikkunio/  tikkun.io's Torah-scroll column layout (MIT), pinned to one commit
  build/fontsrc/   Ezra SIL 2.51, Noto Serif Hebrew 2.004 (curved te'amim) and
                   Culmus 0.140 (for Stam Ashkenaz CLM)

Then:  python tools/build_data.py && python tools/build_columns.py &&
       python tools/build_fonts.py && python tools/qa_fonts.py
       npm ci --prefix tools/calendar && node tools/calendar/build_calendar.mjs
       (the calendar comes from hebcal's npm packages, not from build/)
"""
import io
import os
import tarfile
import urllib.parse
import urllib.request
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RAW = os.path.join(ROOT, "build", "raw")
FONTSRC = os.path.join(ROOT, "build", "fontsrc")
TIKKUNIO = os.path.join(ROOT, "build", "tikkunio")
TIKKUNIO_COMMIT = "57ba104e8de055cf92d3cf6aa91245bd92b34d60"
BOOKS = ["Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy"]
UA = {"User-Agent": "tikun-build/1.0"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


def fetch_tikkunio():
    """The column layout pages (src/data/pages/torah/*.json) and the license."""
    print("scroll layout: tikkun.io", TIKKUNIO_COMMIT[:7])
    z = zipfile.ZipFile(io.BytesIO(get(f"https://codeload.github.com/akivajgordon/tikkun.io/zip/{TIKKUNIO_COMMIT}")))
    top = f"tikkun.io-{TIKKUNIO_COMMIT}/"
    os.makedirs(os.path.join(TIKKUNIO, "torah"), exist_ok=True)
    for name in z.namelist():
        rel = name[len(top):]
        if rel == "LICENSE":
            open(os.path.join(TIKKUNIO, "LICENSE"), "wb").write(z.read(name))
        elif rel.startswith("src/data/pages/torah/") and rel.endswith(".json"):
            open(os.path.join(TIKKUNIO, "torah", os.path.basename(rel)), "wb").write(z.read(name))


def main():
    os.makedirs(RAW, exist_ok=True)
    os.makedirs(FONTSRC, exist_ok=True)
    version = urllib.parse.quote("hebrew|Miqra according to the Masorah")
    for b in BOOKS:
        print("text:", b)
        open(os.path.join(RAW, f"{b}_mam.json"), "wb").write(
            get(f"https://www.sefaria.org/api/v3/texts/{b}?version={version}"))
    print("aliyot: hebcal")
    open(os.path.join(RAW, "hebcal_aliyot.json"), "wb").write(
        get("https://raw.githubusercontent.com/hebcal/hebcal-leyning/main/src/aliyot.json"))
    fetch_tikkunio()
    print("font: Ezra SIL 2.51")
    zipfile.ZipFile(io.BytesIO(get("https://software.sil.org/downloads/r/ezra/EzraSIL-2.51.zip"))).extractall(
        os.path.join(FONTSRC, "ezra"))
    print("font: Noto Serif Hebrew 2.004")
    zipfile.ZipFile(io.BytesIO(get(
        "https://github.com/notofonts/hebrew/releases/download/NotoSerifHebrew-v2.004/NotoSerifHebrew-v2.004.zip"))
    ).extractall(os.path.join(FONTSRC, "noto"))
    print("font: Culmus 0.140")
    tarfile.open(fileobj=io.BytesIO(get(
        "https://sourceforge.net/projects/culmus/files/culmus/0.140/culmus-0.140.tar.gz/download")),
        mode="r:gz").extractall(os.path.join(FONTSRC, "culmus"), filter="data")
    print("done")


if __name__ == "__main__":
    main()
