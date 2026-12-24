import { coversDay, meetingDateTimeRange, meetingTimeRange, spansDays } from './meetingDays';

const m = (startTime, endTime) => ({ startTime, endTime });
const training = m('2026-12-23T08:00:00+07:00', '2026-12-25T17:00:00+07:00');

test('cuộc họp nhiều ngày có mặt ở mọi ngày nó diễn ra, không ở ngày trước và sau', () => {
    expect(['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'].map((d) => coversDay(training, d)))
        .toEqual([false, true, true, true, false]);
    expect(spansDays(training)).toBe(true);
});

test('kết thúc đúng 0 giờ thì không tính sang ngày hôm sau', () => {
    const evening = m('2026-12-23T19:00:00+07:00', '2026-12-24T00:00:00+07:00');
    expect(coversDay(evening, '2026-12-24')).toBe(false);
    expect(spansDays(evening)).toBe(false);
});

test('thiếu giờ kết thúc thì chỉ tính ngày bắt đầu', () => {
    expect(coversDay(m('2026-12-23T08:00:00+07:00', null), '2026-12-23')).toBe(true);
    expect(coversDay(m('2026-12-23T08:00:00+07:00', null), '2026-12-24')).toBe(false);
    expect(meetingTimeRange('2026-12-23T08:00:00+07:00', null)).toBe('08:00');
});

test('khoảng giờ: cùng ngày chỉ ghi giờ, khác ngày ghi cả ngày ở hai đầu', () => {
    expect(meetingTimeRange('2026-12-23T08:00:00+07:00', '2026-12-23T09:30:00+07:00')).toBe('08:00 – 09:30');
    expect(meetingTimeRange(training.startTime, training.endTime)).toBe('08:00 23/12 – 17:00 25/12');
});

test('khoảng giờ kèm ngày: cùng ngày ghi ngày một lần, khác ngày thì ngày đã có ở hai đầu', () => {
    expect(meetingDateTimeRange('2026-12-23T08:00:00+07:00', '2026-12-23T09:30:00+07:00')).toBe('08:00 – 09:30 · 23/12/2026');
    expect(meetingDateTimeRange(training.startTime, training.endTime)).toBe('08:00 23/12 – 17:00 25/12');
    expect(meetingDateTimeRange(null, null)).toBe('—');
});
