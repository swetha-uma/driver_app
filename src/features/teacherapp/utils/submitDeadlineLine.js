/** "Submit by {day}" / "Last day to submit" / "" when there is nothing left to say. */
export function submitDeadlineLine(submitDeadline) {
  if (!submitDeadline) return '';
  const deadline = new Date(`${String(submitDeadline).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(deadline.getTime())) return '';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysLeft = Math.round((deadline.getTime() - today.getTime()) / 86400000);
  if (daysLeft < 0) return '';
  if (daysLeft === 0) return 'Last day to submit your late reason';
  const day = deadline.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return `Submit by ${day} (${daysLeft} day${daysLeft === 1 ? '' : 's'} left)`;
}
