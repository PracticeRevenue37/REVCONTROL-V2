# UI Pack 01 — nateeja

## Effects applied
| Page | Section | Effect | Wajah |
|---|---|---|---|
| Security | Initially below-viewport security cards | E17, 16px / 600ms one-shot reveal | Parallel facts; first-screen content foran visible |
| Free audit | Questions heading, jab initially below viewport ho | E17 | Form aur FAQ answers static; sirf heading par halka motion |

## Skipped on purpose
| Page | Section | Effect considered | Wajah |
|---|---|---|---|
| Pricing | Three-plan card group | E17 | Group initial viewport mein shuru hota hai; prices/comparison unchanged |
| Homepage | Tamam sections | Additional effects | Explicit homepage request nahi; existing marquee, Mesh Drift aur timeline preserve |
| Shared header/footer | Navigation / existing Mesh Drift | E7 / additional background | Shared change homepage ko affect karta; existing controls preserve |
| Practice/staff portals | Work screens, sidebar, Audit Guide | E7 / reveal / glare | Dense screens aur existing Flow behaviour unchanged |
| Reports, API docs, status, help/legal, authentication | Documents, tables, forms | Backgrounds / timelines | Carefully-read content; fitting effect nahi |

## Audit
- Source inventory: 70 route files inspected, including actual index `_public.index.tsx`; three shared layouts excluded from leaf metadata check. Changed leaves already have unique RevControl title/description, Open Graph and Twitter metadata; no SEO values changed.
- Browser candidate audit: Security, Pricing and Free audit at 390×844, 768×1024, 1440×900. Security has six parallel cards, no form/table/photo; approximate card heights 118–198px. E17 only, no animated backgrounds.
- Pricing group begins at y=224–273px, three parallel plans, comparison table below; skipped.
- Questions heading begins at y=808–1615px depending on viewport; no animation if already visible initially.
- Existing theme colours, fonts, text, icons, order, links, forms and sizes unchanged. No new media or dependencies.

## New files
- `src/components/effects/reveal.tsx`
- `src/components/effects/reveal.css`
- `src/components/effects/AGENTS.md`

## Notes
- Progressive enhancement: SSR/no-JavaScript markup is visible; only initially off-screen content can animate. No number animation or layout reflow. Motion is one-shot, pauses off-screen/in hidden tabs, and respects OS/account reduced motion; print is static.
- Browser checks: 30 changed-page × width/theme cases at 375, 390, 768, 1024, 1440px in Light/Dark/System-light. No horizontal overflow or main-content WCAG A/AA axe violations. Scrolled light/dark screenshots inspected. OS/account reduced-motion cancellation, print visibility, keyboard Tab focus and synthetic form entry verified; no form submitted.
- Offline suite: Vitest 1,254 passed / 14 skipped; Bun 6 passed / 5 skipped; Python 13 passed. Total 1,273 passed / 19 skipped / 0 failed. Latest preview build OK.
- SQL: none. Secrets: none. Emails: none. Publish: none. Real uploads setting read as false before implementation; unchanged.
- Portals/authenticated flows were intentionally not changed or exercised. Full-site accessibility certification and real signup/delivery were not performed. Existing external verification widget remains unchanged.