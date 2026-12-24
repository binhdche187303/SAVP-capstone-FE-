import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MeetingDetail from './MeetingDetail';
import { getMeetingById, getMeetingMediaFiles } from '../../service/employeeServices';

jest.mock('../../service/employeeServices');
jest.mock('../../service/managerServices');
jest.mock('../../components/meeting/LiveMeetingActions', () => () => null);
jest.mock('../../components/meeting/MeetingAttendanceBoard', () => () => null);
jest.mock('../../components/meeting/MeetingPrepPanel', () => () => null);

test('đang tắt tính năng ghi âm: mở cuộc họp đã kết thúc không gọi danh sách tệp (tránh báo "không có quyền")', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u1', roles: ['SYSTEM_ADMIN'], permissions: ['meeting.read.all'] }));
    getMeetingById.mockResolvedValue({ success: true, data: { meeting: { meetingId: 'm1', title: 'Hội đồng giảng thử', status: 'completed', startTime: '2026-12-23T07:30:00Z', endTime: '2026-12-23T10:00:00Z' }, participants: [], externalParticipants: [], agendas: [] } });
    getMeetingMediaFiles.mockResolvedValue({ success: true, data: [] });
    render(<MemoryRouter initialEntries={['/system-admin/meeting/m1']}><Routes><Route path="/system-admin/meeting/:id" element={<MeetingDetail />} /></Routes></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByText('Hội đồng giảng thử').length).toBeGreaterThan(0));
    expect(getMeetingMediaFiles).not.toHaveBeenCalled();
});
