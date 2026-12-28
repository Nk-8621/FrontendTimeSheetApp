import { useState } from 'react';
import type { EmployeeDto } from '../../api/types';
import { joinSkills, splitSkills } from '../../lib/teamSkills';
import controls from '../../styles/controls.module.css';

// TEAM AND SKILLS (Dec 2026): the two optional fields on the Add / Edit employee forms.
// Team: one value, typed or picked from teams already used. Skills: tags, typed or picked
// from skills already used (keeps the spelling the same), saved as ".NET, React, SQL".

interface TeamSkillsFieldsProps {
  team: string;
  skills: string;
  onTeamChange: (team: string) => void;
  onSkillsChange: (skills: string) => void;
  /** Everyone - the suggestions come from the teams and skills already saved. */
  employees: EmployeeDto[];
  idPrefix: string;
}

export function TeamSkillsFields({ team, skills, onTeamChange, onSkillsChange, employees, idPrefix }: TeamSkillsFieldsProps) {
  const [draft, setDraft] = useState('');
  const picked = splitSkills(skills);
  const sortAz = (list: string[]) => [...new Map(list.map((x) => [x.toLowerCase(), x])).values()].sort((a, b) => a.localeCompare(b));
  const teamOptions = sortAz(employees.map((e) => e.team?.trim() ?? '').filter((t) => t.length > 0));
  const skillOptions = sortAz(employees.flatMap((e) => splitSkills(e.skills)))
    .filter((s) => !picked.some((p) => p.toLowerCase() === s.toLowerCase()));

  function addSkill(text: string) {
    const parts = splitSkills(text);
    if (parts.length === 0) return;
    onSkillsChange(joinSkills([...picked, ...parts]));
    setDraft('');
  }

  return (
    <>
      <div className={controls.field}>
        <label htmlFor={`${idPrefix}-team`}>Team <span style={{ color: 'var(--slate)', fontWeight: 400 }}>(optional)</span></label>
        <input id={`${idPrefix}-team`} className={controls.textInput} type="text" list={`${idPrefix}-team-options`} maxLength={100}
          value={team} onChange={(e) => onTeamChange(e.target.value)} placeholder="e.g. .NET" />
        <datalist id={`${idPrefix}-team-options`}>{teamOptions.map((t) => <option key={t} value={t} />)}</datalist>
        <div className={controls.hint}>The tech team inside the department. Pick one already used, or type a new one.</div>
      </div>

      <div className={controls.field}>
        <label htmlFor={`${idPrefix}-skills`}>Skills <span style={{ color: 'var(--slate)', fontWeight: 400 }}>(optional)</span></label>
        {picked.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
            {picked.map((s) => (
              <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'var(--oxideTint)', color: 'var(--link)', fontSize: 'var(--fs-xs)', padding: '2px 8px', borderRadius: 6 }}>
                {s}
                <button type="button" aria-label={`Remove ${s}`} onClick={() => onSkillsChange(joinSkills(picked.filter((p) => p !== s)))}
                  style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', fontSize: 'var(--fs-xs)' }}>✕</button>
              </span>
            ))}
          </div>
        )}
        <input id={`${idPrefix}-skills`} className={controls.textInput} type="text" list={`${idPrefix}-skill-options`}
          value={draft} placeholder="Type a skill and press Enter, e.g. React"
          onChange={(e) => {
            const value = e.target.value;
            // A comma, or picking a suggestion from the list, adds the skill right away. Typing a word
            // that happens to match a suggestion (e.g. "SQL" on the way to "SQL Server") does not.
            const inputType = (e.nativeEvent as InputEvent).inputType;
            const pickedFromList = (!inputType || inputType === 'insertReplacementText') && skillOptions.includes(value);
            if (value.includes(',') || pickedFromList) addSkill(value);
            else setDraft(value);
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSkill(draft); } }}
          onBlur={() => addSkill(draft)} />
        <datalist id={`${idPrefix}-skill-options`}>{skillOptions.map((s) => <option key={s} value={s} />)}</datalist>
        <div className={controls.hint}>Add as many as needed. Suggestions show skills already used, so the spelling stays the same.</div>
      </div>
    </>
  );
}
