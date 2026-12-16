export function completionPercentage(completed: number, total: number) {
  return total === 0 ? 0 : Math.round((completed / total) * 1000) / 10;
}
