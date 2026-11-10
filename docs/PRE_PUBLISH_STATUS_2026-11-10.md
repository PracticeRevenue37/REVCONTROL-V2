# Pre-publish status — November 10, 14:37 request

## Release decision

**Not published:** conditional “everything passes” approval is not satisfied. No held-report publish/release, SQL, reload or feature-switch changes.

## Changes completed

- Golden comparator now reads the fixture's named payer (Blue Cross) rather than whole-practice totals. Missing payer never falls back. Fixture and engine math untouched; all62 comparator tests pass, including negative controls.
- Missing `admin_failed_signins` entry added to the existing Product switches catalog; its missing database flag remains OFF, proposed routine remains unapplied.

## Corrected financial evidence

The earlier plan repeated a documentation error: November4 version7's actual stored underpayment headline is **$5,106.58**, not$4,896.72. A fresh independent report read confirms the current8af1b3f4 headline matches it. $4,896.72 is the period underpayment value; $5,106.58 is annualized. **No underpayment headline drift** was found between these stored versions. Do not change engine annualization.

Other current headline buckets: agedAR2700, bundling4491.54, E/M0, prevention7988.31. They match the November4stored report. Recoverabledenials2008.22 vs2116.97 accounts for the$108.75 headline reduction22294.65 vs22403.40. Compliancehigh count differs **8 vs10**; exclusions/reference decisions require separate comparison, not a dollar-only “all figures match” claim.

BlueCross130lines/$861.02 matches golden. Whole-practice755/$4896.72 includes Medicare625/$4035.70. Available stored denial, E/M, modifier and AR values match the read golden figures. Full61independentchecks remain unverified without source-membership observations/fixed-date disposableengine. One attempted query assumed engine_jobs.result; it failed read-only and was not used as evidence.

## What would go live

Checkpoint-based inventory (`0adcd94`, recorded November6published checkpoint; actual deployed release not tool-verified):

- **Public/layout:** server metadata, consent/rendering, report wording, title layout, formatting.
- **Uploads/security:** X12 source selection, bounded ingestion, unavailable archive/replace safety holds, LEIE-header rejection, retention/deletion protection. Selected-file isolation absent.
- **AI/coder:** active model execution, strict schema/repair, unavailable summaries, lifecycle notices, inactive model dropdown with creation paused, connection-status and run-outcome attribution. No promotion.
- **Admin/auth:** single fresh-code retention, HTTPdiagnostics, terminalreload status, settings/unavailable cards, security hardening, OFF-gatedhash-onlyfailed-signinUI.
- **Recovery/contracts/appeals:** Estimate labels, shared actions, QuickWins/remit/Winrates scaffolding, evidence tests. Canonicalupsert/reset incomplete.
- **Product/enterprise/feeds:** healthstatus failures, reporthistory/feedback, group/partner/API safeguards, feed/bridge source.
- **Engineering:** CI,61goldencoverage, privacy/isolationnegativecontrols, dependency/security/formatting tooling, documentation. Proposed SQL in docs is not applied by publication.

**Gate caveat:** bug fixes to existing paths are not new opt-in features. New sign-in/QuickWins/Autopilot/archival/canonical/Stripe/status capabilities are OFF or unavailable. ExistingAItest,feedback,Free trimming,releasenotes,reporthistory remain ON100%;Summitdemo ON0%. Cannot truthfully say allfeatureflagsOFF. No switches changed, no approval assumed to silently disable existing capabilities. AItest requires flagON plus user'sfreshcode, conflicting with literalallOFF.

## Applied schema compatibility

Applied retentiongreatest0133, reportcorrection0134, Summitarchive0135, retentioncreation0136 retained. Currentcode uses retentioncreation and correctioncolumns; no failedsignins/reset/archiveRPC is called when its flagOFF. Existingreport math/table policies unchanged. Genuine migration/RLSacceptance NOT RUN; source compatibility is not full database certification. Promptcreation guard remains unapplied and UIcreation paused.

## Tests/security

- **784VitestPASS/4SKIP/0FAIL**; **6BunPASS**; **6PythonPASS** = **796passed**.
- Guardedgoldenengine: **5SKIP**. Docker/disposabledatabase absent. RLS/migrations/staging/authenticcode/republish suites blocked; no live substitute.
- Full lint: **46errors/52warnings** (legacyDeno40, DBgoldentest5, qualityexport1); equivalentoutput/disposableDB acceptance needed before protected rewrites. Not ignored/disabled.
- PreviewbuildOK.69focusedcomparator/flags/productPASS.
- Freshdatabase security scan complete; previouslyignoredfindings unchanged. Fullcode/dependency results stale; deepcode scan not run, no whole-appclean claim.

## SQL / backup / LEIE / smoke

Freshbackup confirmation has not arrived. FullSQLreview+SQLgo required after backup; storageexcluded from dailybackup. Summitreset/restoreproposal preserves original817+3 and snapshotslatest817+4 but canonical/upsert/publicationguard are unfinished; reset not applied alone. Identitymemory/reconcile SQL incomplete; Mariaunchanged. Hash-onlyadminSQL/rollback prepared, unapplied,flagOFF.

OfficialLEIEURL HTTPSdownload fails certificatevalidation locally with bothcurl/Python, noHTTPresponse; TLSnotbypassed. This does not establish historical497mscause. CurrentMain already has perstageerrors, oldstoredfailuregeneric. No actualreload while untesteddeployedpath remains; November3list80583preserved. Needs hostednetwork/dispatch evidence plus testedqueue/freshauthenticator.

No post-publication smoke because no publication. Public health/login could be checked read-only separately, but cannot be reported as post-release. Authenticatedadmin/Summit/AI checks require user'svalidsession/code; never count loginredirects as acceptance.

## Remaining blockers / rollback

- Publish: lint,disposablegolden/RLS/stagingevidence,exactrelease/gateinventory,existingflagdecision.
- SQL: freshbackup/fullSQLgo, completecanonical/exclusionpackage and disposabletransaction/restoretests.
- LEIEreload: verifiedhostedTLS/download and testeddeployedqueuepath/freshadmincode.
- Code rollback: revert only comparator/test/catalog and toolsAGENTS edits from this task. NoDBrollbackneeded; nothingapplied.

Fileschanged: tools/golden-compare.ts, tests/ci-golden-compare.test.ts, src/lib/product-operations.ts, tools/AGENTS.md, thisreport, PROJECT_RECORD, roadmap and approvedplan. No secretsneeded/requested.
