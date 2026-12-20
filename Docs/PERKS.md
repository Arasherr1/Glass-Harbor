# Glass Harbor · proposed phone perks

**For owner review under [section 4.8](GDD.md#48-implants-and-skills).** The current game awards background and level bonuses automatically. This proposal adds player choice without adding a combat button. It is separate from the live rules.

## What the player would see

Open **Menu → Journal → Skills**. Choose Ghost, Breacher or Wire. Tap a perk to compare its effect, then confirm or go back. Allow one free reset at the Kettle & Static terminal. Show the full cost, current and resulting values, and any prerequisites before confirmation. Keep 48 px minimum touch targets and one column in short landscape windows. Spending points pauses the game. An incoming call must leave either a complete purchase or the unspent point.

Each background grants its first perk at the bar. Every 250 XP grants one point, up to eight earned points. With 750 XP a courier could own four perks including the starting one. The first row of each tree is open to anyone. Rows 2–3 need one perk in that tree, rows 4–5 need two and row 6 needs three. One point buys one perk. Tree rank equals the number owned. A rank-two dialogue option may replace a generic question, keeping the four-choice limit. Keep a route to every ending without spending points.

| Rank in list | Ghost · Tide-runner | Breacher · Dock Union | Wire · Net Cadet |
| --- | --- | --- | --- |
| 1 | **Soft soles** reduce footstep noise by 30% and visual detection gain by 15%. | **Dock plates** give 15 armor when recruited and increase weapon damage by 15%. | **Short circuit** reduces hack cost by 20% and increases upload speed by 30%. |
| 2 | **Sleeper** changes a rear takedown on a human into a non-lethal knockout for the encounter. **Use** reads **Subdue**. | **Quick hands** cut reload time by 20% on a magazine change with rounds remaining. | **Mask** prevents Heat from hacking Meridian devices. Witnesses, violence, lease bypasses and other traces still count. |
| 3 | **Slipstream** lets Rook move 20% faster while crouching without extra footstep noise. | **Brace** reduces aim kick by 25% while crouching. | **Long echo** keeps Ping marks visible for 12 seconds instead of eight. |
| 4 | **Quiet landing** silences a safe landing when the player holds crouch. Fall damage stays unchanged. | **Breakwater** restores ten armor on a hostile armor break at most once every ten seconds. | **Reclaim** returns half of a hack’s cost after an interrupted upload, at most once every ten seconds. |
| 5 | **Cold trail** trims three seconds from a search after Rook breaks line of sight. | **Contact** restores five Bandwidth on a blade hit at most once per second. | **Cross talk** lets Blind jump to one eligible combatant within four metres of the target at half duration. |
| 6 | **Vanishing act** delays a shared alarm by three seconds once per encounter. The observer can still attack. | **Last shift** leaves one HP on an otherwise fatal hit, once per checkpoint. Save the spent charge. | **Brownout** makes the first successful machine hack in an encounter cost zero. It still takes time and requires line of sight. |

## Decisions and checks before implementation

- The current level-five bonus applies all three specializations. This proposal replaces it with chosen perks. At 1,000 XP that is four earned perks plus the starting perk. Keep implants, mods, equipment, dialogue history and faction scores independent of a reset.
- The current Net Cadet trace exemption begins at 250 XP and affects more than hacks. Under this proposal Mask would be available at 250 XP for a Net Cadet. It would have a narrower effect and would also be available to other paths. Show existing players these differences before migrating saves.
- When importing an older save, offer a preview of the background perk and earned points, preserve a backup and require confirmation. Refuse duplicate perks and invalid rank or point totals. Persist encounter cooldowns so reloading cannot reset them.
- Verify the three backgrounds at 0, 249, 250, 750, 1,000 and 2,000 XP. Check that a non-lethal takedown avoids kill penalties, that Mask applies only to the named devices, and that defense waves still work when hostiles are unconscious. Test both hands with enlarged text on the two [validation phones](MOBILE.md#device-protocol).
