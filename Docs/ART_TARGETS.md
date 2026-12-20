# Glass Harbor · Art targets

**Mobile only, 20 December 2026.** These six approved images remain art-direction references. Their earlier Windows-specific render and capture settings are historical. The mobile release uses stylized real-time WebGL 2 geometry, planar reflections and atmospheric lighting. See [phone differences](MOBILE.md#differences-to-check-against-the-art-targets). The artwork below remains unchanged. The [playable game](../Mobile/README.md) has not met the six-shot quality bar yet.

## Shot 01 · Lantern Row at night

[![Approved concept B, with stairs on the left and Kettle & Static on the right](Reference/01-Lantern-Row.png)](Reference/01-Lantern-Row.png)

The player should see where to eat, how to descend and where to read the tide in the first few seconds. The overhead walkway should suggest another route before the player looks up.

### Camera and landmarks

The reference measures 1672 × 941 px. Start with a 16:9 camera at 1.65 m, a 28 mm full-frame equivalent lens (about 65° horizontal field of view) and a level horizon. These are proposed camera settings. Match the shot without changing the player's chosen FOV during gameplay.

For review, capture the same spot without the HUD. Measure coordinates from the top left. Allow about three percentage points of drift per axis.

| Feature | Frame target |
| --- | --- |
| Clock face | Center at 31% across and 26% down. Leave a visible gap between the clock face and bridge. |
| Cyan tide gauge | Center at 31% across, spanning 32–48% down. Keep the active waterline visible above the tarp. |
| Skybridge | Span the left 60% of the top fifth. Silhouettes and warm strips reveal the usable walkway. |
| Kettle & Static | Name and steam icon in the upper right, 66–91% across and 14–40% down. Keep all letters legible. |
| Wayfinding | Aim the walk toward 47% across and 60% down. Keep 44–60% across the bottom third clear of fixed props. Preserve the stairs on the left. |

### Color, light and weather

The values below come from the approved PNG. The ranges are proposed comparison tolerances for a future SDR capture at Medium settings. Use 8-bit display RGB and luma Y′ = 0.2126 R + 0.7152 G + 0.0722 B. Sample each rectangle from its top-left pixel up to, but excluding, its bottom-right pixel. Scale coordinates with the frame.

| Check | Measurement | Initial target |
| --- | --- | --- |
| Overall exposure | Median Y′ 55.2. Only 1.65% of pixels reach 200. | Median 48–63. Keep 1–3% at or above 200. |
| Warm light | Sodium orange `#ED8941`, 1.82% coverage | 1.3–2.4%. Light the counter, heater, stair bulbs and bridge with warm fixtures. |
| Bar sign | Hot magenta `#EA2A85`, 1.53% | 1–2%. Keep the awning and broken streaks on the street as the largest pink shapes. |
| Harbor accents | Electric cyan `#4EBBCA`, 0.32% | 0.15–0.55%. Concentrate cyan on the gauge and cranes. |
| Harbor fog | Cranes (4, 273)–(265, 493). Median RGB `#376274`, Y′ standard deviation 28.5. | Start at 24–34 standard deviation. Keep three cranes distinct while the towers fade. |
| Wet reflections | Pavement (743, 728)–(1383, 928). Median Y′ 50.3, 95th percentile 171.6. | Aim for a 95th percentile 3.0–3.8 times the median. Break up the streaks with seams, drains and visible rain rings. |

For the swatches, take each channel's median over the matching pixels. Orange uses R > 200, G > 95, R > 1.35 G and G > 1.5 B. Magenta uses R > 200, G < 100, B > 75 and B > 1.4 G. Cyan uses B > 185, G > 165 and R < 115. Coverage uses the full frame as denominator.

Fog contrast and reflected brightness are screen measurements. Set physical fog density and material roughness in UE5 after the first matching in-engine capture. Lock exposure for the comparison and check both tide states. Steam should move clear of the sign and the active gauge.

### Set dressing and movement

- **Port edge.** Keep one chained bollard in the foreground, a stair rail, a tarp with one heater and three workers, and three distant cranes.
- **Bar edge.** Include the entrance ramp, about four visible stools, a cluster of cases and netted buoys. Make the wall's flood marks agree with the tower scale.
- **Center.** Place one courier in the middle distance. Let people cross the route without blocking it. Check that the stairs, counter entrance and tower remain visible when crowds change.

## Shot 02 · Kettle & Static

[![Approved concept B, looking past the counter and booth toward the quay](Reference/02-Kettle-and-Static.png)](Reference/02-Kettle-and-Static.png)

Rook enters a working noodle bar. Oyelaran is waiting. Captain Varga can see who comes in, and the walk to the terminal takes Rook past her table. The first conversation should feel private until the player notices the captain.

### Frame and movement

Match the rear dining alcove at standing eye level. Start with a 24 mm full-frame equivalent lens. Keep the room large enough to walk past the stools while patrons sit. The opening in the left third frames the same quay, bridge and clock as shot 01.

| Landmark | Target from the top left, within 3 percentage points |
| --- | --- |
| Oyelaran | Face near (87%, 38%). Use the amber counter lights to separate her from the cookware. |
| Varga | Profile near (9%, 47%). Keep her in the shadow of the left booth with a thin pink edge light. Maintain a clear view across the aisle. |
| Halo lease terminal | Cyan eye at (43%, 44%) on the right jamb of the exit. Leave room to interact without trapping a passing NPC. |
| Clock and gauge | Clock center at (34%, 29%). Cyan gauge reaching 45% down the frame. Check the view against the exterior layout in blockout. |
| Aisle | Keep the lower center at 32–51% across clear. Turn left toward the exit or right to face the broker. |

### Light and surface checks

Use the same 1672 × 941 sampling method, swatch masks and SDR output as shot 01. Measurements come from the PNG. Ranges are starting tolerances.

| Feature | Measured | Target |
| --- | --- | --- |
| Exposure | Median Y′ 38.7, 1.59% of frame at 200 or higher | Median 34–45. Limit bright areas to 1–2.5%. |
| Warm fixtures | Orange `#F08735`, 2.52% | 2–3.2%. Use a row of cage lamps, a hood light and counter lighting. |
| Sign | Magenta `#E43286`, 0.62% | 0.4–0.9%. Keep lettering above the right counter and reflections on the aisle. |
| Navigation | Cyan `#4FB4D6`, 0.22% | 0.1–0.35%. Reserve the clearest cyan shapes for the terminal and tide gauge. |
| Outdoor haze | Cranes (275, 271)–(511, 439), median `#3F6E87`, Y′ standard deviation 26.8 | Aim for 22–33. The fog ends at the threshold. |
| Kitchen steam | Pot plume (1013, 354)–(1143, 468), median Y′ 74.4 | Keep the median between 65 and 85. Confine steam to the hood and keep the two faces clear. |
| Floor reflections | Aisle (512, 681)–(884, 911), median Y′ 58.1 and 95th percentile 176.3 | Target a ratio of 2.6–3.5. Break the reflections with worn tile seams and drains. |

### Set dressing

Use one hammered copper hood, a large enamel kettle, a cook lifting noodles, at least three empty round red stools and a small group of dockworkers. Place a lamp and cup at Varga's booth. Preserve a clear path from the terminal to the quay. Check dialogue framing with the largest subtitles enabled. The courier outside is background traffic at this story beat.

## Shot 03 · Stilt Market at high tide

[![Approved concept B. Vendors line the left edge of a timber causeway, with the clinic and flooded tunnel on the right.](Reference/03-Stilt-Market.png)](Reference/03-Stilt-Market.png)

The player needs to gather information about the clinic. On the approach, the market should look busy enough to disappear into. The high path and the sparking junction box should be visible before Rook commits to the boardwalk.

### Camera and routes

Start at roughly 1.65 m above the decking with a 26 mm full-frame equivalent lens. Keep the water just below the planks. Use these anchors within three percentage points of the approved frame, measured from the top left.

| Landmark | Composition and use |
| --- | --- |
| Public lane | Yellow edges lead from the bottom left toward (50%, 54%). Preserve two-way foot traffic past the fish counter and salvage stall. |
| Salt Saints clinic | Mint cross in a broken ring centered at (67%, 26%). Keep the sign visible above the crowd. Use its shape to guide players in all color modes. |
| Upper route | Stairs at the far right rise toward (91%, 25%). Keep a dry approach along the near bank, with the connection to the clinic visible above the arch. |
| Flooded shortcut | Tunnel mouth near (79%, 57%). Signal the submerged floor with the waterline, ripples and a visible depth scale. Verify that players cannot mistake it for a safe high-tide route. |
| Electrical hazard | Junction box at (92%, 74%). Show an arc hitting the water, a damaged housing and a warning symbol so hue alone never carries the warning. |

### Light and water

Use the shot 01 sampling method. For the additional mint swatch use G > 175, G > B and R < 105. Color masks can overlap. All measurements use the 1672 × 941 concept. The ranges guide the first in-engine comparison.

| Feature | Measured | Initial target |
| --- | --- | --- |
| Exposure | Median Y′ 44.1. Pixels at 200 or above occupy 2.04%. | Median 39–50. Keep bright coverage at 1.5–2.7%. |
| Vendor lighting | Orange `#E39133`, 1.05% | 0.7–1.4%. Cage lamps light faces directly under the awnings. |
| Port lighting | Cyan `#54CED4`, 0.87% | 0.6–1.2%. Use a cool work light on the salvage display and tunnel fixtures. |
| Clinic and algae | Mint `#40D0BF`, 0.61% | 0.4–0.8%. Repeat the clinic glow in the water, with smaller points of light at the waterline. |
| Haze under the viaduct | (748, 140)–(973, 354), median `#20474A`, Y′ standard deviation 29.0 | Aim for 24–34. The suspended cargo must read against the mist. |
| Floodwater | (1019, 649)–(1383, 909), median Y′ 37.0 and 95th percentile 198.3 | Aim for a ratio of 4.6–6.1. Break reflections with rain rings and the wakes of moored boats. |
| Walking surface | (527, 717)–(837, 930), median Y′ 51.0 and 95th percentile 160.6 | Aim for a ratio of 2.7–3.6. Keep the grain, cross seams and edge paint visible. |

### Set dressing and tide continuity

Stage two distinct foreground vendors, at least three receding awnings, one moored workboat, a hanging cargo load and a dozen or more people across the public lane and raised gallery. Leave gaps for the player to pass.

For the future low-tide state, keep this camera, the clinic, the stairs and the arch fixed. Retract the stalls, thin the crowd, expose the tunnel floor and show wet silt on the piers. Check the player's escape from the lower path during a tide change. Only the high-tide concept is approved.

## Shot 04 · Skybridge Vista

[![A rooftop bridge leading to a garden on the left, high above the port and the lights of the Drowned Tier](Reference/04-Skybridge-Vista.png)](Reference/04-Skybridge-Vista.png)

A player on the run should be able to find the garden gate before looking down. A player who stops at the right rail should recognize the clock, the noodle bar's stretch of quay and the clinic. Place all three in the same district so the panorama helps navigation on the way back.

### Framing the drop

Use a standing first-person camera close to the right rail. The original is 1610 × 977 px. A centered 16:9 view at the same width takes about 36 pixels off each of the top and bottom edges. Preserve the original PNG and compose the real camera using the last column below. Positions are percentages from the top left. Allow three percentage points of drift.

| Landmark | Original | Widescreen |
| --- | --- | --- |
| Magenta garden gate | (23, 31) | (23, 30) |
| Clock | (65, 31) | (65, 30) |
| Lantern Row quay | (67, 53) | (67, 53) |
| Clinic cross | (81, 68) | (81, 70) |
| Drone | (88, 8) | (88, 5) |

Keep the drone silhouette and its searchlight visible during movement. Lower its flight path if camera motion clips it. Leave the corridor between the yellow deck lines open. The closed gate needs a readable way through or around it in the chase, with a visible approach to the service box on the left.

### Lighting and materials

Measurements use the full original image. For a 16:9 comparison, subtract 35.7 px from vertical sample coordinates before scaling the central 1610 × 905.6 area to the capture.

| Feature | Measured | Initial target |
| --- | --- | --- |
| Exposure | Median Y′ 50.9, bright coverage 1.01% | Median 45–57. Keep 0.7–1.5% at 200 or above. |
| Lamps and gate | Orange `#EA8631`, 1.81%. Magenta `#E93094`, 0.28% | Orange 1.4–2.3%, magenta 0.15–0.45%. Lead the eye from the deck to the gate. |
| Lower tiers | Cyan `#59B8CD`, 0.39%. Mint `#38D0C1`, 0.10% | Cyan 0.25–0.55%, mint 0.05–0.18%. Keep the tide gauge distinct from the smaller clinic cross. |
| Harbor haze | (953, 188)–(1327, 338), median `#335A6C`, Y′ standard deviation 28.1 | Aim for 23–33. Preserve the clock silhouette while the cranes fade into rain. |
| Bridge deck | (236, 591)–(512, 858), median Y′ 51.9, 95th percentile 184.4 | Aim for a ratio of 3.0–4.2. Keep the drain and tread texture visible through the streaks of reflected light. |

### Set dressing

Use one wall box, two prominent caged lamps, a pair of heavy truss uprights, one run of overhead cables, a torn streamer and a row of planters above the gate. Leave the long right sightline clear of solid panels. At least three layers of lights should read between the player and the water. Check the run at sprint speed as well as from the still camera.

## Shot 05 · Salt Saints clinic

[![The Warden Drone Prime patrols a double-height ambulance hall, with Doc Teo beside the case and a gallery above.](Reference/05-Salt-Saints-Clinic.png)](Reference/05-Salt-Saints-Clinic.png)

From the entrance, the player should understand who guards the case, who might help and where to move. Frame the case between the drone and Teo. Leave a clear sightline past the central station to the lift, with the same broken-ring clinic symbol seen from Stilt Market.

### Routes and framing

Start on the entry landing, one short flight above the floor, with a standing camera and a 24 mm full-frame equivalent lens. Check these positions within three percentage points of the reference frame.

| Landmark | Screen position and use |
| --- | --- |
| Warden Drone Prime | Amber eye near (36%, 32%). The lift fans silhouette against the windows. Keep the optical unit, shield and exposed core visually distinct in play. |
| Case and Teo | Seal at (55%, 54%) and Teo's face at (64%, 44%). Stage the conversation from the right of the station so Rook can see both. |
| Left bays | An aisle at 25–38% across leads behind three curtains. Use curtains to break sightlines. Reserve ballistic cover for hard cases and the treatment island. |
| Terminal and cable | Panel at (85%, 44%) above a visible arc at (86%, 63%). Let the player read the hazard before entering the puddle. |
| Gallery and exit | Right stairs lead to a gallery above the terminal. The cross at (43%, 21%) marks the lift. Keep a route behind the station and another behind the curtains. |

### Light and surface checks

Use the 1672 × 941 SDR sampling method from shot 01. Keep the brightest warm points on the task light, seal and drone optic. Sunburst emblems on the curtains and coat should identify the Salt Saints even with color filters on.

| Feature | Measured | Initial target |
| --- | --- | --- |
| Exposure | Median Y′ 48.7, bright coverage 1.22% | Median 43–55. Keep 0.8–1.7% at 200 or above. |
| Warm fixtures | Orange `#DE923B`, 0.77% | 0.5–1.1%. Separate the case from the cabinet with a horizontal amber seal and raised carry handle. |
| Clinical lighting | Cyan `#61BCD3`, 0.25%. Mint `#3FC0AC`, 0.11% | Aim for 0.15–0.4% cyan and 0.05–0.2% mint. Reserve the cross for the exit. |
| Haze below the pendant | (523, 42)–(685, 190), median `#353E38`, Y′ standard deviation 30.8 | Aim for 26–36. Confine the strongest shafts to the vault above the sightlines. |
| Side passage | (1205, 381)–(1387, 580), median Y′ 38.3 | Aim for 32–45. Preserve the darker path under the gallery. |
| Damp tiles | (429, 646)–(614, 866), median Y′ 82.0, 95th percentile 177.4 | Aim for a ratio of 1.8–2.6. Use the drain, boot prints and seams to break the reflection. |

### Encounter dressing

Stage one hovering drone, one doctor, one locked case, an articulated surgical lamp, three screened bays, a pair of entry cases, one wall terminal and one live cable. Keep the floor between the entry and island clear for a direct approach. During blockout, verify that avoiding the drone is possible without relying on a curtain to stop gunfire. Check that the case remains accessible after sparing, recruiting or losing Teo.

## Shot 06 · Hands, weapon and Halo

The owner approved both states. The weapon and location differ to show two gameplay situations. Switching the scan on should preserve the player's current weapon, camera and surroundings.

### 06A · Travel

[![Gloved hands holding the Sparrow below a clear view of the rooftop escape route](Reference/06A-Halo.png)](Reference/06A-Halo.png)

Use shot 04 for the bridge fixtures, structures and skyline. The Sparrow's pale slide and cyan sights should separate from the port lights without covering the garden gate. Show the gloved support hand nested against the shooting hand. Keep the muzzle below the aim point. Allow the sleeve to pick up sodium light from the left.

### 06B · Scan

[![Rattle in the foreground and a Warden marked at 18 m above the high-tide market](Reference/06B-Halo.png)](Reference/06B-Halo.png)

Preserve the boardwalk, green clinic cross, tunnel and stairs from shot 03. Frame the Warden around (78%, 45%). Keep the range label clear of the drone's body. The two cyan chevrons at (43%, 68%) belong to Lull's Murmur. Only draw them while route guidance is active. The screen-space and weapon counters both show 24 rounds. Drive both from the same magazine state.

### Interface layout

| Area | Target |
| --- | --- |
| Center | Lock the reticle to the actual aim point. Use (50%, 50%) for a centered camera. The travel concept's dot is slightly high at about 46% down. Correct this in UI implementation. |
| Lower left | Show health, Bandwidth and Lull Charges together. Use a plus, waveform and filled or outlined diamonds. The two images illustrate 92 health, 68 Bandwidth and two of three charges. |
| Lower right | Keep weapon name, loaded count and reserve inside the safe area. The two examples show Sparrow 12 / 48 and Rattle 24 / 96. These are illustrative values. |
| Top center | Compass, tide direction and one active Heat segment of three. Keep the wave and arrow for tide, and use one consistent Heat shape across both states. |
| Scan only | Use open brackets, a name and distance for the selected target. Reserve the lower middle for subtitles. Preserve a clear silhouette when the target moves. |

At 100% UI scale, aim for a maximum of 25% of the width for the left cluster and 15% for the right. Keep the top strip under 10% of frame height. Test at 80% and 150% with large subtitles, controller prompts, high-contrast and color vision modes. Stabilize the position of persistent indicators when toggling scan. The illustrations vary slightly in shape and spacing. Use game state for all numeric readouts and bar lengths.

### Display measurements

Measure full 1672 × 941 images with the overlays visible. Use the swatch masks from shot 01. The exposure and contrast values below are comparisons for the initial SDR pass.

| Region | Travel | Scan |
| --- | --- | --- |
| Exposure | Median Y′ 47.7, 1.30% at 200 or above | Median Y′ 44.3, 2.25% at 200 or above |
| Warm and cool light | Orange `#F0892D` at 1.79%, cyan `#3FC1D8` at 0.45% | Orange `#E6902B` at 1.37%, cyan `#49D6D8` at 0.58% |
| Haze | (953, 188)–(1327, 338), Y′ standard deviation 29.0 | (748, 140)–(973, 354), Y′ standard deviation 27.2 |
| Deck reflections | (236, 591)–(512, 810), 95th percentile / median 3.74 | (527, 717)–(737, 870), 95th percentile / median 3.24 |

Start within five luma levels of each median and haze reading, half a percentage point of bright coverage and 0.5 of each reflection ratio. Use the light sources and prop counts from the corresponding environment shot. In scan mode add a single target, one label and two hints in the walking lane. Keep checking the sparking power box through movement and recoil.
