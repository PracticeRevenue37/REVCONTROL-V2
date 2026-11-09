"""Derive local draft-screening fixtures from synthetic output; no network/database."""
import csv
import sys
from pathlib import Path


def generate(base, output):
    with (base / 'charge_detail.csv').open() as f:
        reader = csv.DictReader(f)
        fields = list(reader.fieldnames) + ['Auth Number']
        source = list(reader)
    if len(source) < 2:
        raise ValueError('SYNTHETIC_BASELINE_TOO_SMALL')
    output.mkdir(parents=True, exist_ok=True)
    rows = []
    for original, clean in zip(source[:2], [False, True]):
        row = dict(original)
        row.update({'Claim #': 'SYNTH-SCRUB-CLEAN' if clean else 'SYNTH-SCRUB-ERROR', 'Line #': '1',
                    'Patient Acct': 'SYNTHETIC-SCRUB', 'Patient Name': 'Synthetic, Scrubber',
                    'DOS': '11/09/2026', 'Claim Created': '11/09/2026', 'Primary Payer': 'SYNTH Draft Health',
                    'CPT': '17003', 'Units': '1' if clean else '20', 'Modifiers': '',
                    'Dx Codes': 'L57.0' if clean else '', 'Charge Amt': '$100.00',
                    'Auth Number': 'SYNTHETIC-AUTH' if clean else ''})
        rows.append(row)
    with (output / 'pre_submission_claims.csv').open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


if __name__ == '__main__':
    generate(Path(sys.argv[1]), Path(sys.argv[2]))