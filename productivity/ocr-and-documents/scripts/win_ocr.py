"""
Windows OCR batch processor for scanned PDFs.
Usage: python scripts/win_ocr.py <pdf_path> [--dpi 150] [--outdir ./output]
"""
import asyncio, os, sys, argparse
from pathlib import Path

async def main():
    parser = argparse.ArgumentParser(description="OCR scanned PDFs using Windows built-in engine")
    parser.add_argument("pdf", help="Path to scanned PDF")
    parser.add_argument("--dpi", type=int, default=150, help="Render DPI (default: 150)")
    parser.add_argument("--outdir", default=None, help="Output directory (default: pdf_dir/ocr_output)")
    args = parser.parse_args()

    pdf_path = Path(args.pdf).resolve()
    out_dir = Path(args.outdir) if args.outdir else pdf_path.parent / f"{pdf_path.stem}_ocr"
    out_dir.mkdir(parents=True, exist_ok=True)

    # Step 1: Render pages
    print(f"Rendering {pdf_path.name} @ {args.dpi} DPI...")
    import pymupdf
    doc = pymupdf.open(str(pdf_path))
    total = len(doc)
    for i in range(total):
        pix = doc[i].get_pixmap(dpi=args.dpi)
        pix.save(str(out_dir / f"page_{i+1:03d}.png"))
        if (i+1) % 20 == 0:
            print(f"  Rendered {i+1}/{total}")
    doc.close()
    print(f"  Done: {total} pages")

    # Step 2: OCR
    print(f"OCR {total} pages...")
    from winsdk.windows.media.ocr import OcrEngine
    from winsdk.windows.graphics.imaging import BitmapDecoder
    from winsdk.windows.storage import StorageFile, FileAccessMode

    async def ocr_page(path):
        file = await StorageFile.get_file_from_path_async(str(path))
        stream = await file.open_async(FileAccessMode.READ)
        decoder = await BitmapDecoder.create_async(stream)
        bitmap = await decoder.get_software_bitmap_async()
        engine = OcrEngine.try_create_from_user_profile_languages()
        result = await engine.recognize_async(bitmap)
        return '\n'.join(line.text for line in result.lines)

    imgs = sorted(out_dir.glob("page_*.png"))
    md_path = out_dir / f"{pdf_path.stem}.md"
    with open(md_path, 'w', encoding='utf-8') as f:
        f.write(f"# {pdf_path.stem} (OCR)\n\n")
        for i, img in enumerate(imgs):
            text = await ocr_page(img)
            f.write(f"## Page {i+1}\n\n{text}\n\n---\n\n")
            if (i+1) % 30 == 0:
                print(f"  OCR {i+1}/{total}")

    print(f"Done: {md_path} ({md_path.stat().st_size:,} bytes)")

if __name__ == "__main__":
    asyncio.run(main())
