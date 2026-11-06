# OCR accuracy test — 6 Nov 2026 (synthetic only)

Tesseract 5.5.2, --psm 6, page 1 of each of the 20 synthetic Tier 2 notes, rendered to grayscale JPEG (quality 55). Truth = PDF text layer. Char/word = similarity ratio; ids = claim/account/code numbers read exactly.

```text
ACCT100009_2026-04-08_CLM500037.pdf    mild     char  99.9% word  99.0% ids 3/3
ACCT100042_2026-01-16_CLM500377.pdf    tilted   char  99.3% word  96.1% ids 3/3
ACCT100087_2026-01-30_CLM500717.pdf    speckle  char  98.8% word  92.0% ids 4/4
ACCT100104_2026-07-17_CLM501396.pdf    lowres   char  98.7% word  93.2% ids 2/3
ACCT100121_2026-08-06_CLM500334.pdf    fax      char  94.3% word  73.6% ids 0/3
ACCT100144_2026-01-21_CLM500351.pdf    mild     char  99.9% word  99.0% ids 3/3
ACCT100172_2026-09-04_CLM500413.pdf    tilted   char  99.2% word  95.1% ids 3/3
ACCT100182_2025-12-11_CLM501369.pdf    speckle  char  99.0% word  92.9% ids 5/5
ACCT100286_2026-03-03_CLM501127.pdf    lowres   char  98.8% word  93.9% ids 4/4
ACCT100419_2026-01-01_CLM501029.pdf    fax      char  94.4% word  77.0% ids 1/3
ACCT100426_2026-04-17_CLM500605.pdf    mild     char  99.8% word  98.5% ids 3/3
ACCT100465_2026-03-19_CLM500661.pdf    tilted   char  98.5% word  89.6% ids 5/5
ACCT100466_2026-09-04_CLM501137.pdf    speckle  char  98.7% word  91.4% ids 4/4
ACCT100480_2025-10-28_CLM501139.pdf    lowres   char  98.6% word  93.6% ids 3/5
ACCT100486_2025-11-06_CLM501243.pdf    fax      char  90.3% word  66.3% ids 0/3
ACCT100489_2026-05-22_CLM500878.pdf    mild     char  99.9% word  98.9% ids 5/5
ACCT100524_2025-11-19_CLM501352.pdf    tilted   char  99.5% word  96.6% ids 7/7
ACCT100565_2026-08-11_CLM500214.pdf    speckle  char  98.6% word  90.3% ids 5/5
ACCT100575_2025-10-09_CLM500131.pdf    lowres   char  98.3% word  91.2% ids 0/3
ACCT100586_2026-02-19_CLM500623.pdf    fax      char  95.0% word  78.6% ids 0/4
mild char 99.8% word 98.9% ids 14/14
tilted char 99.1% word 94.3% ids 18/18
speckle char 98.8% word 91.7% ids 18/18
lowres char 98.6% word 93.0% ids 9/15
fax char 93.5% word 73.9% ids 1/13
ALL char 98.0% word 90.3%
```

Variants: mild = 200 dpi + slight blur; tilted = 2–4° rotation; speckle = salt-and-pepper noise; lowres = 120 dpi; fax = 200x100 dpi, 1-bit, tilted, speckled. No service built.
