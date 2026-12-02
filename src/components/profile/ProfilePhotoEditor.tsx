import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/httpClient';
import { useProfilePhoto, useRemoveProfilePhoto, useUploadProfilePhoto } from '../../hooks/api/useProfilePhoto';
import { useUI } from '../ui/UIProvider';
import { Avatar } from '../ui/Avatar';
import { Icon } from '../ui/Icon';
import controls from '../../styles/controls.module.css';
import drawerStyles from '../timesheet/EntryDrawer.module.css';
import styles from './ProfilePhotoEditor.module.css';

interface Props {
  employeeCode: string;
  fullName: string;
  initials: string;
  /** True when an Admin changes someone else's photo (wording only). */
  forSomeoneElse?: boolean;
  onClose: () => void;
}

const SIZE = 400; // stored photos are 400 x 400 px JPEGs (small and sharp)

/** Square-crops the middle of the picture and shrinks it to 400 x 400 JPEG. */
async function toSquareJpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('unreadable'));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; // transparent PNGs get a white background
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, SIZE, SIZE);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.88));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** PROFILE PHOTOS (Dec 2026): choose, preview, save or remove a profile photo. */
export function ProfilePhotoEditor({ employeeCode, fullName, initials, forSomeoneElse, onClose }: Props) {
  const { toast, confirm } = useUI();
  const current = useProfilePhoto(employeeCode);
  const upload = useUploadProfilePhoto();
  const remove = useRemoveProfilePhoto();
  const fileRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url); }, [picked]);

  async function handleFile(file: File | undefined) {
    setError('');
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setError('Please choose a JPG, PNG or WEBP image.'); return; }
    if (file.size > 15 * 1024 * 1024) { setError('That file is very large. Please choose a photo under 15 MB.'); return; }
    try {
      const blob = await toSquareJpeg(file);
      setPicked({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError('This image could not be read. Please choose another photo.');
    }
  }

  async function handleSave() {
    if (!picked) return;
    try {
      await upload.mutateAsync({ employeeCode, photo: picked.blob });
      toast('Photo updated', 'ok');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the photo.');
    }
  }

  async function handleRemove() {
    const ok = await confirm({
      title: 'Remove photo',
      message: forSomeoneElse ? `Remove ${fullName}'s photo? Their initials will be shown instead.` : 'Remove your photo? Your initials will be shown instead.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await remove.mutateAsync(employeeCode);
      toast('Photo removed', 'ok');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove the photo.');
    }
  }

  const busy = upload.isPending || remove.isPending;

  return (
    <div>
      <div className={styles.wrap}>
        <div className={styles.preview}>
          {picked
            ? <img src={picked.url} alt="New photo preview" />
            : <Avatar className={styles.big} employeeCode={employeeCode} initials={initials} name={fullName} />}
        </div>
        <div className={styles.side}>
          <div className={styles.name}>{fullName}</div>
          <div className={styles.code}>{employeeCode}</div>
          <button type="button" className={`${controls.btn} ${controls.sm}`} onClick={() => fileRef.current?.click()} disabled={busy}>
            <Icon name="camera" />
            {picked || current.data ? 'Choose another photo' : 'Choose a photo'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(e) => { void handleFile(e.target.files?.[0]); e.target.value = ''; }}
          />
          <div className={controls.hint}>
            JPG, PNG or WEBP. The middle of the picture is used as a square photo.
            {forSomeoneElse ? '' : ' Your photo is shown to colleagues in the app.'}
          </div>
        </div>
      </div>

      {error && <div className={drawerStyles.errMsg}>{error}</div>}

      <div className={drawerStyles.footer}>
        <button type="button" className={`${controls.btn} ${controls.pri}`} onClick={handleSave} disabled={!picked || busy}>
          {upload.isPending ? 'Saving…' : 'Save photo'}
        </button>
        <button type="button" className={controls.btn} onClick={onClose} disabled={busy}>Cancel</button>
        {current.data && !picked && (
          <button type="button" className={`${controls.btn} ${styles.remove}`} onClick={handleRemove} disabled={busy}>
            Remove photo
          </button>
        )}
      </div>
    </div>
  );
}
