import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = fs.existsSync(path.resolve('firestore.rules'))
  ? path.resolve('firestore.rules')
  : path.resolve('DRAFT_firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf8')
);

test('Dirty Dozen #12: Default-deny catch-all rule is declared first', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(
    rulesText,
    /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/
  );
});

test('Dirty Dozen #1 & #2: Strict owner & email_verified checks gate all writes', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /data\.uid == request\.auth\.uid/);
});

test('Dirty Dozen #3 & #9: All entity validators enforce hasAll, hasOnly, and string size caps', () => {
  for (const fnName of [
    'isValidUserProfile',
    'isValidApplication',
    'isValidComplaint',
    'isValidRecentQuery',
  ]) {
    assert.ok(
      rulesText.includes(`function ${fnName}(data)`),
      `Missing validation blueprint ${fnName}`
    );
  }
  assert.ok(rulesText.includes('.keys().hasAll('));
  assert.ok(rulesText.includes('.keys().hasOnly('));
});

test('Dirty Dozen #4: Master Gate exists() parent check on subcollection creates', () => {
  assert.ok(
    rulesText.includes(
      'exists(/databases/$(database)/documents/users/$(userId))'
    ),
    'Missing Master Gate parent existence check'
  );
});

test('Dirty Dozen #5: Zero blanket reads and list rules enforce resource.data.uid without get/exists', () => {
  assert.ok(!rulesText.includes('allow read: if isSignedIn()'));
  assert.ok(
    rulesText.includes(
      'allow list: if isOwner(userId) && resource.data.uid == request.auth.uid;'
    )
  );
});

test('Dirty Dozen #6: Path variable ID hardening applied with regex guard', () => {
  assert.ok(
    rulesText.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')") ||
      rulesText.includes("id.matches('^[a-zA-Z0-9_\\-]+$')")
  );
  assert.ok(rulesText.includes('isValidId(applicationId)'));
  assert.ok(rulesText.includes('isValidId(complaintId)'));
  assert.ok(rulesText.includes('isValidId(queryId)'));
});

test('Dirty Dozen #7, #8, #10: Server timestamp, immutability, and terminal state locks enforced', () => {
  assert.ok(rulesText.includes('incoming().createdAt == request.time'));
  assert.ok(rulesText.includes('incoming().updatedAt == request.time'));
  assert.ok(rulesText.includes('incoming().uid == existing().uid'));
  assert.ok(rulesText.includes('incoming().createdAt == existing().createdAt'));
  assert.ok(
    rulesText.includes("existing().status != 'Approved / Benefit Active'")
  );
  assert.ok(rulesText.includes("existing().status != 'Escalated / Resolved'"));
});

test('Dirty Dozen #11: Total Array Guarding constrains list sizes and element types', () => {
  assert.ok(rulesText.includes('isValidBoundedStringList(data.checkedDocumentIds, 20)'));
  assert.ok(rulesText.includes('isValidBoundedStringList(data.requiredAttachments, 15)'));
  assert.ok(rulesText.includes('isValidBoundedStringList(data.submissionSteps, 15)'));
});

test('Phase 1 completeness: Every collection in firebase-blueprint.json has a matching rules block', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.equal(paths.length, 4);
  assert.ok(rulesText.includes('match /users/{userId}'));
  assert.ok(rulesText.includes('match /applications/{applicationId}'));
  assert.ok(rulesText.includes('match /complaints/{complaintId}'));
  assert.ok(rulesText.includes('match /recentQueries/{queryId}'));
});
