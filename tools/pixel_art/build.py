#!/usr/bin/env python3
"""Builds the pixel art of the app from the sprites of Funghesca.

The drawings in `sprites/` come from the game (github.com/Vinavil334/funghesca, same
author). This script crops, recolours and composes them into the few files the app loads:

  apps/web/public/pixel/*.png           scenes, frames, creatures, emblems, at one image pixel per art pixel
  apps/web/public/pixel/frame-*.png     border images, enlarged so no browser smooths them
  apps/web/src/app/fonts/sottobosco.woff2   the font of the game with more accented letters

Run from the repository root (needs Pillow, fontTools and brotli):

  uv run --with pillow --with fonttools --with brotli python tools/pixel_art/build.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
SPRITES = HERE / "sprites"
OUT = ROOT / "apps/web/public/pixel"
FONT_OUT = ROOT / "apps/web/src/app/fonts/sottobosco.woff2"
FRAME_SCALE = 6
TILE = 24

# The 32 colours of the shared palette used here, by letter for the drawings below.
INK = "#211a26"
PALETTE = {
    "K": INK, "k": "#2d2433", "u": "#4a3e4f", "v": "#5e5463", "m": "#a99aa8", "l": "#c3b8c4",
    "c": "#d9cdba", "P": "#f4ecdd", "W": "#fffaf1", "d": "#1f3320", "D": "#2f4a2c", "M": "#4e6a3d",
    "G": "#7a9455", "g": "#a9c98f", "L": "#dce6c9", "r": "#5c1d14", "e": "#8a2a1a", "R": "#b8492f",
    "o": "#f0896b", "p": "#e9b7a8", "a": "#8a5a0b", "h": "#c98a2a", "H": "#edb54a", "Y": "#f7db7a",
    "x": "#3a2e2a", "B": "#6b4a35", "b": "#a87a52", "t": "#f6ddb0", "S": "#2c3e52", "s": "#4f7487",
    "w": "#8fbfc4",
}


def rgb(value):
    return tuple(int(value[i : i + 2], 16) for i in (1, 3, 5))


def sprite(name):
    return Image.open(SPRITES / f"{name}.png").convert("RGBA")


def cell(name, column=0, row=0, size=TILE):
    return sprite(name).crop((column * size, row * size, (column + 1) * size, (row + 1) * size))


def draw(rows):
    """A drawing from letters of PALETTE; a dot is transparent."""
    width = max(len(r) for r in rows)
    image = Image.new("RGBA", (width, len(rows)))
    for y, row in enumerate(rows):
        for x, letter in enumerate(row):
            if letter != ".":
                image.putpixel((x, y), rgb(PALETTE[letter]) + (255,))
    return image


def recolour(image, changes):
    table = {rgb(PALETTE[a]): rgb(PALETTE[b]) for a, b in changes.items()}
    out = image.copy()
    out.putdata([table.get(p[:3], p[:3]) + (p[3],) for p in image.getdata()])
    return out


def save(image, name, scale=1):
    if scale > 1:
        image = image.resize((image.width * scale, image.height * scale), Image.NEAREST)
    colours = image.getcolors(256)
    if colours:  # flat colours: an indexed file is a fraction of the size
        image = image.quantize(len(colours), method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    image.save(OUT / name, optimize=True)


def night(image, lights=("Y",)):
    """The blue veil of the game's night; the colours in `lights` stay lit."""
    lit = {rgb(PALETTE[k]) for k in lights}
    veil = rgb(PALETTE["S"])
    out = image.copy()
    out.putdata(
        [
            p if p[:3] in lit or p[3] == 0 else tuple(int((c * 0.64 + v * 0.36) * 0.86) for c, v in zip(p[:3], veil)) + (p[3],)
            for p in image.getdata()
        ]
    )
    return out


# --- frames -----------------------------------------------------------------------------------


def box(fill, light, shade, outline="K", size=16, depth=2):
    """A plank or tile with clipped corners: a light top edge and a shaded bottom."""
    n = size
    rows = []
    for y in range(n):
        row = ""
        for x in range(n):
            edge_x, edge_y = min(x, n - 1 - x), min(y, n - 1 - y)
            if edge_x + edge_y < 1:
                row += "."
            elif edge_x == 0 or edge_y == 0 or edge_x + edge_y < 2:
                row += outline
            elif y == 1:
                row += light
            elif y >= n - 1 - depth:
                row += shade
            else:
                row += fill
        rows.append(row)
    return draw(rows)


def field(fill, shade, outline="K"):
    """A sunken field: the shade falls from the top edge."""
    return draw(["." + outline * 14 + ".", outline + shade * 14 + outline]
                + [outline + shade + fill * 13 + outline] * 13
                + ["." + outline * 14 + "."])


def plain_sign(image):
    """The sign of the game without the grain in the middle, where the words go."""
    out = image.copy()
    for y in range(4, 44):
        for x in range(5, 43):
            if out.getpixel((x, y))[:3] == rgb(PALETTE["x"]):
                out.putpixel((x, y), rgb(PALETTE["B"]) + (255,))
    return out


def frames():
    pieces = sprite("pezzi")
    piece = lambda i: pieces.crop((i * 48, 0, (i + 1) * 48, 48))  # noqa: E731
    made = {
        "panel-day": recolour(piece(0), {"k": "W"}),
        "panel-night": piece(0),
        "note": piece(1),
        "note-honey": recolour(piece(1), {"t": "H", "c": "h", "P": "H"}),
        "sign": plain_sign(piece(2)),
        "button-primary": box("R", "o", "e"),
        "button-primary-down": box("e", "r", "R", depth=0),
        "button-wood": box("B", "b", "x"),
        "button-wood-down": box("x", "K", "B", depth=0),
        "chip-day": box("P", "W", "c", outline="B", depth=1),
        "chip-night": box("u", "v", "k", outline="K", depth=1),
        "chip-on": box("H", "Y", "h", depth=1),
        "field-day": field("W", "c", outline="B"),
        "field-night": field("K", "K", outline="v"),
    }
    for name, image in made.items():
        save(image, f"frame-{name}.png", FRAME_SCALE)

    # Wood that repeats sideways: the shelf under the covers and the navigation bar.
    plank = Image.new("RGBA", (48, 9))
    pen = ImageDraw.Draw(plank)
    for y, letter in enumerate("KbBBBxK"):
        pen.line((0, y, 47, y), fill=PALETTE[letter])
    for x, y, length in ((3, 3, 7), (18, 4, 9), (33, 2, 6), (41, 4, 5)):
        pen.line((x, y, x + length, y), fill=PALETTE["x"])
    pen.line((0, 7, 47, 7), fill=rgb(INK) + (70,))
    pen.line((0, 8, 47, 8), fill=rgb(INK) + (35,))
    save(plank, "plank.png")

    bar = Image.new("RGBA", (96, 64), PALETTE["B"])
    pen = ImageDraw.Draw(bar)
    pen.line((0, 0, 95, 0), fill=PALETTE["K"])
    pen.line((0, 1, 95, 1), fill=PALETTE["b"])
    for x, y, length in ((6, 5, 14), (52, 4, 22), (30, 8, 10), (70, 10, 12), (4, 13, 18), (44, 15, 14)):
        pen.line((x, y, x + length, y), fill=PALETTE["x"])
        pen.point((x + length + 2, y), fill=PALETTE["x"])
    save(bar, "wood.png")


# --- scenes -----------------------------------------------------------------------------------

VILLAGE = 11 * 96  # the row of the village in tiles.png


def ground():
    """The strip that closes a header: the front of the hedge, then the meadow."""
    tiles = sprite("tiles")
    strip = Image.new("RGBA", (96, 56))
    strip.paste(tiles.crop((192, VILLAGE, 288, VILLAGE + 24)), (0, 0))
    meadow = tiles.crop((0, VILLAGE + 32, 96, VILLAGE + 64))
    strip.paste(meadow, (0, 24))
    pen = ImageDraw.Draw(strip)
    pen.line((0, 24, 95, 24), fill=PALETTE["D"])
    pen.line((0, 25, 95, 25), fill=PALETTE["D"])
    return strip


def fringe():
    """Blades of grass hanging over the page."""
    image = Image.new("RGBA", (96, 5))
    heights = [2, 3, 2, 4, 3, 2, 1, 3, 2, 2, 4, 2, 3, 1, 2, 3]
    for x in range(96):
        depth = heights[(x * 7 // 3 + x // 16) % 16]
        for y in range(depth):
            image.putpixel((x, y), rgb(PALETTE["M" if y < depth - 1 else "D"]) + (255,))
    return image


# Each scene: what stands on the grass, as (sprite, right edge offset from the right, feet above the bottom).
WIDTH, HEIGHT = 128, 76


def scenes():
    person = lambda name: cell(f"char_{name}")  # noqa: E731
    left = lambda name: cell(f"char_{name}", 0, 2)  # noqa: E731
    built = lambda i: sprite("migliorie").crop((i * 48, 0, (i + 1) * 48, 48))  # noqa: E731
    deco = lambda i: cell("decorations", i)  # noqa: E731
    item = lambda i: cell("items", i)  # noqa: E731
    boxes = {
        "tana": [(sprite("casa"), 4, 12), (reader(), 50, 6), (built(1), 60, 16), (deco(5), 0, 2)],
        "bosco": [(built(5), 34, 14), (left("porcino"), 6, 8), (person("chiodino"), 84, 8), (person("funghetto"), 72, 2), (person("vescia"), 18, 0)],
        "loans": [(sprite("ingresso"), 4, 12), (cell("char_lumachino"), 56, 4), (deco(9), 84, 6)],
        "lucciole": [(built(1), 0, 14), (person("morchella"), 34, 6), (cell("char_lucciola_selvatica"), 62, 24), (cell("char_lucciola_selvatica", 1), 14, 40)],
        "me": [(built(0), 4, 12), (person("gallinaccio"), 52, 6), (item(5), 74, 2)],
        "shelves": [(built(4), 4, 12), (cell("char_scoiattolo"), 54, 6)],
        "add": [(built(2), 4, 12), (person("vescia"), 22, 6), (person("mazza"), 56, 4)],
        "gifts": [(sprite("bottega").crop((0, 0, 72, 72)), 0, 6), (person("ovolo"), 70, 4)],
        "book": [(cell("char_talpa"), 6, 4), (deco(5), 36, 8), (deco(0), 60, 2)],
    }
    save(sprite("tiles").crop((96, VILLAGE, 192, VILLAGE + 96)), "hedge-day.png")
    save(night(sprite("tiles").crop((96, VILLAGE, 192, VILLAGE + 96))), "hedge-night.png")
    save(ground(), "ground-day.png")
    save(night(ground()), "ground-night.png")
    save(fringe(), "fringe-day.png")
    save(night(fringe()), "fringe-night.png")

    for name, things in boxes.items():
        image = Image.new("RGBA", (WIDTH, HEIGHT))
        for thing, right, up in things:
            x, y = WIDTH - right - thing.width, HEIGHT - up - thing.height
            shadow = Image.new("RGBA", image.size)
            bounds = thing.getbbox()
            feet = y + bounds[3]
            ImageDraw.Draw(shadow).rectangle((x + bounds[0] + 2, feet - 1, x + bounds[2] - 3, feet), fill=rgb(PALETTE["d"]) + (110,))
            image.alpha_composite(shadow)
            image.alpha_composite(thing, (x, y)) if x >= 0 and y >= 0 else image.paste(thing, (x, y), thing)
        save(image, f"scene-{name}-day.png")
        dark = night(image)
        pen = ImageDraw.Draw(dark)
        for i, (x, y) in enumerate(((12, 30), (31, 12), (52, 22), (70, 6), (97, 16), (119, 34))):
            pen.rectangle((x, y, x + 1, y + 1), fill=PALETTE["Y"])
            for dx, dy in ((-1, 0), (2, 1), (0, -1), (1, 2)):
                pen.point((x + dx, y + dy), fill=rgb(PALETTE["H"]) + (120,))
        save(dark, f"scene-{name}-night.png")

    # The Micelio is under the ground: the soil of the game, mirrored so it repeats.
    soil = sprite("micelio_terra").crop((8, 20, 384, 180))
    wide = Image.new("RGBA", (soil.width * 2, soil.height))
    wide.paste(soil, (0, 0))
    wide.paste(soil.transpose(Image.FLIP_LEFT_RIGHT), (soil.width, 0))
    save(wide, "soil.png")
    web = Image.new("RGBA", (WIDTH, HEIGHT))
    pen = ImageDraw.Draw(web)
    points = [(116, 14), (92, 34), (112, 56), (70, 24), (64, 58), (38, 42)]
    for a, b in ((0, 1), (1, 2), (1, 3), (1, 4), (3, 5), (4, 5), (2, 4)):
        (x1, y1), (x2, y2) = points[a], points[b]
        middle = ((x1 + x2) // 2 + (y1 - y2) // 6, (y1 + y2) // 2 + 4)
        pen.line((x1, y1, *middle), fill=PALETTE["c"])
        pen.line((*middle, x2, y2), fill=PALETTE["m"])
    knots = sprite("micelio_nodi")
    for (x, y), row in zip(points, (1, 9, 2, 8, 3, 6)):
        big = row == 9
        # Two sizes side by side in the sheet: 34 px a column.
        knot = knots.crop((0, row * 34, 34, row * 34 + 34)) if big else knots.crop((34, row * 34, 68, row * 34 + 34))
        web.paste(knot, (x - 17, y - 17), knot)
    save(web, "scene-micelio.png")


# --- creatures and emblems ---------------------------------------------------------------------

# The order is the order of `creatures` in packages/domain/src/creatures.ts.
CREATURES = [
    "funghetto", "porcino", "chiodino", "gallinaccio", "morchella", "mazza", "vescia", "russola", "prataiolo",
    "ovolo", "coprino", "gelone", "esca", "lattario",
    "reader", "lumachino", "lucciola_selvatica", "tarlo", "talpa", "scoiattolo", "cincia", "rana",
]

BOOK = [
    ".KKKKKKKKKKKKK.",
    "KWccWWPKWPccWWK",
    "KWWWWWPKWPWWWWK",
    "KRRRRRRKRRRRRRK",
    ".KKKKKKKKKKKKK.",
]


def reader(frame=0):
    """The amanita of the game with a book open in front: the librarian of Libresca."""
    image = Image.new("RGBA", (TILE, TILE))
    image.paste(cell("char_funghetto"), (0, -1))
    image.alpha_composite(draw(BOOK), (5, 18 + frame))
    return image


def creatures():
    sheet = Image.new("RGBA", (TILE * len(CREATURES), TILE * 2))
    for i, name in enumerate(CREATURES):
        for frame in range(2):
            image = reader(frame) if name == "reader" else cell(f"char_{name}", frame)
            sheet.paste(image, (i * TILE, frame * TILE))
    save(sheet, "creatures.png")
    # What is printed on the covers without a picture: the objects of the game.
    items = sprite("items")
    chosen = [5, 7, 10, 11, 12, 13, 16, 17, 18, 4]
    emblems = Image.new("RGBA", (TILE * len(chosen), TILE))
    for i, column in enumerate(chosen):
        emblems.paste(items.crop((column * TILE, 0, (column + 1) * TILE, TILE)), (i * TILE, 0))
    save(emblems, "emblems.png")


NAV = {
    "tana": """
................
.....KKKKKK.....
...KKRRRRRRKK...
..KRRWWRRRRRRK..
.KRRRWWRRRWRRRK.
.KRWRRRRRRWWRRK.
KRRRRRWWRRRRRReK
KRRWRRWWRRWRReeK
KeeeeeeeeeeeeeeK
.KKKWWWWWWWcKKK.
...KWWWBBWWcK...
...KWWBbbBWcK...
...KWWBbbBWcK...
...KWWBbHBWcK...
..DKWWBbbBWcKD..
..KKKKKKKKKKKK..
""",
    "bosco": """
.....KKKKKK.....
...KKGGGGMMKK...
..KGGGMMGGMMMK..
.KGGMMMGGMMMMMK.
.KGMMGGMMMGMMMK.
KGGMMMMMGGMMMDDK
KMMMGGMMMMMMDDDK
KMMGMMMMMGMMDDDK
.KMMMMMMMMMDDDK.
..KKDMMDDMDDKK..
....KKKBbKKK....
......KbBK......
......KbBK......
.....KbBBxK.....
....KbBBBxxK....
....KKKKKKKK....
""",
    "micelio": """
................
..KKK......KKK..
.KYHhK....KgGMK.
KYHHhhK...KGGMK.
KHHHhhKl.lKMMMK.
KHHhhaK.l..KKK..
.KhhaK..l.......
..KKK...ll......
...l......KKKK..
...l.....KooRRK.
...ll...KoRRRReK
.KKKK..lKRRRReeK
KwwssKl.KRRReeeK
KwsssK...KReeeK.
KsssSK....KKKK..
.KKKK...........
""",
    "me": """
................
....KKKKKKKK....
..KKRRWRRRRRKK..
.KRRRRRRRWWRRRK.
.KRWWRRRRWWRRRK.
KRRWWRWRRRRRRReK
KReRRRRRRRRWReeK
KeeeeeeeeeeeeeeK
.KKKWWWWWWWcKKK.
...KWKWWKWWcK...
...KWKWWKWWcK...
...KpWWWWpWcK...
...KWWWWWWccK...
....KWWWWccK....
...KBBBKBBBxK...
...KKKKKKKKKK...
""",
}


def navigation():
    sheet = Image.new("RGBA", (16 * len(NAV), 16))
    for i, drawing in enumerate(NAV.values()):
        sheet.paste(draw(drawing.strip("\n").split("\n")), (i * 16, 0))
    save(sheet, "nav.png")


MUSHROOM = [
    "...KKKKKK...",
    ".KKRRWRRRKK.",
    "KRRRRRRWWRRK",
    "KRWWRRRWWRRK",
    "KeeeeeeeeeeK",
    ".KKKWWWcKKK.",
    "...KWWWcK...",
    "...KKKKKK...",
]


def rating():
    """The mushroom of a rating, whole and still to fill: the app shows it by quarters."""
    whole = draw(MUSHROOM)
    blank = draw([r.translate(str.maketrans("RWec", "llll")).replace("K", "m") for r in MUSHROOM])
    save(whole, "mushroom.png")
    save(blank, "mushroom-blank.png")


# --- app icons ----------------------------------------------------------------------------------


def icons():
    """The librarian in the moss: full bleed, so iOS and Android can cut their own shape."""
    art = Image.new("RGBA", (32, 32), PALETTE["D"])
    pen = ImageDraw.Draw(art)
    pen.rectangle((0, 21, 31, 31), fill=PALETTE["M"])
    for x, y, letter in ((4, 5, "Y"), (27, 8, "g"), (6, 24, "g"), (26, 27, "G"), (3, 14, "G"), (28, 3, "Y"), (22, 28, "g")):
        pen.point((x, y), fill=PALETTE[letter])
    art.alpha_composite(reader(), (4, 4))
    app = ROOT / "apps/web"
    big = art.resize((512, 512), Image.NEAREST)
    big.convert("P").save(app / "public/icons/icon-512.png", optimize=True)
    art.resize((192, 192), Image.NEAREST).convert("P").save(app / "public/icons/icon-192.png", optimize=True)
    art.resize((192, 192), Image.NEAREST).resize((180, 180), Image.LANCZOS).convert("RGB").save(app / "src/app/apple-icon.png")
    # Android crops to the central 80%: a wider meadow around the same drawing.
    wide = Image.new("RGBA", (40, 40), PALETTE["D"])
    ImageDraw.Draw(wide).rectangle((0, 25, 39, 39), fill=PALETTE["M"])
    wide.paste(art, (4, 4))
    wide.resize((520, 520), Image.NEAREST).crop((4, 4, 516, 516)).convert("P").save(app / "public/icons/maskable-512.png", optimize=True)
    save(art, "../../src/app/icon.png", 2)


# --- font ---------------------------------------------------------------------------------------

MARKS = {
    "grave": ["##.", ".##"], "acute": [".##", "##."], "diaeresis": ["##.##", "##.##"],
    "circumflex": [".##.", "#..#"], "tilde": [".#.#", "#.#."], "caron": ["#..#", ".##."], "ring": [".#.", "#.#", ".#."],
}
ACCENTED = {
    "diaeresis": "äa ëe ïı öo üu ÿy ÄA ËE ÏI ÖO ÜU", "circumflex": "âa êe îı ôo ûu ÂA ÊE ÎI ÔO ÛU",
    "tilde": "ãa ñn õo ÃA ÑN ÕO", "acute": "ýy ćc ńn śs źz ÁA ÍI ÓO ÚU ÝY ĆC ŃN ŚS ŹZ",
    "caron": "čc ěe řr šs žz ňn ČC ĚE ŘR ŠS ŽZ", "ring": "åa ůu ÅA ŮU",
}


def font():
    """Adds the accents that names and titles from other languages need to the font of the game."""
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    from fontTools.ttLib import TTFont

    source = TTFont(SPRITES / "Sottobosco.ttf")
    unit = source["head"].unitsPerEm // 16
    glyf, cmap = source["glyf"], source.getBestCmap()

    def pixels(letter):
        glyph = glyf[cmap[ord(letter)]]
        points = glyph.getCoordinates(glyf)[0]
        found = set()
        for i in range(0, len(points), 4):  # one rectangle for each run of pixels
            xs, ys = [p[0] // unit for p in points[i : i + 4]], [p[1] // unit for p in points[i : i + 4]]
            found |= {(x, y) for x in range(min(xs), max(xs)) for y in range(min(ys), max(ys))}
        return found

    def add(char, drawing, width):
        pen = TTGlyphPen(None)
        for x, y in sorted(drawing):
            pen.moveTo((x * unit, y * unit))
            pen.lineTo((x * unit, (y + 1) * unit))
            pen.lineTo(((x + 1) * unit, (y + 1) * unit))
            pen.lineTo(((x + 1) * unit, y * unit))
            pen.closePath()
        name = f"u{ord(char):04X}"
        source.setGlyphOrder([*source.getGlyphOrder(), name])
        glyf.glyphs[name] = pen.glyph()
        source["hmtx"].metrics[name] = (width, min(x for x, _ in drawing) * unit)
        for table in source["cmap"].tables:
            if table.isUnicode():
                table.cmap[ord(char)] = name

    for mark, pairs in ACCENTED.items():
        rows = MARKS[mark]
        for char, base in pairs.split():
            letter = pixels(base) if ord(base) in cmap else {p for p in pixels("i") if p[1] < 7}
            advance = source["hmtx"].metrics[cmap.get(ord(base), cmap[ord("i")])][0]
            top = max(y for _, y in letter) + 2
            left = (advance // unit - 1 - len(rows[0])) // 2
            accent = {(x + left, top + len(rows) - 1 - i) for i, r in enumerate(rows) for x, c in enumerate(r) if c == "#"}
            add(char, letter | accent, advance)
    for char, base in (("ç", "c"), ("Ç", "C")):
        letter = pixels(base)
        middle = max(x for x, _ in letter) // 2
        add(char, letter | {(middle, -1), (middle + 1, -2), (middle, -3)}, source["hmtx"].metrics[cmap[ord(base)]][0])
    for char, base in (("ø", "o"), ("Ø", "O")):
        letter = pixels(base)
        right, top = max(x for x, _ in letter), max(y for _, y in letter)
        slash = {(round(i * right / top), i) for i in range(top + 1)}
        add(char, letter | slash, source["hmtx"].metrics[cmap[ord(base)]][0])
    source.flavor = "woff2"
    FONT_OUT.parent.mkdir(parents=True, exist_ok=True)
    source.save(FONT_OUT)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    frames()
    scenes()
    creatures()
    navigation()
    rating()
    icons()
    font()
    for path in sorted(OUT.iterdir()):
        print(f"{path.stat().st_size:>7}  {path.name}")
