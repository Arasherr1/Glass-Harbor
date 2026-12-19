# Shot 01 · Lantern Row at night

[![Approved concept B, with stairs on the left and Kettle & Static on the right](Reference/01-Lantern-Row.png)](Reference/01-Lantern-Row.png)

The player should see where to eat, how to descend and where to read the tide in the first few seconds. The overhead walkway should suggest another route before the player looks up.

## Camera and landmarks

The reference measures 1672 × 941 px. Start with a 16:9 camera at 1.65 m, a 28 mm full-frame equivalent lens (about 65° horizontal field of view) and a level horizon. These are proposed camera settings. Match the shot without changing the player's chosen FOV during gameplay.

For review, capture the same spot without the HUD. Measure coordinates from the top left. Allow about three percentage points of drift per axis.

| Feature | Frame target |
| --- | --- |
| Clock face | Center at 31% across and 26% down. Leave a visible gap between the clock face and bridge. |
| Cyan tide gauge | Center at 31% across, spanning 32–48% down. Keep the active waterline visible above the tarp. |
| Skybridge | Span the left 60% of the top fifth. Silhouettes and warm strips reveal the usable walkway. |
| Kettle & Static | Name and steam icon in the upper right, 66–91% across and 14–40% down. Keep all letters legible. |
| Wayfinding | Aim the walk toward 47% across and 60% down. Keep 44–60% across the bottom third clear of fixed props. Preserve the stairs on the left. |

## Color, light and weather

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

## Set dressing and movement

- **Port edge.** Keep one chained bollard in the foreground, a stair rail, a tarp with one heater and three workers, and three distant cranes.
- **Bar edge.** Include the entrance ramp, about four visible stools, a cluster of cases and netted buoys. Make the wall's flood marks agree with the tower scale.
- **Center.** Place one courier in the middle distance. Let people cross the route without blocking it. Check that the stairs, counter entrance and tower remain visible when crowds change.

Use this shot as a review reference only. Shots 02–06 remain open.
