# Admin Panel Specification

Status: draft 1. Steps 1 to 3 of the build order are built. Step 4, the what-versus-how check, is not.

The Admin panel is a tab in the Companion App, and the only place intents are created or changed. The data it keeps is defined by SAitL in [INTENT_FORMAT.md](https://github.com/standardpioneer/SAITL/blob/main/docs/INTENT_FORMAT.md). This document says how the panel behaves. Every approved user of the app is an admin.

## What a person can do

| Action | Behavior |
|---|---|
| List | One list. Waiting items first, then active. Retired items are hidden behind a filter. |
| Add | Type and statement, with an optional reason. Saved as `active`. |
| Edit | Saves a new revision with author, date and reason. |
| Retire | Removes it from new runs. Nothing is erased. |
| Restore | Makes a retired intent active again. |
| History | Every revision of one intent. |
| Resolve a finding | Turn it into an active intent by choosing a type and rewording it, or retire it with a note. |

## Intent types

The format allows the Workflow Orchestrator's six. Decided: the first version offers three, in plain words:

| Label | Type | Help text |
|---|---|---|
| Must always or never | `invariant` | Any breach is a failure. |
| If blocked, still deliver | `find-a-way-invariant` | What you get even when a rule blocks the usual route. |
| Aim for | `best-effort` | A partial result can still be useful. |

After saving a "must always or never" intent, the panel asks: **"When this blocks the way, what should still happen?"** An answer is saved as a related "if blocked, still deliver" intent. Skipping is allowed, and the default then applies: find another way, keep other work going, and ask.

## The what-versus-how check

An AI model reads the statement when it is saved as active. If it describes a method rather than an outcome, the panel says so and suggests a rewording. It is advice: the person can keep their own words. If the model cannot be reached, saving still works and the panel says the check did not run. A finding's description is not checked.

## Storage and API

D1 holds the intents, their revisions and the collection version. KV and R2 are not used.

| Request | Does |
|---|---|
| `GET /api/intents` | Current revision of each intent, and the collection version |
| `GET /api/intents/:id` | All revisions of one intent |
| `POST /api/intents` | Add |
| `PUT /api/intents/:id` | Edit, retire, restore or resolve |

`GET /api/intents?status=active` returns only the set that binds a run. `POST` also accepts a finding written by hand, with `status: waiting`. Retiring a waiting finding requires `finding.resolution`.

There is no delete request. A `PUT` names the revision it was editing, and is refused if someone else has saved a newer one.

## Build order

1. Tables, API and tests. **Built.**
2. The tab: list, add, edit, retire, restore, history. **Built**, beside the example sections.
3. Findings: waiting items, written by hand through the panel. **Built.** A repeat is counted with *Happened again*, and a finding retired by mistake can be reopened.
4. The what-versus-how check. **Not built.**

Agents writing findings themselves waits until a Supervising Agent exists, along with a way for it to sign in.

## Acceptance tests

- An edit adds a revision and leaves the earlier one readable.
- Retiring and restoring keeps the same ID.
- The collection version rises when the active set changes, and not when a finding is added or recounted.
- A finding is never returned as part of the active set.
- A stale edit is refused and changes nothing.
- A request without an approved signed-in user is refused.
- Saving works when the what-versus-how check is unavailable.
- `pnpm smoke` adds, edits, retires and restores an intent.

## To decide before building

1. Which model runs the what-versus-how check? The app already reaches Cloudflare models through `models.ts`, so access is solved; the model and its prompt are not chosen.
