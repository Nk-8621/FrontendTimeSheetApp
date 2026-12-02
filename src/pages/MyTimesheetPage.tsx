import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { WeekNav } from '../components/timesheet/WeekNav';
import { StatusPill } from '../components/ui/StatusPill';
import { DAY_NAMES, DAY_TYPE_REQUEST_STATUS_LABELS } from '../types/meridian';
import { KpiStrip } from '../components/timesheet/KpiStrip';
import { Banner } from '../components/timesheet/Banner';
import { WeekGrid } from '../components/timesheet/WeekGrid';
import { ApprovalTrail } from '../components/timesheet/ApprovalTrail';
import { RecentTimesheetsCard } from '../components/timesheet/RecentTimesheetsCard';
import { EntryDrawer } from '../components/timesheet/EntryDrawer';
import { StoryTaskDrawer } from '../components/userStories/StoryTaskDrawer';
import { SubmitDrawer } from '../components/timesheet/SubmitDrawer';
import { useUI } from '../components/ui/UIProvider';
import { useSession } from '../session/SessionContext';
import { useWeek, useTimesheetMutations } from '../hooks/api/useTimesheet';
import { useEmployee, useManager, useSkipManager } from '../hooks/api/useEmployees';
import { useApprovalMutations } from '../hooks/api/useApprovals';
import { ApiError } from '../api/httpClient';
import type { TimeEntryDto } from '../api/types';
import { mondayOf, addDays, toISO, dayMonth, weekLabel } from '../lib/dates';
import { Icon } from '../components/ui/Icon';
import { ReturnDetails } from '../components/ui/ReturnDetails';
import { splitReturnReason } from '../lib/returnReason';
import controls from '../styles/controls.module.css';

export function MyTimesheetPage() {
  const { employeeCode, nav } = useSession();
  const { openDrawer, closeDrawer, toast } = useUI();
  const [searchParams] = useSearchParams();
  const [weekStart, setWeekStart] = useState(() => {
    const requested = searchParams.get('week');
    return requested ? mondayOf(requested) : mondayOf(toISO(new Date()));
  });
  const thisWeek = mondayOf(toISO(new Date()));

  const { data: week, isError } = useWeek(employeeCode, weekStart);
  const { data: me } = useEmployee(employeeCode);
  const hour = new Date().getHours();
  const greetingName = me?.fullName ? nameForGreeting(me.fullName) : '';
  const greeting = `Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}${greetingName ? `, ${greetingName}` : ''}`;
  const { data: manager } = useManager(employeeCode);
  const skipManagerQuery = useSkipManager(employeeCode);
  const skipManager = skipManagerQuery.data;
  const mutations = useTimesheetMutations(employeeCode, weekStart);
  const approvalMutations = useApprovalMutations(employeeCode, weekStart);

  // Mirrors WeekApprovalService.DetermineApprovalRoutingAsync: when my manager
  // has no manager of their own (the skip-manager lookup 404s), there is no
  // Level 1 step - the week goes straight to my manager as Level 2.
  const skipsLevel1 = Boolean(manager) && skipManagerQuery.isError;
  const leadName = skipsLevel1 ? 'Not required' : manager?.fullName ?? '—';
  const l2Name = skipsLevel1 ? manager?.fullName ?? '—' : skipManager?.fullName ?? '—';

  // Same rule as WeekApprovalService.RecallAsync: recallable while nobody has
  // approved it yet - PendingL1, or PendingL2 with no Level 1 approval event.
  const hasLevel1Approval = week?.week.trail.some((e) => e.text.startsWith('Level 1 approved')) ?? false;
  const canRecall = week?.week.status === 'PendingL1' || (week?.week.status === 'PendingL2' && !hasLevel1Approval);

  function shiftWeek(direction: -1 | 1) {
    setWeekStart((w) => addDays(w, direction * 7));
  }

  function showError(err: unknown, fallback: string) {
    toast(err instanceof ApiError ? err.message : fallback, 'bad');
  }

  function handleHourChange(entryId: number, dayIndex: number, value: number) {
    const entry = week?.entries.find((e) => e.id === entryId);
    if (!entry) return;
    const hoursByDay = [...entry.hoursByDay] as typeof entry.hoursByDay;
    hoursByDay[dayIndex] = value;
    mutations.updateEntry.mutate(
      { id: entryId, body: { hoursByDay } },
      { onError: (err) => showError(err, 'Could not update hours') },
    );
  }

  function handleCycleClassification(entry: TimeEntryDto) {
    const order: Array<TimeEntryDto['classification']> = ['Billable', 'NonBillable', 'PartialBillable'];
    const next = order[(order.indexOf(entry.classification) + 1) % order.length];
    mutations.updateEntry.mutate(
      { id: entry.id, body: { classification: next } },
      { onError: (err) => showError(err, 'Could not update billing') },
    );
  }

  function handleEditLine(entryId: number) {
    const entry = week?.entries.find((e) => e.id === entryId);
    if (!entry || !week) return;

    // A task added under a user story opens the same simple panel used on
    // the User Stories page (story, task name, hours per day).
    if (entry.userStoryId !== null && entry.userStoryId !== undefined) {
      openDrawer({
        title: 'Edit Task',
        size: 'center',
        subtitle: entry.userStoryName ?? undefined,
        body: <StoryTaskDrawer employeeCode={employeeCode} weekStart={weekStart} entryId={entryId} onDone={closeDrawer} />,
      });
      return;
    }

    // Older lines (added before User Stories, or by Excel import) keep the classic editor.
    openDrawer({
      title: 'Edit task line',
      body: (
        <EntryDrawer
          employeeCode={employeeCode}
          dayTypes={week.dayTypes}
          weekEntries={week.entries}
          existing={entry}
          onCancel={closeDrawer}
          onSave={(data) => {
            mutations.updateEntry.mutate(
              { id: entryId, body: data },
              {
                onSuccess: () => { closeDrawer(); toast('Line updated', 'ok'); },
                onError: (err) => showError(err, 'Could not update line'),
              },
            );
          }}
          onDelete={() => {
            mutations.removeEntry.mutate(entryId, {
              onSuccess: () => { closeDrawer(); toast('Line removed'); },
              onError: (err) => showError(err, 'Could not remove line'),
            });
          }}
        />
      ),
    });
  }

  function handleSubmit() {
    if (!week) return;
    openDrawer({
      title: 'Submit',
      body: (
        <SubmitDrawer
          employeeCode={employeeCode}
          weekStart={weekStart}
          entryCount={week.entries.length}
          totalHours={week.totalHours}
          billableHours={week.billableHours}
          partialBillableHours={week.partialBillableHours}
          leadName={leadName}
          l2Name={l2Name}
          onCancel={closeDrawer}
          onConfirm={() => {
            approvalMutations.submit.mutate(undefined, {
              onSuccess: (result) => {
                closeDrawer();
                toast(result.status === 'PendingL2' ? `Week submitted — sent to ${l2Name} for approval` : 'Week submitted — Level 1 approval requested', 'ok');
              },
              onError: (err) => showError(err, 'Could not submit week'),
            });
          }}
        />
      ),
    });
  }

  function handleRecall() {
    approvalMutations.recall.mutate(undefined, {
      onSuccess: () => toast('Submission recalled — the week is editable again'),
      onError: (err) => showError(err, 'Could not recall submission'),
    });
  }

  // Every working day must total exactly its capacity (non-working days
  // aren't required to total anything). The grid shows a short count; the
  // day-by-day detail appears when hovering over that note.
  const unbalancedDays = week
    ? week.dayTypes
        .map((dt, dayIndex) => ({ dt, dayIndex, total: week.entries.reduce((sum, e) => sum + e.hoursByDay[dayIndex], 0) }))
        .filter(({ dt, total }) => dt.capacityHours !== 0 && Math.abs(total - dt.capacityHours) > 0.001)
    : [];
  const canSubmit = Boolean(week) && unbalancedDays.length === 0;
  const returnInfo = splitReturnReason(week?.week.rejectionReason);
  const submitBlockedReason = unbalancedDays.length
    ? `${unbalancedDays.length} working day${unbalancedDays.length > 1 ? 's' : ''} not complete`
    : undefined;
  const submitBlockedDetails = unbalancedDays
    .map(({ dt, dayIndex, total }) => `${DAY_NAMES[dayIndex]} ${dayMonth(dt.date)}: ${Math.round(total * 100) / 100} of ${dt.capacityHours} h`)
    .join('\n');

  return (
    <>
      <PageHeader
        sticky
        title={greeting}
        subtitle={<>Your timesheet for <b style={{ color: 'var(--ink2)', fontWeight: 600 }}>{weekLabel(weekStart)}</b>{weekStart === thisWeek ? ' · this week' : ''}</>}
      >
        {/* The selected week drives everything below (cards, grid, trail, day
            types), so its picker sits in the page header - outside the
            `week &&` check, so another week can still be picked if this one
            fails to load. */}
        {week && <StatusPill status={week.week.status} />}
        {week && week.dayTypeRequests
          .filter((r) => r.status === 'Pending')
          .map((r) => (
            <span key={r.id} title={`${r.requestType} requested for ${r.requestDate}`}>
              <StatusPill status={r.status} labels={DAY_TYPE_REQUEST_STATUS_LABELS} />
            </span>
          ))}
        {weekStart !== thisWeek && (
          <button className={controls.btn} onClick={() => setWeekStart(thisWeek)}>This week</button>
        )}
        <WeekNav weekStart={weekStart} onShift={shiftWeek} />
        {nav.includes('stories') && (!week || week.week.status === 'Draft' || week.week.status === 'Rejected') && (
          <Link to={`/stories?week=${weekStart}`} className={`${controls.btn} ${controls.pri}`} title="Add tasks under your user stories for this week">
            <Icon name="plus" />
            Add tasks
          </Link>
        )}
      </PageHeader>

      <div className="page-content">
        {isError && <Banner kind="reject">Couldn't load this week — check that the backend API is running and reachable.</Banner>}

        {week && (
          <>
            {week.week.status === 'Rejected' && (
              <div className="return-gap">
                <ReturnDetails
                  key={weekStart}
                  collapsible
                  title="Returned for corrections"
                  by={week.week.rejectedByName ?? 'your approver'}
                  reason={returnInfo.reason}
                  comments={returnInfo.comments}
                  footer="Please correct the entries and submit the week again."
                />
              </div>
            )}

            <KpiStrip
              totalHours={week.totalHours}
              capacityHours={week.capacityHours}
              billableHours={week.billableHours}
              partialBillableHours={week.partialBillableHours}
              leaveDays={week.dayTypes.filter((d) => d.dayType === 'L' || d.dayType === 'LH').length}
              holidayDays={week.dayTypes.filter((d) => d.dayType === 'H').length}
              wfhDays={week.dayTypes.filter((d) => d.dayType === 'WFH').length}
            />

            <WeekGrid
              employeeCode={employeeCode}
              weekStart={weekStart}
              rows={week.entries}
              dayTypes={week.dayTypes}
              editable={week.week.status === 'Draft' || week.week.status === 'Rejected'}
              canRecall={canRecall}
              onHourChange={handleHourChange}
              onCycleClassification={handleCycleClassification}
              onEditLine={handleEditLine}
              onSubmit={handleSubmit}
              canSubmit={canSubmit}
              submitBlockedReason={submitBlockedReason}
              submitBlockedDetails={submitBlockedDetails}
              onRecall={handleRecall}
            />

            <div className="two-col">
              <ApprovalTrail trail={week.week.trail} leadName={leadName} l2Name={l2Name} skipsLevel1={skipsLevel1} />
              <RecentTimesheetsCard employeeCode={employeeCode} selectedWeek={weekStart} onView={setWeekStart} />
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** GREETING NAME (Dec 2026): the full name without single-letter initials,
 * e.g. "S Hari Gopal" -> "Hari Gopal", "Kolli K S V V Nagendra Babu" ->
 * "Kolli Nagendra Babu", "Vinod.S" -> "Vinod". If nothing is left, the
 * full name is shown as it is. */
function nameForGreeting(fullName: string): string {
  const words = fullName.split(/[\s.]+/).filter((w) => w.length > 1);
  return words.length > 0 ? words.join(' ') : fullName.trim();
}
