# BEST BRYT website migration

Public domain selected by the owner: **bestbrytventures.com**.
Backend selected by the owner: **the existing BESTBRYT Fuel App Convex database**.

## Implemented in this draft

- Preserved all 13 original AppDeploy text source files unchanged in fuel-website/ from production app best-bryt-ventures-dotxd6, version 1792873411912.
- Added the independent public website in website/ with the existing logo, vehicle illustrations, colours and homepage content. Staff operations link to the existing Fuel App instead of duplicating its financial calculations.
- Replaced the public application submission with the Convex intake action websiteApplications:submit. The form captures a compressed selfie and GPS/digital address, validates consent and preserves a payload-bound retry key on a failed submission. No personal fields or photos are written to browser storage.
- Added unit tests and isolated browser tests with dummy GPS/camera and mocked API responses; no test sends a real application.
- Added a static artifact builder retaining the existing Android assetlinks file. The root page and Android verification remain unchanged in the branch. The old AppDeploy backend is excluded from the release artifact.
- Added validation and a manual publishing workflow. Merely merging this PR does not invoke that publishing workflow. Website intake remains disabled in website/config.mjs.

Companion backend PR: https://github.com/brightoppong47-code/bestbryt-fuel-credit/pull/25

## Required before release

1. Verify whether the old AppDeploy site has historical applications, customers, transactions or selfie files. A source snapshot does not back up business records. If records exist, create an authorized export and reconcile a reviewed mapping before retiring the old site.
2. Review and deploy the companion additive Convex backend with intake disabled, followed by the Fuel App frontend. It provides an owner-only Website Applications inbox, review history and backup support.
3. Verify the production Convex deployment and actual staff portal URL. Production currently identified in the Fuel App's workflow is https://blissful-hawk-149.convex.cloud. No deployment key belongs in this website.
4. Review DOMAIN_SETUP.md, including the effect of assigning a domain to an account-level Pages site on other project URLs. Confirm existing app base paths and domain settings before switching.
5. After approval and backend verification, activate WEBSITE_APPLICATIONS_ENABLED in Convex and applicationsEnabled in website/config.mjs. Publish the reviewed static artifact, connect bestbrytventures.com, verify HTTPS and Android association, and check staff/app links.

The old AppDeploy application is retained. No production deployment, customer/financial record import, backend environment change or DNS modification has been performed.
