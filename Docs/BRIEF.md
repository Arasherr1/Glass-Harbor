# Glass Harbor in ten lines

1. In 2089, debt-ridden courier Rook takes a job in Halcyon Reach to pay off a leased eye called Halo.
2. A crate in a flooded clinic holds Lull, a hospital companion AI that Meridian ordered erased.
3. One 400 × 400 m district connects Lantern Row's crowded streets to rooftop bridges and a flooded undercroft.
4. Every six minutes the tide changes, opening or drowning routes and moving crowds, patrols and electrical hazards.
5. Scan a space, then sneak, hack or fight through it using three guns, the Arc-blade and three quickhacks.
6. Spend scarce scrip on the lease or upgrades, and weigh shortcuts against Meridian's attention and Lull's trust.
7. A life path, three gigs, a hidden quest and ten memory fragments give Rook personal stakes beyond the delivery.
8. Six choices change allies, clinic access, pursuit and the options available at the dock.
9. Delivering, destroying or freeing Lull changes the streets, their inhabitants and a rule of play in the epilogue.
10. The goal is a 60–90 minute first-person Windows RPG in UE5, under 5 GB and targeting 1080p at 60 FPS on the recommended PC.

## Decisions that affect the first playable route

The following proposals are open for review. The [GDD](GDD.md) remains authoritative.

| Question | Why it matters | Proposed starting point |
| --- | --- | --- |
| Can Lull remember Rook's choices before waking? (§§1, 3, 4.5) | Lull wakes at beat 5, just before the player may need Sync 3. Murmur also appears in the core loop. | Record early choices and Echoes. Reveal accumulated Sync on awakening. Let basic Halo handle early scanning. Check a route to Sync 3 without optional gigs. |
| How do four confidants lead to three endings? (§3) | The Varga deal is always available. The other two gates require specific reputation or trust. | Treat the confidant as an ally choice. Keep Varga's offer open, specify who can grant Saints +1 and Pylon trust, then test each gate from a pre-choice save. |
| What clears the lease? (§§3, 4.7, 4.11) | The promise covers 1,200 scrip. Main income is about 700. Listed gigs pay up to 450 against a 600 budget. | Separate a conditional debt waiver from cash. Clarify what paid installments and Lull bypasses count toward, and how early payers benefit. |
| Which upgrades fit the blade and drone reward? (§§2, 3, 4.2) | The text alternates between slots on all weapons and just guns. The drone drops an AP mod, while AP is also an ammunition type. | Give each gun two slots, keep blade progression in Arc, and use an AP ammunition cache for the drone pending approval. |
| Are the epilogue modifiers required? (§§7, 10) | The acceptance criteria require a gameplay change in every ending. The priority list marks modifiers optional. | Keep one rule change and three visible world changes per ending. Defer extra encounter variants if needed. |

## Production choices

GDD §11 leaves five choices open. Keep Rook text-only for the initial slice pending a voice decision. Select a music source and its licensing terms. Schedule Persian localization and a dedicated right-to-left UI pass. Choose the validation PC and controller. Confirm the minimum PC specification after real performance captures.
