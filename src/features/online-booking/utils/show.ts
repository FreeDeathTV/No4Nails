/** Dates and money as clients see them. Times are always the salon's, wherever the client's phone thinks it is. */
export function clock(timezone: string) {
  const format = (options: Intl.DateTimeFormatOptions) => {
    const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, ...options });
    return (date: Date) => formatter.format(date);
  };
  const dayKey = format({ year: 'numeric', month: '2-digit', day: '2-digit' });
  const longDay = format({ weekday: 'long', day: 'numeric', month: 'long' });
  return {
    dayKey,
    time: format({ hour: 'numeric', minute: '2-digit', hour12: true }),
    day: (date: Date) => {
      if (dayKey(date) === dayKey(new Date())) return 'Today';
      if (dayKey(date) === dayKey(new Date(Date.now() + 864e5))) return 'Tomorrow';
      return longDay(date);
    },
    longDay,
  };
}

export const pounds = (pence: number) => `£${(pence / 100).toFixed(2)}`;

export const PROBLEMS: Record<string, string> = {
  time_gone: 'Sorry, that time has just gone. Please pick another.',
  treatment_gone: 'That treatment isn’t offered any more. Please choose again.',
  too_many: 'That’s a lot of requests for one day. Please contact your nail tech directly.',
  offline: 'We couldn’t connect. Check your internet and try again.',
  not_now: 'This has already changed. Please refresh the page.',
};
export const explain = (code: string) => PROBLEMS[code] ?? 'Something went wrong. Please try again.';
