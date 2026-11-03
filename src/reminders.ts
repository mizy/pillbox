import { addDays, completed, dayKey, occurrences, quantity, type Data } from './domain.ts';

const escapeText = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
const utc = (at: string) =>
  new Date(at)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z/, 'Z');

// Fold by UTF-8 bytes, as required by iCalendar for Chinese medication names.
function fold(line: string) {
  const encoder = new TextEncoder();
  let result = '';
  let bytes = 0;
  for (const char of line) {
    const count = encoder.encode(char).length;
    if (bytes + count > 75) {
      result += '\r\n ';
      bytes = 1;
    }
    result += char;
    bytes += count;
  }
  return result;
}

export function calendar(data: Data, start = dayKey(), days = 30) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pillbox//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:小药仓提醒',
  ];
  const stamp = utc(new Date().toISOString());
  let count = 0;
  for (let i = 0; i < days; i++) {
    for (const occurrence of occurrences(data, addDays(start, i))) {
      if (new Date(occurrence.at).getTime() < Date.now() || completed(data, occurrence.key))
        continue;
      const description = occurrence.plan.items
        .map((item) => {
          const med = data.medicines.find((m) => m.id === item.medicineId);
          return `${med?.name ?? '药品'} ${quantity(item.amount)} ${med?.unit ?? ''}`;
        })
        .join('；');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${occurrence.key}@pillbox`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${utc(occurrence.at)}`,
        `DTEND:${utc(new Date(new Date(occurrence.at).getTime() + 300000).toISOString())}`,
        `SUMMARY:${escapeText(occurrence.plan.name)}`,
        `DESCRIPTION:${escapeText(`${description}。完成后请回小药仓记录。`)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'TRIGGER:PT0M',
        'DESCRIPTION:用药时间到了',
        'END:VALARM',
        'END:VEVENT',
      );
      count++;
    }
  }
  lines.push('END:VCALENDAR');
  return { contents: lines.map(fold).join('\r\n') + '\r\n', count };
}

export async function notify(title: string, body: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration)
    await registration.showNotification(title, {
      body,
      icon: './icon-192.png',
      tag: 'pillbox-due',
    });
  else new Notification(title, { body });
}
