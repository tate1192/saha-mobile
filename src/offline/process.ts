import { rawApi } from '@/src/api/raw';

import { listFormView } from '@/src/media/limits';
import { deleteBlob, readBlob } from './blobs';
import { cacheForm, cacheJob } from './cache';
import type { OutboxOperation } from './outbox';

/**
 * Applies one queued operation against the API and refreshes the cache.
 * Free of React so the flush loop is testable without mounting the provider.
 */
export async function processOperation(operation: OutboxOperation): Promise<void> {
  if (operation.type === 'job.status') {
    const job = await rawApi.updateJobStatus(operation.jobId, operation.action);
    await cacheJob(job);
    return;
  }

  if (operation.type === 'job.location') {
    const job = await rawApi.saveJobLocation(operation.jobId, operation.location);
    await cacheJob(job);
    return;
  }

  if (operation.type === 'form.save') {
    const form = await rawApi.saveForm(operation.formId, operation.fields);
    await cacheForm(form);
    return;
  }

  if (operation.type === 'form.sign') {
    const form = await rawApi.signForm(
      operation.formId,
      operation.signType,
      operation.name,
      operation.image,
    );
    await cacheForm(form);
    return;
  }

  if (operation.type === 'form.photo') {
    const dataUrl = await readBlob(operation.photo.id);
    const form = await rawApi.addFormPhoto(
      operation.formId,
      dataUrl ? { ...operation.photo, data_url: dataUrl } : operation.photo,
    );
    // The upload is already done at this point, so a local cache failure must
    // not turn a successful operation into a failed one. Photo bytes stay in
    // the blob store: writing them into the cache would duplicate them into
    // the detail key and every filter list and blow the web quota.
    try {
      await cacheForm(listFormView(form));
    } catch {
      // Best effort: the screen refetches from the API on the next read.
    }
    return;
  }

  if (operation.type === 'form.complete') {
    const form = await rawApi.completeForm(operation.formId);
    await cacheForm(listFormView(form));
    // The form is locked: its photo bytes are in Odoo now, the device copy goes.
    await Promise.all(
      (form.photos ?? []).map((photo) => deleteBlob(photo.id).catch(() => undefined)),
    );
    return;
  }

  if (operation.type === 'form.close') {
    const form = await rawApi.closeForm(operation.formId);
    await cacheForm(listFormView(form));
    // The form is locked: its photo bytes are in Odoo now, the device copy goes.
    await Promise.all(
      (form.photos ?? []).map((photo) => deleteBlob(photo.id).catch(() => undefined)),
    );
  }
}
