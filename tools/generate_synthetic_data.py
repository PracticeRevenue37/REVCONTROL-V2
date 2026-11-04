"""
Synthetic billing data generator for the RCM Audit Platform (PRD 13.2: synthetic data only).

Creates a fake dermatology practice "Sunny Dermatology" with 2 providers, 12 months of data,
and PLANTED issues the engines must find, in every supported format:
  charge_detail.csv + payment_detail.csv  (or the same data as claims_837p.txt + remittance_835.txt)
  ar_aging.csv, fee_schedule_bluecross.csv, denial_report.csv, cpt_frequency.csv, staff_roster.csv
  chart_notes.zip   (Tier 2: one note per encounter, named <account>_<DOS>_<claim>.txt)
  leie_sample.csv   (fake OIG LEIE file in the official column layout, for exclusion screening tests)
  golden_expected.json (the "golden dataset" answers, PRD 16.1 M3 / 16.3)

ALL DATA IS FICTIONAL. Rates are illustrative, not real CMS rates.
Usage:  python3 tools/generate_synthetic_data.py [output_dir]      (default: sample-data)
"""
import csv, json, random, os, sys, zipfile, datetime as dt
from collections import defaultdict, Counter

random.seed(42)
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sample-data")
os.makedirs(OUT, exist_ok=True)

START, END = dt.date(2025, 10, 1), dt.date(2026, 9, 15)
AS_OF = END

PROVIDERS = [
    {"name": "Dr Alice Smith", "npi": "1111111111", "profile": "high"},  # E/M skewed high, heavy mod 25
    {"name": "Dr Bob Lee",     "npi": "2222222222", "profile": "low"},   # E/M skewed low, unspecified dx, charge lag
]
PAYERS = [("Medicare", 0.55), ("Blue Cross", 0.45)]

# illustrative "Medicare" allowed rates (synthetic)
MCR = {"99202": 73, "99203": 112, "99204": 167, "99205": 220,
       "99212": 57, "99213": 91, "99214": 128, "99215": 180,
       "11102": 105, "11103": 60, "11104": 128, "17000": 68, "17003": 6, "17004": 150, "17110": 115}
BCBS = {k: round(v * 1.10, 2) for k, v in MCR.items()}          # contract = 110% of Medicare
FEE = {k: round(v * 2.5, 2) for k, v in MCR.items()}            # practice charge master

EM_EST = {"high": [("99212", .05), ("99213", .25), ("99214", .45), ("99215", .25)],
          "low":  [("99212", .30), ("99213", .55), ("99214", .13), ("99215", .02)]}
EM_NEW = {"high": [("99202", .05), ("99203", .25), ("99204", .45), ("99205", .25)],
          "low":  [("99202", .30), ("99203", .55), ("99204", .13), ("99205", .02)]}
BENCHMARK_EST = {"99212": 12.0, "99213": 48.0, "99214": 34.0, "99215": 6.0}  # placeholder benchmark

PROCS = [  # (cpt, dx, units_range, weight)
    ("11102", "D48.5", (1, 1), .30),
    ("11104", "D48.5", (1, 1), .15),
    ("17000", "L57.0", (1, 1), .30),
    ("17110", "B07.9", (1, 1), .25),
]
EM_DX_GOOD = ["L57.0", "L82.1", "L70.0", "L40.0", "D22.5", "L30.9"]

def pick(weighted):
    r, acc = random.random(), 0
    for item, w in weighted:
        acc += w
        if r <= acc:
            return item
    return weighted[-1][0]

def money(x):
    return f"${x:,.2f}"

def date_s(d):
    return d.strftime("%m/%d/%Y")

patients = [(f"ACCT{100000+i}", f"Patient, Test {i:04d}") for i in range(1, 601)]
days = [START + dt.timedelta(d) for d in range((END - START).days + 1) if (START + dt.timedelta(d)).weekday() < 5]

charges, payments = [], []
gold = {"planted": defaultdict(list)}
claim_seq = 500000

def add_claim(prov, payer, pat, dos, lines, lag_days, force_status=None):
    """lines: list of dict(cpt, mods, units, dx)"""
    global claim_seq
    claim_seq += 1
    claim_no = f"CLM{claim_seq}"
    created = dos + dt.timedelta(days=lag_days)
    for i, ln in enumerate(lines, 1):
        ln.update(claim=claim_no, line=i, prov=prov, payer=payer, pat=pat, dos=dos, created=created,
                  charge=round(FEE[ln["cpt"]] * ln["units"], 2))
        charges.append(ln)
    return claim_no

# ---------------- generate encounters ----------------
for prov in PROVIDERS:
    prof = prov["profile"]
    for _ in range(700):
        dos = random.choice(days)
        pat = random.choice(patients)
        payer = pick(PAYERS)
        lag = random.randint(1, 3) if prof == "high" else random.randint(6, 10)
        r = random.random()
        lines = []
        is_new = random.random() < 0.15
        em = pick(EM_NEW[prof] if is_new else EM_EST[prof])
        if prof == "low" and random.random() < 0.30:
            em_dx = "L98.9"                       # PLANTED: unspecified dx overuse (Bob)
        else:
            em_dx = random.choice(EM_DX_GOOD)
        if r < 0.60:                              # E/M only
            lines.append({"cpt": em, "mods": [], "units": 1, "dx": [em_dx]})
        elif r < 0.90:                            # E/M + procedure
            cpt, pdx, ur, _ = pick([(p, p[3]) for p in PROCS])
            mod25 = random.random() < (0.95 if prof == "high" else 0.60)
            lines.append({"cpt": em, "mods": ["25"] if mod25 else [], "units": 1, "dx": [em_dx]})
            lines.append({"cpt": cpt, "mods": [], "units": 1, "dx": [pdx]})
            if cpt == "17000" and random.random() < 0.4:
                lines.append({"cpt": "17003", "mods": [], "units": random.randint(1, 6), "dx": ["L57.0"]})
        else:                                     # procedure only
            cpt, pdx, ur, _ = pick([(p, p[3]) for p in PROCS])
            lines.append({"cpt": cpt, "mods": [], "units": 1, "dx": [pdx]})
        add_claim(prov, payer, pat, dos, lines, lag)

# ---------------- planted issues ----------------
def planted_claim(key, prov, lines, payer=None):
    dos = random.choice(days)
    pat = random.choice(patients)
    payer = payer or pick(PAYERS)
    c = add_claim(prov, payer, pat, dos, lines, 2)
    gold["planted"][key].append(c)
    return c

A, B = PROVIDERS
for _ in range(8):   # two primary biopsy codes (should be 11102 + 11103 add-on)
    planted_claim("derm_two_primary_biopsies", A, [
        {"cpt": "11102", "mods": [], "units": 1, "dx": ["D48.5"]},
        {"cpt": "11102", "mods": [], "units": 1, "dx": ["D48.5"]}])
for _ in range(5):   # 17004 billed with 17000
    planted_claim("derm_17004_with_17000", B, [
        {"cpt": "17000", "mods": [], "units": 1, "dx": ["L57.0"]},
        {"cpt": "17004", "mods": [], "units": 1, "dx": ["L57.0"]}])
for _ in range(10):  # missing diagnosis
    planted_claim("missing_dx", B, [{"cpt": "99213", "mods": [], "units": 1, "dx": []}])

# exact duplicate lines on a second claim (same patient, provider, CPT, DOS, modifiers)
for src in random.sample([c for c in charges if c["cpt"] in ("99213", "99214")], 6):
    dup = {"cpt": src["cpt"], "mods": list(src["mods"]), "units": 1, "dx": list(src["dx"])}
    global_claim = add_claim(src["prov"], src["payer"], src["pat"], src["dos"], [dup], 5)
    gold["planted"]["duplicate_lines"].append({"original": src["claim"], "duplicate": global_claim})

# ---------------- adjudicate (payments) ----------------
CARC_BY_CAT = {"eligibility": "27", "prior_auth": "197", "missing_info": "16",
               "bundling": "97", "medical_necessity": "50", "timely_filing": "29", "duplicate": "18"}
dup_claims = {d["duplicate"] for d in gold["planted"]["duplicate_lines"]}
timely_left = 3
claims_lines = defaultdict(list)
for c in charges:
    claims_lines[c["claim"]].append(c)

for claim, lines in claims_lines.items():
    has_proc = any(l["cpt"][:2] in ("11", "17") for l in lines)
    for l in lines:
        payer, cpt, units = l["payer"], l["cpt"], l["units"]
        rate = (MCR if payer == "Medicare" else BCBS)[cpt]
        allowed = round(rate * units, 2)
        deny_cat = None
        if claim in dup_claims:
            deny_cat = "duplicate"
        elif cpt.startswith("992") and has_proc and "25" not in l["mods"] and random.random() < 0.7:
            deny_cat = "bundling"                     # E/M with minor procedure, no modifier 25
        else:
            base = 0.04 if payer == "Medicare" else 0.11
            if random.random() < base:
                deny_cat = random.choices(["eligibility", "prior_auth", "missing_info", "medical_necessity"],
                                          [0.35, 0.30, 0.20, 0.15])[0]
                if payer == "Blue Cross" and timely_left > 0 and random.random() < 0.08:
                    deny_cat, timely_left = "timely_filing", timely_left - 1
        paid_date = l["created"] + dt.timedelta(days=random.randint(14, 35))
        if deny_cat:
            payments.append(dict(claim=claim, line=l["line"], cpt=cpt, payer=payer, billed=l["charge"],
                                 allowed=0.0, paid=0.0, pr=0.0, group="CO", carc=CARC_BY_CAT[deny_cat],
                                 rarc="", status="4", check=paid_date, deny_cat=deny_cat))
            continue
        # PLANTED underpayment: Blue Cross pays 95% of contract on 99214 & 11102 from 2026-03-01
        if payer == "Blue Cross" and cpt in ("99214", "11102") and l["dos"] >= dt.date(2026, 3, 1):
            allowed = round(allowed * 0.95, 2)
            gold["planted"]["bcbs_underpaid_lines"].append(f'{claim}-{l["line"]}')
        if payer == "Medicare":
            pr, pr_carc = round(allowed * 0.20, 2), "2"
        else:
            pr, pr_carc = (30.0 if cpt.startswith("992") else 0.0), "3"
        paid = round(allowed - pr, 2)
        payments.append(dict(claim=claim, line=l["line"], cpt=cpt, payer=payer, billed=l["charge"],
                             allowed=allowed, paid=paid, pr=pr, group="CO", carc="45",
                             rarc="", status="1", check=paid_date, pr_carc=pr_carc if pr else ""))

# ---------------- write CSVs ----------------
with open(f"{OUT}/charge_detail.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["Claim #", "Line #", "Patient Acct", "Patient Name", "DOS", "Rendering NPI", "Rendering Provider",
                "Primary Payer", "POS", "CPT", "Modifiers", "Units", "Dx Codes", "Charge Amt", "Claim Created"])
    for c in charges:
        w.writerow([c["claim"], c["line"], c["pat"][0], c["pat"][1], date_s(c["dos"]), c["prov"]["npi"],
                    c["prov"]["name"], c["payer"], "11", c["cpt"], ";".join(c["mods"]), c["units"],
                    ";".join(c["dx"]), money(c["charge"]), date_s(c["created"])])

with open(f"{OUT}/payment_detail.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["Claim #", "Line #", "CPT", "Payer", "Billed", "Allowed", "Paid", "Patient Resp",
                "Adj Group", "CARC", "Patient Resp CARC", "RARC", "Claim Status", "Check Date", "Check #"])
    for i, p in enumerate(payments):
        w.writerow([p["claim"], p["line"], p["cpt"], p["payer"], money(p["billed"]), money(p["allowed"]),
                    money(p["paid"]), money(p["pr"]), p["group"], p["carc"], p.get("pr_carc", ""), p["rarc"],
                    p["status"], date_s(p["check"]), f"CHK{700000 + i // 25}"])

AR = {"Medicare":   {"0-30": 16000, "31-60": 6000, "61-90": 2500, "91-120": 1500, "120+": 2000},
      "Blue Cross": {"0-30": 15000, "31-60": 8000, "61-90": 4500, "91-120": 3500, "120+": 7000}}
with open(f"{OUT}/ar_aging.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["Payer", "As Of", "0-30", "31-60", "61-90", "91-120", "120+"])
    for payer, b in AR.items():
        w.writerow([payer, date_s(AS_OF)] + [money(b[k]) for k in ["0-30", "31-60", "61-90", "91-120", "120+"]])

with open(f"{OUT}/fee_schedule_bluecross.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["Payer", "CPT", "Modifier", "Rate"])
    for cpt, rate in BCBS.items():
        w.writerow(["Blue Cross", cpt, "", f"{rate:.2f}"])

# ---------------- golden expected answers ----------------
pay_by_line = {(p["claim"], p["line"]): p for p in payments}
g = {"_note": "Expected results for the synthetic dataset (seed 42). Engines must reproduce these.",
     "period": [str(START), str(END)], "totals": {}, "denials": {}, "em_distribution": {},
     "modifier25_rate": {}, "ar": {}, "hygiene": {}, "underpayment": {}}
g["totals"]["claim_lines"] = len(charges)
g["totals"]["claims"] = len(claims_lines)
g["totals"]["lines_per_provider"] = dict(Counter(c["prov"]["name"] for c in charges))

for payer in ["Medicare", "Blue Cross"]:
    pl = [p for p in payments if p["payer"] == payer]
    den = [p for p in pl if p["status"] == "4"]
    g["denials"][payer] = {
        "lines": len(pl), "denied_lines": len(den),
        "denial_rate_lines_pct": round(100 * len(den) / len(pl), 2),
        "billed_usd": round(sum(p["billed"] for p in pl), 2),
        "denied_usd": round(sum(p["billed"] for p in den), 2),
        "denial_rate_dollars_pct": round(100 * sum(p["billed"] for p in den) / sum(p["billed"] for p in pl), 2)}
g["denials"]["by_category_lines"] = dict(Counter(p["deny_cat"] for p in payments if p["status"] == "4"))
g["denials"]["timely_filing_lines"] = sum(1 for p in payments if p.get("deny_cat") == "timely_filing")

for prov in PROVIDERS:
    ems = [c["cpt"] for c in charges if c["prov"] is prov and c["cpt"] in BENCHMARK_EST]
    cnt = Counter(ems)
    g["em_distribution"][prov["name"]] = {
        "established_em_lines": len(ems),
        "share_pct": {k: round(100 * cnt[k] / len(ems), 2) for k in BENCHMARK_EST},
        "share_99214_99215_pct": round(100 * (cnt["99214"] + cnt["99215"]) / len(ems), 2),
        "benchmark_99214_99215_pct": BENCHMARK_EST["99214"] + BENCHMARK_EST["99215"]}
    # modifier 25 rate: E/M lines with 25 / E/M lines on same claim as a 0/10-day global procedure
    em_with_proc = [c for c in charges if c["prov"] is prov and c["cpt"].startswith("992")
                    and any(x["cpt"][:2] in ("11", "17") for x in claims_lines[c["claim"]])]
    g["modifier25_rate"][prov["name"]] = round(100 * sum("25" in c["mods"] for c in em_with_proc) / len(em_with_proc), 2)
g["em_distribution"]["_benchmark_note"] = "Placeholder benchmark for synthetic testing, NOT real CMS data"
g["em_distribution"]["_benchmark_established_pct"] = BENCHMARK_EST

total_ar = sum(sum(b.values()) for b in AR.values())
last90 = [c for c in charges if (AS_OF - c["dos"]).days < 90]
gross90 = sum(c["charge"] for c in last90)
pays = sum(p["paid"] + p["pr"] for p in payments)  # payer paid + patient resp (assumed collected)
chg = sum(p["billed"] for p in payments)
contractual = sum(p["billed"] - p["allowed"] for p in payments if p["status"] == "1")
g["ar"] = {"total_ar_usd": total_ar, "gross_charges_last_90d_usd": round(gross90, 2),
           "days_in_ar": round(total_ar / (gross90 / 90), 1),
           "ar_over_90_pct": round(100 * sum(b["91-120"] + b["120+"] for b in AR.values()) / total_ar, 2),
           "ar_over_120_usd": sum(b["120+"] for b in AR.values()),
           "net_collection_rate_pct_note": "(payer paid + patient responsibility, assumed collected) / (charges - contractual adjustments)",
           "net_collection_rate_pct": round(100 * pays / (chg - contractual), 2)}

g["hygiene"] = {"duplicate_lines": len(gold["planted"]["duplicate_lines"]),
                "missing_dx_lines": sum(1 for c in charges if not c["dx"]),
                "unspecified_dx_share_pct": {
                    p["name"]: round(100 * sum(1 for c in charges if c["prov"] is p and "L98.9" in c["dx"]) /
                                     sum(1 for c in charges if c["prov"] is p), 2) for p in PROVIDERS},
                "median_charge_lag_days": {
                    p["name"]: sorted((c["created"] - c["dos"]).days for c in charges if c["prov"] is p)[
                        len([c for c in charges if c["prov"] is p]) // 2] for p in PROVIDERS},
                "derm_two_primary_biopsies_claims": len(gold["planted"]["derm_two_primary_biopsies"]),
                "derm_17004_with_17000_claims": len(gold["planted"]["derm_17004_with_17000"])}

# multiple procedure reduction (PRD 8.4): the 2nd+ procedure with MPI 2 on a claim is expected at 50%,
# so a planted 5% cut on that line is not an underpayment
MPI2 = {"11102", "11104", "17000", "17004", "17110"}
secondary = set()
for claim, lines in claims_lines.items():
    procs = sorted((l for l in lines if l["cpt"] in MPI2), key=lambda l: -FEE[l["cpt"]])
    secondary |= {f'{claim}-{l["line"]}' for l in procs[1:]}
up = [k for k in gold["planted"]["bcbs_underpaid_lines"] if k not in secondary]
var = 0.0
for key in up:
    claim, line = key.rsplit("-", 1)
    p = pay_by_line[(claim, int(line))]
    var += round(BCBS[p["cpt"]] - p["allowed"], 2)
g["underpayment"] = {"payer": "Blue Cross", "cpts": ["99214", "11102"], "from_dos": "2026-03-01",
                     "underpaid_lines": len(up), "variance_usd": round(var, 2),
                     "rule": "flag when variance > $2 AND > 3% of expected; 2nd MPI-2 procedure on a claim expected at 50%"}
g["planted_claim_ids"] = {k: v for k, v in gold["planted"].items() if k != "bcbs_underpaid_lines"}


# =====================================================================
# Same data in X12, plus Tier 2 chart notes and optional reports
# (separate random stream so the CSV data and golden answers above never change)
# =====================================================================
rng = random.Random(7)
d8 = lambda d: d.strftime("%Y%m%d")
PAYER_EDI = {"Medicare": ("MEDICARE", "MB", "00001"), "Blue Cross": ("BLUE CROSS", "CI", "00002")}

def isa(ctrl, sender="SUNNYDERM", receiver="AUDITPLATFORM", date=AS_OF):
    return ("ISA*00*" + " " * 10 + "*00*" + " " * 10 + "*ZZ*" + sender.ljust(15) + "*ZZ*" + receiver.ljust(15) +
            "*" + date.strftime("%y%m%d") + "*1200*^*00501*" + str(ctrl).zfill(9) + "*0*T*:~")

def split_name(full):             # "Patient, Test 0115" -> ("PATIENT", "TEST 0115")
    last, first = [x.strip().upper() for x in full.split(",", 1)]
    return last, first

member = lambda acct: "MBR" + acct[4:]
dob = lambda acct: dt.date(1945, 1, 1) + dt.timedelta(days=int(acct[4:]) * 37 % 20000)

# ---------- 837P: one transaction per claim-created date ----------
by_created = defaultdict(list)
for claim, lines in claims_lines.items():
    by_created[lines[0]["created"]].append(claim)
seg = [isa(1), "GS*HC*SUNNYDERM*AUDITPLATFORM*" + d8(AS_OF) + "*1200*1*X*005010X222A1~"]
for n, (created, claims) in enumerate(sorted(by_created.items()), 1):
    st = [f"ST*837*{n:04d}*005010X222A1~", f"BHT*0019*00*B{n:06d}*{d8(created)}*1200*CH~",
          "NM1*41*2*SUNNY DERMATOLOGY*****46*SUNNYDERM~", "NM1*40*2*AUDIT PLATFORM*****46*AUDIT~",
          "HL*1**20*1~", "NM1*85*2*SUNNY DERMATOLOGY*****XX*1999999999~"]
    hl = 1
    for claim in claims:
        lines = claims_lines[claim]
        first = lines[0]
        acct, pname = first["pat"]
        last, fname = split_name(pname)
        pay_name, sbr, pay_id = PAYER_EDI[first["payer"]]
        hl += 1
        dx = []
        for l in lines:
            for c in l["dx"]:
                if c.replace(".", "") not in dx:
                    dx.append(c.replace(".", ""))
        st += [f"HL*{hl}*1*22*0~", f"SBR*P*18*******{sbr}~", f"NM1*IL*1*{last}*{fname}****MI*{member(acct)}~",
               f"DMG*D8*{d8(dob(acct))}*U~", f"NM1*PR*2*{pay_name}*****PI*{pay_id}~",
               f"CLM*{claim}*{sum(l['charge'] for l in lines):.2f}***11:B:1*Y*A*Y*Y~", f"REF*EA*{acct}~"]
        if dx:
            st.append("HI*" + "*".join(("ABK:" if i == 0 else "ABF:") + c for i, c in enumerate(dx[:12])) + "~")
        dr_last = first["prov"]["name"].split()[-1].upper(); dr_first = first["prov"]["name"].split()[1].upper()
        st.append(f"NM1*82*1*{dr_last}*{dr_first}****XX*{first['prov']['npi']}~")
        for l in lines:
            proc = ":".join(["HC", l["cpt"]] + l["mods"])
            ptr = ":".join(str(dx.index(c.replace(".", "")) + 1) for c in l["dx"])
            st += [f"LX*{l['line']}~", f"SV1*{proc}*{l['charge']:.2f}*UN*{l['units']}***{ptr}~", f"DTP*472*D8*{d8(l['dos'])}~"]
    st.append(f"SE*{len(st) + 1}*{n:04d}~")
    seg += st
seg += [f"GE*{len(by_created)}*1~", "IEA*1*000000001~"]
with open(f"{OUT}/claims_837p.txt", "w") as f:
    f.write("\n".join(seg) + "\n")

# ---------- 835: one transaction per payer + check date ----------
by_check = defaultdict(list)
for p in payments:
    by_check[(p["payer"], p["check"])].append(p)
seg = [isa(2, "PAYERS", "SUNNYDERM"), "GS*HP*PAYERS*SUNNYDERM*" + d8(AS_OF) + "*1200*2*X*005010X221A1~"]
for n, ((payer, check), plist) in enumerate(sorted(by_check.items(), key=lambda x: (x[0][1], x[0][0])), 1):
    pay_name, sbr, pay_id = PAYER_EDI[payer]
    total = sum(p["paid"] for p in plist)
    st = [f"ST*835*{n:04d}~", f"BPR*I*{total:.2f}*C*ACH*CCP*01*999999999*DA*123456*1512345678**01*999988880*DA*98765*{d8(check)}~",
          f"TRN*1*EFT{n:06d}*1512345678~", f"DTM*405*{d8(check)}~", f"N1*PR*{pay_name}~",
          "N1*PE*SUNNY DERMATOLOGY*XX*1999999999~", "LX*1~"]
    claims = defaultdict(list)
    for p in plist:
        claims[p["claim"]].append(p)
    for claim, cl in claims.items():
        charge_lines = {l["line"]: l for l in claims_lines[claim]}
        status = "4" if all(p["status"] == "4" for p in cl) else "1"
        acct, pname = charge_lines[cl[0]["line"]]["pat"]
        last, fname = split_name(pname)
        st += [f"CLP*{claim}*{status}*{sum(p['billed'] for p in cl):.2f}*{sum(p['paid'] for p in cl):.2f}*{sum(p['pr'] for p in cl):.2f}*{sbr}*PCN{claim[3:]}~",
               f"NM1*QC*1*{last}*{fname}****MI*{member(acct)}~"]
        for p in cl:
            l = charge_lines[p["line"]]
            st += [f"SVC*HC:{':'.join([p['cpt']] + l['mods'])}*{p['billed']:.2f}*{p['paid']:.2f}**{l['units']}~", f"DTM*472*D8*{d8(l['dos'])}~"]
            if p["status"] == "4":
                st.append(f"CAS*CO*{p['carc']}*{p['billed']:.2f}~")
            else:
                st.append(f"CAS*CO*45*{p['billed'] - p['allowed']:.2f}~")
                if p["pr"]:
                    st.append(f"CAS*PR*{p.get('pr_carc') or '2'}*{p['pr']:.2f}~")
                st.append(f"AMT*B6*{p['allowed']:.2f}~")
            st.append(f"REF*6R*{p['line']}~")
    st.append(f"SE*{len(st) + 1}*{n:04d}~")
    seg += st
seg += [f"GE*{len(by_check)}*2~", "IEA*1*000000002~"]
with open(f"{OUT}/remittance_835.txt", "w") as f:
    f.write("\n".join(seg) + "\n")

# ---------- optional reports ----------
with open(f"{OUT}/denial_report.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["Claim #", "Line #", "CPT", "Payer", "Group Code", "Denial Code", "Denied Amount", "Denial Date"])
    for p in payments:
        if p["status"] == "4":
            w.writerow([p["claim"], p["line"], p["cpt"], p["payer"], p["group"], p["carc"], money(p["billed"]), date_s(p["check"])])

with open(f"{OUT}/cpt_frequency.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["Provider", "NPI", "CPT", "Count", "From", "To"])
    for prov in PROVIDERS:
        for cpt, n in sorted(Counter(c["cpt"] for c in charges if c["prov"] is prov).items()):
            w.writerow([prov["name"], prov["npi"], cpt, n, date_s(START), date_s(END)])

STAFF = [("Maria", "Gonzalez", "Front desk"), ("Carol", "Zztest", "Billing specialist"), ("James", "Okafor", "Medical assistant")]
with open(f"{OUT}/staff_roster.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["First Name", "Last Name", "Role", "NPI", "DOB"])
    for fn, ln, role in STAFF:
        w.writerow([fn, ln, role, "", ""])

# fake LEIE file in the official OIG column layout: "Carol Zztest" is a planted (fictional) match
with open(f"{OUT}/leie_sample.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["LASTNAME", "FIRSTNAME", "MIDNAME", "BUSNAME", "GENERAL", "SPECIALTY", "UPIN", "NPI", "DOB", "ADDRESS",
                "CITY", "STATE", "ZIP", "EXCLTYPE", "EXCLDATE", "REINDATE", "WAIVERDATE", "WVRSTATE"])
    w.writerow(["ZZTEST", "CAROL", "A", "", "BILLING", "", "", "0000000000", "19700101", "1 TEST WAY", "FAKETOWN", "ZZ", "00000",
                "1128a1", "20200115", "00000000", "00000000", ""])
    for i in range(1, 40):
        w.writerow([f"FAKEPERSON{i:02d}", f"NAME{i:02d}", "", "", "OTHER", "", "", "0000000000", "19600101", "", "", "ZZ", "00000",
                    "1128b4", "20190101", "00000000", "00000000", ""])

# ---------- Tier 2 chart notes (planted documentation issues) ----------
MDM = {
    "sf": ("One minor, self-limited problem.", "No data reviewed or ordered.", "Minimal risk: reassurance and gentle skin care."),
    "low": ("Two self-limited problems.", "Reviewed the prior visit note.", "Low risk: over-the-counter hydrocortisone cream."),
    "mod": ("One chronic illness with mild exacerbation (psoriasis flare on elbows and knees).",
            "Reviewed the external pathology report from the prior biopsy and ordered a CBC with metabolic panel.",
            "Moderate risk: prescription drug management - started clobetasol 0.05% ointment twice daily and reviewed side effects."),
    "high": ("One chronic illness with severe exacerbation and progression despite treatment (widespread plaque psoriasis, 30% BSA).",
             "Reviewed records from two outside dermatologists, ordered TB testing and hepatitis panel, discussed the case with the rheumatologist.",
             "High risk: decision to start systemic immunosuppressive therapy (methotrexate) requiring intensive monitoring for toxicity."),
}
LEVEL = {"99202": "sf", "99212": "sf", "99203": "low", "99213": "low", "99204": "mod", "99214": "mod", "99205": "high", "99215": "high"}
DOWN = {"99215": "99214", "99205": "99204"}
UP = {"99213": "99214", "99203": "99204"}
PROC_TEXT = {
    "11102": "Tangential (shave) biopsy of one lesion, left forearm, 6 mm. Consent obtained, lidocaine with epinephrine, hemostasis with aluminum chloride. Specimen to pathology.",
    "11103": "Additional tangential biopsy, right shoulder, 5 mm, same technique.",
    "11104": "Punch biopsy (4 mm) of one lesion, upper back. Closed with one simple suture. Specimen to pathology.",
    "17000": "Cryotherapy destruction of one actinic keratosis, left temple, two freeze-thaw cycles.",
    "17003": "Cryotherapy destruction of additional actinic keratoses (each lesion counted), same session.",
    "17004": "Cryotherapy destruction of 15 or more actinic keratoses on the scalp and face.",
    "17110": "Cryotherapy destruction of benign lesions (common warts), up to 14 lesions on the hands.",
}
gold_notes = {}
notes = {}
for claim, lines in claims_lines.items():
    first = lines[0]
    prov = first["prov"]
    acct, pname = first["pat"]
    last, fname = [x.strip() for x in pname.split(",", 1)]
    ems = [l for l in lines if l["cpt"] in LEVEL]
    procs = [l for l in lines if l["cpt"] in PROC_TEXT]
    documented, mod25_ok = None, True
    if ems:
        billed = ems[0]["cpt"]
        documented = billed
        if prov["profile"] == "high" and billed in DOWN and rng.random() < 0.45:
            documented = DOWN[billed]                         # PLANTED overcoding (Alice)
        if prov["profile"] == "low" and billed in UP and rng.random() < 0.45:
            documented = UP[billed]                           # PLANTED undercoding (Bob)
        if procs and "25" in ems[0]["mods"] and prov["profile"] == "high" and rng.random() < 0.35:
            mod25_ok = False                                  # PLANTED unsupported modifier 25 (Alice)
    body = [
        "SUNNY DERMATOLOGY - PROGRESS NOTE", "*** SYNTHETIC TEST RECORD - FICTIONAL PATIENT - NOT REAL PHI ***",
        f"Patient: {fname} {last}", f"DOB: {dob(acct).strftime('%m/%d/%Y')}", f"Account: {acct}",
        f"Phone: (555) 01{acct[-1]}-{acct[-4:]}", f"Address: {int(acct[-3:]) + 10} Maple Street, Springfield",
        f"Date of service: {date_s(first['dos'])}", f"Rendering provider: {prov['name']}", ""]
    if ems and mod25_ok:
        p_, d_, r_ = MDM[LEVEL[documented]]
        body += ["Chief complaint: follow-up of skin concerns." + (" Also here for a scheduled procedure." if procs else ""),
                 "HPI: The patient reports the concerns below; history reviewed with the patient today.",
                 "Exam: Focused skin examination of the affected areas.",
                 f"Problems addressed: {p_}", f"Data: {d_}", f"Risk and management: {r_}"]
        if procs:
            body.append("This evaluation is separate from and in addition to the procedure below.")
    elif ems and not mod25_ok:
        body += ["Chief complaint: here only for the scheduled procedure.",
                 "HPI: No new complaints. The patient came in for the procedure planned at the last visit.",
                 "Exam: Examination limited to the procedure site. No other problems evaluated today."]
    for l in procs:
        body.append(f"Procedure ({l['cpt']}): {PROC_TEXT[l['cpt']]}")
    body += ["", "Plan: Return in 3 months or sooner if needed.", f"Electronically signed: {prov['name']}"]
    name = f"{acct}_{first['dos'].isoformat()}_{claim}.txt"
    notes[name] = "\n".join(body) + "\n"
    if ems:
        gold_notes[claim] = {"billed_em": ems[0]["cpt"], "documented_em": documented, "mod25_billed": "25" in ems[0]["mods"],
                             "mod25_supported": mod25_ok if "25" in ems[0]["mods"] else None}
with zipfile.ZipFile(f"{OUT}/chart_notes.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for name, text in notes.items():
        z.writestr(name, text)

g["tier2_planted"] = {
    "overcoded_em_claims": sorted(c for c, v in gold_notes.items() if v["documented_em"] != v["billed_em"] and v["billed_em"] in DOWN),
    "undercoded_em_claims": sorted(c for c, v in gold_notes.items() if v["documented_em"] != v["billed_em"] and v["billed_em"] in UP),
    "unsupported_mod25_claims": sorted(c for c, v in gold_notes.items() if v["mod25_supported"] is False),
    "note": "The Tier 2 sample is random (seeded per run); compare sampled claims against these lists."}
g["exclusion_planted"] = {"staff": "Carol Zztest", "leie_file": "leie_sample.csv", "expected": "possible_match (name only, no NPI)"}

# One source of truth: the approved docs/golden_expected.json is copied verbatim; the generator's own
# computed answers go to generated_answers.json (tests/golden_single_source.test.ts compares them).
import shutil
shutil.copyfile(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "golden_expected.json"), f"{OUT}/golden_expected.json")
with open(f"{OUT}/generated_answers.json", "w") as f:
    json.dump(g, f, indent=2, default=str)


with open(f"{OUT}/README.txt", "w") as f:
    f.write("""SYNTHETIC TEST DATA - ALL FICTIONAL - NO REAL PATIENTS
Practice: Sunny Dermatology (fake). Providers: Dr Alice Smith (NPI 1111111111), Dr Bob Lee (NPI 2222222222).
Payers: Medicare, Blue Cross. Period: 10/01/2025 - 09/15/2026.

Required for Tier 1 (use EITHER the CSV pair OR the X12 pair - same data):
  charge_detail.csv   or  claims_837p.txt      claims: CPT, modifiers, ICD-10, provider, DOS
  payment_detail.csv  or  remittance_835.txt   payments: allowed, paid, CARC/RARC, status
  ar_aging.csv                                  A/R aging by payer
Optional:
  fee_schedule_bluecross.csv  Blue Cross contract rates (unlocks commercial underpayments)
  denial_report.csv           denied lines (used when 835s are incomplete)
  cpt_frequency.csv           CPT counts per provider (E/M quick screen)
  staff_roster.csv            staff names for exclusion screening
Admin > Reference data:
  leie_sample.csv             fake OIG LEIE file ("Carol Zztest" is a planted match)
Tier 2:
  chart_notes.zip             one note per encounter (<account>_<DOS>_<claim>.txt); upload the ZIP on the
                              Tier 2 sample page and only the sampled encounters are used

golden_expected.json = the correct answers the engines must produce (golden dataset).
Planted issues: Dr Alice E/M skew high + heavy modifier 25; Dr Bob E/M skew low, unspecified dx L98.9,
charge lag 6-10 days; Blue Cross denial rate over 10%; E/M without 25 next to procedures (bundling denials);
timely-filing denials; 6 duplicate lines; 10 lines missing dx; 8 claims with two primary biopsies (11102);
5 claims with 17004 + 17000; Blue Cross underpaying 99214 and 11102 by 5% from 03/01/2026;
A/R over 120 days high for Blue Cross. Chart notes: some of Alice's 99215 visits document only moderate MDM,
some of Bob's 99213 visits document moderate MDM, some of Alice's modifier-25 visits document no separate E/M.
""")
print(json.dumps({k: g[k] for k in ["totals", "denials", "ar", "hygiene", "underpayment", "modifier25_rate"]}, indent=1, default=str))

# =====================================================================
# Hearing-care / audiology practice (PRD 8.12 audiology rules pack). FICTIONAL DATA ONLY.
# Written to <output>/hearing/: CSVs for manual upload, golden_hearing_expected.json, and
# audiology_rules_test.sql (self-checking SQL test that always rolls back). No randomness, so the
# dermatology files and golden answers above never change.
# =====================================================================
H_OUT = os.path.join(OUT, "hearing")
os.makedirs(H_OUT, exist_ok=True)
H_PAYERS = {"Medicare": "medicare", "BCBS FEP": "commercial", "Healthfirst": "commercial"}
H_AS_OF = "2026-09-15"
# claim, patient, payer, dos, created, [(cpt, modifiers, charge, paid, denial_carc)]
H_CLAIMS = [
    ("HCL900001", "HP01", "Medicare",    "2026-03-10", "2026-03-13", [("V5261", "",   4000, 0, None)]),          # Medicare hearing aid without GY
    ("HCL900002", "HP02", "Medicare",    "2026-04-12", "2026-04-15", [("V5261", "GY", 3800, 0, None)]),          # GY, no secondary payer
    ("HCL900003", "HP03", "Medicare",    "2026-05-01", "2026-05-04", [("V5261", "GY", 3600, 0, None)]),          # GY with a secondary: OK
    ("HCL900004", "HP03", "Healthfirst", "2026-05-01", "2026-05-04", [("92557", "",   120, 60, None)]),
    ("HCL900005", "HP04", "BCBS FEP",    "2026-02-02", "2026-02-05", [("V5257", "RT", 1700, 0, None), ("V5257", "LT", 1700, 0, None)]),  # over $2,500 cap by $900
    ("HCL900006", "HP05", "BCBS FEP",    "2026-02-20", "2026-02-23", [("V5257", "",   2000, 0, None)]),          # under cap: OK
    ("HCL900007", "HP06", "Healthfirst", "2026-06-01", "2026-06-04", [("V5257", "",   2200, 0, "4")]),           # miscoded / style mismatch
    ("HCL900008", "HP07", "Healthfirst", "2026-06-15", "2026-06-18", [("V5261", "",   4200, 0, "197")]),         # no prior authorization
    ("HCL900009", "HP08", "Healthfirst", "2026-07-01", "2026-07-03", [("92557", "",   120, 0, None), ("92563", "", 60, 0, None)]),  # bundling, no modifier
    ("HCL900010", "HP09", "Healthfirst", "2026-07-01", "2026-07-03", [("92557", "",   120, 0, None), ("92550", "59", 50, 0, None)]),  # modifier 59: OK
    ("HCL900011", "HP10", "Healthfirst", "2026-01-05", "2026-05-10", [("V5257", "",   1500, 0, None)]),          # filed 125 days late (limit 90)
    ("HCL900012", "HP11", "Healthfirst", "2026-03-01", "2026-03-04", [("V5257", "",   2400, 2400, None)]),       # paid in 835, still in A/R 120+
]
H_AR = [("Healthfirst", "120+", 5000)]
H_EXPECTED = {
    "medicare_hearing_aid": {"count": 1, "usd": 4000}, "gy_no_secondary": {"count": 1, "usd": 0},
    "hearing_aid_style": {"count": 1, "usd": 2200}, "benefit_cap": {"count": 1, "usd": 900},
    "hearing_aid_prior_auth": {"count": 1, "usd": 4200}, "audiometry_bundling": {"count": 1, "usd": 0},
    "hearing_timely_filing": {"count": 1, "usd": 1500}, "paid_not_posted": {"count": 1, "usd": 0},
}
us = lambda iso: f"{iso[5:7]}/{iso[8:10]}/{iso[:4]}"
with open(f"{H_OUT}/charge_detail_hearing.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["Claim #", "Line #", "Patient Acct", "Patient Name", "DOS", "Rendering NPI", "Rendering Provider", "Primary Payer",
                "POS", "CPT", "Modifiers", "Units", "Dx Codes", "Charge Amt", "Claim Created"])
    for cl, pat, payer, dos, created, lines in H_CLAIMS:
        for i, (cpt, mods, chg, _paid, _carc) in enumerate(lines, 1):
            w.writerow([cl, i, f"ACCT{pat}", f"Patient, Hearing {pat}", us(dos), "3333333333", "Dr Test Audiologist", payer, "11",
                        cpt, mods, 1, "H90.3", f"${chg:,.2f}", us(created)])
with open(f"{H_OUT}/payment_detail_hearing.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["Claim #", "Line #", "CPT", "Payer", "Billed", "Allowed", "Paid", "Patient Resp", "Adj Group", "CARC",
                "Patient Resp CARC", "RARC", "Claim Status", "Check Date", "Check #"])
    for cl, pat, payer, dos, created, lines in H_CLAIMS:
        for i, (cpt, mods, chg, paid, carc) in enumerate(lines, 1):
            if paid or carc:
                w.writerow([cl, i, cpt, payer, f"${chg:,.2f}", f"${paid:,.2f}", f"${paid:,.2f}", "$0.00", "CO" if carc else "",
                            carc or "", "", "", "4" if carc else "1", us(H_AS_OF), "CHKH0001"])
with open(f"{H_OUT}/ar_aging_hearing.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["Payer", "As Of", "0-30", "31-60", "61-90", "91-120", "120+"])
    for payer, _b, bal in H_AR:
        w.writerow([payer, us(H_AS_OF), "$0.00", "$0.00", "$0.00", "$0.00", f"${bal:,.2f}"])
with open(f"{H_OUT}/golden_hearing_expected.json", "w") as f:
    json.dump({"_note": "Expected audiology rules results for the fictional hearing practice (PRD 8.12).",
               "period": [str(START), str(END)], "rules": H_EXPECTED}, f, indent=2)

def _q(v):
    return "null" if v is None else "'" + str(v).replace("'", "''") + "'"
sql = [
    "-- Audiology rules test (PRD 8.12). GENERATED by tools/generate_synthetic_data.py - FICTIONAL DATA ONLY.",
    "-- Inserts a fictional hearing practice, runs engine_specialty, compares with golden_hearing_expected.json,",
    "-- then ALWAYS raises an exception so every row is rolled back. Read the result in the error message:",
    "--   'AUDIOLOGY RULES PASSED ...' or 'AUDIOLOGY RULES FAILED ...'.",
    "do $test$",
    "declare v_org uuid := gen_random_uuid(); v_run uuid; v_out jsonb; v_bad text := ''; r record; v_claim uuid; v_line uuid;",
    "  v_expected jsonb := " + _q(json.dumps(H_EXPECTED)) + "::jsonb;",
    "begin",
    "  insert into organizations (id, name, specialty) values (v_org, 'Fictional Hearing Test Practice', 'Audiology / hearing aids');",
]
for n, t in H_PAYERS.items():
    sql.append(f"  insert into payers (org_id, name, payer_type) values (v_org, {_q(n)}, {_q(t)});")
for cl, pat, payer, dos, created, lines in H_CLAIMS:
    sql.append(f"  insert into claims (org_id, claim_number, patient_hash, payer_id, dos, claim_created) select v_org, {_q(cl)}, {_q(pat)}, id, {_q(dos)}, {_q(created)} from payers where org_id = v_org and name = {_q(payer)} returning id into v_claim;")
    for i, (cpt, mods, chg, paid, carc) in enumerate(lines, 1):
        arr = "array[" + _q(mods) + "]::text[]" if mods else "'{}'::text[]"
        sql.append(f"  insert into claim_lines (claim_id, org_id, line_no, cpt, modifiers, units, charge, paid) values (v_claim, v_org, {i}, {_q(cpt)}, {arr}, 1, {chg}, {paid if paid else 'null'}) returning id into v_line;")
        if carc:
            sql.append(f"  insert into denials (org_id, claim_line_id, carc, category, denied_amount) values (v_org, v_line, {_q(carc)}, 'other', {chg});")
for payer, bucket, bal in H_AR:
    sql.append(f"  insert into ar_snapshots (org_id, as_of, payer_id, bucket, balance) select v_org, {_q(H_AS_OF)}, id, {_q(bucket)}, {bal} from payers where org_id = v_org and name = {_q(payer)};")
sql += [
    f"  insert into audit_runs (org_id, tier, status, period_start, period_end) values (v_org, 1, 'running', {_q(str(START))}, {_q(str(END))}) returning id into v_run;",
    "  v_out := public.engine_specialty(v_run);",
    "  for r in select key, value from jsonb_each(v_expected) loop",
    "    if coalesce((v_out->>r.key)::int, -1) <> (r.value->>'count')::int then",
    "      v_bad := v_bad || format(' %s: count %s expected %s;', r.key, v_out->>r.key, r.value->>'count'); end if;",
    "    if coalesce((select dollar_impact from findings where run_id = v_run and category = r.key), 0) <> (r.value->>'usd')::numeric then",
    "      v_bad := v_bad || format(' %s: usd %s expected %s;', r.key, (select dollar_impact from findings where run_id = v_run and category = r.key), r.value->>'usd'); end if;",
    "  end loop;",
    "  if v_bad = '' then raise exception 'AUDIOLOGY RULES PASSED (% rules fired, all rolled back)', (select count(*) from findings where run_id = v_run);",
    "  else raise exception 'AUDIOLOGY RULES FAILED:%', v_bad; end if;",
    "end $test$;",
]
open(f"{H_OUT}/audiology_rules_test.sql", "w").write("\n".join(sql) + "\n")
