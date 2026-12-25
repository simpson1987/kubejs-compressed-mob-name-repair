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

## Attribution

The original `compressed_mob_names.js` repair script was authored by the [Just Sky Things](https://www.curseforge.com/minecraft/modpacks/just-sky-things) modpack developer [Rick Hinfelaar](https://www.curseforge.com/members/rickscreations/projects) - [[GitHub]](https://github.com/RickHinfelaar).

This revised version builds upon that original script, with permission from the original author. It includes changes to compression-state reconciliation, custom-name handling, event timing, and robustness.

## License

MIT License. See [LICENSE](LICENSE).

## Related issue

[Ex Compressum issue #402](https://github.com/TwelveIterations/ExCompressum/issues/402)

[Balm issue #274](https://github.com/TwelveIterations/Balm/issues/274)
