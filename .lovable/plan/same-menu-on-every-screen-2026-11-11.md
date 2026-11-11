# Same menu on every screen

- Use the existing mobile-style menu for both staff and practice portals at desktop, tablet and phone widths. Hide the fixed sidebar and open the labeled menu with the existing menu button.
- Preserve distinct page icons, Operations / Review / Data / Settings dividers, page-name hover tooltips, theme selection, navigation access and menu close behavior.
- Keep page content full-width without the desktop sidebar's empty column. No changes to the page content, colors, authentication, database, switches or audit calculations; no publication.

## Technical scope

- Update the shared `DashboardWorkspace.tsx` and `workspace-theme.css`; reuse the existing drawer rather than create another menu.
- Add a focused menu-behavior regression test and retain the duplicate-icon test.
- Check both portals with synthetic sessions at 390, 1024 and 1440px in light and dark: menu hidden initially, button opens it, navigation/close works, no horizontal overflow.
- No tables, SQL or secrets needed. Existing unrelated database/ledger work remains waiting.

## Approval

Await Fiza's go before changing application code.