# KubeJS Compressed Mob Name Repair

A KubeJS server script that keeps entity custom names consistent with Ex Compressum's compressed-mob persistent data.

## Background

Ex Compressum marks compressed mobs using Balm persistent entity data and applies a translated custom-name wrapper to identify them.

In some circumstances, the compression marker and visible entity name can become inconsistent. This may result in missing compressed-mob names, stale compression wrappers, or repeated name modifications when entities are loaded again.
Repeated name wrapping can cause the entity's custom-name component to grow excessively large, eventually triggering a client-side packet decoding error when the entity is synchronized.

This script repairs already broken mobs and reconciles an entity's visible custom name with its actual compression state before it gets synced with the client.

The script also works around a Balm persistent-data issue in the tested version, ensuring that Ex Compressum's `Compressed` and `NoCompress` markers are properly attached to the entity's persistent data.

## Features

- Uses Ex Compressum's persistent compression marker as the source of truth.
- Ensures compressed mobs have exactly one compressed-name wrapper.
- Removes stale compressed-name wrappers from uncompressed mobs.
- Restores the entity's default translatable name when necessary.
- Preserves player-assigned custom names.
- Avoids repeatedly modifying entities that are already in the correct state.
- Handles entity type identification across KubeJS/Rhino return-type differences.
- Runs synchronously during entity addition at `LOWEST` event priority, allowing higher-priority entity-join handlers to run first.

## Requirements

- `Minecraft 1.21.1`
- `NeoForge 21.1.267`
- `kubejs-neoforge-2101.7.2-build.381`
- `balm-neoforge-1.21.1-21.0.68`
- `excompressum-neoforge-1.21.1-21.1.16.0`

The script is intended for use with the versions it has been tested against. Compatibility with other Minecraft or mod versions has not been verified.

## Installation

1. Download `compressed_mob_names.js`.
2. Place it in your KubeJS server scripts directory:

   `kubejs/server_scripts/`

3. Restart the game/server or reload scripts if supported by your environment.

## How it works

The script listens for `EntityJoinLevelEvent` and checks the entity's Ex Compressum persistent data.

It then reconciles the entity's custom name with its compression state:

- Compressed entities receive exactly one compressed-name wrapper.
- Uncompressed entities have any stale compressed-name wrappers removed.
- Existing custom names are preserved when appropriate.
- Entities already in the correct state are left unchanged.

The script is designed to be idempotent: processing an entity that is already correct should not modify its name again.

## Performance

Measured locally on an Intel Xeon E5-2650 v2 @ 2.6 GHz (2013) using the development benchmark: (modern gaming PCs will typically be much faster)
| Test Scenario | Entities | Server Avg | Client Avg |
| --- | --- | --- | --- |
| Controlled spawn test (5,000 mobs + 5,000 items over 100 ticks) | 10,000 | 27.04 µs | 9.33 µs |
| Live mob farm (~2.5 min with maxed Apotheosis Echoing spawners) | 16,934 | 27.42 µs | 11.98 µs |

Measured locally on the same dedicated server instance with chunk-loaded Apotheosis Echoing mob spawners running (actual results vary by hardware and workload):
| CPU | Release Year | Server Avg | Overhead per 100 Entities |
| --- | --- | --- | --- |
| Intel Xeon E5-2650 v2 @ 2.6 GHz | 2013 | 24.22 µs | ~2.42 ms |
| AMD Ryzen 5 7600X @ 4.7 GHz | 2022 | 6.41 µs | ~0.64 ms |

*Note: Individual maximum timings can occasionally spike due to JVM garbage collection or OS scheduling. In these tests, average handler execution time was negligible relative to normal server tick intervals.*

<details>
<summary>View my Just Sky Things base & mob farm screenshots used during the tests</summary>

| Apotheosis Spawner Stats | Running Mob Farm |
| :---: | :---: |
| ![Maxed Apotheosis spawners and mob grinder](images/spawner_stats.png) | ![running_mob_farm.png](images/running_mob_farm.png) |
| *3× maxed Apotheosis Echoing spawners + Looting 10 grinder* |*Mob farm actively running during the performance test*  |

| Geore Farm | Mystical Agriculture | Base Overview |
|:---:|:---:|:---:|
| ![geore_farm.png](images/geore_farm.png)  | ![mystical_farm.png](images/mystical_farm.png)  |  ![base overview](images/base-overview.png) |
| *Modest GeOre farm*  | *Small Mystical Agriculture Farm*  |  *Base area and chunks kept loaded during the dedicated-server test*  |

</details>

## Attribution

The original `compressed_mob_names.js` repair script was authored by the [Just Sky Things](https://www.curseforge.com/minecraft/modpacks/just-sky-things) modpack developer [Rick Hinfelaar](https://www.curseforge.com/members/rickscreations/projects) - [[GitHub]](https://github.com/RickHinfelaar).

This revised version builds upon that original script, with permission from the original author. It includes changes to compression-state reconciliation, custom-name handling, event timing, and robustness.

## License

MIT License. See [LICENSE](LICENSE).

## Related issue

[Ex Compressum issue #402](https://github.com/TwelveIterations/ExCompressum/issues/402)

[Balm issue #274](https://github.com/TwelveIterations/Balm/issues/274)
