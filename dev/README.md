# ⚠️ IMPORTANT SECURITY WARNING

**The development benchmark requires access to `java.lang.System`, which KubeJS blocks by default for security reasons.**

Enabling access requires modifying `kubejs.classfilter.txt` inside the KubeJS JAR to allow this Java class.

**This is dangerous and should only be done in a controlled development environment.**

- Never enable this in a production environment.
- Never distribute a KubeJS installation or modpack with this permission enabled.
- Never leave this permission enabled after development or benchmarking is finished.
- Restore the original KubeJS JAR after testing.

Exposing `java.lang.System` gives scripts access to functionality that KubeJS deliberately restricts. Only enable it if you understand the security implications.

The production version of this script does not require this modification.

# Development Version

This directory contains the development version of the KubeJS Compressed Mob Name Repair script.

It includes the same entity-name repair logic as the production version, along with additional benchmarking and diagnostic tools used during development and testing.

**This version is intended for development and testing. For normal use, install the production version from the repository root.**

## Additional Features

### Performance Benchmark

The development script includes a benchmark that measures the execution time of the `EntityJoinLevelEvent` handler.

It tracks statistics separately for client-side and server-side execution:

- **Count:** Number of event handler invocations.
- **Total:** Accumulated execution time.
- **Average:** Average execution time per invocation.
- **Min:** Minimum recorded execution time.
- **Max:** Maximum recorded execution time.

All execution times are measured using `System.nanoTime()`.

The benchmark measures the complete event handler execution time, including early returns. It therefore represents elapsed handler time rather than pure CPU time.

### Repair and Error Counters

The script maintains two sets of diagnostic counters:

- **Lifetime counters:** Total number of repaired entities and errors since the script was loaded.
- **Measurement-window counters:** Number of repairs and errors since the last benchmark reset.

These counters are global rather than separated by client and server.

The measurement-window counters run continuously during normal gameplay. They are reset when using the benchmark reset command and after the warmup phase of a new benchmark run.

## Benchmark Setup

The benchmark requires `java.lang.System` to be accessible through KubeJS.

1. Locate your installed KubeJS JAR.
2. Open the JAR using an archive manager.
3. Locate `kubejs.classfilter.txt`.
4. Add `java.lang.System` to the allowed class entries.
5. Save the modified JAR.
6. Start the game/server and verify that the benchmark can load the class.

The development script uses:

```javascript
const System = Java.loadClass('java.lang.System')
```

This is used for `System.nanoTime()` measurements.

**After benchmarking, restore the original KubeJS JAR or remove the added permission and restart the game/server.**

Do not use a modified KubeJS JAR with this permission enabled in a public server or distributed modpack.

## Commands

| Command | Description |
|---|---|
| `/bench_spawns` | Starts a controlled spawn benchmark. |
| `/bench_stats` | Displays the current benchmark statistics and diagnostic counters. |
| `/bench_reset` | Resets the measurement-window statistics and counters. |

### Controlled Spawn Benchmark

`/bench_spawns` creates a controlled workload by spawning test entities.

The benchmark first performs a warmup phase, allowing initial class loading and other one-time operations to settle. It then resets the measurement-window statistics and begins collecting results.

The controlled workload makes it easier to compare changes to the script under repeatable conditions.

For more targeted testing, deliberately broken entities can also be introduced to measure repair performance and verify that the repair logic behaves as expected.

**Important:** The event handler continues collecting statistics during normal gameplay. Naturally spawned entities and entities added by other mods are also counted if they join during the measurement window.

For reliable comparisons, disable natural mob spawning and patrol spawning during benchmark runs, and avoid other sources of entity additions where possible.

## Testing Recommendations

The benchmark can be used to test several aspects of the script:

- **Normal execution:** Measure the overhead of processing entities that are already in the correct state.
- **Repair performance:** Introduce entities with deliberately nested compressed-name wrappers and measure the cost of repairing them.
- **Idempotence:** Verify that correctly compressed and uncompressed entities do not require repeated repairs.
- **Error handling:** Test controlled failure cases and verify that errors are recorded without disrupting entity loading.

When comparing script changes, use the same environment, entity workload, and test conditions.

## Notes

- Client and server statistics are collected separately because their event handlers execute in separate environments.
- Timing measurements are wall-clock elapsed time and can be affected by scheduling, garbage collection, and other system activity.
- Benchmark results should be treated as comparative measurements rather than absolute performance guarantees.

## License

This development version is distributed under the MIT License. See the repository's [LICENSE]([LICENSE](../LICENSE)) file.