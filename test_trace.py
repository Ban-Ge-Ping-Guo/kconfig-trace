from pathlib import Path
import unittest
import tempfile
import subprocess
import sys
import os
import importlib.util
from kconfig_trace import read, trace, lines_for
from replay import evaluator

root = Path(__file__).parent.resolve() / 'examples'


def load(file):
    return (file, read(root/file, 'CONFIG_'))


class TraceTests(unittest.TestCase):
    def test_no_history(self):
        r = trace('CONFIG_SCOPE', [], load('final.config')[1])
        self.assertIsNone(r['requested'])
        self.assertEqual(r['observed'], 'm')
        self.assertNotIn('replay', r)

    def test_empty_fragment_replays_but_final_alone_does_not(self):
        """A deliberate empty baseline still has tree defaults."""
        calls = []
        def defaults(values):
            calls.append(values)
            return {'engine': 'demo', 'value': 'y'}
        r = trace('CONFIG_SAFE', [('empty', [])], evaluate=defaults)
        self.assertEqual(r['replay']['value'], 'y')
        self.assertIsNone(r['requested'])
        final_only = trace('CONFIG_SAFE', [], [('CONFIG_SAFE', 'n', 1)], defaults)
        self.assertNotIn('replay', final_only)
        self.assertEqual(calls, [{}])

    @unittest.skipUnless(importlib.util.find_spec('kconfiglib'), 'Optional Kconfiglib engine')
    def test_default_and_missing_source_in_external_tree(self):
        with tempfile.TemporaryDirectory() as work:
            directory = Path(work)
            tree, config = directory/'Kconfig', directory/'empty.config'
            tree.write_text('config SAFE\n    bool "SAFE"\n    default y\n', encoding='utf8')
            config.write_text('# intentionally empty\n', encoding='utf8')
            solver = evaluator(tree, 'CONFIG_SAFE', 'CONFIG_', None, lines_for)
            result = trace('CONFIG_SAFE', [('empty', read(config, 'CONFIG_'))], evaluate=solver)
            self.assertEqual(result['replay']['value'], 'y')
            tree.write_text('source "missing-board-dir/unknown.config"\n', encoding='utf8')
            # Exercise the CLI boundary. A failed parse can hold a file handle in
            # Kconfiglib's exception frames until the interpreter exits on Windows.
            result = subprocess.run([
                sys.executable, '-B', str(root.parent/'kconfig_trace.py'), 'SAFE',
                str(config), '--tree', str(tree), '--kconfiglib'
            ], capture_output=True)
            self.assertEqual(result.returncode, 2)
            self.assertIn(b'Kconfiglib', result.stderr)
            self.assertNotIn(b'Traceback', result.stderr)

    def test_32_assignments_allowed_but_33_only_in_text_mode(self):
        entries = [('CONFIG_SAFE', 'y', i + 1) for i in range(33)]
        def engine(values):
            return {'value': values.get('CONFIG_SAFE')}
        result = trace('CONFIG_SAFE', [('log', entries[:32])], evaluate=engine)
        self.assertEqual(len(result['events']), 32)
        with self.assertRaisesRegex(ValueError, '32'):
            trace('CONFIG_SAFE', [('log', entries)], evaluate=engine)
        self.assertEqual(len(trace('CONFIG_SAFE', [('log', entries)])['events']), 33)

    def test_repeated_write(self):
        r = trace('CONFIG_SCOPE', [load('base.config'), load('override.config')])
        self.assertEqual([e['line'] for e in r['events']], [3, 1])
        self.assertEqual(r['requested'], 'm')

    def test_unset(self):
        self.assertEqual(lines_for({'CONFIG_A':'n'}), '# CONFIG_A is not set\n')

    @unittest.skipUnless(importlib.util.find_spec('kconfiglib'), 'Optional Kconfiglib engine')
    def test_same_final_two_different_reasons(self):
        sym = 'CONFIG_SCOPE'
        solver = evaluator(root/'Kconfig', sym, 'CONFIG_', None, lines_for)
        a, b = [trace(sym, [load('base.config'),load(f)], evaluate=solver)
                for f in ['limit.config','override.config']]
        self.assertEqual([a['replay']['value'],b['replay']['value']], ['m','m'])
        self.assertEqual([a['requested'],b['requested']], ['y','m'])
        self.assertEqual([a['replay']['visibility'],b['replay']['visibility']], ['m','y'])
        self.assertEqual(b['events'][-1]['without'], 'y')

    @unittest.skipUnless(importlib.util.find_spec('kconfiglib'), 'Optional Kconfiglib engine')
    def test_choice_order_and_string_literals(self):
        entries = [('CONFIG_ONE','y',1), ('CONFIG_TWO','y',2),
                   ('CONFIG_ONE','y',3), ('CONFIG_TAG','"lab"',4)]
        for sym, expected in [('CONFIG_ONE','y'), ('CONFIG_TAG','"lab"')]:
            solver = evaluator(root/'choice.kconf', sym, 'CONFIG_', None, lines_for)
            r = trace(sym, [('base',entries)], evaluate=solver)
            self.assertEqual(r['replay']['value'], expected)

    @unittest.skipUnless(os.environ.get('KCONFIG_TRACE_CONF'), 'Supply a trusted native conf binary')
    def test_native_conf(self):
        sym = 'CONFIG_SCOPE'
        solver = evaluator(root/'Kconfig', sym, 'CONFIG_', Path(os.environ['KCONFIG_TRACE_CONF']), lines_for)
        for fragment, request, without in [('limit.config', 'y', 'n'), ('override.config', 'm', 'y')]:
            r = trace(sym, [load('base.config'), load(fragment)], evaluate=solver)
            self.assertEqual(r['replay']['value'], 'm')
            self.assertEqual(r['requested'], request)
            self.assertEqual(r['events'][-1]['without'], without)
