import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	StorageQuotaExceededError,
	estimateStorageUsage,
	requestPersistentStorage,
	toStorageWriteError,
} from './storage-estimate';

function stubStorageManager(estimate: StorageEstimate): StorageManager {
	return { estimate: async () => estimate } as StorageManager;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('estimateStorageUsage', () => {
	it('reports what the browser estimates, in bytes', async () => {
		const storage = stubStorageManager({ usage: 12_345, quota: 2_000_000_000 });

		expect(await estimateStorageUsage(storage)).toEqual({
			usedBytes: 12_345,
			quotaBytes: 2_000_000_000,
		});
	});

	// Safari did not ship `estimate()` until 17, and `fake-indexeddb` fakes the IndexedDB globals
	// alone, so the missing-API path is the one unbranded-theme's own tests run in.
	it('resolves null where the Storage API is unavailable', async () => {
		expect(await estimateStorageUsage(undefined)).toBeNull();
		expect(await estimateStorageUsage({} as StorageManager)).toBeNull();
	});

	it('resolves null when the browser answers with no figures', async () => {
		expect(await estimateStorageUsage(stubStorageManager({}))).toBeNull();
	});

	// Covers the default parameter rather than an injected stub, by standing up the `navigator`
	// Node does not have. Asserting the figures come back is what pins the default to
	// `navigator.storage`; asserting null would survive deleting the default parameter outright,
	// because everything about this function answers null when it is handed nothing.
	it('reads navigator.storage when nothing is injected', async () => {
		vi.stubGlobal('navigator', { storage: { estimate: async () => ({ usage: 7, quota: 9 }) } });

		expect(await estimateStorageUsage()).toEqual({ usedBytes: 7, quotaBytes: 9 });
	});
});

describe('requestPersistentStorage', () => {
	it('reports a granted origin', async () => {
		const storage = { persist: async () => true } as StorageManager;

		expect(await requestPersistentStorage(storage)).toBe(true);
	});

	// A decline is not a failure. The caller has to see it apart from a missing `persist()`, which is
	// why it comes back as false rather than as the null that means the browser cannot answer.
	it('reports a refusal as a refusal rather than an error', async () => {
		const storage = { persist: async () => false } as StorageManager;

		expect(await requestPersistentStorage(storage)).toBe(false);
	});

	it('resolves null where the Storage API is unavailable', async () => {
		expect(await requestPersistentStorage(undefined)).toBeNull();
		expect(await requestPersistentStorage({} as StorageManager)).toBeNull();
	});

	it('reads navigator.storage when nothing is injected', async () => {
		vi.stubGlobal('navigator', { storage: { persist: async () => true } });

		expect(await requestPersistentStorage()).toBe(true);
	});

	// Pins what the docblock promises. A rejection is not flattened into the null that means the
	// browser cannot answer, because a caller wiring this into a save decides for itself whether a
	// failed durability request is worth showing.
	it('lets a rejection through rather than answering null', async () => {
		const storage = {
			persist: async (): Promise<boolean> => {
				throw new DOMException('insecure origin', 'SecurityError');
			},
		} as StorageManager;

		await expect(requestPersistentStorage(storage)).rejects.toMatchObject({
			name: 'SecurityError',
		});
	});
});

/**
 * Tested here rather than against a full database, because `fake-indexeddb` enforces no quota, so
 * no write in it ever runs out of room. The mapping is the part a caller depends on either way.
 */
describe('toStorageWriteError', () => {
	it('types a quota failure so a caller can branch on it', () => {
		const cause = new DOMException('out of room', 'QuotaExceededError');

		const mapped = toStorageWriteError(cause);

		expect(mapped).toBeInstanceOf(StorageQuotaExceededError);
		expect(mapped).toMatchObject({ kind: 'storage-quota-exceeded', cause });
	});

	// The platform is moving quota failures off DOMException and onto a `QuotaExceededError` class
	// of their own. Both shapes carry the same name, which is why the name is what the mapping reads.
	it('types a quota failure that is not a DOMException', () => {
		const cause = Object.assign(new Error('out of room'), { name: 'QuotaExceededError' });

		expect(toStorageWriteError(cause)).toBeInstanceOf(StorageQuotaExceededError);
	});

	// An abort means the browser killed the transaction mid-flight, which iOS does when it suspends a
	// page. It reaches the caller as it arrived, because it is a lost write while the origin still
	// has room.
	it('passes anything else through unchanged', () => {
		const cause = new DOMException('transaction aborted', 'AbortError');

		expect(toStorageWriteError(cause)).toBe(cause);
	});
});
