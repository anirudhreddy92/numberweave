"""Draws the PNG app icons (same artwork as icon.svg). Run: python make_icons.py"""
import struct
import zlib

PANEL, PAPER, ACCENT, INK = (59, 31, 110), (247, 241, 227), (255, 138, 91), (21, 39, 43)

# x, y, width, height, corner radius, in the 96-unit space of icon.svg
BARS = [((38, 10, 20, 76, 6), PAPER), ((10, 38, 76, 20, 6), ACCENT)]
STROKES = [  # x1, y1, x2, y2
    (42, 48, 54, 48), (48, 42, 48, 54), (16, 48, 26, 48), (70, 45, 80, 45),
    (70, 52, 80, 52), (43, 20, 53, 20), (43, 71, 53, 81), (53, 71, 43, 81),
]


def in_rounded(px, py, x, y, w, h, r):
    dx = max(x + r - px, 0, px - (x + w - r))
    dy = max(y + r - py, 0, py - (y + h - r))
    return dx * dx + dy * dy <= r * r


def near(px, py, x1, y1, x2, y2):
    vx, vy = x2 - x1, y2 - y1
    t = max(0, min(1, ((px - x1) * vx + (py - y1) * vy) / (vx * vx + vy * vy)))
    return (px - x1 - t * vx) ** 2 + (py - y1 - t * vy) ** 2 <= 4  # stroke width 4


def colour(px, py, full_bleed):
    """RGBA of one point. full_bleed: square background with the art kept in the safe zone."""
    if full_bleed:
        px, py = 48 + (px - 48) / 0.8, 48 + (py - 48) / 0.8
    elif not in_rounded(px, py, 0, 0, 96, 96, 22):
        return (0, 0, 0, 0)
    if any(near(px, py, *s) for s in STROKES):
        return (*INK, 255)
    for bar, fill in reversed(BARS):
        if in_rounded(px, py, *bar):
            return (*fill, 255)
    return (*PANEL, 255)


def png(path, size, full_bleed=False, samples=3):
    rows = bytearray()
    step = 96 / size / samples
    for y in range(size):
        rows.append(0)  # no row filter
        for x in range(size):
            points = [colour((x * samples + i + 0.5) * step, (y * samples + j + 0.5) * step, full_bleed)
                      for i in range(samples) for j in range(samples)]
            alpha = sum(p[3] for p in points)
            rgb = [round(sum(p[c] * p[3] for p in points) / alpha) if alpha else 0 for c in range(3)]
            rows.extend((*rgb, round(alpha / len(points))))

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n'
                + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(bytes(rows), 9))
                + chunk(b'IEND', b''))


if __name__ == '__main__':
    png('icon-192.png', 192)
    png('icon-512.png', 512)
    png('icon-maskable-512.png', 512, full_bleed=True)
    png('apple-touch-icon.png', 180, full_bleed=True)
