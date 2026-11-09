"""Local synthetic monitoring fixture; no database/network or golden-input edits."""
import csv
import json
import sys
from pathlib import Path


def generate(base, output):
    with (base / 'charge_detail.csv').open() as f:
        reader = csv.DictReader(f)
        charge_fields, originals = reader.fieldnames, list(reader)
    with (base / 'payment_detail.csv').open() as f:
        reader = csv.DictReader(f)
        payment_fields = reader.fieldnames
        payments = {(r['Claim #'], r['Line #']): r for r in reader}
    if len(originals) < 80:
        raise ValueError('SYNTHETIC_BASELINE_TOO_SMALL')
    output.mkdir(parents=True, exist_ok=True)
    for month, denied_count, offset in [('2026-08', 1, 0), ('2026-09', 7, 40)]:
        charges, remits = [], []
        for index, original in enumerate(originals[offset:offset + 40]):
            charge = dict(original)
            remit = dict(payments[(original['Claim #'], original['Line #'])])
            key = f'SYNTH-MON-{month}-{index + 1:03}'
            charge.update({'Claim #': key, 'Line #': '1', 'Patient Acct': f'SYNTH-{offset + index}',
                           'Patient Name': 'Synthetic, Monitoring', 'DOS': f'{month[5:]}/15/2026',
                           'Claim Created': f'{month[5:]}/16/2026', 'Primary Payer': 'SYNTH Spike Health',
                           'CPT': '99213', 'Modifiers': '', 'Units': '1', 'Charge Amt': '$100.00'})
            denied = index < denied_count
            remit.update({'Claim #': key, 'Line #': '1', 'CPT': '99213', 'Payer': 'SYNTH Spike Health',
                          'Billed': '$100.00', 'Allowed': '$80.00', 'Paid': '$0.00' if denied else '$80.00',
                          'Patient Resp': '$0.00', 'Patient Resp CARC': '', 'Adj Group': 'CO',
                          'CARC': ('16' if index == 0 else '197') if denied else '45', 'RARC': '',
                          'Claim Status': '4' if denied else '1', 'Check Date': f'{month[5:]}/20/2026',
                          'Check #': f'SYNTH-MON-{month}'})
            charges.append(charge)
            remits.append(remit)
        for name, fields, rows in [('charge_detail', charge_fields, charges), ('payment_detail', payment_fields, remits)]:
            with (output / f'{month}_{name}.csv').open('w', newline='') as f:
                writer = csv.DictWriter(f, fieldnames=fields)
                writer.writeheader()
                writer.writerows(rows)
    expected = {'synthetic_only': True, 'months': [
        {'month': '2026-08-01', 'lines': 40, 'denied': 1, 'denial_rate': 2.5},
        {'month': '2026-09-01', 'lines': 40, 'denied': 7, 'denial_rate': 17.5}],
        'alert': {'payer': 'SYNTH Spike Health', 'metric': 'denial_rate', 'change_points': 15,
                  'severity': 'high', 'rule': 'target', 'driver': {'kind': 'CARC', 'code': '197', 'cnt': 6,
                  'prev_cnt': 0, 'cpts': '99213'}},
        'acceptance': 'Fixture only; SQL alert generation, queue and chart rendering not executed.'}
    (output / 'expected.json').write_text(json.dumps(expected, indent=2) + '\n')


if __name__ == '__main__':
    generate(Path(sys.argv[1]), Path(sys.argv[2]))