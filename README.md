# Utsav Darbar

Utsav Darbar is a React-based college festival planner. It creates a feasible event schedule, shows how the plan changes when disruptions occur, and lets an organizer make and save manual adjustments.

## Features

- Plans 30 synthetic events across 10 synthetic venues and 50 volunteers.
- Uses a three-day timetable with four two-hour slots per day.
- Replans through a staged scenario: a speaker cancellation, venue closures, and a sponsor budget cut.
- Keeps completed events fixed while replanning upcoming events.
- Combines automatic replanning with manual controls to move or cancel upcoming events. Changes are checked against venue capacity, availability, conflicts, and budget.
- Shows schedule metrics, a change log, validation feedback, and an estimated case score.
- Saves plans in browser storage and supports JSON import and export.
- Includes animated landing and schedule transitions, with reduced-motion support.

The planner uses synthetic data and a greedy search; it is intended as a demo, not an optimal scheduling solver. Each event takes one slot, disruptions are fixed, and there is no server-side storage or spreadsheet import. Saved plans remain in the current browser unless exported as JSON.

## Run locally

### Requirements

- Node.js `^20.19.0` or `>=22.12.0`
- npm
- Python 3 is only needed for the optional command-line planner

### Start the web app

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite in your terminal.

### Build and lint

```bash
npm run build
npm run lint
```

To serve the production build locally:

```bash
npm run preview
```

## Case API (Vercel)

The Vercel deployment exposes a stateless JSON endpoint for evaluating the built-in festival scenario:

- `GET /api/health` returns the service health status.
- `POST /api/case` runs the planner and returns all five stages, the final schedule, metrics, score estimate, validation errors, and change logs.

Send `Content-Type: application/json`. The request may use planner options directly or put them inside `configuration`:

```json
{
  "caseId": "demo-001",
  "configuration": {
    "blockV04": false,
    "speakerCancels": true,
    "budgetCut": true,
    "venuesClose": true,
    "reducedBudget": 350000
  }
}
```

`caseId` is optional. Supported configuration fields are `blockV04`, `speakerCancels`, `budgetCut`, `venuesClose`, `reducedBudget` (0-500000), and `manualChanges`. Invalid methods, JSON, or option values receive an explicit non-2xx JSON error. Requests are independent and are not saved server-side.

**Important:** this API currently accepts options for the repository's fixed synthetic scenario; it does not accept arbitrary event, venue, or volunteer datasets. The organizers' exact request schema and endpoint path have not been provided, so confirm those before relying on this contract for judging.

## Use the planner

1. Wait for the landing screen to finish, then choose **Enter the planner**.
2. Review the initial schedule, then use **Apply next change** to progress through the disruption scenario.
3. Use **Move** or **Cancel** for an upcoming scheduled event. Completed events cannot be changed.
4. Choose **Clear manual edits** to remove manual overrides and return to automatic scheduling.
5. In **Plan settings and saved plans**, save a named plan in this browser, or download/import a JSON plan.

Manual edits are applied at the current scenario stage and are included when the plan is saved or exported. The case score is an estimate based on the demo rubric; it is not an official score.

## Optional Python planner

The repository also includes a standalone Python simulation:

```bash
python festival_planner.py
```

It prints the scenario report and regenerates `festival_report.md` in the project directory.

## Project structure

```text
src/
  App.jsx          React interface and interactions
  App.css          Layout and component styles
  theme.css        Theme, lighting, and motion
  planner.js       Scheduling engine and synthetic data
festival_planner.py
                   Standalone Python planner
festival_report.md Generated scenario report
```

## Prompt log

See [PROMPTS.md](PROMPTS.md) for a curated record of the prompts, implementation revisions, validation performed, and known scope deviation.
