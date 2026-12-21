import {
	type DBSchema,
	type IDBPDatabase,
	type IDBPObjectStore,
	type StoreNames,
	openDB,
} from 'idb';

import { type BrandRecord, BrandRecordSchema } from '../../core/brand-record';

import { type RecordStore, nextCommit } from './record-store';
import { toStorageWriteError } from './storage-estimate';

interface UnbrandedThemeDatabase extends DBSchema {
	records: {
		key: string;
		value: BrandRecord;
	};
}

export const DATABASE_NAME = 'unbranded-theme';

/**
 * The database version says what object stores exist. A record's `schemaVersion` says what shape a
 * record has. Migration between record shapes is a declared non-goal, so the database version
 * moves only when the store layout does.
 */
const DATABASE_VERSION = 1;

export const RECORD_STORE_NAME: StoreNames<UnbrandedThemeDatabase> = 'records';

type RecordWriteStore = IDBPObjectStore<
	UnbrandedThemeDatabase,
	[typeof RECORD_STORE_NAME],
	typeof RECORD_STORE_NAME,
	'readwrite'
>;

const openConnections = new WeakMap<RecordStore, IDBPDatabase<UnbrandedThemeDatabase>>();

/**
 * A `RecordStore` over IndexedDB, which is here for the quota. Three downscaled reference images
 * run to roughly a megabyte each, and `localStorage` holds about five for the whole origin, so it
 * fails on the second saved brand.
 *
 * One object store holds whole records, images included, as the data URLs the record already
 * carries. Splitting the images into Blobs in a second store would save the roughly one-third
 * base64 overhead and cost a wider transaction plus orphan cleanup on delete. Worth revisiting
 * when a real record makes `list` slow, and not before, because nothing has been persisted yet.
 *
 * Every record round-trips through `BrandRecordSchema.parse` in both directions, the same idea the
 * in-memory implementation runs on. Parsing on the way in enforces `RecordStore`'s no-credential
 * guarantee, and it runs before the write so a rejected `put` leaves nothing behind. Parsing on
 * the way out validates what actually came off disk, which matters more here than it does over a
 * Map. A record stamped with an older `schemaVersion` therefore throws on `get` and on `list`
 * alike, which is deliberate. The export archive is the only migration path, and it only works if
 * a mismatch is loud.
 *
 * Opening is async, so the factory is too. The contract suite already accepts a promised store.
 */
export async function createIndexedDbRecordStore(): Promise<RecordStore> {
	const database = await openDB<UnbrandedThemeDatabase>(DATABASE_NAME, DATABASE_VERSION, {
		upgrade(created) {
			// Keyed in-line on the record's own id, so a put cannot file a record under a key that
			// disagrees with it.
			created.createObjectStore(RECORD_STORE_NAME, { keyPath: 'id' });
		},
	});

	/**
	 * Awaits the request and the transaction together. A write can succeed and the transaction still
	 * abort afterwards, which is what WebKit does when it suspends a page on iOS, and `tx.done` is
	 * the only thing that reports it. Every generation is an immutable version, so a write dropped
	 * in silence loses one.
	 *
	 * `idb`'s own `db.put` shorthand awaits both today, so this spells out a guarantee the wrapper
	 * currently gives for free. It is written here anyway, because upstream abort handling is still
	 * an open question and a version bump should not be able to take the promise away quietly. See
	 * `docs/research/oss-landscape.md` section 7a for the issue and pull request that leave it open.
	 *
	 * Awaiting the two in sequence instead would leave whichever rejects second unhandled.
	 */
	async function write(operation: (records: RecordWriteStore) => Promise<unknown>): Promise<void> {
		const tx = database.transaction(RECORD_STORE_NAME, 'readwrite');

		try {
			await Promise.all([operation(tx.store), tx.done]);
		} catch (cause) {
			throw toStorageWriteError(cause);
		}
	}

	const store: RecordStore = {
		async list() {
			const stored = await database.getAll(RECORD_STORE_NAME);
			return stored.map((record) => BrandRecordSchema.parse(record));
		},

		async get(id) {
			const stored = await database.get(RECORD_STORE_NAME, id);
			return stored === undefined ? null : BrandRecordSchema.parse(stored);
		},

		async put(record) {
			const validated = BrandRecordSchema.parse(record);
			let committed: BrandRecord | undefined;

			await write(async (records) => {
				// The compare and the write share one transaction on purpose. IndexedDB orders
				// readwrite transactions with overlapping scope by creation and runs them one at a
				// time, so a check made inside the transaction that writes cannot be overtaken.
				// Reading through a separate transaction first would leave a gap another write lands
				// in, which is the lost update this check exists to close rather than narrow.
				//
				// That ordering rule is also what makes the contract suite's concurrent-write test
				// mean anything here. It races two writes under `fake-indexeddb`, and the guarantee
				// it leans on comes from the IndexedDB specification rather than from the fake.
				const stored = await records.get(validated.id);

				// Throws from inside the operation where the write was not built on what is stored,
				// which leaves the transaction having only read. `toStorageWriteError` passes a
				// non-quota `Error` through unchanged, so this reaches the caller as itself. Nothing
				// between this line and the put awaits anything outside the transaction.
				committed = nextCommit(stored, validated);

				await records.put(committed);
			});

			// Safe to hand back the object that was written, unlike the in-memory implementation:
			// IndexedDB structured-clones on the way in, so nothing the caller does to this reaches
			// the database. `write` resolves only after the operation ran, so this is assigned.
			return committed as BrandRecord;
		},

		async delete(id) {
			await write((records) => records.delete(id));
		},
	};

	openConnections.set(store, database);

	return store;
}

/**
 * Releases the connection a store opened. It is a function beside the interface rather than a
 * method on it, because `RecordStore` describes moving records and a hosted implementation would
 * have nothing to close.
 *
 * A tab that holds one store for its lifetime never needs this. A test proving a record outlives
 * the connection that wrote it does.
 */
export function closeIndexedDbRecordStore(store: RecordStore): void {
	openConnections.get(store)?.close();
}

export type StoredRow =
	| { kind: 'readable'; record: BrandRecord }
	| { kind: 'unreadable'; id: string };

/**
 * Every stored row, parsed one at a time. A row that fails `BrandRecordSchema` comes back as
 * `unreadable`, named by its key.
 *
 * `list` parses the whole set and rejects on the first failure, so one record saved by a different
 * build would hide every other brand from the library. That is right for `RecordStore` and wrong
 * here.
 *
 * Sits beside `RecordStore` like `closeIndexedDbRecordStore`, because #36 rules out widening the
 * interface. Opens its own connection and closes it before settling, so an idle library page never
 * blocks another tab's upgrade or a database delete.
 */
export async function listStoredRows(): Promise<StoredRow[]> {
	const store = await createIndexedDbRecordStore();
	const database = openConnections.get(store);

	if (!database) throw new Error('createIndexedDbRecordStore registered no connection');

	try {
		const tx = database.transaction(RECORD_STORE_NAME, 'readonly');
		const [keys, rows] = await Promise.all([tx.store.getAllKeys(), tx.store.getAll(), tx.done]);

		return rows.map((row, index): StoredRow => {
			const parsed = BrandRecordSchema.safeParse(row);

			return parsed.success
				? { kind: 'readable', record: parsed.data }
				: { kind: 'unreadable', id: String(keys[index]) };
		});
	} finally {
		closeIndexedDbRecordStore(store);
	}
}
