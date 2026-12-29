# BEST BRYT VENTURES website migration

Intended public domain: **bestbrytventures.com**.
Chosen backend: **the existing BESTBRYT Fuel App Convex database**.
Existing Fuel App repository: https://github.com/brightoppong47-code/bestbryt-fuel-credit
Its Pages workflow currently builds against https://blissful-hawk-149.convex.cloud.

## Source transfer

The fuel-website directory contains all 13 text source files from AppDeploy production app best-bryt-ventures-dotxd6, version 1792873411912, unchanged. It includes the three SVG resources returned by the source inventory. This is a source snapshot for migration, not a working Convex conversion.

The root index.html, .nojekyll and .well-known/assetlinks.json are unchanged. No DNS change, production deployment, customer export or database write has been made.

The original source uses @appdeploy/client and @appdeploy/sdk for authentication, API calls, database access and photo storage. AppDeploy injects these dependencies; the exported package.json does not install them. GitHub Pages cannot run backend/index.ts. Do not publish this snapshot as the migrated application.

## Integration findings

The AppDeploy site uses fuel_credit_applications, fuel_credit_customers and fuel_credit_transactions. The existing Convex app uses drivers, transactions, payments, branches and Convex Auth. The schemas and monetary rules differ, so copying table records directly would be incorrect.

Convex driver registration requires an active branch, Ghana Card number, account sequence, authenticated registrar and a trading code. Existing driver registration may also create a Smart Trading request. Public website applications must enter a separate review queue before an authorized registration; they must not directly create fuel, payments or trading requests.

Use the Fuel App's existing server-side role and branch checks. Keep fuel issuance, collections and reports in the existing app so the website does not introduce a second financial rules engine.

## Remaining release requirements

1. Back up and inventory all AppDeploy applications, customer records, transactions and selfie files through an authorized export. Source access alone is not a data backup.
2. Add an isolated website application-review queue to the existing Convex project; enforce owner-only review, bounded queries, validation and duplicate submission protection.
3. Adapt public application capture, photo storage and administrator access to Convex. Preserve the existing homepage design and route operational staff to the existing Fuel App.
4. Prepare a reviewed mapping/import for any historical AppDeploy records, including source IDs, customer matches and reconciliation of principal, interest and payments. Do not insert old transactions into live financial tables without reconciliation.
5. Validate authorization, application submission, retry behavior, camera/GPS capture, records and monetary totals in an isolated environment.
6. Prepare the static build and deployment workflow while retaining Android verification files.
7. Inspect the current DNS and GitHub Pages settings, configure bestbrytventures.com and HTTPS after the build is ready, and retain all Smart Trading and All Saints Computers subdomain records.

Do not place deploy keys, database exports or personal customer data in this public repository.
