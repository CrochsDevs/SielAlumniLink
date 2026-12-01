import test from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import { createUserDirectory } from "./user-directory.js";

test('only verified CAIS provenance appears in the synced filter, never generic source metadata', async () => {
  const tables = {
    users: [
      { authId: 'manual', name: 'Imported' },
      { authId: 'sync', name: 'Synced' },
      { authId: 'legacy', sourceId: '123', name: 'Legacy sync' },
      { authId: 'updated', directorySource: 'synced', name: 'Later synced' },
      { authId: 'unknown', name: 'Unknown' },
      { authId: 'cais', directorySource: 'cais', name: 'Verified CAIS' },
      { authId: 'matched', directorySource: 'cais', name: 'Manual user matched by CAIS' },
      { authId: 'active', sourceIsActive: true, name: 'Active local profile' },
    ],
    auth: [
      { _id: 'manual', registrationSource: 'manual' },
      { _id: 'sync', sourceIsActive: true },
      { _id: 'legacy' },
      { _id: 'updated', registrationSource: 'manual' },
      { _id: 'unknown' },
      { _id: 'cais' },
      { _id: 'matched', registrationSource: 'manual' },
      { _id: 'active' },
    ],
  };
  const directory = createUserDirectory({ collection: name => ({ find: () => ({ toArray: async () => tables[name] || [] }) }) });
  const admin = await directory({ role: 'admin' });
  assert.deepEqual(admin.map(user => user.userSource), ['imported', 'imported', 'imported', 'imported', 'imported', 'synced', 'synced', 'imported']);
  const members = await directory({ role: 'student' });
  assert.ok(members.every(user => !Object.hasOwn(user, 'userSource') && !Object.hasOwn(user, 'sourceId') && !Object.hasOwn(user, 'directorySource')));
});

test("directory uses two reads for any number of profiles and preserves roles, disabled status and privacy", async () => {
  const accounts = Array.from({ length: 100 }, (_, index) => ({
    _id: new ObjectId(),
    email: `member${index}@example.test`,
    role: index === 0 ? "student" : "alumni",
    ...(index === 1 ? { disabledAt: new Date() } : {}),
  }));
  const profiles = accounts.map((account, index) => ({
    _id: new ObjectId(),
    authId: index % 2 ? String(account._id) : account._id,
    email: account.email,
    name: `Member ${index}`,
    role: "alumni",
    contactNumber: "private",
    profileViews: 9,
  }));
  profiles.push({
    _id: new ObjectId(),
    email: "legacy@example.test",
    name: "Legacy",
    role: "student",
  });
  accounts.push({
    _id: new ObjectId(),
    email: "legacy@example.test",
    role: "alumni",
  });
  const calls = [];
  const directory = createUserDirectory({
    collection(name) {
      return {
        find(query, options) {
          calls.push({ name, query, options });
          return {
            toArray: async () => (name === "users" ? profiles : accounts),
          };
        },
      };
    },
  });
  const result = await directory({ _id: "viewer", role: "alumni" }, "alumni");
  assert.equal(calls.length, 2);
  assert.equal(result.length, 99);
  assert.ok(
    result.every(
      (profile) =>
        profile.role === "alumni" &&
        !Object.hasOwn(profile, "email") &&
        !Object.hasOwn(profile, "contactNumber") &&
        !Object.hasOwn(profile, "profileViews"),
    ),
  );
  assert.equal(
    result.some((profile) => profile.name === "Member 1"),
    false,
  );
  assert.equal(result.at(-1).name, "Legacy");
  assert.deepEqual(calls[1].options.projection, {
    _id: 1,
    email: 1,
    role: 1,
    disabledAt: 1,
    sourceIsActive: 1,
    sourceDeletedAt: 1,
    registrationSource: 1,
    passwordSetupRequired: 1,
    invitation: 1,
  });
  assert.ok(
    calls[1].query.$or[0]._id.$in.some((value) => value instanceof ObjectId),
  );
});

test("an empty directory does not fetch accounts", async () => {
  const directory = createUserDirectory({
    collection(name) {
      assert.equal(name, "users");
      return { find: () => ({ toArray: async () => [] }) };
    },
  });
  assert.deepEqual(await directory({ role: "admin" }), []);
});

test('admin directory derives academic year from user batch and falls back to saved tracer batch', async () => {
  const accounts = [{ _id: 'a', role: 'alumni' }, { _id: 'b', role: 'alumni' }];
  const tables = { users: [{ authId: 'a', batch: '2024' }, { authId: 'b' }], auth: accounts,
    tracer_responses: [{ authId: 'b', batch: '2023' }] };
  const directory = createUserDirectory({ collection: name => ({ find: () => ({ toArray: async () => tables[name] || [] }) }) });
  const result = await directory({ role: 'admin' });
  assert.equal(result[0].graduationAcademicYear, '2023-2024');
  assert.equal(result[1].graduationAcademicYear, '2022-2023');
  assert.equal(result[1].graduationYearSource, 'batch');
});

test("personal registration fields are visible only to the owner and administrators", async () => {
  const profile = {
    _id: "profile",
    authId: "owner",
    name: "Ana",
    role: "alumni",
    externalId: "18446744073709551615",
    address: "Manila",
    birthday: "2000-02-29",
    alumniId: "AL-002",
    sex: "Female",
  };
  const directory = createUserDirectory({
    collection(name) {
      return {
        find() {
          return {
            toArray: async () =>
              name === "users" ? [profile] : [{ _id: "owner", role: "alumni" }],
          };
        },
      };
    },
  });
  for (const viewer of [
    { _id: "admin", role: "admin" },
    { _id: "owner", role: "alumni" },
    { _id: "other", role: "alumni" },
  ]) {
    const [result] = await directory(viewer);
    for (const key of ["externalId", "address", "birthday", "alumniId", "sex"]) {
      assert.equal(
        result[key],
        viewer._id === "other" ? undefined : profile[key],
      );
    }
  }
});
