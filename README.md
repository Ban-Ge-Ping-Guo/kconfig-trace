# Kconfig Trace

After downloading and extracting the repository, open the [new workspace](studio/index.html) in your browser. Raise the BUS limit in the example and compare the model with the recorded build. Use the Python CLI for a real Kconfig replay. The [original interface](index.html) and [architecture diagram](studio/architecture.html) also open locally.

[中文说明](README.zh-CN.md) · Follow one symbol from a base configuration through ordered fragments. Compare the requested value, a recorded build result and an independent replay. Try two paths to `CONFIG_SCOPE=m` and see which line can actually change the outcome.

![kconfig-trace in the browser](docs/preview.jpg)

## Start in the browser

Open `index.html`. The first two examples contain Kconfiglib results on a small synthetic tree. The third deliberately supplies only the final value. Import ordered text fragments and the final `.config` to inspect explicit writes, reorder fragments or load a CLI-generated JSON report for dependency and omission evidence.

## CLI

Python 3.8+ works without dependencies for text traces. Use a new output path. Example commands from the repository root:

```sh
python3 kconfig_trace.py SCOPE examples/base.config examples/override.config --final examples/final.config
python3 kconfig_trace.py BR2_TOOLCHAIN --prefix BR2_ --final path/to/buildroot.config
```

To evaluate the included Kconfig, install the optional dependency in an isolated environment:

```sh
python3 -m pip install -r requirements-optional.txt
python3 kconfig_trace.py SCOPE examples/base.config examples/limit.config --tree examples/Kconfig --kconfiglib --final examples/limited-final.config --output limited.json
python3 kconfig_trace.py SCOPE examples/base.config examples/override.config --tree examples/Kconfig --kconfiglib --final examples/final.config --output overridden.json
```

The limit case requests y, but the bus is modular. The override case requests m in the final fragment, and omitting that assignment restores y. The result of removing one line is conditional on keeping all other inputs fixed.

An explicitly supplied empty defconfig (or one containing only comments) is a valid baseline. With an engine selected, this evaluates the tree defaults. The symbol may have no explicit writes and still acquire a value. In contrast, supplying only `--final` never replays a build. The report preserves the observed value without attributing it to a write. A missing sourced file or invalid tree is reported as a CLI error.

### Native Linux engine

Use a matching, already built `scripts/kconfig/conf` with a complete, **trusted** source tree. Inherit the same toolchain, ARCH, SRCARCH and other architecture-specific variables used by the original build. For example, with paths set in the shell:

```sh
python3 kconfig_trace.py "$SYMBOL" "$BASE_CONFIG" "$OVERLAY" --tree "$SOURCE/Kconfig" --conf "$BUILD/scripts/kconfig/conf" --final "$BUILD/.config" --output replay.json
```

The native adapter runs `--olddefconfig` in a temporary working directory. It does not invoke make or modify the supplied fragments. Some source trees depend on generated files, custom merge scripts or paths relative to a particular build directory. Use the original build as the authority. Kconfig expressions can run toolchain commands, so use only trusted trees and executables. Browser-only review does not evaluate Kconfig.

## Architecture and constraints

- `kconfig_trace.py` parses explicit assignments and unsets, preserving line numbers. Last assignment wins, in final occurrence order. For each write to the selected symbol it can rebuild again with only that occurrence removed.
- `replay.py` isolates configuration outputs per replay. Kconfiglib additionally reports direct dependencies, visibility and a warning count. Native conf returns the materialized value. Replay is limited to 32 target writes and the CONFIG_ namespace.
- `src/app.js` supplies the local reader, report viewer and reorderable timeline. Browser parsing only tracks the requested key. LF, CRLF and CR line endings are accepted. The viewer checks event order, the last requested value and the structure of replay evidence. It cannot authenticate the report or infer omitted build inputs. JSON includes basenames, values and the traced symbol. Inspect these before sharing.

Use `python3 -m unittest -v`. Eight tests run with Kconfiglib installed, covering empty baselines, a missing source, the 32-write limit, mutually exclusive choices and quoted strings. Without that dependency, three Kconfiglib tests skip. A ninth test runs when `KCONFIG_TRACE_CONF` points to your trusted conf executable. The two synthetic cases were also checked with Ubuntu 20.04 kernel 5.4.0-26 generic conf under WSL. A Kconfiglib replay is a model and may differ from a specific kernel version or vendor merge policy. Future work includes build-environment manifests, native execution fixtures per kernel version and a separate Buildroot replay adapter.
