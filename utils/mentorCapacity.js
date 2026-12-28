export const DEFAULT_POD_SIZE = 5;

export function getMentorPodCapacity(profile) {
  const podCount = Math.max(1, Number.parseInt(profile?.pods, 10) || 1);
  return podCount * DEFAULT_POD_SIZE;
}
