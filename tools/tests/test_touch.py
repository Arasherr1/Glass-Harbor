"""Geometric invariants for the proposed phone controls in CSS pixels."""

from itertools import combinations, product
import json
import unittest

from tools.harbor_tools import touch


class TouchTests(unittest.TestCase):
    def cases(self):
        for (w, h), cuts, size, deck, left, rtl in product(
                touch.VIEWPORTS, touch.INSETS, touch.SIZES, touch.DECKS, (False, True), (False, True)):
            args = dict(size=size, deck=deck, left=left, rtl=rtl)
            yield (w, h, cuts, args), touch.layout(w, h, cuts, **args)

    def test_target_sizes_and_safe_clearance(self):
        seen = 0
        for (w, h, (t, r, b, l), options), rects in self.cases():
            seen += 1
            with self.subTest(w=w, h=h, options=options):
                for rect in rects:
                    self.assertGreaterEqual(min(rect.w, rect.h), 48, rect)
                    self.assertGreaterEqual(min(rect.x - l, rect.y - t, w - r - rect.right,
                                                h - b - rect.bottom), 8, rect)
                    if rect.zone == "center":
                        self.assertGreaterEqual(rect.w, 128)
                        self.assertGreaterEqual(rect.h, 200)
        self.assertEqual(seen, 4 * 5 * 3 * 5 * 2 * 2)

    def test_no_overlaps_or_duplicate_hits_in_any_active_layer(self):
        for context, rects in self.cases():
            self.assertEqual(len({r.key for r in rects}), len(rects))
            for a, b in combinations(rects, 2):
                if a.overlaps(b):
                    self.fail(f"{context}: {a} overlaps {b}")

    def test_primary_buttons_stay_under_the_correct_thumb(self):
        for (w, h, (_, r, b, l), options), rects in self.cases():
            for rect in rects:
                if rect.zone in ("menu", "center"):
                    continue
                dx = rect.x + rect.w / 2 - l - 8
                if (rect.zone == "action") != options["left"]:
                    dx = w - r - 8 - rect.x - rect.w / 2
                dy = h - b - 8 - rect.y - rect.h / 2
                self.assertLessEqual(dx, 180, rect)
                self.assertLessEqual(dy, 180, rect)
                self.assertLessEqual(dx, .4 * (w - r - l - 16), rect)

    def test_left_hand_mirrors_inside_asymmetric_insets_only(self):
        cuts = (6, 48, 18, 0)
        for deck in touch.DECKS:
            regular = touch.layout(844, 390, cuts, deck=deck)
            rtl = touch.layout(844, 390, cuts, deck=deck, rtl=True)
            left = touch.layout(844, 390, cuts, deck=deck, left=True)
            self.assertEqual(regular, rtl)
            for a, b in zip(regular, left):
                self.assertEqual((a.key, a.y, a.w, a.h), (b.key, b.y, b.w, b.h))
                self.assertEqual(a.x + b.right, 844 - 48)

    def test_portrait_and_insufficient_safe_area_must_stop(self):
        for w, h, cut in [(390, 844, 0), (640, 300, 0), (640, 360, 155), (720, 350, -2)]:
            with self.assertRaises(ValueError):
                touch.layout(w, h, (0, cut, 0, 0))

    def test_required_game_and_menu_commands_are_mapped(self):
        data = json.loads(json.dumps(touch.spec()))
        commands = {c for gestures in data["bindings"].values() for c in gestures.values()}
        required = set("move walk look fire aim reload crouch sprint interact jump slide mantle "
                       "double_jump sparrow rattle bellows arc_blade charged_strike takedown "
                       "halo_scan overload blind echo_ping pause murmur lullaby wake zoom thermal "
                       "standard shock piercing fast_travel".split())
        self.assertFalse(required - commands)
        self.assertEqual(set(data["toggles"]), {"sprint", "crouch", "aim", "interact"})
        self.assertEqual(len(set(data["subtitles"])), 4)
        self.assertEqual(len(data["menu"]["dialogue"]), 4)
        menu = {item for group in data["menu"].values() for item in group}
        self.assertFalse({"slot_1", "slot_2", "slot_3", "load", "quicksave", "settings",
                          "map", "journal", "minimap", "import", "export"} - menu)

    def test_campaign_can_fit_below_browser_chrome_without_shrinking_controls(self):
        self.assertEqual(touch.spec(campaign=True)["minSafe"], (500, 264))
        for left, size, deck in product((False, True), touch.SIZES, touch.DECKS):
            args = dict(left=left, size=size, deck=deck, campaign=True)
            for w, h, cuts in [(516, 280, (0, 0, 0, 0)), (780, 304, (0, 47, 10, 0)),
                               (640, 304, (6, 59, 18, 59))]:
                rects = touch.layout(w, h, cuts, **args)
                t, r, b, l = cuts
                for a in rects:
                    self.assertGreaterEqual(min(a.w, a.h), 48)
                    self.assertGreaterEqual(min(a.x-l, a.y-t, w-r-a.right, h-b-a.bottom), 8)
                    if a.key == "look":
                        self.assertGreaterEqual(a.w, 128)
                        self.assertGreaterEqual(a.h, 200)
                for a, b in combinations(rects, 2):
                    self.assertFalse(a.overlaps(b))
            for w, h in [(516, 279), (515, 280)]:
                with self.assertRaises(ValueError):
                    touch.layout(w, h, **args)

    def test_all_layers_are_reachable_and_match_the_exported_spec(self):
        data = touch.spec()
        seen, available = set(), {"play"}
        while available - seen:
            current = (available - seen).pop()
            seen.add(current)
            keys = {a["key"] for a in data["sizes"]["regular"][current]}
            self.assertEqual(keys, {r.key for r in touch.layout(932, 430, deck=current)})
            self.assertTrue(keys <= set(data["labels"]))
            self.assertTrue(keys <= set(data["bindings"]))
            if current != "play":
                self.assertIn("close", keys)
            available.update(keys & touch.DECKS.keys())
        self.assertEqual(seen, set(touch.DECKS))
        regular = {r.key: r for r in touch.layout(844, 390)}
        self.assertEqual(regular["fire"].w, 64)
        self.assertEqual(regular["move"].w, 112)
