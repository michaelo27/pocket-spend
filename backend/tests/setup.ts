/**
 * Test setup: in-memory SQLite BEFORE any src module evaluates db.ts.
 * Imported first in tests that touch storage.
 */
process.env.DATABASE_URL = 'sqlite://:memory:';
process.env.NODE_ENV = 'test';
