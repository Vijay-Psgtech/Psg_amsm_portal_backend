import test from 'node:test';
import assert from 'node:assert/strict';
import { getMentorPodCapacity } from '../utils/mentorCapacity.js';

test('mentor capacity defaults to one pod and supports configured pod counts', () => {
  assert.equal(getMentorPodCapacity(), 5);
  assert.equal(getMentorPodCapacity({ pods: '1' }), 5);
  assert.equal(getMentorPodCapacity({ pods: '2' }), 10);
});
