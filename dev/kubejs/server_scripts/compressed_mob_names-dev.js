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
 *
 * Development version containing additional diagnostics and benchmarking
 * functionality. Not intended for normal production use.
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

// Lifetime diagnostics, independent of the optional development benchmark below.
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
    // this is part of the benchmark instrumentation and should be removed for production.
    benchTime.repaired++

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
    // this is part of the benchmark instrumentation and should be removed for production.
    benchTime.errors++

    if (jstCompressedErrors <= 5) {
        console.error('[JST] compressed_mob_names could not repair an entity: ' + e)
    }
}


// LOWEST priority runs this reconciliation late in the event's handler sequence, after other
// mods/scripts (including Ex Compressum) have had an opportunity to update the entity's state.
// The event occurs synchronously during entity addition, before initial client tracking/data sync.
NativeEvents.onEvent($JstJoinPriority.LOWEST, $JstJoinLevel, function (event) {
    // const start and var isClient is part of the benchmark instrumentation.
    // this should be removed for production release
    const start = System.nanoTime()
    var isClient = false
    try {
        // the following code block is also part of the benchmark instrumentation,
        // this should be changed to
        // if (event.getLevel().isClientSide()) return
        if (event.getLevel().isClientSide()) {
            isClient = true
            return
        }
        var entity = event.getEntity()
        // Only repair living Mob entities on the logical server. Items, projectiles, XP orbs,
        // other non-mob entities, dead entities, and the client-side event need no name repair.
        if (!entity.isAlive()) return;
        if (!(entity instanceof $JstMob)) return;

        jstRepairCompressedName(entity)

    } catch (e) {
        jstLogCompressedError(e)
    } finally {
        // Development benchmark instrumentation: includes handler overhead and early-return paths,
        // measured as elapsed wall-clock time (not isolated CPU time). Remove this block and the
        // benchmark commands/state below from the production release if benchmarking is unwanted.
        var elapsed = System.nanoTime() - start
        if (isClient) {
            benchTime.client.totalNanos += elapsed
            benchTime.client.counted++
            if (elapsed > benchTime.client.maxNanos) {
                benchTime.client.maxNanos = elapsed
            } else if (elapsed < benchTime.client.minNanos) {
                benchTime.client.minNanos = elapsed
            }
        } else {
            benchTime.server.totalNanos += elapsed
            benchTime.server.counted++
            if (elapsed > benchTime.server.maxNanos) {
                benchTime.server.maxNanos = elapsed
            } else if (elapsed < benchTime.server.minNanos) {
                benchTime.server.minNanos = elapsed
            }
        }

    }
})

// java system library for the measurement instrumentation.
// kubejs blocks this by default since it is very dangerous to expose in production,
// for development purpose you can add this to kubejs.classfilter.txt inside the kubejs jar.
// ATTENTION!!! this is very dangerous to expose, and you should never do this in production,
// or distribute kubejs with this enabled.
const System = Java.loadClass('java.lang.System')

// Optional development-only benchmark buckets. Client and server are measured independently;
// command reset/warmup logic clears these timing windows. These counters do not replace the
// lifetime jstCompressedFixed/jstCompressedErrors diagnostics above.
var benchTime = {
    warmupActive: false,
    warmupDone: false,
    warmup: 100,

    repaired: 0,
    errors: 0,

    server: {
        counted: 0,
        totalNanos: 0,
        maxNanos: 0,
        minNanos: Infinity
    },
    client: {
        counted: 0,
        totalNanos: 0,
        maxNanos: 0,
        minNanos: Infinity
    }
}

var benchQueue = {
    active: false,
    level: null,
    pos: null,
    itemsLeft: 0,
    mobsLeft: 0
}

// Reset one side's benchmark window, including min/max sentinels.
function resetBenchBucket(bucket) {
    bucket.counted = 0
    bucket.totalNanos = 0
    bucket.maxNanos = 0
    bucket.minNanos = Infinity
}

function resetBenchCounters() {
    resetBenchBucket(benchTime.client)
    resetBenchBucket(benchTime.server)
    benchTime.repaired = 0
    benchTime.errors = 0
}

function getBenchSideDisplayMsg(side) {
    var b = benchTime[side]
    var totalMs = b.totalNanos / 1e6
    var avgMicros = b.counted > 0 ? (b.totalNanos / b.counted) / 1e3 : 0
    var minMicros = b.counted > 0 ? b.minNanos / 1e3 : 0
    var maxMicros = b.maxNanos / 1e3

    return `§a§l${side.toUpperCase()}
§7Count: §f${b.counted}
§7Total: §f${totalMs.toFixed(3)} ms
§7Average: §f${avgMicros.toFixed(2)} µs
§7Min: §f${minMicros.toFixed(2)} µs
§7Max: §f${maxMicros.toFixed(2)} µs`
}

function getBenchTimesDisplayMsg() {
    return `§6§lSpawnBench
§8----------------
${getBenchSideDisplayMsg('server')}
§8----------------
${getBenchSideDisplayMsg('client')}
§8----------------
§a§lRepaired
§7Total: §f${jstCompressedFixed}
§7Since reset: §f${benchTime.repaired}
§8----------------
§c§lErrors
§7Total: §f${jstCompressedErrors}
§7Since reset: §f${benchTime.errors}
§8----------------`
}

ServerEvents.commandRegistry(function (event) {
    var Commands = event.commands
    event.register(
        Commands.literal('bench_spawns')
            .requires(function (src) {
                return src.hasPermission(2)
            })
            .executes(function (ctx) {
                benchQueue.level = ctx.source.level
                benchQueue.pos = ctx.source.position
                benchQueue.itemsLeft = 5000
                benchQueue.mobsLeft = 5000
                benchQueue.active = true

                benchTime.warmupActive = true
                benchTime.warmup = 100

                resetBenchCounters()

                ctx.source.sendSuccess('Spawning 5,000 mobs and 5,000 items over 100 ticks...', false)
                return 1
            })
    )
})

ServerEvents.tick(function (event) {
    if (!benchQueue.active) return
    var level = benchQueue.level
    var pos = benchQueue.pos

    if (benchTime.warmupActive) {
        for (let i = 0; i < 10 && benchTime.warmup > 0; i++) {
            let item = level.createEntity('minecraft:item')
            item.setPos(pos.x(), pos.y() + 1, pos.z())
            item.item = 'minecraft:cobblestone'
            item.spawn()
            item.discard()
        }

        for (let j = 0; j < 10 && benchTime.warmup > 0; j++) {
            let mob = level.createEntity('minecraft:zombie')
            mob.setPos(pos.x(), pos.y() + 1, pos.z())
            mob.spawn()
            mob.discard()
        }
        benchTime.warmup--

        if (benchTime.warmup <= 0) {
            if (!benchTime.warmupDone) {
                benchTime.warmupDone = true
                return // Wait 1 tick for client entity packets to arrive
            }
            benchTime.warmupDone = false
            benchTime.warmupActive = false

            resetBenchCounters()
        }
        return
    }

    // 50 items + 50 zombies per tick * 100 ticks = 10,000 entities in 5 seconds
    for (let i = 0; i < 50 && benchQueue.itemsLeft > 0; i++) {
        let item = level.createEntity('minecraft:item')
        item.setPos(pos.x(), pos.y() + 1, pos.z())
        item.item = 'minecraft:cobblestone'
        item.spawn()
        item.discard()
        benchQueue.itemsLeft--
    }

    for (let j = 0; j < 50 && benchQueue.mobsLeft > 0; j++) {
        let mob = level.createEntity('minecraft:zombie')
        mob.setPos(pos.x(), pos.y() + 1, pos.z())
        mob.spawn()
        mob.discard()
        benchQueue.mobsLeft--
    }

    if (benchQueue.itemsLeft === 0 && benchQueue.mobsLeft === 0) {
        if (!benchQueue.finishing) {
            benchQueue.finishing = true
            return // Wait 1 tick for client entity packets to arrive
        }
        benchQueue.finishing = false
        benchQueue.active = false

        console.info('[Spark Bench] 10,000 entity burst finished!')
        event.server.tell('§a[Bench] Done! Spawned all entities.');
        event.server.tell(getBenchTimesDisplayMsg())

     }
})

ServerEvents.commandRegistry(function (event) {
    var Commands = event.commands

    event.register(
        Commands.literal('bench_reset')
            .requires(function (src) {
                return src.hasPermission(2)
            })
            .executes(function (ctx) {
                resetBenchCounters()
                ctx.source.sendSuccess('§e[SpawnBench] Counters cleared.', false)
                return 1
            })
    )

    event.register(
        Commands.literal('bench_stats')
            .requires(function (src) {
                return src.hasPermission(2)
            })
            .executes(function (ctx) {
                    ctx.source.sendSuccess(
                        getBenchTimesDisplayMsg(),
                        false
                    )
                return 1
            })
    )
})
