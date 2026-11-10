# Chat icon hover greeting

- Keep the current floating chat icon and existing colours.
- When the pointer rests on the icon, show the existing friendly robot with a speech bubble: “Hello! How can I help with your audit today?”
- Animate the greeting gently into view; hide it when the pointer leaves. Show it on keyboard focus too.
- Keep clicking the icon opening Audit Guide as before; keep the greeting within the screen edges.

## Technical details

- Add a small presentation-only launcher component to the practice layout using the existing robot asset and shared Button.
- Reuse chat colour tokens, respect reduced motion, and verify hover, dismissal and navigation in the signed-in preview.
- No changes to chat history, AI, backend or audit calculations.
