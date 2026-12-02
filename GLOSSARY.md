# RepForge

Personal single-user offline-first Progressive Web App (PWA) that imports CSV **Training Plans** generated externally in a chatbot, tracks daily workout execution on-device, and exports logged **Workout Session** history back to the chatbot.

## Language

**Training Plan**:
A multi-day workout structure imported from the external chatbot, organized into ordered **Workout Days** and their **Exercise Prescriptions**. Only one **Training Plan** is active at a time; previous plans are archived read-only with their logged history preserved.
_Avoid_: workout routine, program, schedule

**Plan Import**:
The CSV table pasted or uploaded from the external chatbot (paired with a user-confirmed plan name) used to create a new active **Training Plan** in RepForge.
_Avoid_: markdown import, file upload, routine sync

**Workout Day**:
A single planned training day within a **Training Plan** (for example, "Day 1: Upper Push"), grouping an ordered list of **Exercise Prescriptions**.
_Avoid_: routine day, template, split day

**Exercise Prescription**:
A single planned exercise within a **Workout Day**, defining prescribed sets, reps, rest interval, target RPE, optional target weight and unit, optional execution notes, and optional NLM reference IDs.
_Avoid_: exercise row, movement item, prescription line

**Workout Session**:
A date-stamped execution of a **Workout Day** in which the user performs the exercises and logs actual weights, reps, RPE, and session notes.
_Avoid_: workout log, training log, run

**History Export**:
A Markdown report of logged **Workout Sessions** (for the active **Training Plan**, a single session, or full history) copied to the clipboard or downloaded as a `.md` file to feed back into the external chatbot or "My Health" notebook.
_Avoid_: workout dump, weight table, session backup

**Device Backup**:
A lossless JSON snapshot of all on-device RepForge data (active and archived **Training Plans**, **Workout Sessions**, and app settings) exported to or restored from a `.json` file to protect against browser storage loss or device changes.
_Avoid_: history export, markdown backup, cloud sync
