"""Build app/data/map-indonesia.json from Natural Earth 1:50m admin-0 countries (public domain).

Indonesia and its neighbours are clipped to a box around Indonesia, projected with a plain equirectangular projection
(fine near the equator), simplified, and written as SVG path strings. The app places pins with the same projection.

    python -I make_map.py <ne_50m_admin_0_countries.geojson> <out.json>
"""
import json
import math
import sys

WEST, EAST, SOUTH, NORTH = 94.0, 142.0, -11.5, 7.0
WIDTH = 1000.0
K = WIDTH / (EAST - WEST)
HEIGHT = round((NORTH - SOUTH) * K, 1)
NEIGHBOURS = {"MYS", "BRN", "TLS", "PNG", "PHL", "SGP", "AUS", "THA", "VNM", "KHM", "SLB"}
TOLERANCE = 0.45   # px, Douglas-Peucker
MIN_AREA = 0.6     # px^2, smaller islands are dropped


def clip(ring):
    # Sutherland-Hodgman against the lon/lat box
    def inside(p, edge):
        x, y = p
        return {"w": x >= WEST, "e": x <= EAST, "s": y >= SOUTH, "n": y <= NORTH}[edge]

    def cross(p, q, edge):
        (x1, y1), (x2, y2) = p, q
        if edge in "we":
            x = WEST if edge == "w" else EAST
            t = (x - x1) / (x2 - x1)
            return (x, y1 + t * (y2 - y1))
        y = SOUTH if edge == "s" else NORTH
        t = (y - y1) / (y2 - y1)
        return (x1 + t * (x2 - x1), y)

    out = ring
    for edge in "wesn":
        if not out:
            break
        src, out = out, []
        prev = src[-1]
        for cur in src:
            if inside(cur, edge):
                if not inside(prev, edge):
                    out.append(cross(prev, cur, edge))
                out.append(cur)
            elif inside(prev, edge):
                out.append(cross(prev, cur, edge))
            prev = cur
    return out


def project(p):
    return ((p[0] - WEST) * K, (NORTH - p[1]) * K)


def simplify(points, tol):
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = points[a], points[b]
        dx, dy = x2 - x1, y2 - y1
        norm = math.hypot(dx, dy)
        best, index = -1.0, None
        for i in range(a + 1, b):
            x, y = points[i]
            # a closed ring starts and ends at the same point: use the distance to that point
            d = abs(dy * (x - x1) - dx * (y - y1)) / norm if norm > 1e-6 else math.hypot(x - x1, y - y1)
            if d > best:
                best, index = d, i
        if index is not None and best > tol:
            keep[index] = True
            stack += [(a, index), (index, b)]
    return [p for p, k in zip(points, keep) if k]


def area(points):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]))) / 2


def ring_path(points):
    return "M" + "L".join("{:.1f} {:.1f}".format(x, y) for x, y in points) + "Z"


def country_path(geometry):
    polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
    parts, rings, dropped = [], 0, 0
    for polygon in polygons:
        for ring in polygon:
            clipped = clip([tuple(p) for p in ring[:-1]])
            if len(clipped) < 3:
                continue
            projected = [project(p) for p in clipped]
            # simplify the closed ring (first point repeated at the end), then drop the repeat
            simple = simplify(projected + [projected[0]], TOLERANCE)[:-1]
            if len(simple) < 3 or area(simple) < MIN_AREA:
                dropped += 1
                continue
            parts.append(ring_path(simple))
            rings += 1
    return "".join(parts), rings, dropped


source, target = sys.argv[1], sys.argv[2]
data = json.load(open(source, encoding="utf-8"))
land = {"idn": "", "other": ""}
stats = {}
for feature in data["features"]:
    code = feature["properties"].get("ADM0_A3")
    if code != "IDN" and code not in NEIGHBOURS:
        continue
    path, rings, dropped = country_path(feature["geometry"])
    if not path:
        continue
    land["idn" if code == "IDN" else "other"] += path
    stats[code] = (rings, dropped)

out = {
    "source": "Natural Earth 1:50m Admin 0 - Countries (public domain), naturalearthdata.com",
    "projection": "equirectangular: x = (lon - west) * k, y = (north - lat) * k",
    "bounds": {"west": WEST, "east": EAST, "south": SOUTH, "north": NORTH},
    "k": K, "width": WIDTH, "height": HEIGHT,
    "land": land,
}
json.dump(out, open(target, "w", encoding="utf-8"), separators=(",", ":"))
print("countries (rings kept, dropped):", stats)
print("size: {:.1f} KB, idn path {:.1f} KB".format(len(json.dumps(out, separators=(",", ":"))) / 1024, len(land["idn"]) / 1024))
