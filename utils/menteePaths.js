const MENTEE_PATHS = new Set(['STAR', 'GRAD', 'IDEA']);

export function normalizeMenteePaths(profile, maxPaths = 2) {
  if (!Array.isArray(profile.paths)) {
    profile.paths = MENTEE_PATHS.has(profile.path) ? [profile.path] : [];
  }
  profile.paths = [...new Set(profile.paths)];
  if (
    profile.paths.length > maxPaths
    || profile.paths.some((path) => !MENTEE_PATHS.has(path))
  ) {
    return false;
  }
  if (profile.paths.length) {
    profile.path = profile.paths[0];
  } else if (MENTEE_PATHS.has(profile.path)) {
    profile.paths = [profile.path];
  }
  return MENTEE_PATHS.has(profile.path);
}
