# Domain cutover plan: bestbrytventures.com

This is a prepared plan, not an applied DNS change. Keep the current site and applications available until the backend, website and any historical records are verified.

1. In this repository's Settings → Pages, confirm the intended deployment source and review the current custom domain. Use GitHub Actions for the prepared manual publishing workflow.
2. Check every existing project Pages URL first. Giving an account-level github.io site a custom domain can also change project-site URLs unless those projects have their own custom domains. Verify the Fuel App's actual staff URL and base path and update website/config.mjs accordingly. Preserve Smart Trading and All Saints Computers domains and the existing Android verification paths.
3. Add bestbrytventures.com to GitHub Pages before editing the registrar records. Retain email MX/TXT records, domain-verification TXT records and unrelated subdomain records.
4. Once the approved website is deployed, configure the apex using the records below, replacing only conflicting apex hosting records. Do not add duplicate conflicting apex ALIAS/ANAME and A records. Record the previous values for rollback.

| Type | Host | Value |
| --- | --- | --- |
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| CNAME | www | brightoppong47-code.github.io |

GitHub also supports an ALIAS/ANAME at the apex to brightoppong47-code.github.io as an alternative to the A records when the DNS provider supports it. Review any current apex AAAA records for consistency before HTTPS verification.

5. Verify GitHub's DNS check and certificate, enable Enforce HTTPS, and check apex/www routing, all resources, the staff portal, and /.well-known/assetlinks.json. Only then enable the reviewed application intake against the intended Convex project.

Official references, checked 29 December 2026:

- https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site
- https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages
- https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https
