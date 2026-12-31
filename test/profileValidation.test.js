import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMentorApproval, validateProfile } from '../utils/profileValidation.js';
import { normalizeMenteePaths } from '../utils/menteePaths.js';

const mentor = {
  org: 'Example Organization',
  industry: 'Manufacturing',
  tracks: ['Career'],
};

test('updated mode accepts a completed organization form with optional mentor tracks', () => {
  assert.equal(validateProfile('mentor', mentor, 'updated'), null);
});

test('updated mode accepts the entrepreneur minimum when Form 2 is empty', () => {
  assert.equal(validateProfile('mentor', {
    enterpriseName: 'Example Enterprise',
    yearEstablished: '2020',
  }, 'updated'), null);
});

test('updated mode rejects incomplete work forms and invalid optional fields', () => {
  assert.match(validateProfile('mentor', {}, 'updated'), /Complete Form 2/);
  assert.match(validateProfile('mentor', {
    ...mentor,
    yearEstablished: 'future',
  }, 'updated'), /establishment year/);
  assert.match(validateProfile('mentor', {
    ...mentor,
    bio: 'x'.repeat(501),
  }, 'updated'), /500 characters/);
  assert.match(validateProfile('mentor', {
    ...mentor,
    mobile: '123',
  }, 'updated'), /10-digit/);
  assert.match(validateProfile('mentor', {
    ...mentor,
    tracks: ['unlisted'],
  }, 'updated'), /mentoring tracks/);
});

test('updated mentee guidance and industries must match selected paths', () => {
  assert.equal(validateProfile('mentee', {
    paths: ['STAR', 'GRAD'],
    industries: ['Manufacturing'],
    help: ['Internship and placement preparation', 'Higher Studies'],
  }, 'updated'), null);
  assert.equal(validateProfile('mentee', {
    paths: ['STAR'],
    industries: [],
    help: ['Hackathon/ Ideathon'],
  }, 'updated'), null);
  assert.match(validateProfile('mentee', {
    paths: ['GRAD'],
    industries: ['Manufacturing'],
    help: ['Research'],
  }, 'updated'), /Select STAR/);
  assert.match(validateProfile('mentee', {
    paths: ['GRAD'],
    industries: [],
    help: ['Entrepreneurship'],
  }, 'updated'), /match your selected paths/);
});

test('updated mentees can select any two paths and cannot submit a third', () => {
  for (const paths of [['STAR', 'GRAD'], ['STAR', 'IDEA'], ['GRAD', 'IDEA']]) {
    const profile = { paths };
    assert.equal(normalizeMenteePaths(profile, 2), true);
    assert.equal(profile.path, paths[0]);
    assert.deepEqual(profile.paths, paths);
  }

  assert.equal(normalizeMenteePaths({ paths: ['STAR', 'GRAD', 'IDEA'] }, 2), false);
  assert.equal(normalizeMenteePaths({ paths: ['STAR', 'GRAD'] }, 1), false);
});

test('legacy mode accepts fields that the existing profile flow accepted', () => {
  assert.equal(validateProfile('mentor', {}, 'legacy'), null);
});

test('gender is optional but must be an allowed option when provided', () => {
  assert.equal(validateProfile('mentor', { ...mentor, gender: '' }, 'updated'), null);
  assert.equal(validateProfile('coordinator', { gender: 'Prefer not to say' }, 'legacy'), null);
  assert.match(validateProfile('mentor', { gender: 'unlisted' }, 'legacy'), /valid gender/);
});

test('approval requires a matchable track and a completed work form', () => {
  assert.match(validateMentorApproval({ org: 'Example Organization', industry: 'Manufacturing' }), /at least one/);
  assert.match(validateMentorApproval({ tracks: ['Career'] }), /Complete Form 2/);
  assert.equal(validateMentorApproval(mentor), null);
});
