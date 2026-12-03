import type { FormDetail, FormPhoto } from '@/src/api/types';

/** Keeps one form's media under the web localStorage budget. */
export const MAX_FORM_PHOTOS = 6;

/** Drops the heavy inline bytes before writing to the outbox or form cache. */
export function storedFormPhoto(photo: FormPhoto): FormPhoto {
  const { data_url: _dataUrl, ...metadata } = photo;
  return metadata;
}

/**
 * A form as it is stored in the list caches. Lists keep only photo metadata:
 * the same bytes in the detail key and in every filter list multiply the
 * web storage budget by four for no gain, because the detail screen resolves
 * pending photos from the blob store.
 */
export function listFormView(form: FormDetail): FormDetail {
  if (!form.photos?.length) return form;
  return { ...form, photos: form.photos.map(storedFormPhoto) };
}
