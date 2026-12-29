import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { WeekNav } from '../components/timesheet/WeekNav';
import { StatusPill } from '../components/ui/StatusPill';
import { Banner } from '../components/timesheet/Banner';
import { StoryCard } from '../components/userStories/StoryCard';
import { UserStoryDrawer } from '../components/userStories/UserStoryDrawer';
import { StoryTaskDrawer } from '../components/userStories/StoryTaskDrawer';
import { ProjectStoriesPanel } from '../components/userStories/ProjectStoriesPanel';
import { useUI } from '../components/ui/UIProvider';
import { useSession } from '../session/SessionContext';
import { useWeek } from '../hooks/api/useTimesheet';
import { useDeleteUserStory, useUserStories } from '../hooks/api/useUserStories';
import { ApiError } from '../api/httpClient';
import { mondayOf, addDays, toISO, rangesOverlap, dayMonth } from '../lib/dates';
import type { UserStoryDto, TimeEntryDto } from '../api/types';
import controls from '../styles/controls.module.css';
import styles from '../components/userStories/UserStories.module.css';
import psStyles from '../components/userStories/ProjectStories.module.css';

/** "30 Nov – 6 Dec 2026"; both years when the dates cross a new year ("28 Dec 2026 – 3 Jan 2027"). */
function rangeText(start: string, end: string): string {
  const startYear = start.slice(0, 4);
  const endYear = end.slice(0, 4);
  return startYear === endYear
    ? `${dayMonth(start)} – ${dayMonth(end)} ${endYear}`
    : `${dayMonth(start)} ${startYear} – ${dayMonth(end)} ${endYear}`;
}

/** Which stories to show for the selected week: a story shows if its
 * start-end dates overlap the week, or if it already has tasks in that week
 * (kept as history even after its dates were moved). */
function storiesForWeek(stories: UserStoryDto[], weekEntries: TimeEntryDto[], weekStart: string): UserStoryDto[] {
  const weekEnd = addDays(weekStart, 6);
  return stories.filter((s) => {
    const hasTasksThisWeek = weekEntries.some((e) => e.userStoryId === s.id);
    const runsThisWeek = s.isActive && rangesOverlap(s.startDate, s.endDate, weekStart, weekEnd);
    return hasTasksThisWeek || runsThisWeek;
  });
}

/**
 * User Stories: the employee creates a story (name, project, start and end
 * dates) and adds the
 * tasks they worked on under it, with hours per day. Each task is a normal
 * timesheet line, so it shows up in My Timesheet for the same week.
 */
export function UserStoriesPage() {
  const { employeeCode, nav, isAdmin } = useSession();
  // Managers (approvers) and admins also get a Project Stories tab, where they
  // add story names for their projects.
  const canManageNames = isAdmin || nav.includes('ap1') || nav.includes('ap2');
  const [tab, setTab] = useState<'mine' | 'project'>('mine');
  const { openDrawer, closeDrawer, toast, confirm } = useUI();
  const [searchParams] = useSearchParams();
  const [weekStart, setWeekStart] = useState(() => {
    const requested = searchParams.get('week');
    return requested ? mondayOf(requested) : mondayOf(toISO(new Date()));
  });
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const { data: stories, isError: storiesError } = useUserStories(employeeCode);
  const { data: week, isError: weekError } = useWeek(employeeCode, weekStart);
  const deleteStory = useDeleteUserStory(employeeCode);

  const editable = week ? week.week.status === 'Draft' || week.week.status === 'Rejected' : false;
  const visibleStories = storiesForWeek(stories ?? [], week?.entries ?? [], weekStart);

  function toggle(storyId: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(storyId)) next.delete(storyId); else next.add(storyId);
      return next;
    });
  }

  function openStoryDrawer(existing?: UserStoryDto) {
    openDrawer({
      title: existing ? 'Edit User Story' : 'New User Story',
      size: 'center',
      body: (
        <UserStoryDrawer
          employeeCode={employeeCode}
          existing={existing}
          weekStart={weekStart}
          onCancel={closeDrawer}
          onSaved={(story, wasUpdate) => {
            closeDrawer();
            setExpanded((prev) => new Set(prev).add(story.id));
            toast(wasUpdate ? 'User story updated' : 'User story created - now add its tasks', 'ok');
          }}
        />
      ),
    });
  }

  async function handleDeleteStory(story: UserStoryDto) {
    // Always clickable (a grey button looks broken); a story with tasks this week just explains why it can't go.
    const tasksThisWeek = (week?.entries ?? []).filter((e) => e.userStoryId === story.id).length;
    if (tasksThisWeek > 0) {
      toast(`"${story.name}" has tasks in this week - remove them first, then delete the story.`, 'bad');
      return;
    }
    // REMOVE FROM WEEK (Dec 2026): no tasks this week but tasks in other weeks - take it off this
    // week only (the server shrinks its dates to the weeks it has tasks in). No tasks at all - delete.
    const removeFromWeek = story.taskCount > 0;
    const ok = await confirm(removeFromWeek
      ? {
          title: 'Remove from this week?',
          message: `"${story.name}" has tasks in other weeks, so it isn't deleted. It will be taken off this week and stay in the weeks where it has tasks.`,
          confirmLabel: 'Remove',
        }
      : {
          title: 'Delete user story?',
          message: `"${story.name}" will be deleted. This can't be undone.`,
          confirmLabel: 'Delete',
          danger: true,
        });
    if (!ok) return;
    deleteStory.mutate({ id: story.id, weekStart: removeFromWeek ? weekStart : undefined }, {
      onSuccess: (result) => toast(result?.deleted === false && result.startDate && result.endDate
        ? `Removed from this week. "${story.name}" now runs ${rangeText(result.startDate, result.endDate)}, where it has tasks.`
        : 'User story deleted', 'ok'),
      onError: (err) => toast(err instanceof ApiError ? err.message : 'Could not delete the user story', 'bad'),
    });
  }

  function openAddTask(storyId: number, storyName: string) {
    openDrawer({
      title: 'Add Task',
      subtitle: storyName,
      size: 'center',
      body: <StoryTaskDrawer employeeCode={employeeCode} weekStart={weekStart} defaultStoryId={storyId} onDone={closeDrawer} />,
    });
  }

  function openEditTask(entryId: number) {
    openDrawer({
      title: 'Edit Task',
      size: 'center',
      body: <StoryTaskDrawer employeeCode={employeeCode} weekStart={weekStart} entryId={entryId} onDone={closeDrawer} />,
    });
  }

  return (
    <>
      <PageHeader title="User Stories" subtitle="Your stories and tasks for the week — hours you log in My Timesheet are booked against these tasks." />

      <div className="page-content">
        {canManageNames && (
          <div className={psStyles.tabs}>
            <button className={tab === 'mine' ? psStyles.tabOn : ''} onClick={() => setTab('mine')}>My Stories</button>
            <button className={tab === 'project' ? psStyles.tabOn : ''} onClick={() => setTab('project')}>Project Stories</button>
          </div>
        )}

        {tab === 'project' ? (
          <ProjectStoriesPanel />
        ) : (
          <>
            {(storiesError || weekError) && (
              <Banner kind="reject">Couldn't load your user stories - check that the backend API is running and reachable.</Banner>
            )}

            {/* Week, its status and New user story sit at the top right of the page. */}
            <div className={styles.toolbar}>
              <WeekNav weekStart={weekStart} onShift={(d) => setWeekStart((w) => addDays(w, d * 7))} />
              {week && <StatusPill status={week.week.status} />}
              <button className={`${controls.btn} ${controls.pri}`} onClick={() => openStoryDrawer()}>New User Story</button>
            </div>

            {week && !editable && (
              <div className={styles.locked}>This week has been submitted, so tasks can't be added or changed. Recall it from My Timesheet to edit.</div>
            )}

            {stories && week && visibleStories.length === 0 && (
              <div className={styles.empty}>
                <div className={styles.big}>No user story found</div>
              </div>
            )}

            <div className={styles.list}>
              {visibleStories.map((story) => (
                <StoryCard
                  key={story.id}
                  story={story}
                  tasks={(week?.entries ?? []).filter((e) => e.userStoryId === story.id)}
                  runsThisWeek={rangesOverlap(story.startDate, story.endDate, weekStart, addDays(weekStart, 6))}
                  expanded={expanded.has(story.id)}
                  editable={editable}
                  onToggle={() => toggle(story.id)}
                  onAddTask={() => openAddTask(story.id, story.name)}
                  onEditTask={openEditTask}
                  onEditStory={() => openStoryDrawer(story)}
                  onDeleteStory={() => handleDeleteStory(story)}
                />
              ))}
            </div>

            {visibleStories.length > 0 && (
              <div className={styles.viewTimesheet}>
                <Link to={`/?week=${weekStart}`}>View Timesheet →</Link>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
