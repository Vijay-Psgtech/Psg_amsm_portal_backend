const PROFILE_INDUSTRIES = new Set([
  'Automotive',
  'Banking and Financial Services',
  'Chemical',
  'Construction',
  'Consulting',
  'Electronics and Semiconductors',
  'Energy',
  'Healthcare and Insurance',
  'Information Technology',
  'Manufacturing',
  'Product',
  'Retail and E-commerce',
  'Other',
]);
const STUDENT_INDUSTRIES = new Set([...PROFILE_INDUSTRIES].filter((industry) => industry !== 'Other'));
const MENTOR_TRACKS = new Set(['Career', 'Entrepreneur', 'Higher studies']);
const MENTOR_FORMATS = new Set(['Online', 'In person (on campus)', 'Either']);
const MENTOR_SLOTS = new Set(['Weekday evenings', 'Weekend mornings', 'Weekend afternoons']);
const MENTOR_TIMEZONES = new Set(['IST (India)', 'GST (Gulf)', 'SGT (Singapore)', 'UK time', 'US Eastern', 'US Pacific', 'Other']);
const MENTOR_EXPERIENCE = new Set(['Under 10 years', '10–15 years', '15–20 years', '20–25 years', '25+ years']);
const GENDERS = new Set(['Female', 'Male', 'Non-binary', 'Other', 'Prefer not to say']);
const GUIDANCE_BY_PATH = {
  STAR: ['Internship and placement preparation', 'Choosing a career path', 'Hackathon / Ideathon'],
  GRAD: ['Higher studies', 'Research'],
  IDEA: ['Skills beyond the syllabus', 'Entrepreneurship'],
};

const isStringArray = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');
const isValidYear = (value) => {
  if (!/^\d{4}$/.test(String(value))) return false;
  const year = Number(value);
  return year >= 1900 && year <= new Date().getFullYear();
};

function mentorWorkFormError(profile) {
  const organizationFormComplete = Boolean(profile.org && profile.industry && PROFILE_INDUSTRIES.has(profile.industry));
  const entrepreneurFormComplete = Boolean(profile.enterpriseName && isValidYear(profile.yearEstablished));
  return organizationFormComplete || entrepreneurFormComplete
    ? null
    : 'Complete Form 2 with an organization name and industry, or Form 3 with an enterprise name and valid year established.';
}

function validHttpUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol);
  } catch {
    return false;
  }
}

export function validateProfile(role, profile, mode) {
  if (profile.gender != null && profile.gender !== '' && !GENDERS.has(profile.gender)) {
    return 'Choose a valid gender option.';
  }
  if (mode !== 'updated') return null;

  if (profile.mobile && !/^\d{10}$/.test(String(profile.mobile))) {
    return 'Enter a valid 10-digit mobile number.';
  }

  if (role === 'mentor') {
    if (profile.linkedin && !validHttpUrl(profile.linkedin)) {
      return 'Enter a valid LinkedIn URL beginning with http:// or https://.';
    }
    if (profile.yearEstablished && !isValidYear(profile.yearEstablished)) {
      return 'Enter a valid establishment year from 1900 through the current year.';
    }
    if (['bio', 'entrepreneurBio'].some((field) => String(profile[field] || '').length > 500)) {
      return 'Mentor bios must be 500 characters or fewer.';
    }
    if (profile.industry && !PROFILE_INDUSTRIES.has(profile.industry)) {
      return 'Choose a valid industry.';
    }
    if (profile.experience && !MENTOR_EXPERIENCE.has(profile.experience)) {
      return 'Choose a valid experience range.';
    }
    if (profile.tracks !== undefined && (
      !isStringArray(profile.tracks)
      || profile.tracks.length > MENTOR_TRACKS.size
      || new Set(profile.tracks).size !== profile.tracks.length
      || profile.tracks.some((track) => !MENTOR_TRACKS.has(track))
    )) {
      return 'Choose valid mentoring tracks.';
    }
    if (profile.format && !MENTOR_FORMATS.has(profile.format)) {
      return 'Choose a valid mentoring format.';
    }
    if (profile.slots !== undefined && (
      !isStringArray(profile.slots)
      || profile.slots.some((slot) => !MENTOR_SLOTS.has(slot))
    )) {
      return 'Choose valid mentoring time slots.';
    }
    if (profile.pods && !['1', '2'].includes(profile.pods)) {
      return 'Choose one or two mentoring pods.';
    }
    if (profile.timezone && !MENTOR_TIMEZONES.has(profile.timezone)) {
      return 'Choose a valid time zone.';
    }
    return mentorWorkFormError(profile);
  }

  if (role === 'mentee') {
    if (!isStringArray(profile.industries || [])) {
      return 'Choose valid industries.';
    }
    if (profile.industries.length > 3 || profile.industries.some((industry) => !STUDENT_INDUSTRIES.has(industry))) {
      return 'Choose up to three valid industries.';
    }
    if (profile.industries.length && !profile.paths.includes('STAR')) {
      return 'Select STAR before choosing industries.';
    }
    const availableGuidance = new Set(profile.paths.flatMap((path) => GUIDANCE_BY_PATH[path] || []));
    if (
      !isStringArray(profile.help)
      || profile.help.some((item) => !availableGuidance.has(item))
    ) {
      return 'Choose guidance options that match your selected paths.';
    }
    return null;
  }

  if (role === 'coordinator' && profile.consent !== true) {
    return 'Confirm that the coordinator profile details are correct.';
  }
  return null;
}

export function validateMentorApproval(profile) {
  const profileError = validateProfile('mentor', profile, 'updated');
  if (profileError) return profileError;
  if (
    !isStringArray(profile.tracks)
    || profile.tracks.length === 0
  ) {
    return 'Select at least one valid mentoring track before approving this mentor.';
  }
  return null;
}
