---
name: ocr-and-documents
description: "Extract text from PDFs/scans (pymupdf, marker-pdf, tesseract)."
version: 2.7.0
author: Hermes Agent
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [PDF, Documents, Research, Arxiv, Text-Extraction, OCR]
    related_skills: [powerpoint]
---

# PDF & Document Extraction

For DOCX: use `python-docx` (parses actual document structure, far better than OCR).
For PPTX: see the `powerpoint` skill (uses `python-pptx` with full slide/notes support).
This skill covers **PDFs and scanned documents**.

## Step 1: Remote URL Available?

If the document has a URL, **always try `web_extract` first**:

```
web_extract(urls=["https://arxiv.org/pdf/2402.03300"])
web_extract(urls=["https://example.com/report.pdf"])
```

This handles PDF-to-markdown conversion via Firecrawl with no local dependencies.

Only use local extraction when: the file is local, web_extract fails, or you need batch processing.

## Step 2: Choose Local Extractor

| Feature | pymupdf (~25MB) | **Windows OCR** (~0MB) | marker-pdf (~5GB) | Tesseract (~60MB) |
|---------|-----------------|----------------------|---------------------|--------------------|
| **Text-based PDF** | ✅ | ❌ | ✅ | ❌ |
| **Scanned PDF (OCR)** | ❌ | ✅ (chi_sim) | ✅ (90+ languages) | ✅ (+ chi_sim lang) |
| **Tables** | ✅ (basic) | ✅ (basic) | ✅ (high accuracy) | ❌ |
| **Equations / LaTeX** | ❌ | ❌ | ✅ | ❌ |
| **Install size** | ~25MB | **0MB** (built-in Win10+) | ~5GB (PyTorch + models) | ~60MB |
| **Memory usage** | Low | **Low** | ~1.5GB RAM (can fail on 16GB) | Low |
| **Speed (scanned)** | — | **~0.25s/page** (262pg/67s) | ~1-14s/page (CPU) | ~5-30s/page |
| **Chinese support** | — | ✅ (native) | ✅ | ⚠️ (chi_sim download blocked by GFW) |
| **Markdown output** | ✅ (via pymupdf4llm) | ❌ (plain text only) | ✅ (native) | ❌ (plain text) |

**Decision order for scanned PDFs**:
1. **Windows OCR** (`winsdk`) — zero-download, native Chinese, fastest. First choice for any scanned Chinese PDF.
2. **Tesseract** — lightest cross-platform option, but `chi_sim.traineddata` may be blocked by GFW. Only use if winsdk unavailable (macOS/Linux).
3. **marker-pdf** — best accuracy, but requires 1.34GB model + ≥2GB free RAM. On 16GB Windows machines this often fails with `OSError 1455 (页面文件太小)`. **Check free memory first.**

For text-based PDFs: use pymupdf — instant, no models, works everywhere.

If the user needs marker capabilities but the system lacks ~5GB free disk:
> "This document needs OCR/advanced extraction (marker-pdf), which requires ~5GB for PyTorch and models. Your system has [X]GB free. Options: free up space, provide a URL so I can use web_extract, or I can try pymupdf which works for text-based PDFs but not scanned documents or equations."

---

## pymupdf (lightweight)

```bash
pip install pymupdf pymupdf4llm
```

**Via helper script**:
```bash
python scripts/extract_pymupdf.py document.pdf              # Plain text
python scripts/extract_pymupdf.py document.pdf --markdown    # Markdown
python scripts/extract_pymupdf.py document.pdf --tables      # Tables
python scripts/extract_pymupdf.py document.pdf --images out/ # Extract images
python scripts/extract_pymupdf.py document.pdf --metadata    # Title, author, pages
python scripts/extract_pymupdf.py document.pdf --pages 0-4   # Specific pages
```

**Inline**:
```bash
python3 -c "
import pymupdf
doc = pymupdf.open('document.pdf')
for page in doc:
    print(page.get_text())
"
```

---

## marker-pdf (high-quality OCR)

```bash
# Check disk space first
python scripts/extract_marker.py --check

pip install marker-pdf
```

**Via helper script**:
```bash
python scripts/extract_marker.py document.pdf                # Markdown
python scripts/extract_marker.py document.pdf --json         # JSON with metadata
python scripts/extract_marker.py document.pdf --output_dir out/  # Save images
python scripts/extract_marker.py scanned.pdf                 # Scanned PDF (OCR)
python scripts/extract_marker.py document.pdf --use_llm      # LLM-boosted accuracy
```

**CLI** (installed with marker-pdf):
```bash
marker_single document.pdf --output_dir ./output
marker /path/to/folder --workers 4    # Batch
```

---

## Windows OCR — Built-in Chinese OCR (Zero Download)

Windows 10/11 has a built-in OCR engine with native Chinese support. **No downloads, no models, no memory issues.** Ideal for scanned Chinese PDFs.

```bash
pip install winsdk

# One-liner (uses scripts/win_ocr.py):
python scripts/win_ocr.py "scanned.pdf"
python scripts/win_ocr.py "scanned.pdf" --dpi 200 --outdir ./output
```

### Full workflow: PDF → render pages → OCR → markdown

```python
import asyncio, os, pymupdf
from winsdk.windows.media.ocr import OcrEngine
from winsdk.windows.graphics.imaging import BitmapDecoder
from winsdk.windows.storage import StorageFile, FileAccessMode

PDF_PATH = r"D:\path\to\scanned.pdf"
OUT_DIR = r"D:\path\to\output"
DPI = 150  # Lower for speed, higher for table accuracy

# Step 1: Render pages as PNG images
os.makedirs(OUT_DIR, exist_ok=True)
doc = pymupdf.open(PDF_PATH)
for i in range(len(doc)):
    pix = doc[i].get_pixmap(dpi=DPI)
    pix.save(os.path.join(OUT_DIR, f"page_{i+1:03d}.png"))
doc.close()

# Step 2: OCR all pages
async def ocr_page(path):
    file = await StorageFile.get_file_from_path_async(path)
    stream = await file.open_async(FileAccessMode.READ)
    decoder = await BitmapDecoder.create_async(stream)
    bitmap = await decoder.get_software_bitmap_async()
    engine = OcrEngine.try_create_from_user_profile_languages()
    result = await engine.recognize_async(bitmap)
    return '\n'.join(line.text for line in result.lines)

async def main():
    imgs = sorted([f for f in os.listdir(OUT_DIR) if f.endswith('.png')])
    with open(os.path.join(OUT_DIR, "output.md"), 'w', encoding='utf-8') as f:
        f.write('# OCR Result\n\n')
        for i, fname in enumerate(imgs):
            text = await ocr_page(os.path.join(OUT_DIR, fname))
            f.write(f'## Page {i+1}\n\n{text}\n\n---\n\n')
    print(f'Done: {len(imgs)} pages')

asyncio.run(main())
```

**Performance** (real measurement, 150 DPI):
- 86 pages: renders ~30s + OCR ~2 min
- 262 pages: renders ~2 min + OCR **67 seconds**

**Quirks**: Output has spaces between CJK characters (e.g., "门 窗 工 程"). Search with spaces or use `replace(' ', '')` to normalize.

### marker-pdf Memory Pitfall (Windows)

marker-pdf v1.10.2 loads a ~1.34GB model into RAM. On machines with <2GB free RAM, it fails:
```
OSError: 页面文件太小，无法完成操作。 (os error 1455)
```
**Do not retry** — use Windows OCR instead.

**Model cache** (v1.10.2): `%LOCALAPPDATA%\datalab\datalab\Cache\models\text_recognition\2025_09_23\` — NOT `~/.cache/huggingface/`.

**Zombie warning**: Killing marker-pdf during model load often leaves zombie `python.exe` processes consuming 4-5GB RAM each. **Two zombie marker-pdf processes consumed 10GB on a 16GB machine**, leaving only 800MB free. Use Windows Task Manager to manually terminate stale `python.exe` processes that show `marker_single` in their command line. Do NOT try to reinvoke marker-pdf after a kill — the model load state may be corrupted and the process may appear to start but hang with zero output.

## Tesseract OCR (lightweight, cross-platform)

When marker-pdf fails due to memory constraints, use Tesseract. Install size ~60MB, works on any machine.

### Install Tesseract

**Windows** (winget):
```bash
winget install --id=UB-Mannheim.TesseractOCR --accept-source-agreements --accept-package-agreements --silent
```
Installs to `C:\Program Files\Tesseract-OCR\tesseract.exe`. Add to PATH or use full path.

**macOS**: `brew install tesseract tesseract-lang`
**Linux**: `apt install tesseract-ocr tesseract-ocr-chi-sim`

### Python setup
```bash
pip install pytesseract pillow
```

### Usage for scanned PDFs

```python
import pymupdf, pytesseract
from PIL import Image
import io

# Render PDF pages as images
doc = pymupdf.open("scanned.pdf")
for i in range(len(doc)):
    pix = doc[i].get_pixmap(dpi=200)
    img = Image.open(io.BytesIO(pix.tobytes("png")))
    text = pytesseract.image_to_string(img, lang='chi_sim+eng')
    print(f"--- Page {i+1} ---")
    print(text)
doc.close()
```

> ⚠️ Tesseract needs `chi_sim.traineddata` (~15MB) for Chinese. **All known download methods fail from China**: GitHub raw blocked, ghproxy timeout, jsDelivr timeout, gitmirror DNS failure, Tsinghua tuna returns error page. Do not waste time retrying mirrors — use Windows OCR instead.
> Tesseract uses negligible memory. Good fallback for non-Windows platforms or when Windows OCR isn't available.

---

## Arxiv Papers

```
# Abstract only (fast)
web_extract(urls=["https://arxiv.org/abs/2402.03300"])

# Full paper
web_extract(urls=["https://arxiv.org/pdf/2402.03300"])

# Search
web_search(query="arxiv GRPO reinforcement learning 2026")
```

## Split, Merge & Search

pymupdf handles these natively — use `execute_code` or inline Python:

```python
# Split: extract pages 1-5 to a new PDF
import pymupdf
doc = pymupdf.open("report.pdf")
new = pymupdf.open()
for i in range(5):
    new.insert_pdf(doc, from_page=i, to_page=i)
new.save("pages_1-5.pdf")
```

```python
# Merge multiple PDFs
import pymupdf
result = pymupdf.open()
for path in ["a.pdf", "b.pdf", "c.pdf"]:
    result.insert_pdf(pymupdf.open(path))
result.save("merged.pdf")
```

```python
# Search for text across all pages
import pymupdf
doc = pymupdf.open("report.pdf")
for i, page in enumerate(doc):
    results = page.search_for("revenue")
    if results:
        print(f"Page {i+1}: {len(results)} match(es)")
        print(page.get_text("text"))
```

No extra dependencies needed — pymupdf covers split, merge, search, and text extraction in one package.

---

## Notes

- `web_extract` is always first choice for URLs
- pymupdf is the safe default — instant, no models, works everywhere
- **Windows OCR (`winsdk`)** is the recommended scanner for Chinese PDFs on Windows — zero-download, 262 pages in 67 seconds
- marker-pdf is for OCR, scanned docs, equations, complex layouts — requires 1.34GB model + ≥2GB free RAM
- marker-pdf model cache (v1.10.2): `%LOCALAPPDATA%\datalab\datalab\Cache\models\text_recognition\`
- Both helper scripts accept `--help` for full usage
- For Word docs: `pip install python-docx` (better than OCR — parses actual structure)
  - `.docx`: python-docx works directly
  - `.doc` (legacy binary format): python-docx CANNOT read. Use `pip install olefile` for raw text extraction:
    ```python
    import olefile, re
    ole = olefile.OleFileIO('file.doc')
    data = ole.openstream('WordDocument').read()
    text = data.decode('utf-16-le', errors='ignore')
    clean = re.sub(r'[^\u4e00-\u9fff\u3000-\u303f\uff00-\uffef0-9a-zA-Z\s\.\,\;\:\!\?\(\)\-\+\/\%\¥\元\（\）\《\》\、\。\：\；\•\n]', '', text)
    ```
    Chinese text extracts ok but tables/formatting lost. Better to ask user to re-save as .docx.
- For PowerPoint: see the `powerpoint` skill (uses python-pptx)

## Unsupported Formats

- **`.xmd` (未来清单计价软件 / FutureSoft)**: Proprietary binary format by FutureSoft (magic bytes `WLQDDMX`). Data appears GBK-encoded but scrambled/encrypted. **Cannot be decoded without the software.** Ask user to export to Excel/CSV from within 未来清单计价软件. Do not waste time trying encoding hacks — the data layer is encrypted.

- **`.doc` with heavy tables**: olefile raw extraction loses all structure. Only text survives.

## Screenshot OCR Workaround for Software-Locked Formats

When a file can be opened in proprietary software but can't be exported or printed (e.g., no-pay-key export restrictions, no print permissions):

1. **Ask the user to screenshot each page** from within the software using Windows Snip (Win+Shift+S) or QQ screenshot
2. Save screenshots as numbered PNG files in a dedicated folder
3. **Use the standard Windows OCR pipeline** (see above) — it works identically on screenshots as on rendered PDF pages
4. Expect lower accuracy than native PDF OCR (UI chrome, window borders, scrollbars add noise)

**Real case**: 苏宁置业2017装饰企业定额 stored as `.xmd` (FutureSoft). User could view in software but couldn't export. 41 screenshots → Windows OCR → 7,000 lines extracted, successfully capturing 定额编号, 项目名称, and price data. Table structure fragmented but all content preserved.
