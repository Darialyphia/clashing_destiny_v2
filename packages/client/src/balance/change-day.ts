import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);

/**
 * Changes are grouped by UTC day. The day is not converted to the player's timezone: midnight UTC is still the day before
 * in America.
 */
export const formatChangeDay = (day: number, now = Date.now()) => {
  const date = dayjs.utc(day);
  const daysAgo = dayjs.utc(now).startOf('day').diff(date, 'day');
  if (daysAgo === 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  return date.format('MMMM D');
};
