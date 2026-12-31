import { useState, type CSSProperties } from 'react';
import { useMasterDataMutations, useProjectTypeStages, useProjects } from '../../hooks/api/useMasterData';
import { ApiError } from '../../api/httpClient';
import type { ProjectTypeStageDto } from '../../api/types';
import { useUI } from '../ui/UIProvider';
import { EditButton } from '../ui/EditButton';
import controls from '../../styles/controls.module.css';
import styles from '../timesheet/EntryDrawer.module.css';

interface ProjectTypeStagesDrawerProps {
  projectTypeId: number;
  typeName: string;
  onClose: () => void;
}

const iconBtn: CSSProperties = { background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px' };

/** PROJECT STAGE (Dec 2026): one project type's stages, as given by HR -
 * add, rename, describe, reorder and remove. A project's "Project stage" is
 * picked from this list. Like ProjectTypeTemplateDrawer, it reads the list
 * straight from the query cache so it stays fresh after every change. */
export function ProjectTypeStagesDrawer({ projectTypeId, typeName, onClose }: ProjectTypeStagesDrawerProps) {
  const mutations = useMasterDataMutations();
  const allStages = useProjectTypeStages();
  const projects = useProjects();
  const { toast, confirm } = useUI();
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [moving, setMoving] = useState(false);

  const stages = (allStages.data ?? [])
    .filter((s) => s.projectTypeId === projectTypeId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  const projectsAt = (stageId: number) => (projects.data ?? []).filter((p) => p.projectStageId === stageId).length;

  function showError(err: unknown, fallback: string) {
    toast(err instanceof ApiError ? err.message : fallback, 'bad');
  }

  function handleAdd() {
    const name = newName.trim();
    if (!name) { setAddError('Enter the stage name.'); return; }
    if (stages.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      setAddError(`"${name}" is already a stage of ${typeName}.`);
      return;
    }
    mutations.createProjectTypeStage.mutate(
      { projectTypeId, name, description: newDescription.trim() || null },
      {
        onSuccess: () => { setNewName(''); setNewDescription(''); setAddError(null); },
        onError: (err) => setAddError(err instanceof ApiError ? err.message : 'Could not add this stage'),
      },
    );
  }

  function startEdit(stage: ProjectTypeStageDto) {
    setEditingId(stage.id);
    setEditName(stage.name);
    setEditDescription(stage.description ?? '');
  }

  function handleSaveEdit(stage: ProjectTypeStageDto) {
    const name = editName.trim();
    if (!name) { toast('Enter the stage name.', 'bad'); return; }
    mutations.updateProjectTypeStage.mutate(
      // description "" clears it.
      { id: stage.id, body: { name, description: editDescription.trim() } },
      { onSuccess: () => setEditingId(null), onError: (err) => showError(err, 'Could not save this stage') },
    );
  }

  /** Moves a stage up or down one place, then numbers the list 1..n again. */
  async function handleMove(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= stages.length) return;
    const reordered = [...stages];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setMoving(true);
    try {
      await Promise.all(
        reordered
          .map((s, i) => ({ s, sortOrder: i + 1 }))
          .filter(({ s, sortOrder }) => s.sortOrder !== sortOrder)
          .map(({ s, sortOrder }) => mutations.updateProjectTypeStage.mutateAsync({ id: s.id, body: { sortOrder } })),
      );
    } catch (err) {
      showError(err, 'Could not change the order');
    } finally {
      setMoving(false);
    }
  }

  async function handleRemove(stage: ProjectTypeStageDto) {
    const ok = await confirm({
      title: 'Remove stage',
      message: `Remove the "${stage.name}" stage from ${typeName}?`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    mutations.deleteProjectTypeStage.mutate(stage.id, { onError: (err) => showError(err, 'Could not remove this stage') });
  }

  return (
    <div>
      <div className={controls.hint} style={{ marginBottom: 14 }}>
        Stages of the <b>{typeName}</b> methodology, in order. A project of this type picks its current
        <b> Project stage</b> from this list.
      </div>

      {allStages.isLoading && <div className={controls.hint}>Loading…</div>}
      {!allStages.isLoading && stages.length === 0 && (
        <div className={controls.hint} style={{ marginBottom: 14 }}>No stages yet — add the first one below.</div>
      )}

      <ol style={{ listStyle: 'none', margin: '0 0 16px', padding: 0 }}>
        {stages.map((stage, i) => {
          const inUse = projectsAt(stage.id);
          return (
            <li key={stage.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 0', borderBottom: '1px solid var(--rule)' }}>
              <span className="num" style={{ width: 22, textAlign: 'right', color: 'var(--slate)', paddingTop: editingId === stage.id ? 8 : 0 }}>{i + 1}.</span>
              {editingId === stage.id ? (
                <div style={{ flex: 1, display: 'grid', gap: 6 }}>
                  <input
                    className={controls.textInput}
                    value={editName}
                    autoFocus
                    maxLength={150}
                    aria-label="Stage name"
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleSaveEdit(stage); if (e.key === 'Escape') { e.preventDefault(); setEditingId(null); } }}
                  />
                  <input
                    className={controls.textInput}
                    value={editDescription}
                    maxLength={500}
                    placeholder="Description (optional)"
                    aria-label="Stage description"
                    onChange={(e) => setEditDescription(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleSaveEdit(stage); if (e.key === 'Escape') { e.preventDefault(); setEditingId(null); } }}
                  />
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className={`${controls.btn} ${controls.pri} ${controls.sm}`} onClick={() => handleSaveEdit(stage)} disabled={mutations.updateProjectTypeStage.isPending}>Save</button>
                    <button className={`${controls.btn} ${controls.sm}`} onClick={() => setEditingId(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{stage.name}</div>
                    {stage.description && <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--slate)', marginTop: 2 }}>{stage.description}</div>}
                    {inUse > 0 && (
                      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--slate)', marginTop: 2 }}>
                        {inUse} project{inUse !== 1 ? 's' : ''} at this stage
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                    <button style={{ ...iconBtn, color: i === 0 ? 'var(--rule)' : 'var(--slate)' }} disabled={i === 0 || moving} onClick={() => handleMove(i, -1)} title="Move up" aria-label={`Move ${stage.name} up`}>▲</button>
                    <button style={{ ...iconBtn, color: i === stages.length - 1 ? 'var(--rule)' : 'var(--slate)' }} disabled={i === stages.length - 1 || moving} onClick={() => handleMove(i, 1)} title="Move down" aria-label={`Move ${stage.name} down`}>▼</button>
                    <EditButton size="sm" label={`Edit stage ${stage.name}`} onClick={() => startEdit(stage)} />
                    <button style={{ ...iconBtn, color: 'var(--clay)' }} onClick={() => handleRemove(stage)} title="Remove stage" aria-label={`Remove stage ${stage.name}`}>✕</button>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ol>

      <div className={controls.field}>
        <label htmlFor="new-stage-name">Add a stage</label>
        <div style={{ display: 'grid', gap: 6 }}>
          <input
            id="new-stage-name"
            className={controls.textInput}
            placeholder="Stage name, e.g. Initiation"
            maxLength={150}
            value={newName}
            onChange={(e) => { setNewName(e.target.value); setAddError(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
          />
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className={controls.textInput}
              style={{ flex: 1 }}
              placeholder="Description (optional), e.g. Charter, PO/SOW, team onboarding"
              maxLength={500}
              aria-label="New stage description"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
            />
            <button className={`${controls.btn} ${controls.pri} ${controls.sm}`} onClick={handleAdd} disabled={mutations.createProjectTypeStage.isPending}>Add stage</button>
          </div>
          {addError && <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--clay)' }} role="alert">{addError}</div>}
        </div>
      </div>

      <div className={styles.footer}>
        <button className={controls.btn} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
