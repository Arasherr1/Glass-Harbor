# Glass Harbor — Game Design Document (v2)

*Single-player mobile action RPG · original design 19 December 2026 · mobile-only revision 20 December 2026*

**Release decision.** The owner selected mobile exclusively. Landscape touch on iPhone and Android is the primary input. The playable client in [Mobile/](../Mobile/README.md) runs locally in the browser. The original Unreal project and Windows-specific targets are historical references. Section 12 distinguishes the current implementation from the design goals.

Save this file as `Docs/GDD.md`. It is the source of truth for every prompt in `Astra_Prompts.md`. Section numbers are stable, so prompts that refer to "GDD section 3, 4, 5" still point to the right place.

---

## 1. Pitch and identity

**Glass Harbor** is a single-player, first-person cyberpunk action-RPG set in the rain-soaked, terraced port megacity of Halcyon Reach. You play **Rook**, a debt-ridden runner with a leased eye implant and a stranger's voice in their head, working a flooded neon district where the tide changes the map and every favor leaves a mark.

**What makes it different (say it in one breath)**

1. **Lull.** The voice in your implant is both your toolkit and a relationship. Your choices change what it can do for you.
2. **The Tide.** The district exists in two states, low tide and high tide. Routes, enemies, crowds and hazards change with the water.
3. **Ripples.** Choices change the world right away, not only at the end, and the endings change how you play.

**Player fantasy.** A runner with a borrowed eye and a debt, one clean job away from freedom, who finds out the cargo is a person.

**Design pillars**

1. A dense, handcrafted district beats a huge empty map.
2. Neon, rain, verticality and water: every view should be a screenshot.
3. Consequences you can see and feel in play, not only in text.
4. Three ways in: every space supports stealth, hacking and force.

**Core loops**

- *30 seconds:* scan with Halo and Lull, pick an approach (stealth, hack, force), act, loot.
- *10 minutes:* take a gig or a main beat, read the space and the tide, choose a route, resolve it, get paid or pay a cost.
- *Session (about 90 minutes):* follow the main quest, take gigs, choose between paying your debt and buying upgrades, reach the point of no return, choose, play the ending's epilogue.

## 2. Vertical slice scope

**In**

- One district, **Lantern Row** (about 400 m x 400 m), with three vertical layers (street, rooftops and skybridges, flooded undercroft) and two tide states.
- One main quest, three gigs, one hidden quest. About 12 handcrafted points of interest and 10 collectible Echoes.
- Three life paths for Rook, each with unique dialogue options and one starting perk.
- Three guns and one melee weapon, two mod slots each, eight mods, three ammo types.
- Five enemy archetypes, one mini-boss, three scripted ending encounters (reusing enemies and arenas).
- Three quickhacks, three Lull abilities, three implants (two tiers each), three skill trees.
- About 40 NPCs and 120 barks. Dialogue with skill checks. Faction reputation.
- Phone touch controls for every required action, full options menu, accessibility set (section 9), save/load.
- Playtime: 60 to 90 minutes on the main path, 2 to 2.5 hours with gigs and exploration.

**Out (compact campaign; the open-world expansion is now an approved direction, see PROGRESS.md):** open world, vehicles, multiplayer, romance, crafting, character creator, full voice acting (subtitles plus placeholder audio hooks).

## 3. Story

**Setting.** Halcyon Reach, 2089. The seas rose and the city grew upward in terraces. The Upper Tiers belong to the **Meridian Cargo Syndicate**. Below them lies the **Drowned Tier**, a flooded old city of stilt markets and clinics.

**Factions**

- *Meridian Cargo Syndicate:* corporate security, drones, clean order.
- *Salt Saints:* scavenger gang that salvages and sells old tech.
- *The Tidewatch:* loose network of hackers who keep the lower city online.

**Characters**

- *Rook:* player. Dry, tired, loyal to the few. Text dialogue, plus a **journal** whose entries unlock after key beats and carry Rook's inner voice.
- *Madam Oyelaran:* broker, runs the noodle bar Kettle & Static.
- *Pylon:* Tidewatch hacker, dry humor, never explains twice.
- *Captain Ines Varga:* Meridian security chief, calm and relentless. She is present from beat 1 (see below).
- *Brine:* Salt Saints leader, loud and loyal to the crew.
- *Doc Teo:* runs the clinic under Salt Saints control, anxious and talkative.
- *Lull:* a dormant AI grown from a hospital lullaby companion ("Ward Nine"), ordered deleted. Speaks only through Halo.

**Life paths (chosen diegetically in the first talk with Oyelaran: "What did you do before the lease?")**

| Path | Bonus | Flavor |
|---|---|---|
| Tide-runner (ex-smuggler) | +1 Ghost | Knows the tunnels and the tide tables |
| Dock Union (ex-dock worker) | +1 Breacher | Knows cargo, cranes and the dockside crews |
| Net Cadet (ex-Meridian tech trainee) | +1 Wire | Knows Meridian systems and protocols |

Each path adds about 15 unique dialogue options and one reaction line to Lull's Echoes.

**Premise.** Rook's eye implant, **Halo**, is leased from Meridian. Its better features stay locked until the debt is paid. Oyelaran offers a clean job: collect a sealed crate from a clinic in the Drowned Tier and deliver it to a Meridian dock. The pay would clear Rook's debt. The crate holds Lull.

**Main quest: "Lullaby for a Dead Server"**

1. *Kettle & Static* (hub). Meet Oyelaran, pick a life path, accept the job, learn dialogue and checks. Captain Varga is at a corner table making a polite "lease wellness check" and notices Rook. **Ripple R1:** tell Oyelaran the truth about your debt trouble, or lie.
2. *Descent.* Ride the cargo lift to the Drowned Tier. First fight with Salt Saints scavengers (combat tutorial). The tide state is introduced.
3. *Stilt Market.* Gather intel on the clinic: talk, hack or steal. **Ripple R2** (below). The route chosen changes how the clinic can be entered.
4. *Clinic.* Infiltrate by stealth, hacking or force. Mini-boss: a Warden Drone. **Ripple R3:** Doc Teo (spare, kill, or recruit as a vendor). **Ripple R4:** the drone (destroy, hack-turn, or avoid).
5. *The crate speaks.* Lull wakes. Meridian ambushes Rook. Chase across the skybridges. **Point of no return, Ripple R5:** who do you trust with Lull (Oyelaran, Pylon, Varga, or no one)?
6. *The dock.* Execute the choice. One of three ending encounters, then the epilogue.

**Ripples (consequences inside the playthrough)**

| # | Choice | Immediate effect | Later payoff |
|---|---|---|---|
| R1 | Truth or lie to Oyelaran | Truth: discount and a tip. Lie: she withholds help | Beat 6: she backs you or sells you out |
| R2 | Intel: talk, hack, steal | Talk: Brine owes you a favor. Hack: Pylon trusts you, Heat +1. Steal: Saints hostile in the market, you get a keycard | Clinic entry route, allies at the dock |
| R3 | Doc Teo: spare, kill, recruit | Spare or recruit: clinic vendor, discount, extra Echo. Kill: Drowned Tier clinic services closed | Epilogue lines, Lull Sync change |
| R4 | Warden Drone | Destroy: AP mod. Hack-turn: drone helps in the chase. Avoid: lower Heat, no loot | Chase difficulty |
| R5 | Who gets Lull | Sets which endings are available | Ending gates |
| R6 | Halo lease lock events (section 4.7) | Pay debt, or accept a Lull bypass at a cost | Features, Sync, Heat |

**Endings (gated, not a menu)**

| Ending | Gate | Ending encounter | Epilogue modifier (affects play) |
|---|---|---|---|
| Deliver the crate | Varga's offer accepted (always available) | *Clean Exit:* leave Meridian lines after the handoff, silent or loud | *Monitored:* Halo tier bonus and Meridian discounts, but Heat decays slower and drones patrol more |
| Destroy Lull | Salt Saints rep +1 or higher | *Last Stand:* Tidewatch drones try to stop you at the dock | *Glitch:* permanent random Halo visual glitches, Salt Saints sell black-market implants |
| Free Lull | Sync 3 or higher and Pylon trusts you | *Hold the Line:* defend Pylon's uplink for two minutes against Meridian waves, using the tide | *Open Net:* Lull's full ability set, city machines assist you (free ammo stations, friendly turrets), Meridian hunts you |

All three also change the district's look and sound (lighting, ads, graffiti, barks, vendors), as in v1.

## 4. Gameplay systems (starting numbers, to be tuned)

### 4.1 Movement

Walk 3.5 m/s, sprint 6 m/s, crouch-walk 2 m/s, slide, mantle. Spring implant adds a double jump. Fall damage above 6 m.

### 4.2 Combat

**Weapons.** Sparrow (pistol), Rattle (SMG), Bellows (shotgun), Arc-blade (melee). Each gun has **two mod slots**. Eight mods in the slice: suppressor, extended magazine, recoil dampener, red-dot optic, scope, choke, shock rounds module, smart-tracking module.

**Ammo types.** Standard, *Shock* (bonus damage to wet or electronic targets, chains in water), *Armor-piercing* (bonus vs plates).

**Armor.** Three jacket tiers (found or bought). Jackets give ballistic resistance, shock resistance, or noise reduction.

**Difficulty.** Story, Standard, Hard. Difficulty changes enemy aggression, perception speed and damage taken. It does not just inflate enemy health.

**Time-to-kill targets with the SMG:** see the enemy table in 4.10.

**Encounter design rules.** Every combat space has verticality, cover, one environmental hazard (explosive barrels, electrified water, cargo crane) and at least two flank routes. Every space supports stealth, hacking and force (the Rule of Three).

### 4.3 Stealth and detection

**Noise radius** (enemies hear within this range):

| Action | Radius |
|---|---|
| Crouch-walk | 3 m |
| Walk | 8 m |
| Slide | 12 m |
| Sprint | 16 m |
| Heavy landing | 10 m |
| Takedown | 4 m |
| Suppressed shot | 12 m |
| Unsuppressed shot | 35 m |
| Hack interrupted (sparks) | 6 m |

**Vision.** 100 degree cone, 20 m in light and 10 m in shadow. Crouching halves the range. Three light bands: *Dark* (x0.5), *Lit* (x1.0), *Neon-flooded* (x1.3). Neon makes stealth interesting: the pretty places are the dangerous ones.

**Detection states.** Unaware, Curious (investigates the source), Alert (searches for 20 seconds), Combat. Detection fills over time (about 0.6 s at 5 m in light, slower with distance and shadow).

**Takedowns.** Silent takedown from behind with the Arc-blade. Non-lethal option with a Ghost perk. Bodies can be hidden in dumpsters or water. A found body raises Alert in a 15 m radius.

**Shared alerts.** Enemies radio nearby allies within 20 m unless the target is Blinded or the comm node is hacked.

**Rewards.** XP and loot bonus for staying undetected. Alternate routes (vents, rooftops, tunnels) carry caches.

### 4.4 Hacking

**Resource: Bandwidth** (max 100, regenerates 8 per second out of combat and 2 per second in combat). Range 25 m. Needs line of sight through the Halo scan. Upload time 1.0 s, interrupted by damage. Hacking Meridian systems without a mask perk raises Heat by 1.

| Target | Overload (20) | Blind (15) | Echo Ping (10) |
|---|---|---|---|
| Camera | Destroy | Disable 20 s | Show view cone |
| Door or shutter | Force open (noisy) | none | Show circuit |
| Turret | Stun 6 s | Blind 8 s | Reveal |
| Light | Blow it (darkness) | none | none |
| Vending machine or speaker | Noise decoy (8 m lure) | none | none |
| Enemy with implants | Stun 3 s | Disorient 6 s | Tag through walls 6 s |
| Drone or robot | Stun 5 s, drops shield | none | Tag |
| Enemy standing in water | Chain shock in a 4 m radius | none | none |
| Crane or lift | Drop cargo (area damage) | none | none |

### 4.5 Lull

Lull is a second toolkit with its own relationship track.

**Lull Charges.** Max 1 to 3 depending on Sync. Regenerate 1 per 60 seconds out of combat.

| Ability | Needs | Effect |
|---|---|---|
| *Murmur* | Always | Highlights hidden interactables and hints, shows a holographic route to the objective, and comments in character |
| *Lullaby* | Sync 2 | Calms a non-hostile NPC or drops an Alert guard back to Curious for 20 seconds |
| *Wake* | Sync 3 | Hacks machines without line of sight within 30 m, and lets Lull talk to machines (doors, vending machines, drones) |

**Sync (0 to 5).** Rises with caring choices (sparing people, helping NPCs, collecting Echoes at set intervals). Falls with cruelty, lies, and Halo lease bypasses. At low Sync Lull comments coldly and withholds help. At high Sync Lull has opinions and sometimes acts on its own. Sync gates the Free Lull ending.

### 4.6 The Tide Clock

Two pre-authored states of the district (not a live water simulation). The cycle is 12 minutes of real time: 6 low, 6 high. A tide gauge on the clock tower and a HUD icon show the state. Scripted lock during some quest beats. After Gig 1 the player can force a change at the Sluice Console (2 minute cooldown).

| | Low tide | High tide |
|---|---|---|
| Undercroft | Open tunnels, shortcuts, hidden caches | Flooded: water hazard, shock chains |
| Stilt Market | Quiet, stalls retracted | Busy, many NPCs (cover for stealth, noise for combat) |
| Salt Saints | Out scavenging, more patrols outside | Camp, fewer outside patrols |
| Hacks and ammo | Standard | Overload and shock ammo chain through water |
| Visuals | Wet mud, exposed pipes, steam | Reflective black water, neon on the surface |

### 4.7 Heat and the Halo lease

**Heat (Meridian attention), 0 to 3.** Rises with Meridian witnesses to noise, traced hacks, lease bypasses, and kills of Meridian staff. Decays 1 per 120 seconds when hidden or in the Drowned Tier.

- Heat 1: patrol density +25%.
- Heat 2: guards sweep, cameras alert faster.
- Heat 3: Warden Drones hunt, a Suppressor squad arrives.
- Counterplay: break line of sight, use safehouses, hack comms.

**Halo lease (debt 1,200 scrip).** Pay in 300 scrip installments at the terminal in Kettle & Static. Each installment unlocks a feature. Paying the debt competes with buying implants and mods.

| Installment | Unlocks |
|---|---|
| Start | Basic scan |
| 300 | Zoom |
| 600 | Thermal vision |
| 900 | Echo Ping range +50% |
| 1,200 | Lease cleared: Heat decays twice as fast, Meridian vendors open |

**Lull bypass.** Once per tier (max 2 times in the slice), Lull can unlock the next feature for free. Cost: Sync -1 and Heat +1.

### 4.8 Implants and skills

**Implants (three slots, two tiers each, bought at the chem clinic with scrip).**

- *Halo* (eyes): scan, highlight interactables, later zoom and thermal.
- *Spring* (legs): double jump, later softer landing.
- *Arc* (hands): blade, later charged strike.

**Skills.** Three trees with six perks each: *Ghost* (stealth), *Breacher* (combat), *Wire* (hacking). Astra proposes the perk list and waits for approval. Include one **mask** perk (Meridian hacks do not raise Heat) and one **non-lethal** perk. XP comes from quests and actions. Skill levels unlock dialogue options.

### 4.9 Dialogue and reputation

Up to four options per line. Skill checks use Ghost, Breacher or Wire, and life paths add unique options. Reputation per faction from -2 to +2 affects prices, barks and ending gates.

### 4.10 Enemy AI

States: patrol, curious, alert, search, combat. Cover use, flanking, shared alerts.

| Enemy | Faction | Role | Weapons | Counterplay | TTK (SMG) |
|---|---|---|---|---|---|
| Scrapper | Salt Saints | Rushdown | Pipe, pistol | Cover, shotgun, melee | 1.0 s |
| Torchbearer | Salt Saints | Area denial | Short-range arc-torch | Keep distance, Blind, shoot the torch pack | 2.0 s |
| Guard | Meridian | Cover and flank | Rifle | Echo Ping, flank, suppress | 2.5 s |
| Suppressor | Meridian | Armored heavy | LMG, armor plates | AP ammo, rear plate, Blind, avoid | 6.0 s |
| Warden Drone | Meridian | Air and shield | Burst gun, shield | Overload, shock ammo | 8.0 s |

**Mini-boss:** Warden Drone Prime at the clinic, two phases (shielded, then exposed core).

### 4.11 Exploration, content and economy

**Points of interest (about 12):** Kettle & Static, Lantern Row market, the Clock Tower (tide gauge), Skybridge Vista, Sluice Console, Stilt Market, Ward Nine hospital ruin, the Salt Saints clinic, the cargo dock, a rooftop garden safehouse, the chem clinic, a back-alley stash.

**Echoes (10).** Short memory fragments from Ward Nine. Collecting them builds Lull's backstory and raises Sync at set thresholds.

**Gigs**

| Gig | Tide | Approaches | Reward | Ripple |
|---|---|---|---|---|
| Dry Dock Debt | Low | Stealth, tunnels, force | 200 scrip, Sluice access | Teaches the tide |
| Static Choir | High | Rooftop hacking route | 150 scrip, Tidewatch rep +1 | Previews Lull's Wake |
| Lost Lease | Any | Pay, fight, hack the notice | 100 scrip or reputation | Meridian anger vs community trust |
| *Ward Nine Lullaby* (hidden) | Low | Explore, needs 5 Echoes | Unique suppressed pistol "Hush", lore | Sync +1 |

**Economy (starting values, tune in playtests).** Income across a full playthrough is about 2,100 scrip (main quest about 700, gigs about 600, loot sales about 600, caches about 200). Wants total more than 5,000: debt 1,200, implants (tier 1 about 350 each, tier 2 about 800 each), mods 120 to 250 each, jackets 200 to 500, ammo and gel 5 to 40. The player should afford roughly half of what they want.

### 4.12 HUD, navigation and UI

Minimal HUD: health, Bandwidth, Lull Charges, ammo, Heat level, tide icon. Minimap toggle, compass, quest journal with objective tracker. Murmur provides an in-world route hint. Fast travel via cargo lifts between three hubs. Halo overlay is in-world where possible.

## 5. Art and audio direction

**Palette.** Electric cyan, hot magenta and sodium orange against wet black. Lantern Row leans magenta and orange. The Drowned Tier leans teal and cyan with bioluminescent green accents. Wet streets, strong reflections, puddles, rain, volumetric fog, holographic ads, dense signage. First-person camera with subtle body presence. Visual targets come from the approved references (Prompt 1).

**Cohesion rules (avoid the asset-flip look)**

- A style bible: one master material set, limited trim sheets, one color grade.
- At least 70% of the environment comes from one modular architecture kit (about 40 pieces).
- Every generated asset passes a normalization checklist before it enters a level: correct scale, consistent texel density, converted to the master materials, triangle budget met, palette matched.
- Hero areas (the noodle bar, the clinic, the dock) are hand-finished in Blender, not raw generated meshes.

**Audio pillars**

- Weapon sound design is a priority: strong, distinct, punchy.
- Reactive music with stems for stealth, alert and combat.
- Lull's voice has its own processing and a gentle, slightly glitchy cadence.
- The tide has its own ambience (water level, creaking stilts, distant pumps).
- Original or properly licensed audio only. Placeholder audio is allowed during development.

## 6. Technical targets

- English only, mobile browsers only. Chrome on Galaxy S24 FE and Safari on an iPhone 15 Pro or newer are the two physical validation paths. Landscape with safe-area insets. Single player, no account and no backend.
- Current implementation uses TypeScript and Three.js with WebGL 2, Web Audio and IndexedDB. The GitHub-connected Cloudflare Worker serves the static build on the free plan. All game logic and rendering run on the device.
- Phone Low up to 960 × 540, Phone Medium up to 1280 × 720. Dynamic resolution, reduced reflections and rain at Low, full-size UI at either setting. Preserve forty identities and promote the nearest twelve or twenty residents to full models. Validate the scene with all forty in range separately.
- Both tiers target 30 FPS. Mean frame time at most 33⅓ ms, p99 at most 40 ms, zero traversal frames over 50 ms. Use [the mobile budgets](MOBILE.md#phone-rendering-budgets) for draw calls, whole-tab memory, textures and transfer. Measure cold load against 20 seconds on a recorded connection.
- One persistent scene with two tide states, shared meshes, batched geometry and distance culling. Warm shaders before accepting gameplay input. Keep local saves across interruption and page restart.
- Perf Street, Perf Combat and Perf Traverse remain desired device workloads. Record a market crowd at high tide, six simultaneous enemies with hacks and effects, and an uninterrupted traversal across the three layers.

## 7. Definition of done

- A new player can finish the main quest in 60 to 90 minutes through all three endings with no crash or blocker bug.
- Every ending changes at least three world elements in Lantern Row and one rule of play (the epilogue modifier).
- Every combat space is playable by stealth, hacking and force.
- Both tide states are playable and tested in all three layers.
- 99th-percentile frame time at or below 40 ms in all three phone scenes. No traversal hitch above 50 ms.
- Every required flow is playable with touch alone in either handedness. Meet the accessibility goals in section 9.
- Automated tests pass. The served game starts in a fresh mobile browser, handles rotation, locks and interruptions, and resumes a saved mission.

## 8. Originality and legal

Original IP only. No names, characters, lore or assets from existing games. Every generated asset is logged with source and license in `Docs/ASSET_LOG.md`.

**Historical distribution note on Steam AI disclosure.** Steam rewrote its rules in January 2026. Developers disclose generative AI used to create content that ships with the game (images, audio, text and similar) and any AI content generated during gameplay. AI-powered development tools such as code assistants are exempt. Dialogue written by Astra and AI-generated 3D assets or concept art that ship in the game would likely need disclosure. Rules change, so check Steam's current form at submission. Keep `Docs/ASSET_LOG.md` accurate so the disclosure is easy.

## 9. Accessibility and UX

- **Input.** Landscape touch only is sufficient for play. Mirror the hands independently of text direction. Allow 48 px minimum targets, configurable size and opacity, adjustable aim assist, toggle or hold for sprint, crouch, aim and interact, sensitivity and dead zones, invert options, vibration scale.
- **Comfort:** FOV slider (70 to 110), toggles for head bob, camera shake, motion blur, chromatic aberration, film grain and lens flare.
- **Vision:** colorblind modes (protanopia, deuteranopia, tritanopia) with alternate marker colors, never color alone (use icons and shapes), high-contrast HUD option, UI scale 80 to 150%.
- **Text and audio:** subtitles with speaker names, four sizes, adjustable background opacity. Separate sliders for master, music, effects, voice and ambience. Mono audio option. Visual direction indicators for damage and for stealth noise.
- **Assists:** Story difficulty, hacks as tap instead of hold, infinite Bandwidth toggle, stealth detection speed slider.
- **Graphics options.** Automatic, Phone Low and Phone Medium with dynamic internal resolution and a 30 FPS cap. Expose only settings the phone browser can control.
- **Saves:** autosave, three manual slots, quicksave, checkpoint before the point of no return.

## 10. Priorities (MoSCoW)

**Must:** movement and gunplay, stealth detection, three quickhacks, two tide states, Lull Murmur, main quest with ripples R1 to R5, three gated endings, five enemy archetypes, save/load, touch-only navigation, basic settings, performance targets.

**Should:** life paths, weapon mods and ammo types, gigs 1 and 2, Heat, Halo lease tiers, full accessibility set, Echoes, Lull Lullaby and Wake.

**Could:** gig 3 and the hidden quest, distinct ending encounters, epilogue modifiers beyond lighting, photo mode.

**Won't (slice):** everything in section 2 under Out.

If time runs short, cut from the bottom of Should first.

## 11. Changes from v1 and open decisions

**Changed from v1:** added identity (Lull, Tide, Ripples), mid-game consequences and gated endings, a full stealth and hacking spec, five enemy archetypes and weapon mods, exploration and economy, Heat and the Halo lease as gameplay, life paths and Rook's journal, accessibility, stutter plan, art cohesion rules, Steam AI disclosure, MoSCoW priorities.

**Current decisions and open questions**

1. Should Rook be voiced, or stay text-only for the slice?
2. The mobile game uses original procedural music and synthesized effects.
3. The owner chose English only. Localization is outside the release scope.
4. The validation phones are Galaxy S24 FE and iPhone 15 Pro or newer. Record their exact operating systems and browsers.
5. Final minimum spec after the first real performance captures.

## 12. Web and Phone

**Only mobile is in release scope.** This decision supersedes the 19 December dual-platform plan. A desktop browser provides a phone link and QR code. It does not start the game. The [live address](https://glass-harbor.arasher1200.workers.dev/) is the Worker root. No desktop download or dedicated handset app is planned.

The approved 112 px stick, 64 px Fire button and 48 px minimum targets apply to the regular touch layout. Keep the two visual tiers and timing goals from section 6. The six [approved concepts](ART_TARGETS.md) guide lighting, composition and narrative details. Mobile uses a stylized interpretation. The city scale and length in sections 2 and 7 remain goals.

**Current campaign.** The walkable route includes Lantern Row, the bar counter, Stilt Market, Salt Saints, Garden Span and Meridian Dock. Three branches lead to Dry Dock, Ward Nine and the rooftop garden. The current layout spans about 76 × 158 m in plan with a lower service walk and elevated decks, compared with the intended 400 × 400 m district. It has no measured 60–90 minute completion. The campaign includes all three gated ending sequences, the four optional jobs and ten Echoes. Progression, the crowd, dialogue, AI, tide interactions and epilogue behavior are smaller than the full sections 3–5 design. See [coverage and gaps](../Mobile/README.md#campaign-coverage).

**History.** The UE 5.9 web feasibility decision and Windows implementation are preserved in the [progress log](PROGRESS.md) and [archived engine plan](ENGINE_HISTORY.md). Unreal cooks, Wasm texture sets and R2 usage do not apply to the static WebGL release. Preserve the [device protocol](MOBILE.md#device-protocol) and verify on real phones before claiming hardware acceptance.
