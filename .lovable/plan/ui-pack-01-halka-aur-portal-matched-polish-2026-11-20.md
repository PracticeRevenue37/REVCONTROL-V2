# UI Pack 01 — halka aur portal-matched polish

## Scope
- Website ke maujooda rang, fonts, logo, text, layout, links aur behaviour barkarar rahenge.
- Real uploads ki setting abhi OFF verify hui hai. Implementation se pehle dobara check hogi.
- Homepage ko nahi badlenge: standing rule ke mutabiq uski alag explicit request chahiye. Usmein pehle se Mesh Drift, marquee aur timeline hain.
- SQL, tables, audit math, permissions, emails aur PDF mein koi change nahi; publish nahi karenge.

## Effects ka plan
| Page/area | Faisla | Wajah |
|---|---|---|
| Security | Neeche ke card groups par halka E17 scroll reveal | Parallel security facts ko subtle motion; text aur order unchanged |
| Pricing | Sirf below-fold plan-card group par E17, agar browser audit mein fit ho | Prices/counts animate nahi honge; comparison table static |
| Free audit | Sirf below-fold Questions heading par E17 | Form aur initial headline foran visible rahenge |
| Shared header/footer | Maujooda design aur Mesh Drift unchanged | Duplicate effects aur homepage par indirect changes se bachna |
| Practice/staff portals aur Audit Guide | Unchanged | Dense work screens; existing Flow buttons aur chat identity preserve |
| Reports, status, API docs, help/legal pages, sign-in/MFA | Unchanged | Data, forms aur carefully-read content par effects fit nahi |

Browser audit har candidate ka actual background, height, viewport position aur content density check karega. Agar reveal sirf decoration lage ya readability kam kare, us section ko unchanged rakhenge. Naye WebGL backgrounds, carousels, pinned timelines, glare aur pixel-arrow buttons add nahi honge.

## Technical details
- TanStack routes aur existing Button/LinkButton components unchanged.
- Existing reveal implementation ko reuse karenge jahan homepage ko badle baghair mumkin ho; warna sirf minimal scoped E17 component/CSS, no new dependency.
- Theme tokens only; no new accent/font. Content stays visible without JavaScript, with reduced motion and in print.
- Expected application scope: `src/pages/public/Security.tsx`, `Pricing.tsx`, `FreeAudit.tsx`; minimal scoped effect/CSS only if needed after audit.
- Route metadata inspect karenge; existing content/SEO values preserve.

## Checks after go
- Light/Dark/System at 375/390, 768/1024 and 1440px; no horizontal overflow or navbar overlap.
- Reduced motion, keyboard focus, touch controls and readable contrast.
- Content/link/form behaviour unchanged; no number animation or layout shift.
- Relevant existing tests plus full offline suite; preview errors checked.
- Short effects-applied/skipped report; real signed-in portal flows not exercised because portals remain unchanged.

## Approval
Aapke **go** ke baad hi application changes karenge. Abhi sirf plan tayyar hua hai; browser visual audit aur tests abhi nahi chale.