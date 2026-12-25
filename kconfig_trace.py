"""Read-only fragment tracing CLI. No Kconfig evaluation unless requested."""
import argparse
import json
from pathlib import Path
import re
import sys

SET = re.compile(r'^([a-zA-Z0-9_]+)=(.*)$')
UNSET = re.compile(r'^# ([a-zA-Z0-9_]+) is not set$')


def read(path, prefix):
    """Keep file order, including repeated assignments and explicit unsets."""
    entries = []
    for line_no, raw in enumerate(path.read_text(encoding='utf-8-sig').splitlines(), 1):
        line = raw.strip()
        match = UNSET.fullmatch(line)
        if match:
            key, value = match[1], 'n'
        else:
            match = SET.fullmatch(line)
            if not match:
                if line and not line.startswith('#'):
                    raise ValueError(f'{path.name}:{line_no}: expected a .config assignment')
                continue
            key, value = match.groups()
        if not key.startswith(prefix):
            raise ValueError(f'{path.name}:{line_no}: unexpected symbol prefix')
        entries.append((key, value, line_no))
    return entries


def last(entries):
    merged = {}
    for key, value, _ in entries:
        merged.pop(key, None)
        merged[key] = value
    return merged


def lines_for(values):
    return ''.join(f'# {k} is not set\n' if v == 'n' else f'{k}={v}\n'
                   for k, v in values.items())


def trace(symbol, sources, final=None, evaluate=None):
    """A replay compares the same merged input with a single assignment omitted."""
    events, flat = [], []
    for index, (name, entries) in enumerate(sources, 1):
        for key, value, line in entries:
            if key == symbol:
                events.append(dict(file=name, order=index, line=line, value=value, offset=len(flat)))
            flat.append((key, value, line))
    request = last(flat).get(symbol)
    observed = last(final or []).get(symbol)
    report = dict(version=1, symbol=symbol, requested=request, observed=observed, events=events)
    # An explicitly supplied, empty defconfig still requests the tree defaults.
    # A final file alone does not establish the original build inputs.
    if evaluate and sources:
        if len(events) > 32:
            raise ValueError('More than 32 target writes. Narrow the trace for replay.')
        report['replay'] = evaluate(last(flat))
        for event in events:
            i = event['offset']
            without = last(flat[:i] + flat[i+1:])
            event['without'] = evaluate(without)['value']
    for event in events:
        event.pop('offset')
    return report


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('symbol')
    p.add_argument('fragments', type=Path, nargs='*', help='Base first, overlays last')
    p.add_argument('--prefix', default='CONFIG_', help='Use BR2_ for Buildroot text traces')
    p.add_argument('--final', type=Path)
    p.add_argument('--output', type=Path, help='Create a new JSON file. Defaults to stdout.')
    engine = p.add_mutually_exclusive_group()
    engine.add_argument('--kconfiglib', action='store_true', help='Evaluate a trusted Kconfig with Kconfiglib')
    engine.add_argument('--conf', type=Path, help='Trusted, already built scripts/kconfig/conf')
    p.add_argument('--tree', type=Path, default=Path('Kconfig'), help='Trusted root Kconfig')
    a = p.parse_args(argv)
    if not re.fullmatch(r'[A-Za-z0-9_]+', a.symbol):
        p.error('Invalid symbol name')
    sym = a.symbol if a.symbol.startswith(a.prefix) else a.prefix+a.symbol
    if not a.fragments and not a.final:
        p.error('Supply at least one fragment or --final')
    evaluate = None
    try:
        if a.fragments and (a.kconfiglib or a.conf):
            from replay import evaluator
            evaluate = evaluator(a.tree.resolve(), sym, a.prefix, a.conf, lines_for)
        sources = [(x.name, read(x, a.prefix)) for x in a.fragments]
        report = trace(sym, sources, read(a.final, a.prefix) if a.final else None, evaluate)
        payload = json.dumps(report, ensure_ascii=False, indent=2)
        if a.output:
            with a.output.open('x', encoding='utf8') as out:
                print(payload, file=out)
        else:
            print(payload)
    except (ValueError, OSError, ImportError, RuntimeError) as e:
        p.error(str(e))


if __name__ == '__main__':
    main()
