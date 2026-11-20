# Contract save coder restriction — unapplied

Live contract_save still permits owner/admin/coder; the app rejects coders. This proposal removes only coder from the installed save allowlist, preserving organization access, existing validation, fresh step-up, immutable version creation and audit logging. It does not change contracts, rates, engine calculations, policies, grants, activation or other RPCs. Members/sales remain refused by this RPC; owner/admin remain eligible only after all existing checks. Undo restores the exact captured function and therefore restores the coder discrepancy. Both fail on unexpected definition drift.

Baseline and proposed MD5 hashes were read from the live catalog; no contract was saved and this SQL was not applied. Saved proposal tests validate role eligibility and unchanged non-role body. Genuine role RPC acceptance must follow a separately approved synthetic setup/cleanup; read-only privileges cannot execute this write function.
