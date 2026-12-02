# Care Handover — demo test report

Tester: user (Rakesh Tumma), Dec 2, 2026. Live site: https://care-handover-ltc.vercel.app/

## What I tested

- **Sign-in:** I signed in as Sam Sample on the Day shift. The Start shift button stays disabled until you pick both a name and a shift.
- **Dashboard:** It lists all 18 residents with room numbers, a search box, and badges for dementia care and open tasks.
- **Record:** I wrote a nutrition note for Ada Sample. A "Check before you save" screen shows the resident, category and note, with Save note and Back buttons. The note saved without problems.
- **Handover:** The summary updated straight away to "2 observations · 4 open tasks". Dementia-related notes come first under "Needs extra attention", then notes grouped by category.

Not tested: the Tasks tab, confirming a handover, or the Incoming acknowledgement.

## UX review

### Strengths

- The three-step flow is clear.
- The save-review step guards against mistakes.
- Large tap targets, a voice-note option, and prominent dementia flagging suit busy floor staff.
- The demo warnings are always visible.

### Issues

- A dementia note shows up twice in the handover, once under "Needs extra attention" and again under its category. That adds clutter.
- The decorative photo banners push the actual forms down the screen. On a phone the form starts below the fold.
- There is no way to edit or delete a saved note. The page says data stays in the browser, so a cleared cache would lose a whole shift's notes.
- The name picker is a flat list with no sign-in or PIN. It is fine for a demo, but it needs real authentication before any live use.
- Priority, such as urgent versus routine, is shown only for dementia. Falls, medication changes and infection control would also need to stand out.

## Privacy and PHIPA

### Good so far

- The data is synthetic, and the warnings say so repeatedly.

### Gaps before real use

- Storing health information only in the browser is not acceptable. It needs encrypted server storage in Canada, and the app would also need role-based access.
- It needs audit logs and session timeouts.
- Voice notes use the browser's built-in speech recognition. In Chrome that usually sends audio to Google, which conflicts with the on-page claim that nothing goes to a third party.
- It needs a privacy impact assessment and a breach-response process.
- It needs a PHIPA agreement with the home, and the home must approve it.
