import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MeetingPresenceIVSS from './MeetingPresenceIVSS';
import { presenceDirection } from '../../utils/presenceDirection';
import { getMeetingAttendance, getMeetingPresence, getUserPresence } from '../../service/managerServices';

jest.mock('../../service/managerServices', () => ({
    getMeetingAttendance: jest.fn(), getMeetingPresence: jest.fn(), getUserPresence: jest.fn(), getMeetingPresenceReport: jest.fn(),
}));

test('chỉ hướng leave mới là ra khỏi phòng; hướng khác hoặc trống là ghi nhận', () => {
    expect(['enter', 'leave', 'seen', null, undefined].map(d => presenceDirection(d).label))
        .toEqual(['Vào phòng', 'Ra khỏi phòng', 'Ghi nhận', 'Ghi nhận', 'Ghi nhận']);
});

test('chi tiết hiện diện: lượt camera không rõ hướng không bị ghi là ra khỏi phòng', async () => {
    const start = '2026-12-24T04:00:00.000Z';
    const end = '2026-12-24T05:00:00.000Z';
    getMeetingAttendance.mockResolvedValue({ success: true, data: [] });
    getMeetingPresence.mockResolvedValue({ success: true, data: { participants: [{ userId: 'u1', fullName: 'Nguyễn An', durationMs: 120000, presentRatio: 0.03, segmentCount: 1 }] } });
    getUserPresence.mockResolvedValue({ success: true, data: { duration: { durationMs: 120000, segmentCount: 1, presentRatio: 0.03 }, timeline: { segments: [], unmatchedCount: 0, events: [
        { id: null, at: '2026-12-24T04:00:40.000Z', direction: 'enter', similarity: null },
        { id: null, at: '2026-12-24T04:10:00.000Z', direction: 'seen', similarity: null },
    ] } } });
    render(<MemoryRouter><MeetingPresenceIVSS meetingId="m1" meetingStartTime={start} meetingEndTime={end} /></MemoryRouter>);
    fireEvent.click((await screen.findAllByRole('button', { name: /Chi tiết|Xem/ }))[0]);
    const rows = (await screen.findByText('Hướng di chuyển')).closest('table').querySelectorAll('tbody tr');
    expect(within(rows[0]).getByText('Vào phòng')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Ghi nhận')).toBeInTheDocument();
});
