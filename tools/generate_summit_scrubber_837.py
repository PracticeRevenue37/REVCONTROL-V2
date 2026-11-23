"""Generate a standalone, fictional Summit TEST draft; never upload or touch golden inputs."""
import sys
from pathlib import Path


def generate(output):
    segments = [
        'ISA*00*          *00*          *ZZ*SUMMITTEST     *ZZ*TESTONLY       *261123*1426*^*00501*000000026*0*T*:',
        'GS*HC*SUMMITTEST*TESTONLY*20261123*1426*26*X*005010X222A1',
        'ST*837*0026*005010X222A1',
        'BHT*0019*00*SUMMIT-TEST-SCRUBBER*20261123*1426*CH',
        'NM1*41*2*SUMMIT TEST SYNTHETIC ONLY*****46*SUMMITTEST',
        'PER*IC*TEST ONLY',
        'NM1*40*2*TEST RECEIVER*****46*TESTONLY',
        'HL*1**20*1',
        'NM1*85*2*SUMMIT TEST SYNTHETIC ONLY*****XX*1234567893',
        'N3*100 SYNTHETIC TEST WAY',
        'N4*TESTVILLE*NY*10001',
        'REF*EI*000000000',
    ]
    for i in range(1, 11):
        lines = [('99213', 1, 'L309')]
        if i == 1:
            lines = [('99213', 1, 'L570'), ('17000', 1, 'L570')]
        elif i == 2:
            lines = [('99213', 1, '')]
        elif i == 3:
            lines = [('99213', 1, 'L309'), ('99213', 1, 'L309')]
        elif i == 4:
            lines = [('99213:25', 1, 'L570'), ('17000', 1, 'L570')]
        elif i == 5:
            lines = [('17003', 20, 'L570')]
        segments += [
            f'HL*{i + 1}*1*22*0',
            'SBR*P*18*******CI',
            f'NM1*IL*1*TESTONLY*FICTIONAL{i:02d}****MI*SUMMIT-TEST-MEMBER-{i:02d}',
            'N3*100 SYNTHETIC TEST WAY',
            'N4*TESTVILLE*NY*10001',
            'DMG*D8*19800101*U',
            'NM1*PR*2*SYNTHETIC TEST PAYER*****PI*TESTONLY',
            f'CLM*SUMMIT-TEST-SCRUB-{i:02d}*{100 * len(lines)}***11:B:1*Y*A*Y*I',
            f'REF*EA*SUMMIT-TEST-ACCOUNT-{i:02d}',
        ]
        diagnosis = lines[0][2]
        if diagnosis:
            segments.append(f'HI*ABK:{diagnosis}')
        segments.append('NM1*82*1*TESTONLY*SYNTHETIC****XX*1234567893')
        for j, (cpt, units, dx) in enumerate(lines, 1):
            segments += [f'LX*{j}', f'SV1*HC:{cpt}*100*UN*{units}***{"1" if dx else ""}',
                         f'DTP*472*D8*202611{i:02d}']
    segments += [f'SE*{len(segments) - 2 + 1}*0026', 'GE*1*26', 'IEA*1*000000026']
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text('~\n'.join(segments) + '~\n', encoding='ascii')


if __name__ == '__main__':
    generate(Path(sys.argv[1]))