"""Render the benchmark figure from saved measurements with Matplotlib."""
import csv
import json
from pathlib import Path
from statistics import geometric_mean, mean

import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

root = Path(__file__).parent
tools = ['markkit', 'anydoc', 'blood']
formats = 'pdf docx pptx xlsx csv epub doc rtf odt odp ods ppt xls'.split()
colors = ['#2375ce', '#ed7325', '#008a73']
scores = json.loads((root / 'scores.json').read_text())['scores']
with (root / 'comparison.csv').open() as source:
    baseline = list(csv.DictReader(source))
fixtures = json.loads((root / 'fixtures.json').read_text())['rows']


def quality(fmt, key):
    if key == 'blood':
        return mean(result['auto' if fmt == 'pdf' else 'raw']['document_score'] for file, result in scores.items()
                    if file.endswith('.' + fmt))
    return mean(float(r['document_score']) for r in baseline
                if r['tool'] == key and r['file'].endswith('.' + fmt))


def shared(rows, engines):
    return [r for r in rows if all(r['us'].get(k, 0) > 0 for k in engines)]


def speed(rows, key):
    return geometric_mean(r['us'][key] for r in rows)


common = shared(fixtures, tools)
fig = plt.figure(figsize=(14, 12), facecolor='white')
ink = '#152333'
muted = '#526171'


def label(x, y, text, size=11, color=ink, bold=False):
    fig.text(x, y, text, fontsize=size, color=color, va='center',
             weight='bold' if bold else 'normal')


label(.035, .958, 'Markkit vs AnyDoc vs Blood AnyDoc', 23, bold=True)
label(.035, .924, 'Everruns Markkit 0.4.0    /    Firecrawl AnyDoc 0.2.5    /    Blood AnyDoc candidate    •    Blood 0.0.28    •    OCR off', 12, muted)
for x, title, values in [
    (.035, 'PDF quality  ·  23 documents  ·  higher is better',
     [f'{quality("pdf", k):.4f}' for k in tools]),
    (.525, f'Warm Wasm  ·  {len(common)} shared fixtures  ·  lower is better',
     [f'{speed(common, k):.1f} μs' for k in tools])
]:
    fig.add_artist(FancyBboxPatch((x, .83), .44, .065, boxstyle='round,pad=0.006',
                                 facecolor='#f5f8fa', edgecolor='#dde5eb'))
    label(x+.009, .877, title, 11, muted)
    for offset, name, value, color in zip([.009, .143, .273], ['Markkit', 'AnyDoc', 'Blood'], values, colors):
        label(x+offset, .848, f'{name} {value}', 12, color, True)

for i, name in enumerate(['Markkit', 'AnyDoc', 'Blood AnyDoc']):
    label(.035 + .123*i, .796, '■  '+name, 12, colors[i], True)
label(.035, .762, 'Document quality', 15, bold=True)
label(.525, .762, 'Time per call', 15, bold=True)
label(.035, .738, 'AgentDocBench mean score  ·  axis starts at 0.4', 11, muted)
label(.525, .738, 'Warm Wasm in Node 22  ·  μs, log scale  ·  n = files', 11, muted)
for timed, left in enumerate([.095, .598]):
    ax = fig.add_axes([left, .145, .321 if timed else .336, .571])
    ax.set_ylim(len(formats)-.5, -.5)
    if timed:
        ax.set_xscale('log')
        ax.set_xlim(1, 30000)
        ax.set_xticks([1, 10, 100, 1000, 10000], ['1', '10', '100', '1k', '10k'])
    else:
        ax.set_xlim(.4, 1)
        ax.set_xticks([.4, .6, .8, 1], ['0.4','0.6','0.8','1.0'])
    ax.grid(axis='x', color='#dce3e9')
    ax.set_axisbelow(True)
    ax.spines[:].set_visible(False)
    ax.tick_params(which='both', length=0, colors=muted, pad=6)
    ax.set_yticks([])
    for i, fmt in enumerate(formats):
        rows = [r for r in fixtures if r['format'] == fmt]
        group = shared(rows, tools) or shared(rows, ['anydoc','blood'])
        title = fmt.upper() + (f'   {len(group):2}' if timed else '')
        ax.text(-.025, i, title, transform=ax.get_yaxis_transform(), ha='right',
                va='center', weight='bold', fontsize=10.5, color=ink)
        vals = [(speed(group, k) if shared(group, [k]) else None)
                if timed else round(quality(fmt, k), 4) for k in tools]
        best = min(filter(None, vals)) if timed else max(vals)
        for j, (v, color) in enumerate(zip(vals, colors)):
            y = i + (j-1)*.223
            if v is None:
                ax.text(1.12, y, 'Unavailable', color=muted, fontsize=8, va='center')
                continue
            start = 1 if timed else .4
            ax.barh(y, v-start, left=start, height=.18, color=color)
            value = (f'{v:,.1f}' if v < 100 else f'{v:,.0f}') if timed else f'{v:.4f}'
            ax.text(v*1.12 if timed else v+.006, y, value, va='center', fontsize=8.4,
                    color=ink if v==best else muted, weight='bold' if v==best else 'normal')
label(.035, .096, 'Quality includes three scans scored zero. Other formats have 2–3 files each, including LibreOffice conversions. Bold marks the best result.', 10, muted)
label(.035, .073, 'Speed uses geometric means. Of 57 fixtures, 23 ran on all three builds. Rows without Markkit timings compare only Blood and AnyDoc.', 10, muted)
label(.035, .05, 'PDF speed uses one text fixture. Published Markkit Wasm has fewer formats than its native build. Quality and timing use different files.', 10, muted)
label(.035, .024, 'BLOOD ANYDOC     /     DEVELOPMENT BENCHMARK', 9, ink, True)
fig.savefig(root / 'benchmark.png', dpi=200)
