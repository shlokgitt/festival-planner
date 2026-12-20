# Prompt and Iteration Log

This is a curated, redacted record of the prompts that steered Utsav Darbar. Prompt entries are quoted excerpts or clearly labeled summaries, not a verbatim chat export. The log focuses on how requirements changed the implementation and what was checked after those changes.

## Prompt trail

| Step | User direction | How it steered the work | Revision or check |
|---|---|---|---|
| 1. Understand the project | "check all the files and understand the codebase"; "dont use html instead use react for this project" | Reviewed the existing planner and made React/Vite the application UI rather than extending a standalone HTML page. | Confirmed the app could be built with the project scripts. |
| 2. Bound the scheduling problem | "Cut for time"; "Greedy search, not an optimal solver"; "One-slot events and fixed disruptions"; synthetic venue, event, and volunteer data. | Kept the model intentionally small: 30 events, 10 venues, 50 volunteers, 12 slots, and a greedy feasibility search. | Exercised the sample schedule and documented the heuristic and synthetic-data limits. |
| 3. Improve usability and visual direction | Asked to make the app less "AI slope" and more user-friendly; supplied Dwell and Ysuriadesign references and requested floating panels, lighting, and motion. | Reworked the dashboard, event schedule, floating preview, dark visual system, pointer lighting, and responsive details. | Treated the sites as visual references; created festival-specific UI rather than copying their page content. |
| 4. Add a deliberate entry flow | "make the landing page with loading animation from 0-100 then a button to enter the website" | Added the progress landing page and an explicit Enter action. Later, the supplied screen recording prompted a glowing transition card with staged timeline checks before showing the event page. | Added reduced-motion handling; build and lint passed. |
| 5. Check the assignment brief | Asked whether the app followed the brief, then said "do it then" when gaps were identified. | Reordered the scenario to speaker cancellation, venue closures, then budget reduction. Added a visible case-score estimate with its assumptions explained. | Checked the JavaScript and Python scenarios, including budget and the final workshop placement. The score remains an estimate because the brief does not define exact scoring formulas. |
| 6. Revisit who controls cancellations | Asked whether cancellation should be manual, considered user control, then directed: "make it hybrid then". | Kept automatic replanning as the default and added manual move/cancel controls for upcoming events, with feasibility checks and completed-event locks. | Targeted checks covered valid and invalid moves, manual cancellation, completed-event protection, change-log consistency, and budget constraints. |
| 7. Apply the transition to another action | "make the changes same for explore schedule same as that" | Reused the staged glow-and-check transition for Explore the schedule, with schedule-specific progress text before scrolling to the planner. | Build and lint passed after the interaction was added. |
| 8. Document the project and AI use | Asked for a proper README, then specified a prompt log showing iterative steering and testing rather than blind copy-paste. | Added setup and usage documentation here alongside the README, including the decisions, revisions, checks, and known scope mismatch. | Checked documented commands and features against the package scripts and source. |
| 9. Prepare for live case evaluation | Required up to 100 sequential requests, each answered within 30 seconds; identified Vercel hosting, but did not yet have the organizer's request schema. | Added a stateless Vercel case endpoint and health check for the current built-in scenario, with input validation and explicit error responses. | Ran 100 sequential local handler requests: all passed, 448 ms total and 42 ms slowest reported response. Then verified the deployed health route and one live case request. |

## Verification record

- `npm run build` - passed after the UI and transition changes.
- `npm run lint` - passed after the UI and transition changes.
- JavaScript planner assertions - passed for manual cancellation, feasible and infeasible moves, completed-event locking, score/change-log consistency, and the final budget-constrained plan.
- API handler test - passed 100 sequential requests locally, plus invalid-method, invalid-content-type, invalid-budget, and health-check cases.
- Live Vercel smoke test - health check and one case request passed; the case returned all five stages, final spend INR 338,200, and E14 in V04 in 61 ms reported processing time.
- Python planner/report validation - passed during the scheduling and scorecard revisions.
- No automated browser or visual-regression test suite is configured; the supplied recording was used as a motion reference, not as an automated pass/fail test.

## Scope note

The original speed-focused prompt said "No file import or saved sessions." The current app nevertheless has browser-saved plans and JSON import/export. That is a known mismatch with the original scope, not something this log treats as compliant; remove those features or explicitly approve the expanded scope before claiming strict adherence to that requirement.

The case API contract is still provisional: the organizers' exact payload schema and endpoint path are unknown. The documented `/api/case` request was verified against Vercel, but only one live case was sent; the 100-request check was local, not a live load test.

## What this log demonstrates

The implementation was steered through successive constraints and critiques: React instead of a standalone page, a deliberately limited solver, a more usable interface, an explicit disruption order, a hybrid manual/automatic workflow, and a specific transition reference. The log also records a scope deviation and distinguishes measured checks from visual inspiration, rather than presenting generated code as unreviewed or claiming tests that were not run.
