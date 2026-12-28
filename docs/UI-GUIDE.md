# UI guide

How Lift screens should look and behave. The rules in CLAUDE.md come first. This adds detail from
Apple's Human Interface Guidelines, Google's Android and Material guidance, and a list of AI-slop
tells the owner collected (2026-12-28). Treat the third-party items as strong suggestions, not law.

## Copy
- Cut any text the user can act without. No subtitles that repeat the title, no sublabels on inputs
  except errors. Secondary explanations go behind a help button, not on the page.
- One term per concept everywhere. No codebase words or jargon.
- Plain, literal copy. No slogans, cute headings or "X, not Y" lines.
- Buttons name the action ("Save gym", "Next: leg machines"), never "Submit" or "OK".
- No eyebrow labels, zero-padded numbers or all caps. Sentence case.
- Never join phrases with " · ", " | " or em dashes. Use layout: a second line, a value column.
- Show each fact once per screen.

## Less UI
- One dominant element per screen. Simple, not bland: one strong anchor (a plate drawing, the
  weight, the large title).
- Delete low-value data: counts, timestamps, KPI tiles and rings nobody acts on.
- Fewest borders possible, never nested. Group with space first, then one surface per group.
- No coloured left borders, glows, gradients, pulsing dots or decorative icons.
- Colour means something. Plate colours mean load sizes and types. Yellow (warn) marks an exception
  the user should act on. Don't reuse the accent on text that isn't tappable (Apple).
- A badge only for an exception, never the default state.
- Hide a section that doesn't apply. An empty state shows a call to action only when the user can
  fill it.

## Layout
- Related items close, bigger gaps between groups (proximity). Most important item top and leading
  (Apple).
- Each control sits next to the thing it changes. Sibling controls are the same size and aligned.
- No layout shift: reserve room for loading and selected states, and never change font weight on
  selection.
- Touch targets 44 px or more (Apple 44 pt, Material 48 dp). Text contrast 4.5:1, icons and control
  edges 3:1 (Material).
- Respect safe areas. Keep inputs visible above the keyboard.

## Type (Apple's default sizes, used as the scale)
- Large title 34, title 28/22/20, body and headline 17, callout 16, subhead 15, footnote 13,
  caption 12. Nothing under 11. Material: body no smaller than 12 sp.
- Archivo carries the theme: heavy and wide only for large titles and big numbers. Body is Archivo
  at normal width and weight 400 to 700. Avoid thin weights.
- Numbers that change use tabular figures.

## Lists, sheets and controls
- Text in list rows for anything people scan. The whole row is the tap target, with a visible cue:
  a chevron to drill in, a checkmark for a chosen option (Apple).
- Keep row text short. Show the title and one value, and put details on the next screen.
- Show a summary first and cap long lists with "Show all N".
- Sheets are for one scoped task. Cancel on the leading edge, Done on the trailing edge. One sheet at
  a time, never a sheet on a sheet. Confirm before discarding unsaved changes (Apple).
- A stepper sits right beside the value it changes. For wide ranges, pair it with typed entry.
- Segmented controls (`seg` in js/ui-kit.js) for 2 to 4 exclusive choices, chips for many.
- One filled primary button per screen.

## Setup and onboarding
- Ask only what the plan needs. Give sensible defaults so people can start without configuring
  anything, and put the rest off until it matters (Apple, Material).
- Break long setup into short steps with a visible step count, always skippable and resumable.
- Prefer a question at the moment it matters ("Does your gym have a hack squat?") over a long form.
- Confirm small changes with a toast, not a dialog.

## Before showing a screen
- For a big redesign, draw about three structurally different options and get a pick first.
- Critique it against this list, then delete more.
- Run the overflow test at 320 and 390 px, in every theme.
- When UI goes away, remove its code and data too.

Sources: developer.apple.com/design/human-interface-guidelines (lists and tables, layout,
typography, sheets, onboarding, steppers, color), developer.android.com/design/ui/mobile/guides
(accessibility, layout basics, Material overview, onboarding).
