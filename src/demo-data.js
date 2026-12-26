// Made-up data for the demo, in the same shapes the real sources use.
// Dates are worked out from "now" so the demo always looks like today.
export function demoData(now) {
  const HOME = 'Australia/Sydney';
  const today = dayKey(now, HOME);
  const ago = hours => new Date(now - hours * 3600e3).toISOString();
  const halfHour = Math.floor(now / 1800e3) * 1800e3; // events start on the half hour
  const soon = hours => new Date(halfHour + hours * 3600e3).toISOString();
  const event = (summary, from, to, location) => ({
    summary, location, start: { dateTime: soon(from) }, end: { dateTime: soon(to) }, htmlLink: 'https://example.com/event',
  });
  const mail = (id, name, subject, hours) => ({
    id, viewUrl: 'https://example.com/mail',
    messages: [{ sender: `${id}@example.com`, addressDisplayNames: [{ displayName: name, emailAddress: `${id}@example.com` }], subject, date: ago(hours) }],
  });
  const section = data => ({ status: 'ok', fetchedAt: ago(1), message: null, data });
  const wave = [0, 1.2, 0.4, -0.8, -1.5, -0.6, 0.9, 1.8, 1.1, 2.2, 1.4, 0.2, -0.4, 0.3, 0];
  const stock = (symbol, name, price, changePct, currency) => ({ symbol, name, price, previousClose: price / (1 + changePct / 100), changePct, currency, asOf: ago(9), history: wave.map((w, i) => price * (1 + w / 100 + (i - 14) * changePct / 300)) });
  const video = (videoId, title, channel, hours) => ({ videoId, title, channel, publishedAt: ago(hours), url: 'https://example.com/video' });

  return {
    config: {
      home: { name: 'Sydney', lat: -33.87, lon: 151.21, tz: HOME },
      clocks: [{ name: 'Sydney', tz: HOME }, { name: 'London', tz: 'Europe/London' }, { name: 'New York', tz: 'America/New_York' }],
      stocks: [{ symbol: '^EXA', name: 'Example 500' }, { symbol: 'AUDEUR=X', name: 'AUD to EUR' }],
      channels: [{ name: 'Example Economics', url: 'https://www.youtube.com/@example', channelId: null }],
    },
    events: [
      { summary: 'Library book due', start: { date: today }, end: { date: addDays(today, 1) } },
      event('Coffee with Priya', 0, 1, 'Corner Cafe'),
      event('Economics tutorial', 1.5, 2.5, 'Room 204'),
      event('Project call', 2, 3, 'Video call'),
      { summary: 'Dentist', location: '12 Sample Street', start: { dateTime: `${addDays(today, 1)}T09:30:00+11:00` }, end: { dateTime: `${addDays(today, 1)}T10:00:00+11:00` } },
    ],
    threads: [
      mail('jo', 'Jo Sample', 'Can you confirm the group presentation time?', 2),
      mail('careers', 'Example Careers', 'Your application: next steps and a short form to complete before Friday', 5),
      mail('uni', 'Sample University', 'Semester timetable is now available', 9),
      mail('news', 'The Example Letter', 'Five charts that explain the week', 14),
      mail('gym', 'Sample Gym', 'Your class booking', 26),
    ],
    snapshot: {
      generatedAt: ago(1),
      briefing: {
        lines: [
          'A busy few hours, then the rest of your day is clear.',
          'First up is coffee with Priya at Corner Cafe.',
          'Your project call starts before the tutorial ends, so you may need to leave early.',
          'Jo needs a reply about the presentation, and Example Careers has a form due Friday.',
          'Rain is likely later. Take a jacket.',
        ],
        emailIds: ['jo', 'careers'],
      },
      weather: section({
        now: 19.4, feelsLike: 18.1, code: 2, sunrise: `${today}T05:52`, sunset: `${today}T20:07`,
        hours: [17, 17, 17, 17, 17, 17, 18, 18, 19, 20, 21, 22, 23, 24, 24, 24, 23, 22, 21, 20, 19, 19, 18, 18],
        days: [[61, 24, 17, 80], [80, 23, 16, 60], [2, 27, 17, 10], [0, 31, 19, 0], [95, 29, 20, 70]]
          .map(([code, max, min, rainChance], i) => ({ date: addDays(today, i), code, max, min, rainChance })),
      }),
      stocks: section([
        stock('^EXA', 'Example 500', 4321.09, 0.62, 'USD'),
        stock('AUDEUR=X', 'AUD to EUR', 0.5432, -0.21, 'EUR'),
        stock('^EXB', 'Sample 200', 7654.32, 0, 'AUD'),
        stock('EXC', 'Example Chips', 98.76, 2.35, 'USD'),
        stock('EXD', 'Sample Software', 210.5, -1.14, 'USD'),
      ]),
      youtube: section([
        video('v1', 'How supply and demand really works', 'Example Economics', 3),
        video('v2', 'A week in the life of a startup intern', 'Sample Startups', 11),
        video('v3', 'Edit faster: 10 shortcuts', 'Pretend Films', 28),
        video('v4', 'What interest rates do to house prices', 'Example Economics', 75),
        video('v5', 'Reading a balance sheet in five minutes', 'Pretend Finance', 98),
        video('v6', 'How a small team launched in a month', 'Sample Startups', 122),
      ]),
    },
    widgets: [
      { id: 'w1', name: 'New internships', kind: 'find', items: [
        { id: 'i1', title: 'Growth Marketing Intern', subtitle: 'Example Startup · Sydney', details: ['Growth', 'Paid', 'Posted yesterday', 'Closes in 12 days'], url: 'https://example.com/job' },
        { id: 'i2', title: 'Economics Research Intern', subtitle: 'Sample Policy Institute · Remote', details: ['Economics', 'Final-year students'], url: 'https://example.com/job' },
        { id: 'i3', title: 'Finance Summer Intern', subtitle: 'Pretend Capital · Melbourne', details: ['Finance', 'Paid', 'Closes in 5 days'], url: 'https://example.com/job' },
      ] },
      { id: 'w2', name: 'Video ideas', kind: 'ideas', items: [
        { id: 'i4', title: 'I planned my whole week in 10 minutes', subtitle: 'About 30 seconds', details: ['Hook: a messy desk, then a cut to a clear one', '3 shots: list, calendar, coffee', 'Caption: Sunday reset, but quick'], url: null },
        { id: 'i5', title: 'Three things I got wrong in first year', subtitle: 'About 45 seconds', details: ['Hook: "Please don\'t do what I did"', '4 shots: library, laptop, bus, talking to camera', 'Caption: Learn from my mistakes'], url: null },
      ] },
    ],
  };
}
