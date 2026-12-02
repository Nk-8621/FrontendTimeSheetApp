import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { profilePhotosApi } from '../../api/profilePhotos';

/** PROFILE PHOTOS (Dec 2026): the uploaded photo as a URL the <img> can show,
 * or null when the person hasn't uploaded one. */
export function useProfilePhoto(employeeCode: string | undefined) {
  return useQuery({
    queryKey: ['profilePhoto', employeeCode],
    queryFn: async () => {
      const blob = await profilePhotosApi.get(employeeCode!);
      return blob ? URL.createObjectURL(blob) : null;
    },
    enabled: Boolean(employeeCode),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}

export function useUploadProfilePhoto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ employeeCode, photo }: { employeeCode: string; photo: Blob }) => profilePhotosApi.upload(employeeCode, photo),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['profilePhoto', v.employeeCode] }),
  });
}

export function useRemoveProfilePhoto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeCode: string) => profilePhotosApi.remove(employeeCode),
    onSuccess: (_d, employeeCode) => qc.invalidateQueries({ queryKey: ['profilePhoto', employeeCode] }),
  });
}
