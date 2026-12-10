import { describe, expect, test } from 'vitest';
import type { GenericValidator } from 'convex/values';
import schema from '../src/convex/schema';
import {
  ERASED_USER_ROWS,
  KEPT_USER_REFERENCES
} from '../src/convex/users/accountDeletion';

const referencesUsers = (validator: GenericValidator): boolean => {
  switch (validator.kind) {
    case 'id':
      return validator.tableName === 'users';
    case 'union':
      return validator.members.some(referencesUsers);
    case 'array':
      return referencesUsers(validator.element);
    default:
      return false;
  }
};

// every top-level field of every table that holds a user id, as "table.field"
const userReferencesInSchema = () =>
  Object.entries(schema.tables).flatMap(([tableName, table]) =>
    Object.entries(table.validator.fields)
      .filter(([, validator]) => referencesUsers(validator as GenericValidator))
      .map(([field]) => `${tableName}.${field}`)
  );

describe('account deletion', () => {
  test('erases or deliberately keeps every reference to a user in the schema', () => {
    const handled = new Set([
      ...ERASED_USER_ROWS.map(row => `${row.table}.${row.field}`),
      ...Object.keys(KEPT_USER_REFERENCES)
    ]);

    const unhandled = userReferencesInSchema().filter(ref => !handled.has(ref));

    expect(unhandled).toEqual([]);
  });

  test("finds a user's rows through an index on the field that holds their id", () => {
    const mismatched = ERASED_USER_ROWS.filter(row => {
      const indexes = schema.tables[row.table][' indexes']();
      const index = indexes.find(i => i.indexDescriptor === row.index);
      return index?.fields[0] !== row.field;
    });

    expect(mismatched).toEqual([]);
  });
});
