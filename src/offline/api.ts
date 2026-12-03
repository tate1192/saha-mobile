import type {
  FormDetail,
  FormFilter,
  FormPhoto,
  FormValue,
  GeoPoint,
  Job,
  JobFilter,
} from '@/src/api/types';
import { rawApi } from '@/src/api/raw';
import {
  cacheForm,
  cacheFormDetail,
  cacheJob,
  cacheJobDetail,
  readCache,
  writeCache,
} from '@/src/offline/cache';
import { cacheKeys } from '@/src/offline/keys';
import { listFormView, MAX_FORM_PHOTOS, storedFormPhoto } from '@/src/media/limits';
import { deleteBlob, saveBlob } from './blobs';
import { isNetworkError, storageFullError } from './errors';
import { isOnline } from '@/src/offline/network';
import {
  createOperationId,
  enqueueOperation,
  removeOperation,
  type FormSignType,
  type JobAction,
  type OutboxOperation,
} from '@/src/offline/outbox';
import {
  applyFormOperation,
  applyJobAction,
  applyJobLocation,
} from '@/src/offline/optimistic';

function offlineCacheError(): Error {
  return new Error('Çevrimdışısınız ve bu kayıt önbellekte yok.');
}

async function cachedJobs(filter: JobFilter): Promise<Job[] | null> {
  return readCache<Job[]>(cacheKeys.jobs(filter));
}

async function cachedForms(filter: FormFilter): Promise<FormDetail[] | null> {
  return readCache<FormDetail[]>(cacheKeys.forms(filter));
}

async function cachedJob(id: number): Promise<Job | null> {
  return readCache<Job>(cacheKeys.job(id));
}

async function cachedForm(id: number): Promise<FormDetail | null> {
  return readCache<FormDetail>(cacheKeys.form(id));
}

async function queueJobStatus(id: number, action: JobAction): Promise<Job> {
  const job = await cachedJob(id);
  if (!job) throw offlineCacheError();

  const operation: OutboxOperation = {
    id: createOperationId(),
    type: 'job.status',
    jobId: id,
    action,
    createdAt: new Date().toISOString(),
  };

  await enqueueOperation(operation);
  try {
    const updated = applyJobAction(job, action);
    await cacheJob(updated);
    return updated;
  } catch (error) {
    await removeOperation(operation.id).catch(() => undefined);
    throw storageFullError(error) ?? error;
  }
}

async function queueJobLocation(id: number, location: GeoPoint): Promise<Job> {
  const job = await cachedJob(id);
  if (!job) throw offlineCacheError();

  const operation: OutboxOperation = {
    id: createOperationId(),
    type: 'job.location',
    jobId: id,
    location,
    createdAt: new Date().toISOString(),
  };

  await enqueueOperation(operation);
  try {
    const updated = applyJobLocation(job, location);
    await cacheJob(updated);
    return updated;
  } catch (error) {
    await removeOperation(operation.id).catch(() => undefined);
    throw storageFullError(error) ?? error;
  }
}

type FormOperation = Extract<OutboxOperation, { formId: number }>;

async function queueFormOperation(operation: FormOperation): Promise<FormDetail> {
  const form = await cachedForm(operation.formId);
  if (!form) throw offlineCacheError();

  await enqueueOperation(operation);
  try {
    const updated = applyFormOperation(form, operation);
    await cacheForm(updated);
    return updated;
  } catch (error) {
    // Do not leave an operation that the detail screen could not display.
    await removeOperation(operation.id).catch(() => undefined);
    throw storageFullError(error) ?? error;
  }
}

export const offlineApi = {
  ...rawApi,

  async listJobs(filter: JobFilter): Promise<Job[]> {
    if (!(await isOnline())) {
      const cached = await cachedJobs(filter);
      if (cached) return cached;
      throw offlineCacheError();
    }

    try {
      const jobs = await rawApi.listJobs(filter);
      await writeCache(cacheKeys.jobs(filter), jobs);
      await Promise.all(jobs.map((job) => cacheJobDetail(job)));
      return jobs;
    } catch (error) {
      const cached = await cachedJobs(filter);
      if (cached) return cached;
      throw error;
    }
  },

  async getJob(id: number): Promise<Job> {
    if (!(await isOnline())) {
      const cached = await cachedJob(id);
      if (cached) return cached;
      throw offlineCacheError();
    }

    try {
      const job = await rawApi.getJob(id);
      await cacheJob(job);
      return job;
    } catch (error) {
      const cached = await cachedJob(id);
      if (cached) return cached;
      throw error;
    }
  },

  async updateJobStatus(id: number, action: JobAction): Promise<Job> {
    if (!(await isOnline())) return queueJobStatus(id, action);

    try {
      const job = await rawApi.updateJobStatus(id, action);
      await cacheJob(job);
      return job;
    } catch (error) {
      if (isNetworkError(error)) return queueJobStatus(id, action);
      throw error;
    }
  },

  async saveJobLocation(id: number, location: GeoPoint): Promise<Job> {
    if (!(await isOnline())) return queueJobLocation(id, location);

    try {
      const job = await rawApi.saveJobLocation(id, location);
      await cacheJob(job);
      return job;
    } catch (error) {
      if (isNetworkError(error)) return queueJobLocation(id, location);
      throw error;
    }
  },

  async listForms(filter: FormFilter): Promise<FormDetail[]> {
    if (!(await isOnline())) {
      const cached = await cachedForms(filter);
      if (cached) return cached;
      throw offlineCacheError();
    }

    try {
      const forms = await rawApi.listForms(filter);
      await writeCache(cacheKeys.forms(filter), forms.map(listFormView));
      await Promise.all(forms.map((form) => cacheFormDetail(form)));
      return forms;
    } catch (error) {
      const cached = await cachedForms(filter);
      if (cached) return cached;
      throw error;
    }
  },

  async getForm(id: number): Promise<FormDetail> {
    if (!(await isOnline())) {
      const cached = await cachedForm(id);
      if (cached) return cached;
      throw offlineCacheError();
    }

    try {
      const form = await rawApi.getForm(id);
      await cacheForm(form);
      return form;
    } catch (error) {
      const cached = await cachedForm(id);
      if (cached) return cached;
      throw error;
    }
  },

  async saveForm(id: number, fields: Record<string, FormValue>): Promise<FormDetail> {
    const operation: OutboxOperation = {
      id: createOperationId(),
      type: 'form.save',
      formId: id,
      fields,
      createdAt: new Date().toISOString(),
    };

    if (!(await isOnline())) return queueFormOperation(operation);

    try {
      const form = await rawApi.saveForm(id, fields);
      await cacheForm(form);
      return form;
    } catch (error) {
      if (isNetworkError(error)) return queueFormOperation(operation);
      throw error;
    }
  },

  async signForm(
    id: number,
    signType: FormSignType,
    name: string,
    image?: string,
  ): Promise<FormDetail> {
    const operation: OutboxOperation = {
      id: createOperationId(),
      type: 'form.sign',
      formId: id,
      signType,
      name,
      image,
      createdAt: new Date().toISOString(),
    };

    if (!(await isOnline())) return queueFormOperation(operation);

    try {
      const form = await rawApi.signForm(id, signType, name, image);
      await cacheForm(form);
      return form;
    } catch (error) {
      if (isNetworkError(error)) return queueFormOperation(operation);
      throw error;
    }
  },

  async addFormPhoto(id: number, photo: FormPhoto): Promise<FormDetail> {
    const cached = await cachedForm(id);
    if (cached && (cached.photos?.length ?? 0) >= MAX_FORM_PHOTOS) {
      throw new Error(
        `Bir forma en fazla ${MAX_FORM_PHOTOS} fotoğraf eklenebilir.`,
      );
    }

    if (await isOnline()) {
      try {
        const form = await rawApi.addFormPhoto(id, photo);
        await cacheForm(form);
        return form;
      } catch (error) {
        if (!isNetworkError(error)) {
          throw storageFullError(error) ?? error;
        }
      }
    }

    if (!photo.data_url) {
      throw new Error('Fotoğraf verisi eksik. Tekrar çekmeyi deneyin.');
    }

    try {
      await saveBlob(photo.id, photo.data_url);
    } catch (error) {
      throw storageFullError(error) ?? error;
    }

    const operation: OutboxOperation = {
      id: createOperationId(),
      type: 'form.photo',
      formId: id,
      photo: storedFormPhoto(photo),
      createdAt: new Date().toISOString(),
    };

    try {
      return await queueFormOperation(operation);
    } catch (error) {
      await deleteBlob(photo.id).catch(() => undefined);
      throw storageFullError(error) ?? error;
    }
  },

  async completeForm(id: number): Promise<FormDetail> {
    const operation: OutboxOperation = {
      id: createOperationId(),
      type: 'form.complete',
      formId: id,
      createdAt: new Date().toISOString(),
    };

    if (!(await isOnline())) return queueFormOperation(operation);

    try {
      const form = await rawApi.completeForm(id);
      await cacheForm(form);
      return form;
    } catch (error) {
      if (isNetworkError(error)) return queueFormOperation(operation);
      throw error;
    }
  },

  async closeForm(id: number): Promise<FormDetail> {
    const operation: OutboxOperation = {
      id: createOperationId(),
      type: 'form.close',
      formId: id,
      createdAt: new Date().toISOString(),
    };

    if (!(await isOnline())) return queueFormOperation(operation);

    try {
      const form = await rawApi.closeForm(id);
      await cacheForm(form);
      return form;
    } catch (error) {
      if (isNetworkError(error)) return queueFormOperation(operation);
      throw error;
    }
  },
};
