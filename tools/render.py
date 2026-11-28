"""Render Hebrew text with a font via HarfBuzz shaping + FreeType rasterizing -> PNG.
Usage (as module): render(font_path, lines, out_png, size=64)
"""
import sys
import uharfbuzz as hb
import freetype
from PIL import Image, ImageDraw


def shape(font_path, text, features=None):
    blob = hb.Blob.from_file_path(font_path)
    face = hb.Face(blob)
    font = hb.Font(face)
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf, features or {})
    return buf.glyph_infos, buf.glyph_positions, face.upem


def render(font_path, lines, out_png, size=64, width=None, margin=30, label=None, features=None):
    ft = freetype.Face(font_path)
    ft.set_char_size(size * 64)
    shaped = [shape(font_path, ln, features) for ln in lines]
    upem = shaped[0][2] if shaped else 1000
    scale = size / upem
    line_h = int(size * 2.1)
    widths = [sum(p.x_advance for p in pos) * scale for _, pos, _ in shaped]
    W = int(width or (max(widths + [100]) + 2 * margin))
    top = 30 if label else 0
    H = int(top + line_h * len(lines) + margin)
    img = Image.new("L", (W, H), 255)
    if label:
        ImageDraw.Draw(img).text((10, 8), label, fill=0)
    for li, (infos, pos, _) in enumerate(shaped):
        # right-align RTL lines
        x = W - margin - widths[li]
        baseline = top + margin + line_h * li + size * 1.2
        for info, p in zip(infos, pos):
            ft.load_glyph(info.codepoint, freetype.FT_LOAD_DEFAULT | freetype.FT_LOAD_NO_HINTING)
            ft.glyph.render(freetype.FT_RENDER_MODE_NORMAL)
            bm = ft.glyph.bitmap
            if bm.width and bm.rows:
                gx = x + p.x_offset * scale + ft.glyph.bitmap_left
                gy = baseline - p.y_offset * scale - ft.glyph.bitmap_top
                g = Image.frombytes("L", (bm.width, bm.rows), bytes(bm.buffer))
                inv = Image.eval(g, lambda v: 255 - v)
                img.paste(0, (int(round(gx)), int(round(gy))), g)
            x += p.x_advance * scale
    img.save(out_png)
    return out_png


if __name__ == "__main__":
    fp, out = sys.argv[1], sys.argv[2]
    lines = [l for l in sys.stdin.read().splitlines() if l.strip()]
    render(fp, lines, out)
