# Technical SEO report

| Check                          | Finding                                                                                                                                                   | Status                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| robots.txt (propforce.io)      | Blocks everything except legal pages until `PORTAL_ALLOW_INDEXING=true` is set on the portal project. **Not set today, so Google cannot index the site.** | Requires Owner Approval (set on launch day) |
| sitemap.xml                    | Generated from live listings, guides and static pages; only listed in robots.txt once indexing is on                                                      | Already built                               |
| robots.txt (app.propforce.io)  | Missing; CRM pages were indexable                                                                                                                         | Fixed (disallow all + `noindex`)            |
| Titles/descriptions            | Editable in admin → Website → SEO; per-listing and per-agent titles                                                                                       | Already built                               |
| Open Graph                     | site name, locale en_AE                                                                                                                                   | Already built                               |
| Structured data                | RealEstateListing + Offer on listings, RealEstateAgent on agent pages, BreadcrumbList                                                                     | Already built                               |
| Organization / WebSite JSON-LD | Not on the home page                                                                                                                                      | Unresolved (add with verified details only) |
| Canonical URLs                 | Listing slugs redirect to canonical; UTM kept                                                                                                             | Already built                               |
| Private routes                 | `/api/`, `/go/`, `/search` disallowed                                                                                                                     | Already Secure                              |

## Launch-day steps

1. Set `PORTAL_ALLOW_INDEXING=true` on the propforce-portal project (Production) and redeploy.
2. Google Search Console: add the domain property propforce.io (DNS TXT record in Vercel DNS), submit `https://propforce.io/sitemap.xml`.
3. Bing Webmaster Tools: import from Search Console.
4. Check URL inspection for the home page and one listing.

The portal is a buyer site for Dubai property. The brief's SaaS keywords ("AI real estate CRM UAE") fit the `/for-agencies` page; no keyword landing pages were added.
