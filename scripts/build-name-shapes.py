#!/usr/bin/env python3
"""
Makes src/data/name-shapes.ts and src/data/line-shapes.ts: the flat lettering of the apps' names (and of the pages' titles), as outlines.

Every line of a name is set as wide as the others, in the width of Archivo Black that brings the lines closest to one
height, so a name is one solid block of type. The site ships that face in a single width, and a browser cannot set a
line to a measure this way, so the letters are drawn here once and shipped as paths.

    pip install fonttools
    python3 scripts/build-name-shapes.py path/to/Archivo[wdth,wght].ttf

The variable font is in https://github.com/google/fonts/tree/main/ofl/archivo (OFL, see public/fonts/Archivo-OFL.txt).
What is set, and how, is in scripts/name-shapes.json: for each entry its lines, and the widest the whole lockup (icon,
gap and name) may be. Sizes are in design pixels of the homepage's 1440-wide board; a name stands `height` tall at most.
"""
import itertools
import json
import sys
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
WIDTHS = [62, 66, 70, 75, 80, 86, 92, 100, 108, 116, 125]
LINE_GAP, ICON_GAP = 11, 26
LETTER_FIT, WORD_SPACE = 0.985, 1.45      # the face's advances, a hair tighter; its word space, wider
UNITS = 10                                # path units to a design pixel


def measure(font, line):
    """The line's glyphs with where each starts, the line's ink width, and the cap height, in font units."""
    glyphs, cmap, x, out = font.getGlyphSet(), font.getBestCmap(), 0, []
    for char in line:
        name = cmap[ord(char)]
        bounds = BoundsPen(glyphs)
        glyphs[name].draw(bounds)
        if char != " ":
            out.append((char, name, x, bounds.bounds))
        x += glyphs[name].width * (WORD_SPACE if char == " " else LETTER_FIT)
    start = out[0][2] + out[0][3][0]
    end = out[-1][2] + out[-1][3][2]
    return out, start, end - start, font["OS/2"].sCapHeight


def solve(fonts, lines, height, widest):
    """The width of face for each line that makes the best block: lines alike in height, as tall as there is room for."""
    sets = [{w: measure(fonts[w], line) for w in WIDTHS} for line in lines]
    gaps, best = LINE_GAP * (len(lines) - 1), None
    for combo in itertools.product(WIDTHS, repeat=len(lines)):
        ratios = [sets[i][w][3] / sets[i][w][2] for i, w in enumerate(combo)]
        tall = height
        wide = (tall - gaps) / sum(ratios)
        if wide + tall + ICON_GAP > widest:
            wide = (widest - ICON_GAP - gaps) / (1 + sum(ratios))
            tall = widest - ICON_GAP - wide
        caps = [ratio * wide for ratio in ratios]
        cost = ((max(caps) / min(caps) - 1) * 1.1 + (height - tall) / 38 + (max(combo) - min(combo)) / 110
                + abs(sum(combo) / len(combo) - 80) / 200)
        if best is None or cost < best[0]:
            best = (cost, combo, wide, tall, caps)
    _, combo, wide, tall, caps = best
    return [sets[i][w] for i, w in enumerate(combo)], combo, wide, tall, caps


def draw(fonts, sets, combo, wide, tall, caps):
    """The letters of lines that are measured and sized."""
    paths, letters, up = [], [], tall
    for row, (glyphs, start, ink, _cap) in enumerate(sets):
        scale, outlines = wide / ink, fonts[combo[row]].getGlyphSet()
        up -= caps[row]                                  # the line's feet, above the feet of the last line
        for char, name, x, (left, _bottom, right, _top) in glyphs:
            middle = (left + right) / 2
            pen = SVGPathPen(outlines, ntos=lambda value: str(round(value)))
            zoom = scale * UNITS
            outlines[name].draw(TransformPen(pen, (zoom, 0, 0, -zoom, -middle * zoom, 0)))
            path = pen.getCommands()
            if path not in paths:
                paths.append(path)
            letters.append([row, round((x - start + middle) * scale, 1), round(max(up, 0), 1),
                            round((right - left) * scale, 1), round(caps[row], 1), paths.index(path)])
        up -= LINE_GAP
    return {"width": round(wide, 1), "height": round(tall, 1), "rows": len(sets), "letters": letters, "paths": paths}


def shape(fonts, entry, height):
    sets, combo, wide, tall, caps = solve(fonts, entry["lines"], entry.get("height", height), entry["widest"])
    return draw(fonts, sets, combo, wide, tall, caps), combo


def one_line(fonts, lines, widest, height):
    """The name on one line: in the widest face that is `height` tall within `widest`, or in the narrowest, as large as it
    can be. Each letter keeps the row it has in the block, so the same words take the app's colour."""
    text = " ".join(lines)
    options = {width: measure(fonts[width], text) for width in WIDTHS}
    fits = [width for width in WIDTHS if options[width][2] / options[width][3] * height <= widest]
    width = fits[-1] if fits else WIDTHS[0]
    _glyphs, _start, ink, cap = options[width]
    tall = min(height, widest * cap / ink)
    made = draw(fonts, [options[width]], (width,), tall * ink / cap, tall, [tall])
    rows = [row for row, line in enumerate(lines) for char in line if char != " "]
    for letter, row in zip(made["letters"], rows):
        letter[0] = row
    return {**made, "rows": len(lines)}, (width,)


def main():
    source, config = sys.argv[1], json.loads((ROOT / "scripts/name-shapes.json").read_text())
    fonts = {}
    for width in WIDTHS:
        font = TTFont(source)
        limits = {axis.axisTag for axis in font["fvar"].axes}
        fonts[width] = instancer.instantiateVariableFont(font, {"wdth": width, **({"wght": 900} if "wght" in limits else {})})
    tables = {}
    for table in ("names", "pages"):
        tables[table] = {}
        for slug, entry in config[table].items():
            made, combo = shape(fonts, entry, config["height"])
            tables[table][slug] = made
            print(f"{slug:22} wdth {combo}  {made['width']} x {made['height']}")
    # beside the support page's form a name is one line, in the place of the title "Support" and no larger
    title = tables["pages"]["support"]
    tables["lines"] = {}
    for slug, entry in config["names"].items():
        tables["lines"][slug], combo = one_line(fonts, entry["lines"], title["width"], title["height"])
        print(f"{slug:22} wdth {combo}  {tables['lines'][slug]['width']} x {tables['lines'][slug]['height']}  on one line")
    rows = {table: ",\n".join(f"  {json.dumps(slug)}: {json.dumps(made, separators=(',', ':'))}" for slug, made in out.items())
            for table, out in tables.items()}
    (ROOT / "src/data/name-shapes.ts").write_text(
        "/** Made by scripts/build-name-shapes.py from scripts/name-shapes.json: do not edit. */\n"
        "export type NameShape = {\n"
        "  /** The block of type, in design pixels: every line is `width` wide. */\n"
        "  width: number; height: number; rows: number;\n"
        "  /** [line from the top, middle, feet above the last line's feet, width, cap height, index in `paths`] */\n"
        "  letters: number[][];\n"
        f"  /** Outlines, {UNITS} units to a design pixel, about the middle of the letter's feet. */\n"
        "  paths: string[];\n"
        "};\n"
        "/** The apps' names, by slug. */\n"
        f"export const nameShapes: Record<string, NameShape> = {{\n{rows['names']},\n}};\n"
        "/** The pages' titles. */\n"
        f"export const pageShapes: Record<string, NameShape> = {{\n{rows['pages']},\n}};\n")
    # (a file of its own: only the support page needs it)
    (ROOT / "src/data/line-shapes.ts").write_text(
        "/** Made by scripts/build-name-shapes.py from scripts/name-shapes.json: do not edit. */\n"
        "import type { NameShape } from './name-shapes';\n"
        "/** The apps' names on one line, by slug: as large as the title `Support` or less. */\n"
        f"export const lineShapes: Record<string, NameShape> = {{\n{rows['lines']},\n}};\n")


if __name__ == "__main__":
    main()
