"""Explicit opt-in engines. Run only on trusted source trees and tools."""
import os
from pathlib import Path
import subprocess
import tempfile


def evaluator(tree, symbol, prefix, conf, serialize):
    if prefix != 'CONFIG_':
        raise ValueError('Replay supports CONFIG_ symbols only')
    if not tree.is_file():
        raise ValueError('Missing root Kconfig')
    name = symbol[len(prefix):]
    if conf:
        conf = conf.resolve(strict=True)

    def evaluate(values):
        with tempfile.TemporaryDirectory(prefix='config-trace-') as temp:
            out = Path(temp).resolve()
            cfg = out / '.config'
            cfg.write_text(serialize(values), encoding='utf8')
            if conf:
                env = dict(os.environ, srctree=str(tree.parent), CONFIG_=prefix,
                           KCONFIG_CONFIG=str(cfg), KCONFIG_AUTOCONFIG=str(out/'auto.conf'),
                           KCONFIG_AUTOHEADER=str(out/'autoconf.h'), KCONFIG_TRISTATE=str(out/'tristate.conf'),
                           KCONFIG_RUSTCCFG=str(out/'rustc_cfg'), KCONFIG_OVERWRITECONFIG='1')
                try:
                    subprocess.run([str(conf), '--olddefconfig', str(tree)], env=env,
                                   cwd=temp, timeout=90, check=True, capture_output=True)
                except subprocess.SubprocessError as e:
                    raise RuntimeError('conf failed. Verify ARCH, SRCARCH, source tree and build environment.') from e
                from kconfig_trace import read, last
                return dict(engine='conf', value=last(read(cfg, prefix)).get(symbol))
            import kconfiglib as k
            if os.environ.get('CONFIG_',prefix) != prefix:
                raise ValueError('Unexpected CONFIG_ environment prefix')
            old = os.environ.get('srctree')
            os.environ['srctree'] = str(tree.parent)
            try:
                config = k.Kconfig(str(tree), warn_to_stderr=False)
                config.load_config(str(cfg))
                sym = config.syms.get(name)
                if not sym or not sym.nodes:
                    raise ValueError('Symbol not defined in this tree')
                value = sym.str_value
                if sym.type == k.STRING:
                    value = '"' + k.escape(value) + '"'
                return dict(engine='Kconfiglib', value=value, visibility=k.TRI_TO_STR[sym.visibility],
                            direct=k.expr_str(sym.direct_dep), warnings=len(config.warnings))
            except k.KconfigError as error:
                raise ValueError(f'Kconfiglib could not evaluate the source tree: {error}') from error
            finally:
                if old is None:
                    del os.environ['srctree']
                else:
                    os.environ['srctree'] = old
    return evaluate
