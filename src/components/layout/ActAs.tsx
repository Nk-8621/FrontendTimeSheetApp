import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { actAsApi } from '../../api/actAs';
import { getActAs, setActAs } from '../../api/authBridge';
import { useAllEmployees } from '../../hooks/api/useEmployees';
import { Icon } from '../ui/Icon';
import controls from '../../styles/controls.module.css';
import styles from './ActAs.module.css';

/*
 * ACT AS (testing, Nov 2026)
 * An admin picks an employee and this browser tab then works as that person
 * (menus, data and actions exactly as theirs). Only offered when the server
 * setting Testing:ActAsEnabled is on and the signed-in person is an ADMIN;
 * the backend checks both on every request and logs the real person.
 * To remove: delete this file + ActAs.module.css, api/actAs.ts, and the
 * ACT AS parts of authBridge, httpClient, employees api, LoginGate,
 * SessionContext, TopBar and AppLayout.
 */

/** Act as is switched on and allowed for the signed-in person. */
export function useActAsStatus() {
  return useQuery({ queryKey: ['act-as'], queryFn: actAsApi.status, staleTime: 5 * 60 * 1000, retry: false });
}

function switchTo(employeeCode: string | null) {
  setActAs(employeeCode);
  // Fresh start as the new person: every page, cache and menu reloads.
  window.location.assign('/');
}

/** "Testing: acting as …" strip shown above every page while acting. */
export function ActAsBanner({ name }: { name?: string }) {
  const code = getActAs();
  if (!code) return null;
  return (
    <div className={styles.banner} role="status">
      <Icon name="eye" />
      <span>
        <b>Testing:</b> you are using the app as <b>{name ?? code}</b> ({code}). Everything you do here is saved as them, and logged under your own name.
      </span>
      <button type="button" className={`${controls.btn} ${controls.sm}`} onClick={() => switchTo(null)}>
        Stop acting
      </button>
    </div>
  );
}

/** Profile-menu entry: opens the employee picker (or stops acting). */
export function ActAsMenuItem({ itemClass, onOpen }: { itemClass: string; onOpen: () => void }) {
  const { data } = useActAsStatus();
  const acting = getActAs();
  if (acting) {
    return (
      <button type="button" role="menuitem" className={itemClass} onClick={() => switchTo(null)}>
        <Icon name="eyeOff" />
        <span>Stop acting as {acting}</span>
      </button>
    );
  }
  if (!data?.canActAs) return null;
  return (
    <button type="button" role="menuitem" className={itemClass} onClick={onOpen}>
      <Icon name="users" />
      <span>Act as employee…</span>
    </button>
  );
}

/** Picker: search active employees by name, code, designation or email. */
export function ActAsDialog({ onClose }: { onClose: () => void }) {
  const { data: employees, isLoading } = useAllEmployees();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (employees ?? [])
      .filter((e) => e.isActive)
      .filter((e) => !q || [e.fullName, e.employeeCode, e.designation, e.email].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .slice(0, 50);
  }, [employees, query]);

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.box} role="dialog" aria-modal="true" aria-label="Act as employee" onClick={(e) => e.stopPropagation()}>
        <div className={styles.head}>
          <h2>Act as employee</h2>
          <p>For testing. This tab will work as the person you pick, with their menus and data. Other tabs stay as you.</p>
        </div>
        <input
          ref={inputRef}
          className={controls.textInput}
          placeholder="Search by name, code, designation or email…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search employees"
        />
        <ul className={styles.list}>
          {isLoading && <li className={styles.empty}>Loading employees…</li>}
          {!isLoading && matches.length === 0 && <li className={styles.empty}>No active employee matches.</li>}
          {matches.map((e) => (
            <li key={e.employeeCode}>
              <button type="button" className={styles.pick} onClick={() => switchTo(e.employeeCode)}>
                <b>{e.fullName}</b>
                <span>{e.employeeCode} · {e.designation}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className={styles.foot}>
          <button type="button" className={controls.btn} onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
