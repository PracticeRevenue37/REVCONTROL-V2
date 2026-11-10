# Audit Guide UI/UX refresh

## Design

- Adapt your supplied robot illustration into a friendly Audit Guide identity, using the existing navy brand, pale blue surfaces, and IBM Plex fonts.
- Give the chat a clean header, an illustrated welcome state, four audit-related question shortcuts, and a spacious message area.
- Keep previous chats in a compact sidebar on wider screens and accessible on smaller screens.
- Refine the question box with image attachment, send/stop controls, clear attachment previews, and readable error states.
- Hide the floating help button while the chat is open so it cannot cover the question box.

## Preserve

- Existing conversations and browser-saved history, screenshot attachments, guided tours, and support links.
- Existing AI service, sign-in checks, audit numbers, and backend behavior; this is a presentation-only change.
- Light and dark themes, keyboard focus, and reduced-motion preferences.

## Technical details

- Compose the transcript and question box using the documented AI Elements primitives, styled with chat-scoped semantic colour tokens.
- Keep the existing dedicated conversation URLs and make history updates stable during normal chat use.
- Verify the visible layout, history switching, attachment controls, focus, and send/stop states. Authenticated AI delivery remains unchanged; report any sign-in limitation separately.
