// TEAM AND SKILLS (Dec 2026): helpers shared by the employee forms, Team Compliance and Reports.
// Skills are stored as one comma-separated text (".NET, React, SQL").

/** ".NET, React" -> [".NET", "React"] (trimmed, empty ones dropped). */
export function splitSkills(skills: string | null | undefined): string[] {
  return (skills ?? '').split(',').map((s) => s.trim()).filter((s) => s.length > 0);
}

/** [".NET", "React"] -> ".NET, React" (repeats dropped, any case). */
export function joinSkills(list: string[]): string {
  const seen = new Set<string>();
  return list.filter((s) => { const k = s.trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; })
    .map((s) => s.trim()).join(', ');
}

/** " · .NET" for the line under a name (the team as entered); "" when no team. */
export function teamSuffix(team: string | null | undefined): string {
  const t = team?.trim();
  return t ? ` · ${t}` : '';
}

/** Text the search boxes also match: team + skills. */
export function teamSkillsSearchText(team: string | null | undefined, skills: string | null | undefined): string {
  return `${team ?? ''} ${skills ?? ''}`;
}
