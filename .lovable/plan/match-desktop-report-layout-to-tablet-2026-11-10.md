# Match desktop report layout to tablet

- Keep the report title and practice details full-width, with the existing action buttons underneath at desktop as on tablet.
- Change only the report page presentation, using the existing shared page heading; leave other pages, themes and PDF layout unchanged.
- No tables, SQL, switches, audit calculations or publication.

## Technical details
- Add a report-only stacked option to the shared `PageHeader` and select it on the practice report page.
- Verify the report heading and buttons with synthetic browser data at 390, 1024 and 1440 pixels; run existing relevant report tests.