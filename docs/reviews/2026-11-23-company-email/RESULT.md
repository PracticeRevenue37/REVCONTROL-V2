# Company email inventory — 23 November 2026

Preview sender: RevControl <noreply@revcontrolai.com>, managed notify.revcontrolai.com, Reply-To info@revcontrolai.com. NOT published; deployed event sending and auth hook routing remain unverified. Gmail standby requires EMAIL_GMAIL_FALLBACK_ENABLED=true plus EMAIL_PROVIDER=gmail; absent flag is OFF. Paubox setup unchanged. No automatic failover after uncertain managed sends.

All notices use fixed text; free-form patient/contact/workflow/report fields and attachments are excluded. Issued invitation capabilities and auth URLs/codes remain necessary for account actions. BAA email links to authenticated downloads; stored evidence/hash verification unchanged.

| Email type | Old sender | New sender | Normal recipient | Content changed |
|---|---|---|---|---|
| call_request_team | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | info@revcontrolai.com | Yes: short notice / secure link |
| welcome | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| baa_signed | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Signer and practice owner | Yes: short notice / secure link |
| upload_problem | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| report_ready | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| tier2_report_ready | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| sample_ready | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| reminder_upload | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| repeat_audit_declined | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| reaudit_due | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| invite | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Invited address | Yes: short notice / secure link |
| security_lockout | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| mfa_enabled | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| mfa_disabled | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| mfa_reset | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| mfa_recovery_used | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| password_changed | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| admin_alert | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | info@revcontrolai.com | Yes: short notice / secure link |
| admin_new_signup | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | info@revcontrolai.com | Yes: short notice / secure link |
| appeal_deadline | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| monitoring_summary | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | Affected user / existing practice recipient | Yes: short notice / secure link |
| admin_monitoring_review | Gmail (sandbox configuration) | RevControl <noreply@revcontrolai.com> | info@revcontrolai.com | Yes: short notice / secure link |
| auth-signup | Auth sender unverified | RevControl <noreply@revcontrolai.com> | Auth-controlled recipient | Yes: short notice / secure link |
| auth-invite | Auth sender unverified | RevControl <noreply@revcontrolai.com> | Auth-controlled recipient | Yes: short notice / secure link |
| auth-magiclink | Auth sender unverified | RevControl <noreply@revcontrolai.com> | Auth-controlled recipient | Yes: short notice / secure link |
| auth-recovery | Auth sender unverified | RevControl <noreply@revcontrolai.com> | Auth-controlled recipient | Yes: short notice / secure link |
| auth-email_change | Auth sender unverified | RevControl <noreply@revcontrolai.com> | Auth-controlled recipient | Yes: short notice / secure link |
| auth-reauthentication | Auth sender unverified | RevControl <noreply@revcontrolai.com> | Auth-controlled recipient | Yes: short notice / secure link |

## Verification
- 28 samples accepted and 28 managed sent events at11:02:42–11:02:58UTC, all to revlensucontrolbilling+emailtest@gmail.com. Inbox receipt pending.
- Auth tests used rendered sample templates with non-working login link/code, not real signup/reset/email-change actions. No users, real tokens, audits or practice records created. Summit TEST synthetic labels/adversarial fields were discarded; no real patient data or signed documents used.
- Full offline suite:1,322passed/14skipped/0failed; preview build OK. Privacy, recipient, provider, attachment refusal and existing event eligibility regressions pass.
- Protected previews:23app entries (22normal plus prior invitation-test) and6auth templates ready. Nine notice layout checks390/1024/1440 and two legal contact checks passed; BAA link requires sign-in.
- Visible contacts already use info except legal/BAA updated. Future BAA PDF footer updated; canonical prose and retained signed PDFs unchanged. Private standby Gmail and approved test addresses remain in source.
- No SQL, provider secret changes or publication. Genuine signed-in downloads and live auth/event hookup remain unverified.
