# Deferred lint — 10 November 2026

No rule disabled. Exact file/line positions below are after formatting. Explicit-any sites are retained for approval, especially financial/PHI/auth paths; regex/Unicode sites can affect parsing/security; hook dependencies can change timing and behavior.

| File | Line | Severity | Rule | Finding |
|---|---:|---|---|---|
| src/backend/fns/_shared/alerts.server.ts | 124 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/_shared/alerts.server.ts | 215 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/admin-control.server.ts | 23 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/admin-control.server.ts | 33 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/admin-control.server.ts | 501 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/admin-control.server.ts | 501 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/chart-review.server.ts | 82 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/chart-review.server.ts | 98 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/chart-review.server.ts | 102 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/chart-review.server.ts | 106 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/chart-review.server.ts | 177 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/chart-review.server.ts | 211 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/chart-review.server.ts | 213 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/chart-review.server.ts | 252 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/chart-review.server.ts | 253 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/chart-review.server.ts | 405 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/connectors/types.ts | 46 | Error | no-control-regex | Unexpected control character(s) in regular expression: \x00, \x1f. |
| src/backend/fns/connectors/types.ts | 57 | Error | no-control-regex | Unexpected control character(s) in regular expression: \x00, \x1f. |
| src/backend/fns/email-delivery.server.ts | 60 | Error | no-control-regex | Unexpected control character(s) in regular expression: \x00. |
| src/backend/fns/manage-users.server.ts | 51 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/parse-file.server.ts | 103 | Error | no-irregular-whitespace | Irregular whitespace not allowed. |
| src/backend/fns/parse-file.server.ts | 112 | Error | no-irregular-whitespace | Irregular whitespace not allowed. |
| src/backend/fns/parse-file.server.ts | 1713 | Error | no-useless-escape | Unnecessary escape character: \-. |
| src/backend/fns/refresh-reference.server.ts | 76 | Error | no-irregular-whitespace | Irregular whitespace not allowed. |
| src/backend/fns/refresh-reference.server.ts | 293 | Error | no-irregular-whitespace | Irregular whitespace not allowed. |
| src/backend/fns/run-audit.server.ts | 35 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/run-audit.server.ts | 40 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/run-audit.server.ts | 191 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/run-audit.server.ts | 206 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/run-audit.server.ts | 216 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/run-audit.server.ts | 226 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/run-audit.server.ts | 291 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/run-audit.server.ts | 312 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/run-audit.server.ts | 313 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/run-audit.server.ts | 313 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/tier2.server.ts | 58 | Error | no-irregular-whitespace | Irregular whitespace not allowed. |
| src/backend/fns/tier2.server.ts | 109 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/tier2.server.ts | 113 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/tier2.server.ts | 113 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/tier2.server.ts | 125 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/tier2.server.ts | 161 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/backend/fns/tier2.server.ts | 305 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/components/Turnstile.tsx | 27 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/admin/ControlCenter.tsx | 51 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/components/admin/ControlCenter.tsx | 579 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/ai-elements/conversation.tsx | 110 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/ai-elements/prompt-input.tsx | 188 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/ai-elements/prompt-input.tsx | 201 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/ai-elements/prompt-input.tsx | 345 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/ai-elements/prompt-input.tsx | 369 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Move your React context(s) to a separate file. |
| src/components/ai-elements/prompt-input.tsx | 371 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/practice/ProvidersEditor.tsx | 35 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/practice/ProvidersEditor.tsx | 38 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/quality/DataQuality.tsx | 23 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/quality/DataQuality.tsx | 30 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/components/recovery/RecoveryLedger.tsx | 214 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/recovery/RecoveryLedger.tsx | 232 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/report-rcm/RcmPrintCopy.tsx | 11 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/report/Cover.tsx | 17 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/security/StepUpProvider.tsx | 30 | Warning | react-hooks/exhaustive-deps | React Hook useEffect has a missing dependency: 'requests.length'. Either include it or remove the dependency array. |
| src/components/security/StepUpProvider.tsx | 30 | Warning | react-hooks/exhaustive-deps | React Hook useEffect has a complex expression in the dependency array. Extract it to a separate variable so it can be statically checked. |
| src/components/tour/TourProvider.tsx | 20 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/tour/TourProvider.tsx | 24 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/ui/TestBadge.tsx | 14 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/ui/button-group.tsx | 78 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/ui/chat-button.tsx | 71 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/components/ui/flow-button.tsx | 4 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Move your React context(s) to a separate file. |
| src/components/ui/flow-button.tsx | 8 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/lib/api.ts | 153 | Error | no-useless-escape | Unnecessary escape character: \-. |
| src/lib/auth.tsx | 49 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/lib/auth.tsx | 50 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/lib/file-security.ts | 100 | Error | no-control-regex | Unexpected control character(s) in regular expression: \x00, \x08, \x0b, \x0c, \x0e, \x1f. |
| src/lib/file-security.ts | 109 | Error | no-control-regex | Unexpected control character(s) in regular expression: \x03, \x04. |
| src/lib/file-security.ts | 153 | Error | no-control-regex | Unexpected control character(s) in regular expression: \x00, \x08, \x0b, \x0c, \x0e, \x1f. |
| src/lib/hooks.ts | 24 | Warning | react-hooks/exhaustive-deps | React Hook useEffect was passed a dependency list that is not an array literal. This means we can't statically verify whether you've passed the correct dependencies. |
| src/lib/hooks.ts | 24 | Warning | react-hooks/exhaustive-deps | React Hook useEffect has a missing dependency: 'load'. Either include it or remove the dependency array. |
| src/lib/phi-hint.ts | 8 | Error | no-useless-escape | Unnecessary escape character: \-. |
| src/lib/router-compat.tsx | 29 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/lib/router-compat.tsx | 41 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/lib/router-compat.tsx | 59 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/lib/router-compat.tsx | 66 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/lib/router-compat.tsx | 150 | Warning | react-hooks/exhaustive-deps | React Hook useEffect has missing dependencies: 'nav' and 'replace'. Either include them or remove the dependency array. |
| src/lib/theme.tsx | 61 | Warning | react-hooks/exhaustive-deps | React Hook useEffect has a missing dependency: 'user?.user_metadata?.appearance'. Either include it or remove the dependency array. |
| src/lib/theme.tsx | 105 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/lib/upload-archive.ts | 90 | Error | no-control-regex | Unexpected control character(s) in regular expression: \x00. |
| src/lib/upload-archive.ts | 90 | Error | no-useless-escape | Unnecessary escape character: \/. |
| src/lib/use-qa-timer.ts | 56 | Warning | react-hooks/exhaustive-deps | React Hook useEffect has a missing dependency: 'flush'. Either include it or remove the dependency array. |
| src/pages/admin/OrgDetail.tsx | 41 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/pages/admin/ProviderDuplicates.tsx | 18 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/pages/admin/QaReview.tsx | 31 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/pages/admin/QaReview.tsx | 62 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/pages/admin/QaReview.tsx | 87 | Warning | react-hooks/exhaustive-deps | The 'findings' logical expression could make the dependencies of useCallback Hook (at line 128) change on every render. To fix this, wrap the initialization of 'findings' in its own useMemo() Hook. |
| src/pages/admin/QaReview.tsx | 187 | Warning | react-hooks/exhaustive-deps | React Hook useEffect has a missing dependency: 'busy'. Either include it or remove the dependency array. |
| src/pages/admin/QaReview.tsx | 271 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/pages/admin/Reference.tsx | 41 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/pages/admin/Reference.tsx | 110 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/pages/admin/RepeatAudits.tsx | 27 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/pages/portal/Audits.tsx | 13 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/pages/portal/Audits.tsx | 22 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/pages/portal/Baa.tsx | 70 | Warning | react-hooks/exhaustive-deps | React Hook useEffect has missing dependencies: 'nav' and 'onSigned'. Either include them or remove the dependency array. If 'onSigned' changes too often, find the parent component that defines it and wrap that definition in useCallback. |
| src/pages/portal/Dashboard.tsx | 39 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/pages/portal/Dashboard.tsx | 49 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/pages/public/Pricing.tsx | 42 | Warning | react-refresh/only-export-components | Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components. |
| src/routes/api/assistant.ts | 42 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/routes/api/assistant.ts | 45 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/routes/api/assistant.ts | 46 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| src/routes/api/signup-check.ts | 54 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 37 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 65 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 71 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 75 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 125 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 141 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 145 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 149 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 213 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 250 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 252 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 285 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 286 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/chart-review/index.ts | 368 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/manage-users/index.ts | 45 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/parse-file/index.ts | 89 | Error | no-irregular-whitespace | Irregular whitespace not allowed. |
| supabase-source/functions/parse-file/index.ts | 98 | Error | no-irregular-whitespace | Irregular whitespace not allowed. |
| supabase-source/functions/parse-file/index.ts | 1395 | Error | no-useless-escape | Unnecessary escape character: \-. |
| supabase-source/functions/refresh-reference/index.ts | 68 | Error | no-irregular-whitespace | Irregular whitespace not allowed. |
| supabase-source/functions/refresh-reference/index.ts | 333 | Error | no-irregular-whitespace | Irregular whitespace not allowed. |
| supabase-source/functions/run-audit/index.ts | 28 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 33 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 132 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 138 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 153 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 249 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 264 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 274 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 284 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 345 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 366 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 367 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/index.ts | 367 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/publish_lock_test.ts | 11 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/publish_lock_test.ts | 21 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/publish_lock_test.ts | 41 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/publish_lock_test.ts | 45 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/publish_lock_test.ts | 45 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/run-audit/publish_lock_test.ts | 47 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/tier2/index.ts | 72 | Error | no-irregular-whitespace | Irregular whitespace not allowed. |
| supabase-source/functions/tier2/index.ts | 117 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/tier2/index.ts | 121 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/tier2/index.ts | 121 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/tier2/index.ts | 132 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/tier2/index.ts | 168 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| supabase-source/functions/tier2/index.ts | 263 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/ai-regression-score.test.ts | 53 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/baa-email-delivery.test.ts | 36 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/engine_golden.test.ts | 38 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/engine_golden.test.ts | 39 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/engine_golden.test.ts | 125 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/engine_golden.test.ts | 133 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/engine_golden.test.ts | 139 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/mfa-staff-removal-guard.test.ts | 6 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/mfa-staff-removal-guard.test.ts | 9 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/parsers.test.ts | 19 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/parsers.test.ts | 37 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/parsers.test.ts | 39 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/parsers.test.ts | 47 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/parsers.test.ts | 61 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/tier2-ai-preflight.test.ts | 5 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/tier2-ai-preflight.test.ts | 30 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/tier2-review-queue.test.ts | 5 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/tier2-review-queue.test.ts | 23 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/tier2-review-queue.test.ts | 34 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/tier2-review-queue.test.ts | 98 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tests/tier2-review-queue.test.ts | 98 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/ai_regression.ts | 75 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/ai_regression.ts | 88 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/ai_regression.ts | 112 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/ai_regression.ts | 113 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/ai_regression.ts | 128 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/ci_golden_engine.ts | 24 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/ci_golden_engine.ts | 134 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/tier2_model_compare.ts | 29 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/tier2_model_compare.ts | 41 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/tier2_model_compare.ts | 64 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/tier2_model_compare.ts | 65 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
| tools/tier2_model_compare.ts | 82 | Error | @typescript-eslint/no-explicit-any | Unexpected any. Specify a different type. |
