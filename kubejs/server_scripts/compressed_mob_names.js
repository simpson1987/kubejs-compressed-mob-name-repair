/**
 * Compressed Mob Name Repair — Development Version
 *
 * Original script: Rick Hinfelaar
 * Revised version: simpson1987
 *
 * Copyright (c) 2026 RickHinfelaar (original script)
 * Copyright (c) 2026 simpson1987 (revised version)
 *
 * Licensed under the MIT License.
 * See LICENSE in the repository root for the full license text.
 *
 * Repository: https://github.com/simpson1987/kubejs-compressed-mob-name-repair
 *
 * Original script developed for Just Sky Things:
 * https://www.curseforge.com/minecraft/modpacks/just-sky-things
 *
 * Repairs compressed mob names and keeps each mob's visible name
 * consistent with its actual Ex Compressum compression state.
 */
// Reports #16 (kicked on join: "Failed to decode packet clientbound/minecraft:set_entity_data").
// Ex Compressum 21.1.16.0 renames a compressed mob to "Compressed <getName()>" and keeps its
// "already rolled" flag in Balm data. Balm 21.0.68 on NeoForge hands back an unattached tag while
// an entity has no BalmData yet, so that flag is never saved: every time the mob loads it rolls
// again and its name is wrapped once more. Past about
// 256 wraps the client refuses the name (NBT depth over 512) and the server overflows reading it.
// The original workaround was written the modpack Just Sky Things from RicksCreations Reports #16
// (https://github.com/RickHinfelaar/JustSkyThings-Reports/issues/16), where repeated compressed-name
// wrapping could eventually make entity data too deeply nested for the client/server to decode.
// Ex Compressum 21.1.16.0 stores its "already rolled" state in Balm's persistent entity data.
// With Balm 21.0.68 on NeoForge, that data can initially be returned as an unattached tag, so the
// marker is not persisted unless Balm's getter is called again to materialize it on the entity.
//
// This revision reconciles the visible custom name with Ex Compressum's persistent Compressed flag,
// rather than blindly removing wrappers. It is safe when compressed mobs are disabled as well:
// entities without a compression marker/wrapper are left alone. It also repairs stale or nested
// wrappers and is idempotent once the name matches the stored compression state.
//
// Compressed mobs are currently disabled in config/excompressum-common.toml in this pack. The script
// still keeps names and persistent compression state consistent if the feature is enabled later.

var $JstJoinLevel = Java.loadClass('net.neoforged.neoforge.event.entity.EntityJoinLevelEvent')
var $JstJoinPriority = Java.loadClass('net.neoforged.bus.api.EventPriority')
var $JstNameComponent = Java.loadClass('net.minecraft.network.chat.Component')
var $JstTranslatable = Java.loadClass('net.minecraft.network.chat.contents.TranslatableContents')
var $JstBalm = Java.loadClass('net.blay09.mods.balm.api.Balm')
var $JstMob = Java.loadClass('net.minecraft.world.entity.Mob')
// Ex Compressum's translation key for the visible "Compressed <mob name>" name wrapper.
var JST_COMPRESSED_KEY = 'tooltip.excompressum.compressed_mob'

// Lifetime diagnostics
var jstCompressedFixed = 0

// KubeJS Rhino hides getClass() on Java objects ("Cannot find function getClass"), so the type
// check must be instanceof. A throw here crashes the server on every named entity that loads.
function jstTranslatableKey(component) {
    var contents = component.getContents()
    if (!(contents instanceof $JstTranslatable)) return null
    return String(contents.getKey())
}

// Read the actual compression state from Balm's persistent entity data. This marker is the
// source of truth; the custom name alone cannot reliably tell whether a mob is compressed.
function jstCompressionState(entity) {
    var data = $JstBalm.hooks().getPersistentData(entity)
    var exData = data.getCompound('excompressum')

    return exData.getBoolean('Compressed')
}

// Remove all nested Ex Compressum name wrappers, returning the underlying name and the number
// of wrappers found. The layer count lets the repair function distinguish correct state from
// missing or duplicated wrappers without rebuilding names unnecessarily.
function jstUnwrapCompressedName(name) {
    var current = name
    var layers = 0

    while (current != null && jstTranslatableKey(current) == JST_COMPRESSED_KEY) {
        layers++

        var args = current.getContents().getArgs()
        var first = args.length > 0 ? args[0] : null
        // Plain text arguments (a name tag like "Fluffy") load back as strings, not components.
        if (first == null) current = null
        else if (first.getContents != undefined) current = first
        else current = $JstNameComponent.literal(String(first))
    }

    return {
        name: current,
        layers: layers
    }
}

// Translation key of the entity's type ("entity.minecraft.chicken"). In KubeJS, entity.getType()
// is the id string ("minecraft:chicken"), not the vanilla EntityType (Reports #18: calling
// getDescriptionId() on it crashed 3.5.3). Built from the id the way vanilla does.
function jstTypeDescriptionId(entity) {
    var type = entity.getType()
    if (type != null && typeof type.getDescriptionId === 'function') return String(type.getDescriptionId())
    var id = String(type)
    var sep = id.indexOf(':')
    if (sep < 0) return 'entity.minecraft.' + id
    return 'entity.' + id.substring(0, sep) + '.' + id.substring(sep + 1)
}

// Make the displayed name agree with Balm's compression marker:
// - compressed: exactly one Ex Compressum wrapper, visible to players;
// - uncompressed: no Ex Compressum wrapper;
// - already correct: return without touching the entity.
// When removing a wrapper, restore the default translatable entity name as no custom name if
// that was the wrapped base name. Otherwise preserve the underlying player/custom name.
function jstRepairCompressedName(entity) {
    var compressed = jstCompressionState(entity)
    var name = entity.getCustomName()

    if (!compressed && name == null) return

    var result = jstUnwrapCompressedName(name)

    // Already in the correct state.
    if (compressed && result.layers == 1) return
    if (!compressed && result.layers == 0) return

    var base = result.name
    var typeKey = jstTypeDescriptionId(entity)

    if (compressed) {
        if (base == null) {
            base = $JstNameComponent.translatable(typeKey)
        }
        entity.setCustomName(
            $JstNameComponent.translatable(JST_COMPRESSED_KEY, base)
        )
        entity.setCustomNameVisible(true)
    } else {
        if (base == null || jstTranslatableKey(base) == typeKey) {
            entity.setCustomName(null)
            entity.setCustomNameVisible(false)
        } else {
            entity.setCustomName(base)
        }
    }

    jstCompressedFixed++

    if (jstCompressedFixed <= 5 || jstCompressedFixed % 100 == 0) {
        console.info('[JST] Repaired compressed name on ' + typeKey
            + ' (' + jstCompressedFixed + ' so far)')
    }
}

// Lifetime error counter. This handler runs during entity/chunk loading; an uncaught exception
// can disrupt world ticking, so a failed repair is logged and the entity is allowed to load as-is.
var jstCompressedErrors = 0

function jstLogCompressedError(e) {
    jstCompressedErrors++

    if (jstCompressedErrors <= 5) {
        console.error('[JST] compressed_mob_names could not repair an entity: ' + e)
    }
}


// LOWEST priority runs this reconciliation late in the event's handler sequence, after other
// mods/scripts (including Ex Compressum) have had an opportunity to update the entity's state.
// The event occurs synchronously during entity addition, before initial client tracking/data sync.
NativeEvents.onEvent($JstJoinPriority.LOWEST, $JstJoinLevel, function (event) {
    try {
        if (event.getLevel().isClientSide()) return
        var entity = event.getEntity()
        // Only repair living Mob entities on the logical server. Items, projectiles, XP orbs,
        // other non-mob entities, dead entities, and the client-side event need no name repair.
        if (!entity.isAlive()) return;
        if (!(entity instanceof $JstMob)) return;

        jstRepairCompressedName(entity)
    } catch (e) {
        jstLogCompressedError(e)
    }
})
