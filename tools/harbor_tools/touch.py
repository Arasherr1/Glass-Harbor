"""Approved landscape geometry in CSS pixels. The review UI consumes these same anchors."""

from dataclasses import dataclass

VIEWPORTS = ((640, 360), (844, 390), (915, 412), (932, 430))
# Synthetic stress cases in CSS env order. Physical insets are read at runtime.
INSETS = ((0, 0, 0, 0), (0, 44, 21, 44), (0, 59, 24, 59), (6, 0, 18, 48), (6, 48, 18, 0))
GUTTER = 8
MIN_HIT = 48
MIN_SAFE = (500, 286)
# The campaign's compact status row fits above 200 action pixels
# and the largest menu target with its 8 px gutter.
GAME_SAFE = (500, 264)
SIZES = {"compact": (48, 60, 100), "regular": (48, 64, 112), "large": (56, 72, 128)}
SUBTITLES = (16, 19, 22, 26)
HACK_COSTS = {"overload": 20, "blind": 15, "echo_ping": 10}
TOGGLES = ("sprint", "crouch", "aim", "interact")
# Each row is one visible layer. Absent layers have no active hit regions.
# Order starts on the bottom row and progresses inward from the action thumb.
DECKS = {
    "play":   ("reload", "weapons", "jump", "aim", "fire", "interact", "scan", "lull", "blade"),
    "weapons": ("close", "ammo", "blade", "sparrow", "rattle", "bellows"),
    "ammo":   ("close", "weapons", None, "standard", "shock", "piercing"),
    "scan":   ("close", "zoom", "thermal", "blind", "overload", "echo_ping", "lull"),
    "lull":   ("close", "scan", None, "lullaby", "murmur", "wake"),
}

# Distinct action names keep the input contract independent of wording, handedness and RTL.
GESTURES = {
    "move": {"drag": "move", "small_drag": "walk"},
    "look": {"drag": "look"},
    "sprint": {"press": "sprint"},
    "crouch": {"press": "crouch", "during_sprint": "slide"},
    "jump": {"press": "jump", "at_ledge": "mantle", "airborne_with_spring": "double_jump"},
    "fire": {"press": "fire", "drag": "look", "held_with_blade": "charged_strike"},
    "aim": {"press": "aim", "drag": "look"},
    "interact": {"press": "interact", "from_behind": "takedown", "at_lift": "fast_travel"},
    "blade": {"tap": "arc_blade"},
    "scan": {"tap": "halo_scan"},
    "menu": {"tap": "pause"},
}
MENU = {
    "main": ("resume", "journal", "map", "settings", "saves"),
    "map": ("minimap", "compass", "fast_travel"),
    "saves": ("slot_1", "slot_2", "slot_3", "quicksave", "load", "export", "import"),
    "dialogue": ("answer_1", "answer_2", "answer_3", "answer_4"),
    "settings": ("controls", "accessibility", "audio", "graphics", "performance"),
}
LABELS = {
    "move": "Move", "look": "Look", "crouch": "Crouch", "sprint": "Sprint", "menu": "Menu",
    "reload": "Reload", "weapons": "Gear", "jump": "Jump", "aim": "Aim", "fire": "Fire",
    "interact": "Use", "scan": "Halo", "lull": "Lull", "blade": "Blade", "close": "Back",
    "ammo": "Ammo", "sparrow": "Sparrow", "rattle": "Rattle", "bellows": "Bellows",
    "standard": "Std", "shock": "Shock", "piercing": "AP", "zoom": "Zoom", "thermal": "Heat",
    "blind": "Blind", "overload": "Surge", "echo_ping": "Ping", "lullaby": "Calm",
    "murmur": "Route", "wake": "Wake",
}


@dataclass(frozen=True)
class Rect:
    key: str
    x: int
    y: int
    w: int
    h: int
    zone: str

    @property
    def right(self):
        return self.x + self.w

    @property
    def bottom(self):
        return self.y + self.h

    def overlaps(self, other):
        return (self.x < other.right and self.right > other.x
                and self.y < other.bottom and self.bottom > other.y)


# GH-UI-002 adaptive HUD. Permanent play controls: joystick, crouch, fire, aim,
# jump, gear, halo and menu. Sprint, reload, blade and lull are optional
# shortcuts, hidden unless enabled in HUD settings. Interact is contextual.
SHORTCUTS = ("sprint", "reload", "blade", "lull", "heal")
campaign = False


def campaign_play(data, button, fire, stick):
    step = button + GUTTER
    add = lambda key, x, y, edge, side, d=button: data.append(
        dict(key=key, x=x, y=y, edge=edge, side=side, w=d, h=d))
    add("fire", 0, 0, "bottom", "action", fire)
    add("aim", fire + GUTTER, (fire - button) // 2, "bottom", "action")
    add("jump", (fire - button) // 2, fire + GUTTER, "bottom", "action")
    add("interact", fire + GUTTER, fire + GUTTER, "bottom", "action")
    add("weapons", 0, fire + step, "bottom", "action")
    add("scan", step, fire + step, "bottom", "action")
    cluster = fire + GUTTER + button
    data.append(dict(key="look", x=stick + 4 + GUTTER, y=step, end=cluster + GUTTER,
                     edge="fill", side="move"))
    return data


def _anchors(size, deck, campaign_flag):
    global campaign
    campaign = campaign_flag
    return anchors(size, deck)


def anchors(size, deck):
    """x and y are offsets from the indicated safe edges. Look stretches to inset 'end'."""
    global campaign
    button, fire, stick = SIZES[size]
    step = button + GUTTER
    top = button + fire + 2 * GUTTER
    data = []

    def add(key, x, y, edge, side, d=button):
        data.append(dict(key=key, x=x, y=y, edge=edge, side=side, w=d, h=d))

    add("menu", 0, 0, "top", "action")
    add("move", 4, 4, "bottom", "move", stick)
    add("sprint", 0, stick + GUTTER + 4, "bottom", "move")
    add("crouch", step, stick + GUTTER + 4, "bottom", "move")
    if deck == "play" and campaign:
        return campaign_play(data, button, fire, stick)
    for i, name in enumerate(DECKS[deck]):
        if not name:
            continue
        row, col = divmod(i, 3)
        x = (0, step, top)[col]
        y = (0, step, top)[row]
        bigger = row == col == 1
        add(name, x, y, "bottom", "action", fire if bigger else button)
    data.append(dict(key="look", x=stick + 4 + GUTTER, y=step, end=top + step,
                     edge="fill", side="move"))
    return data


def layout(width, height, insets=(0, 0, 0, 0), *, size="regular", deck="play", left=False, rtl=False,
           campaign=False):
    """Reference solver. Translation direction never silently swaps the player's thumbs."""
    del rtl  # Logical text order belongs to the UI. Geometry uses physical safe edges.
    t, r, b, l = insets
    if width <= height or min(insets) < 0:
        raise ValueError("Rotate to landscape or check the safe-area values")
    w = width - r - l - 2 * GUTTER
    h = height - t - b - 2 * GUTTER
    mw, mh = GAME_SAFE if campaign else MIN_SAFE
    if w < mw or h < mh:
        raise ValueError("Expand the viewport before playing")
    rects = []
    for a in _anchors(size, deck, campaign):
        fill = a["edge"] == "fill"
        rw = w - a["x"] - a["end"] if fill else a["w"]
        rh = h - a["y"] if fill else a["h"]
        from_right = (a["side"] == "action") != left
        x = w - a["x"] - rw if from_right else a["x"]
        y = h - a["y"] - rh if a["edge"] == "bottom" else a["y"]
        zone = "center" if fill else "menu" if a["key"] == "menu" else a["side"]
        rects.append(Rect(a["key"], l + GUTTER + x, t + GUTTER + y, rw, rh, zone))
    return rects


def bindings():
    controls = {"move", "look", "sprint", "crouch", "menu"}
    for entries in DECKS.values():
        controls.update(key for key in entries if key)
    return {k: GESTURES.get(k, {"tap": k}) for k in sorted(controls)}


def spec(*, campaign=False):
    return {"schema": 1, "gutter": GUTTER, "minSafe": GAME_SAFE if campaign else MIN_SAFE, "subtitles": SUBTITLES,
            "hackCosts": HACK_COSTS,
            "labels": LABELS, "bindings": bindings(), "menu": MENU, "toggles": TOGGLES,
            "sizes": {size: {d: _anchors(size, d, campaign) for d in DECKS} for size in SIZES}}
