import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPodMentees } from '../utils/reportFormatting.js';

test('formats POD mentees as newline-separated name, department, and year entries', () => {
  assert.equal(
    formatPodMentees([
      { name: 'Maha Matheswaran', department: 'ICE', year: '3rd year (pre-final)' },
      { name: 'DHYANESH ADARSH D', department: 'Automobile', year: '3rd year (pre-final)' },
    ]),
    'Maha Matheswaran, ICE, 3rd year (pre-final)\nDHYANESH ADARSH D, Automobile, 3rd year (pre-final)'
  );
});

test('omits missing mentee fields and ignores invalid entries', () => {
  assert.equal(
    formatPodMentees([null, { name: 'Student', department: '', year: 'Final year' }, {}]),
    'Student, Final year'
  );
});
