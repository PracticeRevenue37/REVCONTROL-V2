"""Local synthetic fixture only; consumes generate_synthetic_data.py output, never uploads."""
import csv
import datetime as dt
import json
import sys
from decimal import Decimal
from pathlib import Path

TARGETS = [Decimal(x) for x in ('242.00', '74.80', '140.80', '115.50', '74.80')]
KEYS = [('CLM500014', '1'), ('CLM500024', '2'), ('CLM500032', '1'), ('CLM500033', '2'), ('CLM500082', '1')]
PAYMENT_DATE = '2026-10-15'
TRACE = 'SYNTHETIC-RECOVERY-5'


def generate(base, output):
    with (base / 'payment_detail.csv').open() as f:
        payments = {(r['Claim #'], r['Line #']): r for r in csv.DictReader(f)}
    with (base / 'charge_detail.csv').open() as f:
        charges = {(r['Claim #'], r['Line #']): r for r in csv.DictReader(f)}
    lines = []
    for key, paid in zip(KEYS, TARGETS):
        baseline, charge = payments[key], charges[key]
        if baseline['Claim Status'] != '4' or baseline['Paid'] != '$0.00' or baseline['Payer'] != 'Blue Cross' or baseline['CARC'] == '29':
            raise ValueError('SYNTHETIC_BASELINE_CHANGED')
        billed = Decimal(baseline['Billed'].replace('$', '').replace(',', ''))
        lines.append({'claim_number': key[0], 'line_no': int(key[1]), 'cpt': baseline['CPT'], 'paid': str(paid),
                      'billed': str(billed), 'baseline_paid': '0.00', 'baseline_date': dt.datetime.strptime(baseline['Check Date'], '%m/%d/%Y').date().isoformat(),
                      'dos': dt.datetime.strptime(charge['DOS'], '%m/%d/%Y').date().isoformat(), 'units': charge['Units'], 'modifiers': charge['Modifiers'],
                      'payment_date': PAYMENT_DATE, 'check_number': TRACE, 'expected_status': 'recovered'})
    date8 = PAYMENT_DATE.replace('-', '')
    isa = ('ISA*00*          *00*          *ZZ*PAYERS         *ZZ*SUNNYDERM      ' +
           '*261015*1200*^*00501*000000905*0*T*:~')
    total = sum(TARGETS)
    st = ['ST*835*0905~', f'BPR*I*{total:.2f}*C*ACH*CCP*01*999999999*DA*123456*1512345678**01*999988880*DA*98765*{date8}~',
          f'TRN*1*{TRACE}*1512345678~', f'DTM*405*{date8}~', 'N1*PR*BLUE CROSS~', 'N1*PE*SUNNY DERMATOLOGY*XX*1999999999~']
    for line in lines:
        billed, paid = Decimal(line['billed']), Decimal(line['paid'])
        proc = ':'.join(['HC', line['cpt']] + [m for m in line['modifiers'].split(';') if m])
        st += [f"CLP*{line['claim_number']}*1*{billed:.2f}*{paid:.2f}*0*CI*TEST{line['line_no']}~",
               f"SVC*{proc}*{billed:.2f}*{paid:.2f}**{line['units']}~", f"DTM*472*D8*{line['dos'].replace('-', '')}~",
               f'CAS*CO*45*{billed-paid:.2f}~', f'AMT*B6*{paid:.2f}~', f"REF*6R*{line['line_no']}~"]
    st.append(f'SE*{len(st)+1}*0905~')
    output.mkdir(parents=True, exist_ok=True)
    (output / 'followup_835.txt').write_text('\n'.join([isa, f'GS*HP*PAYERS*SUNNYDERM*{date8}*1200*905*X*005010X221A1~'] + st + ['GE*1*905~', 'IEA*1*000000905~']) + '\n')
    expected = {'synthetic_only': True, 'lines': lines, 'line_count': 5, 'total_paid': str(total), 'payment_date': PAYMENT_DATE,
                'check_number': TRACE, 'unrelated_lines_changed': 0, 'note': 'Expected target fixture only; no ledger or database execution proven.'}
    (output / 'expected.json').write_text(json.dumps(expected, indent=2) + '\n')


if __name__ == '__main__':
    generate(Path(sys.argv[1]), Path(sys.argv[2]))