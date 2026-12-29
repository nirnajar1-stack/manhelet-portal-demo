# System design

This document describes the prototype that is implemented in this repository. It is not a Salesforce schema and it is not a production integration.

## Architecture

The app is a Vite React single-page application. There is no server process and no database. Business rules for the demo live in `src/lib` and are enforced again in `src/api/stubs.ts` before in-memory stores change.

```mermaid
flowchart LR
  Browser[React screens] --> Context[AppContext]
  Context --> Stubs[src/api/stubs.ts]
  Stubs --> Access[src/lib/access.ts]
  Stubs --> Memory[In-memory demo stores]
  Browser --> Rehab[src/lib/rehab-workflow]
  Rehab --> Memory
```

| Layer | Location | Responsibility |
|---|---|---|
| Screens | `src/pages`, `src/components` | Display, forms, navigation |
| Session | `src/state/AppContext.tsx` | Current user, task list, toasts |
| Rules | `src/lib/access.ts`, `src/lib/task-queue.ts`, `src/lib/portal-search.ts` | Who may see a unit or task, and how queues are counted |
| Demo service | `src/api/stubs.ts` | Read and write the in-memory stores after the same rules |
| Rehab workflow | `src/lib/rehab-workflow` | Goals, stages, observations, rehab visits |
| Demo data | `src/data/mock.ts`, `src/data/rehab-workflow-seed.ts` | Fictional records only |

## Separation of UI, business logic, and demo data

Screens render state and collect input. They do not decide who may see a unit, a task, or an internal message. Those decisions live in `src/lib/access.ts`, `src/lib/task-queue.ts`, `src/lib/portal-search.ts`, and the rehab workflow store. `src/api/stubs.ts` applies the same rules again before it reads or writes the in-memory stores. Demo records stay in `src/data`. A screen that hides a button is not the permission check.

## Entity model

```mermaid
erDiagram
  User ||--o{ TreatmentUnit : "matam owns or molecule is affiliated"
  TreatmentUnit ||--|{ FamilyMember : contains
  TreatmentUnit ||--o{ Task : has
  FamilyMember ||--o{ Task : "optional member"
  Task ||--o{ ChatterMessage : has
  TreatmentUnit ||--o{ Visit : has
  FamilyMember ||--o{ RehabPersonalGoal : has
  RehabPersonalGoal ||--|{ RehabStage : has
```

- `User.role` is `matam`, `molecule`, or `family`.
- A Matam sees every task in units where `matamId` is that user.
- A government representative sees a task only in an affiliated unit and only when they are owner, participant, or waiting-on.
- A family user cannot open staff routes.
- Task status in this prototype is `open`, `in_progress`, `waiting`, `done`, or `closed`.
- `needsAttention` and `hasNewReply` are indicators, not statuses.
- Chatter visibility is `shared` or `internal`. A government representative receives only `shared`.

## Data flows

1. The shell loads tasks through `fetchTasks(currentUser.id)`. The stub returns only tasks `canViewTask` allows. Changing the signed-in user reloads that scoped list.
2. Task center, home, unit file, and person file filter that list again for the current view. The person file is split into snapshot (including one activity feed), tasks, rehab, visits, and programs. Program participation is matched by member id, and unit program status is matched by unit id.
3. Opening a task loads chatter through `fetchChatter`, which drops internal messages for a government representative and returns nothing when the viewer cannot open the task.
4. Reply, close, status change, and attention changes go through the stub. The stub rejects a caller who lacks the role or the task.
5. Search uses `searchPortal`, which applies the same unit, task, and rehab read rules.
6. Alerts are filtered by whether the viewer can open the linked task or unit.
7. Rehab reads go through `resolveActorFromPortalUser`. A government representative can read members of affiliated units and cannot write. Internal observations stay with Matam. A government representative sees observations already marked shared or externally allowed.
8. Visit records can be opened by a user who may open the unit. Only Matam can save a new visit, from `/visits/new`. The stub rejects a primary person or participant who is not in that care unit. A rehab visit still requires a personal stage of the primary person.

## Permissions

| Action | Matam | Government representative | Family |
|---|---|---|---|
| See assigned units | Yes | Affiliated units only | No staff screens |
| See a task | Any task in own units | Only if owner, participant, or waiting-on | No |
| Reply shared | Yes | Yes, on a visible task | No |
| Read or write internal chatter | Yes | No | No |
| Create, close | Yes, close needs 20 characters | No | No |
| Change status | Blocked until decision 12 | No | No |
| Record a visit | Yes, for own units | No | No |
| Rehab write | Yes, for own units | No | No |
| Internal rehab observation | Yes | No | No |

These rules are enforced in `src/lib/access.ts`, `src/api/stubs.ts`, and the rehab workflow store. They describe the prototype. They are not a newly approved permission matrix.

## Future Salesforce and Titan contracts

No connection exists. A later adapter should keep the same operations and enforce the same denials:

| Operation | Input | Result |
|---|---|---|
| List tasks | viewer id | Tasks the viewer may open |
| Get task | task id, viewer id | Task or empty when not allowed |
| List chatter | task id, viewer id | Messages the viewer may read |
| Post chatter | task id, author, body, visibility | Saved message, or a permission error |
| Close task | task id, author, documentation, visibility | Closed task only for Matam with documentation |
| Change status | task id, actor, status | Rejected until decision 12, except the close path |
| Create task | fields, actor | Task only for Matam |
| List unit extras | unit id, viewer id | Visits and documents only when the viewer may open the unit |
| Create visit | unit id, actor, summary, person, participants, time, mode, follow-up text | Visit only for Matam on a unit the actor may open, and only with people from that unit |

Salesforce object names, status values, and sharing rules are not defined here. They stay open until an approved export exists.

## Main processes

```mermaid
flowchart TD
  Find[Search or task list] --> Open[Open task]
  Open --> Reply[Shared or internal reply if allowed]
  Reply --> Close{Matam and documentation at least 20 chars}
  Close -->|yes| Done[Task leaves open queues]
  Close -->|no| Stay[Task stays open]
```

```mermaid
flowchart TD
  Unit[Open care unit] --> Person[Open person file]
  Person --> Tasks[Person tasks]
  Person --> Visits[Person visits]
  Person --> Goal[Rehab goal and stage]
  Goal --> Observation[Observation if Matam may write]
```

A government representative home lists tasks waiting on that representative, tasks waiting on someone else, and other involved tasks. Tasks waiting on the representative are split for display only: when the latest shared reply is the representative's own, the task is shown under "I replied, still open". Status and waiting-on do not change. Each task appears in only one of those lists. A representative's own reply is not flagged to them as new. The representative navigation does not include the Matam follow-up screen. The representative can open an involved task and reply on the shared channel. The representative cannot close the task.

Follow-up compares care units (open, overdue, waiting, rehab blockers, last and next visit), groups waiting tasks by the party waited on, and lists rehab blockers recorded on active stages. Workload, ministry commitments, continuity gaps, and quiet tasks are shown only as proposals marked `הצעה, טרם אושר`.

`src/lib/work-view.ts` holds shared presentation helpers: due-date wording, who holds the next step, rehab summaries, and the activity feed. It adds no status or permission. A rehab visit saved from the form uses the same id in both visit stores.

## Limits and open decisions

- Decision 07: companion assignment to a care unit.
- Decision 08: wider government access to a unit file.
- Decision 09: full rehab visibility for a government representative. The prototype currently hides internal observations and shows shared ones.
- Decision 12: status choice, handler assignment, edit, and cancel.
- Decision 13: waiting for closure and partial completion by a representative.
- Decision 14: due-date meaning and dormant tasks.
- Decision 17: visit edit and cancel.
- Decision 19: entitlements. The prototype shows only program registrations already in demo data.
- Demo writes stay in memory and reset on reload. They are not Salesforce writes.
- The hosted preview may require Vercel login. A local check is not a cloud verification.
