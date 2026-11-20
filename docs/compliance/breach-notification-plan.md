# RevControl breach notification plan

**Draft for counsel review** · 20 November 2026. Not legal advice or an adopted notification policy.

## Activation and responsibilities

Use this plan for a suspected impermissible acquisition, access, use or disclosure of PHI. Treat unexplained cross-tenant access, misdirected sensitive email, exposed objects/keys, compromised accounts or an unapproved AI disclosure as reportable internally immediately. No PHI incident is asserted by this draft; the current environment is synthetic-only.

Appoint a privacy lead, incident commander, counsel contact and deputies before launch. Staff report suspicions through a restricted incident channel. `info@revcontrolai.com` is the public support contact, not a place to send patient details or passwords. The app's scrubbed logs may assist investigation but cannot alone prove no PHI was disclosed.

## First response

1. Record discovery UTC, reporter, systems and fixed event codes in a restricted incident record; omit patient detail from ordinary tickets and email.
2. Contain through approved account/session revocation, credential isolation or affected-function shutdown. Keep real uploads OFF; preserve audit chains, signed agreements, reports, storage metadata and relevant provider evidence.
3. Engage privacy lead/counsel promptly; contact affected covered entities according to the applicable BAA. Do not wait for a complete investigation if contractual notice is due sooner.
4. Keep a decision log and a rolling affected-population assessment. Do not delete rows, rewrite reports or restore over evidence without an approved preservation plan.

## Counsel's assessment

Determine whether information was PHI and unsecured under applicable HHS guidance, whether an exception applies, and whether documented risk assessment demonstrates a low probability of compromise. Assess at least: nature/extent of PHI and identifiers/re-identification risk; unauthorized recipient; whether information was actually acquired/viewed; and mitigation. Encryption is not automatically a safe harbor: method, key compromise, plaintext exposure and applicable guidance matter. Document rationale even when notification is not required.

## Notices and deadlines

- As business associate, notify the covered entity without unreasonable delay and no later than 60 calendar days after discovery where HIPAA applies; the BAA may require much sooner. Counsel determines the operative discovery date and any permitted law-enforcement delay. See 45 CFR 164.410.
- Covered-entity individual notice is generally without unreasonable delay and within 60 calendar days; counsel determines responsibility, content and delivery under 45 CFR 164.404.
- HHS notice for breaches affecting 500 or more individuals is generally contemporaneous within the 60-day period; smaller breaches generally follow the annual reporting rule within 60 days after calendar-year end. See 45 CFR 164.408.
- Media notice applies where more than 500 residents of a state/jurisdiction are affected, subject to 45 CFR 164.406. State law, contracts and other regulators may impose shorter or additional duties. These rules require counsel validation; not every incident follows the same timeline.

Do not automate external notices from the app. Counsel approves recipients, factual content, affected counts, delivery, contact center and any substitute notice. Use secure notice handling; do not expose incident details in the Admin feed or routine templates.

## Closure and exercise

Maintain evidence of discovery, assessment, notices/receipts, mitigation and the basis for any no-notification decision in restricted storage. Counsel establishes retention consistent with HIPAA documentation requirements and legal holds. Conduct a synthetic tabletop before launch covering an email disclosure and tenant breach; record decision times and missing contacts. No tabletop or notices were performed today.

Sources for counsel: https://www.hhs.gov/hipaa/for-professionals/breach-notification/index.html and 45 CFR 164.400–414. Actual vendor/BAA notice clauses still need review.