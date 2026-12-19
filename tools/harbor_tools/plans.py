"""Draw the test data in plan view. All coordinates come from layouts.py."""

from html import escape
from math import cos, radians, sin


def render(maps):
    items = []
    add = items.append

    def label(x, y, text, size=15, color="#d7ebed", anchor="start"):
        add(f'<text x="{x:.2f}" y="{y:.2f}" font-size="{size}" fill="{color}" '
            f'text-anchor="{anchor}">{escape(text)}</text>')

    def rect(x, y, w, h, fill, stroke="none"):
        add(f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" '
            f'fill="{fill}" stroke="{stroke}"/>')

    def dot(x, y, radius, fill):
        add(f'<circle cx="{x:.2f}" cy="{y:.2f}" r="{radius:.2f}" fill="{fill}"/>')

    add('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 1100" width="1440" height="1100">')
    add('<title>Glass Harbor test map plans</title>')
    add('<desc>Four layout diagrams. X points right and Y points down. The dashed line runs from Start to Target.</desc>')
    add('<defs><pattern id="water" width="12" height="12" patternUnits="userSpaceOnUse">'
        '<rect width="12" height="12" fill="#0d4356"/><path d="M0 12L12 0" stroke="#14576a"/></pattern></defs>')
    rect(0, 0, 1440, 1100, "#071419")
    add('<g font-family="Arial, sans-serif">')
    label(42, 49, "GLASS HARBOR   /   TEST MAPS", 26)
    label(1395, 47, "PLAN VIEW     +X RIGHT    +Y DOWN", 16, "#92b3bd", "end")
    for i, (name, data) in enumerate(maps.items()):
        x0, y0 = 40+(i%2)*690, 84+(i//2)*456
        length, width = data["size"]
        scale = min(620/length, 300/width)
        left, top = x0+335-length*scale/2, y0+209-width*scale/2
        rect(x0, y0, 670, 438, "#0c2027", "#24434e")
        label(x0+23, y0+36, name, 22)
        label(x0+644, y0+34, f"{length/100:g} × {width/100:g} m", 16, "#8faeb6", "end")

        def xy(pos):
            return x0+335+pos[0]*scale, y0+209+pos[1]*scale

        rect(left, top, length*scale, width*scale, "#122d35", "#66838c")
        for item in data["shapes"]:
            tag = item["name"]
            if tag.startswith(("Floor", "Side_", "End_", "Boardwalk", "Head_", "Canopy", "Girder")):
                continue
            x, y = xy(item["center"])
            sx, sy, height = [v*scale for v in item["size"]]
            fill = "url(#water)" if tag == "HighTideProxy" else "#557681"
            if tag == "UpperDeck" or tag.startswith("Step_"):
                fill = "#4f6c90"
            if tag.startswith("Crowd_"):
                dot(x, y, 3.4, "#b8cfd4")
            elif item["mesh"] == "Cylinder":
                dot(x, y, sx/2, fill)
            else:
                rect(x-sx/2, y-sy/2, sx, sy, fill, "#18333c")
        a, b = [xy(data["points"][p]) for p in ("Start", "Target")]
        add(f'<path d="M{a[0]:.2f} {a[1]:.2f}H{b[0]:.2f}" stroke="#fdb86a" stroke-dasharray="5 4" stroke-width="2"/>')
        for j, point in enumerate(data["points"].values()):
            x, y = xy(point)
            dot(x, y, 10, "#fdb86a")
            label(x, y+4.5, str(j+1), 13, "#0d1f24", "middle")
        for j, (key, pose) in enumerate(data["cameras"].items()):
            if key == "Overhead":
                continue
            x, y = xy(pose)
            theta = radians(pose[4])
            dx, dy = cos(theta), sin(theta)
            # Camera is the triangle tip. Extend the symbol away from the view.
            coords = [(x-3*dx, y-3*dy), (x-19*dx+8*dy, y-19*dy-8*dx),
                      (x-19*dx-8*dy, y-19*dy+8*dx)]
            encoded = " ".join(f"{a:.2f},{b:.2f}" for a, b in coords)
            add(f'<polygon points="{encoded}" fill="#75f3d7" stroke="#0b272c"/>')
        labels = [f"{n+1}  {key}" for n, key in enumerate(data["points"])]
        label(x0+23, y0+385, "       /       ".join(labels), 16, "#ffc077")
        label(x0+23, y0+414, "Cameras     " + "    ·    ".join(data["cameras"]), 15, "#79e8d5")
    label(42, 1029, "Orange markers show teleport points. The dashed line is the firing lane. Mint triangles show camera directions.", 17)
    label(42, 1064, "Each panel has its own scale. Only the overhead camera looks down. Roofs, canopies and lights are hidden.", 16, "#9bb9be")
    add("</g></svg>")
    return "\n".join(items) + "\n"
