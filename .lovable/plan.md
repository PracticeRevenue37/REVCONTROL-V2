# Audit Guide portal restyle

## Scope
- Restyle the full Audit Guide page and the panel opened from the orb with existing portal colour tokens only.
- Preserve layout, wording, chat storage, sending, attachments, tours, navigation and launcher behaviour.
- Replace robot identities with the existing brand-orange orb: small in headers/message identity and larger on the welcome screen, with gentle float and reduced-motion support.
- Remove robot assets only after checking that no other code uses them.

## Presentation
- Warm off-white background; white cards and header with thin warm-grey borders.
- Portal sidebar selected styling for recent chats; portal secondary-link styling for Guided tour.
- Portal suggestion cards with soft-orange icon badges.
- White bordered assistant replies; dark-primary user replies with contrasting text.
- Portal input styling and black send button, grey when disabled; visible keyboard focus.
- No light-blue or sky colours in chat-scoped styles; other pages unchanged.

## Verification
- Check the upload safety switch read-only before implementation; stop if real uploads are enabled.
- Run existing relevant automated tests and the offline suite.
- Verify full chat and floating panel at 390, 1024 and 1440 widths, light/dark themes, keyboard focus, contrast and reduced motion using synthetic conversations and synthetic signed-in interception where needed.
- Report real-session verification limitations; do not send test content to AI.
- No SQL, tables, secrets, AI changes or publication.

## Technical scope
- Chat route presentation, shared chat-scoped CSS, launcher orb markup reuse and whichever existing panel presentation renders from the launcher.
- Keep existing route metadata and server endpoint unchanged. Update the existing Audit Guide architecture rule only if extracting shared orb presentation is necessary.