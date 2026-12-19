"""Deterministic test layouts. UE centimeters, +X forward, +Y right, +Z up.

No Unreal imports here. The same descriptions drive map creation and the
engine-independent checks. Cube dimensions are full sizes, not half extents.
"""

import math


def camera(x, y, z, pitch=0, yaw=0):
    return [x, y, z, pitch, yaw]


def room(length, width, start, target, entry):
    """Each map has a straight test lane from Start to Target."""
    return {
        "size": [length, width],
        "points": {"Start": start, "Target": target},
        "cameras": {
            "Entry": entry,
            "Overhead": camera(0, 0, max(length * .65, width * 1.04), -90, -90),
        },
        "shapes": [],
        "lights": [],
    }


def block(layout, name, center, size, mesh="Cube"):
    layout["shapes"].append(dict(name=name, mesh=mesh, center=list(center), size=list(size)))


def light(layout, center, color, intensity=3800, radius=1700):
    layout["lights"].append(dict(center=list(center), color=list(color), intensity=intensity,
                                 radius=radius))


def boundary(layout, height, floor=True):
    length, width = layout["size"]
    if floor:
        block(layout, "Floor", (0, 0, -20), (length, width, 40))
    for sign in (-1, 1):
        block(layout, f"End_{sign}", (sign*(length/2+10), 0, height/2), (20, width, height))
        block(layout, f"Side_{sign}", (0, sign*(width/2+10), height/2), (length, 20, height))


def empty_arena():
    layout = room(3000, 2200, [-1100, 0, 120], [850, 0, 120], camera(-1260, 0, 165, -5))
    boundary(layout, 130)
    layout["points"]["Center"] = [0, 0, 120]
    light(layout, (900, 0, 430), (0.14, .78, 1))
    light(layout, (-900, 0, 430), (1, .38, .13))
    return layout


def combat_arena():
    layout = room(4800, 3200, [-1900, 0, 120], [1450, 0, 120], camera(-2050, 0, 175, -3))
    boundary(layout, 380)
    for side in (-1, 1):
        for i, x in enumerate((-1250, -300, 520, 1350)):
            height = 110 if i % 2 else 225
            block(layout, f"Cover_{side}_{i}", (x, side*(410+310*(i%2)), height/2),
                  (240, 260, height))
        light(layout, (-600, side*720, 410), (1, .35, .1))
        light(layout, (1500, side*860, 520), (.13, .7, 1))
    block(layout, "UpperDeck", (450, -1320, 345), (2250, 520, 30))
    for i in range(20):
        block(layout, f"Step_{i}", (-1455+i*40, -1300, (i+1)*9),
              (40, 320, (i+1)*18))
    for x in (-575, 1475):
        block(layout, f"Girder_{x}", (x, -1475, 165), (50, 50, 330))
    layout["points"].update(Upper=[450, -1320, 480], Flank=[0, 1175, 120])
    layout["cameras"]["Upper"] = camera(-535, -1260, 535, -14, 38)
    return layout


def perf_street():
    layout = room(8800, 3200, [-3880, -250, 120], [3290, -250, 120],
                  camera(-4010, -220, 170, -2))
    boundary(layout, 50, floor=False)
    block(layout, "Boardwalk", (0, -550, -35), (8800, 2100, 70))
    block(layout, "HighTideProxy", (0, 1050, -55), (8800, 1100, 20))
    for i in range(10):
        x = -3645 + i*810
        block(layout, f"Store_{i}", (x, -1450, 600), (790, 300, 1200))
        block(layout, f"Counter_{i}", (x, -1090, 55), (630, 115, 110))
        block(layout, f"Canopy_{i}", (x, -1090, 305), (770, 490, 14))
        block(layout, f"Pier_{i}", (x, 1410, 335), (120, 120, 760))
        light(layout, (x, -875, 250), (1, .39, .14), 1000, 740)
        light(layout, (x, 1110, 200), (.04, .75, 1), 1200, 930)
        for j, y in enumerate((-830, -585, 135, 360)):
            offset = (-75, 120, 270, -225)[j]
            height = 130 + 5*((i+j)%4)
            idx = i*4 + j
            block(layout, f"Crowd_{idx}", (x+offset, y, height/2), (48, 48, height), "Cylinder")
            block(layout, f"Head_{idx}", (x+offset, y, height+15), (32, 32, 32), "Sphere")
    layout["points"].update(Market=[0, -250, 120], Quay=[2530, 350, 120])
    layout["cameras"]["Quay"] = camera(-1060, 448, 265, -7, -18)
    return layout


def dialogue_room():
    layout = room(1600, 1260, [-590, 0, 120], [500, 0, 120], camera(-690, 0, 162, -4))
    boundary(layout, 400)
    block(layout, "Bar", (0, -345, 55), (1100, 160, 110))
    for i in range(4):
        block(layout, f"Stool_{i}", (-400+i*217, -183, 37), (61, 61, 74), "Cylinder")
    block(layout, "Booth", (440, 452, 42), (425, 138, 84))
    block(layout, "Table", (420, 252, 42), (245, 116, 84))
    block(layout, "Terminal", (-545, 571, 93), (90, 72, 186))
    light(layout, (30, -210, 270), (1, .46, .2), 820, 850)
    light(layout, (380, 400, 225), (.97, .1, .36), 500, 645)
    light(layout, (-480, 400, 230), (.1, .85, 1), 420, 520)
    layout["points"].update(Broker=[0, -505, 120], Booth=[155, 335, 120])
    layout["cameras"]["Counter"] = camera(-235, 37, 162, -6, -59)
    return layout


def validate(name, layout):
    points, cameras = layout["points"], layout["cameras"]
    shapes = layout["shapes"]
    if len({s["name"] for s in shapes}) != len(shapes):
        raise ValueError(f"{name}: duplicate shape")
    if not all(key in cameras for key in ("Entry", "Overhead")):
        raise ValueError(f"{name}: missing camera")
    # A 90-degree horizontal FOV covers 2*z horizontally at floor height.
    length, width = layout["size"]
    x, y, height, pitch, yaw = cameras["Overhead"]
    if ((x, y, pitch, yaw) != (0, 0, -90, -90) or
            2*height < length or 2*height*9/16 < width):
        raise ValueError(f"{name}: floor does not fit the overhead frame")
    for ident, pose in list(points.items()) + list(cameras.items()):
        if not ident.isalnum() or not all(math.isfinite(c) for c in pose):
            raise ValueError(f"{name}: invalid position {ident}")
    a, b = points["Start"], points["Target"]
    if a[0] >= b[0] or a[1:] != b[1:]:
        raise ValueError(f"{name}: test lane must face +X")
    for shape in shapes:
        center, size = shape["center"], shape["size"]
        if not all(math.isfinite(n) and n > 0 for n in size):
            raise ValueError(f"{name}: invalid dimensions")
        def distances(pos):
            return [abs(p-c)-s/2 for p, c, s in zip(pos, center, size)]

        if center[2] > 0 and size[0] >= length and size[1] >= width:
            raise ValueError(f"{name}: overhead view is blocked")
        for point, xyz in points.items():
            if max(distances(xyz)) <= 40:
                raise ValueError(f"{name}: {point} blocked by {shape['name']}")
        for camera_id, pose in cameras.items():
            if max(distances(pose[:3])) <= 0:
                raise ValueError(f"{name}: {camera_id} is inside {shape['name']}")
        if (center[0]+size[0]/2 >= a[0] and center[0]-size[0]/2 <= b[0]
                and max(distances(a)[1:]) <= 40):
            raise ValueError(f"{name}: obstructed lane at {shape['name']}")


def layouts():
    maps = dict(EmptyArena=empty_arena(), CombatArena=combat_arena(),
                PerfStreet=perf_street(), DialogueRoom=dialogue_room())
    for name, layout in maps.items():
        validate(name, layout)
    return maps
