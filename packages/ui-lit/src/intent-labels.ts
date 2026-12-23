import type {IntentType} from '@df/types';

/** The types the panel offers, in plain words. See docs/ADMIN_PANEL_SPEC.md. */
export const offeredTypes: ReadonlyArray<{type: IntentType; label: string; help: string}> = [
  {type: 'invariant', label: 'Must always or never', help: 'Any breach is a failure.'},
  {
    type: 'find-a-way-invariant',
    label: 'If blocked, still deliver',
    help: 'What you get even when a rule blocks the usual route.',
  },
  {type: 'best-effort', label: 'Aim for', help: 'A partial result can still be useful.'},
];

/** An intent may have a type the panel does not offer; it keeps its own name. */
export const typeLabel = (type: IntentType | null): string =>
  offeredTypes.find((entry) => entry.type === type)?.label ?? type ?? 'No type yet';

/** A finding's statement begins with this. See SAitL's docs/INTENT_FORMAT.md. */
export const findingPrefix = 'Finding. Please resolve:';
