// Cuộc họp có thể kéo dài qua nhiều ngày: hiện ở mọi ngày nó diễn ra và ghi rõ ngày ở cả hai đầu. Giờ Việt Nam.
const TZ = 'Asia/Ho_Chi_Minh';

export const vnDayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
/** "2026-12-24" → "24/12" */
export const shortDay = (key) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

const clock = (d) => new Date(d).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: TZ });

const lastDayKey = ({ startTime, endTime }) => {
    const start = new Date(startTime).getTime();
    const end = endTime ? new Date(endTime).getTime() : start;
    // Kết thúc đúng 0 giờ vẫn thuộc ngày hôm trước.
    return vnDayKey(end > start ? end - 1 : start);
};

export const spansDays = (meeting) => vnDayKey(meeting.startTime) !== lastDayKey(meeting);

export const coversDay = (meeting, dayKey) => vnDayKey(meeting.startTime) <= dayKey && dayKey <= lastDayKey(meeting);

/** "08:00 – 09:30"; khác ngày thì "08:00 23/12 – 17:00 25/12". */
export const meetingTimeRange = (startTime, endTime) => {
    if (!endTime) return clock(startTime);
    if (!spansDays({ startTime, endTime })) return `${clock(startTime)} – ${clock(endTime)}`;
    return `${clock(startTime)} ${shortDay(vnDayKey(startTime))} – ${clock(endTime)} ${shortDay(vnDayKey(endTime))}`;
};

/** Kèm ngày: "08:00 – 09:30 · 23/12/2026"; họp nhiều ngày thì ngày đã có ở hai đầu. */
export const meetingDateTimeRange = (startTime, endTime) => {
    if (!startTime) return '—';
    const range = meetingTimeRange(startTime, endTime);
    if (endTime && spansDays({ startTime, endTime })) return range;
    const [year, month, day] = vnDayKey(startTime).split('-');
    return `${range} · ${day}/${month}/${year}`;
};
