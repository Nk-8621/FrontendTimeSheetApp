import { useState } from 'react';
import { useProfilePhoto } from '../../hooks/api/useProfilePhoto';

interface AvatarProps {
  employeeCode: string;
  initials: string;
  name?: string;
  className?: string;
}

/** Circular profile picture. PROFILE PHOTOS (Dec 2026): shows the photo the
 * person uploaded (stored by the backend outside the app); if there is none,
 * the older /avatars/<employeeCode>.jpg file (public/avatars); otherwise the
 * employee's initials. */
export function Avatar({ employeeCode, initials, name, className }: AvatarProps) {
  const uploaded = useProfilePhoto(employeeCode || undefined);
  const [failed, setFailed] = useState<string | null>(null);
  const fallback = employeeCode ? `/avatars/${encodeURIComponent(employeeCode)}.jpg` : '';
  // Wait for the uploaded-photo check before trying the old file, so the
  // picture doesn't flash from one photo to another.
  const src = uploaded.data ?? (uploaded.isLoading ? '' : fallback);
  const showPhoto = src && failed !== src;

  return (
    <span className={className}>
      {showPhoto ? (
        <img
          src={src}
          alt={name ? `${name} profile photo` : ''}
          onError={() => setFailed(src)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%', display: 'block' }}
        />
      ) : (
        initials
      )}
    </span>
  );
}
