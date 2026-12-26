import { assignedCycle } from './assigned-cycle.util.js';

const settings = {
  cycleLockToActive: false,
  cycleIssueAutoAssignStarted: true,
  cycleIssueAutoAssignCompleted: true,
};
const future = { id: 'later', isFuture: true, isPast: false };
const past = { id: 'old', isFuture: false, isPast: true };
const active = { id: 'now', isFuture: false, isPast: false };
const gap = { current: undefined, next: 'later' };
const locked = {
  ...settings,
  cycleLockToActive: true,
  cycleIssueAutoAssignStarted: false,
};
const cases: [
  string,
  Partial<Parameters<typeof assignedCycle>[0]>,
  string | null,
][] = [
  ['start', {}, 'now'],
  ['start outside a cycle', gap, null],
  [
    'optional start',
    { settings: { ...settings, cycleIssueAutoAssignStarted: false } },
    null,
  ],
  ['keep plan', { selected: future }, 'later'],
  ['keep current', { selected: active, status: 'UNSTARTED' }, 'now'],
  ['reopen', { selected: past, status: 'UNSTARTED' }, 'now'],
  ['reopen in break', { ...gap, selected: past, status: 'UNSTARTED' }, 'later'],
  ['optional todo', { status: 'UNSTARTED' }, null],
  ['required todo', { status: 'UNSTARTED', settings: locked }, 'now'],
  ['required before first', { ...gap, settings: locked }, 'later'],
  ['required without periods', { current: undefined, settings: locked }, null],
  [
    'lock excludes canceled work',
    { status: 'CANCELED', settings: locked },
    null,
  ],
  ['cancel', { status: 'CANCELED', selected: future }, 'later'],
  ['complete', { status: 'COMPLETED' }, 'now'],
  ['complete outside a cycle', { status: 'COMPLETED', ...gap }, null],
  ['complete from future', { status: 'COMPLETED', selected: future }, 'now'],
  ['complete in past', { status: 'COMPLETED', selected: past }, 'old'],
  [
    'completion off',
    {
      status: 'COMPLETED',
      settings: { ...settings, cycleIssueAutoAssignCompleted: false },
    },
    null,
  ],
  [
    'finish future during break',
    { ...gap, status: 'COMPLETED', selected: future },
    'later',
  ],
];
it.each(cases)('%s', (_, edit, expected) => {
  expect(
    assignedCycle({ status: 'STARTED', settings, current: 'now', ...edit }),
  ).toBe(expected);
});
