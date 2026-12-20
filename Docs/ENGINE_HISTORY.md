# Earlier engineering targets

The owner moved Glass Harbor to mobile only on 20 December 2026. The original technical targets below document the Windows design at the previous revision. The [current phone release](../Mobile/README.md) has its own client and validation plan.

## 6. Technical targets

- Unreal Engine 5 (latest stable), Windows 64-bit, C++ for core systems, Blueprints for content glue.
- Lumen GI and reflections, Nanite, virtual shadow maps, temporal upscaling with DLSS/FSR/TSR options.
- Gameplay tuning values live in data assets. Story logic is data-driven.
- Git with Git LFS. Clear folder structure and naming convention.

**Targets (to validate on real hardware)**

| | Minimum | Recommended |
|---|---|---|
| GPU | GTX 1660 Ti / RTX 2060 class | RTX 3060 class |
| RAM | 16 GB | 16 GB |
| Storage | SSD required | SSD |
| Target | 1080p, 30 to 45 FPS, Low | 1080p, 60 FPS, Medium to High with upscaling |

Design to the **Medium preset as the baseline**. If 60 FPS on High is not reachable, ship Medium at 60.

**Stutter and hitch plan** (players hate hitches more than a low average FPS)

- Precompile shaders and use PSO precaching or a bundled PSO cache. Add a first-launch precompile step with a progress bar.
- No hitch above 50 ms during normal traversal. Test with a scripted traversal route and record hitches.
- Stream the undercroft, interiors and tide states without frame-time spikes. Astra chooses the streaming approach (level streaming or World Partition).
- Two pre-authored tide states instead of a live water simulation.
- Scalability: Low preset swaps Lumen reflections for cheaper reflections.
- Packaged build under 5 GB. Load time under 20 seconds.

**Named perf scenes:** *Perf Street* (market crowd, 40 NPCs, high tide), *Perf Combat* (six enemies, VFX, hacks), *Perf Traverse* (scripted route through all three layers).
