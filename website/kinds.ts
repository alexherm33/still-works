/** The kinds of changes in the lists on the website, for the home page and the page of each application. */
import type { AppConfig, Change, Severity } from '../src/core/types.ts';
import { LIVING_LABEL, SEVERITY_LABEL } from '../src/ui/marks.ts';

/** A change without words of an older tutorial is about something that was added, such as XLOOKUP. The older way was not removed by it. */
export type Kind = Severity | 'new';
export const KINDS: Kind[] = ['breaking', 'moved', 'minor', 'new'];
export const kindOf = (change: Change): Kind => (change.keywords.length || change.baseline ? change.severity : 'new');
export const kindLabels = (app: AppConfig): Record<Kind, string> => ({ ...(app.living ? LIVING_LABEL : SEVERITY_LABEL), new: 'New in this version' });
/** The mark of something new: a plus, drawn in the same box as the diamonds. */
export const PLUS = 'M7 2V12M2 7H12';
