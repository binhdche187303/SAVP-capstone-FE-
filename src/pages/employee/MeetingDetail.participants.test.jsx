import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MeetingDetail from './MeetingDetail';
import { getMeetingById } from '../../service/employeeServices';

jest.mock('../../service/employeeServices');
jest.mock('../../service/managerServices');
jest.mock('../../components/meeting/LiveMeetingActions', () => () => null);
jest.mock('../../components/meeting/MeetingAttendanceBoard', () => () => null);
jest.mock('../../components/meeting/MeetingPrepPanel', () => () => null);

const at = (minutes) => new Date(Date.now() + minutes * 60000).toISOString();
const open = async (user) => {
    localStorage.setItem('user', JSON.stringify(user));
    getMeetingById.mockResolvedValue({ success: true, data: {
        meeting: { meetingId: 'm1', title: 'Họp giao ban', status: 'scheduled', startTime: at(60), endTime: at(120) },
        host: { id: 'chu', fullName: 'Chủ Trì' }, organizer: { id: 'chu', fullName: 'Chủ Trì' },
        participants: [{ id: 'p1', userId: 'u2', fullName: 'Người Dự', participantRole: 'attendee' }], externalParticipants: [], agendas: [],
    } });
    render(<MemoryRouter initialEntries={['/x/meeting/m1']}><Routes><Route path="/x/meeting/:id" element={<MeetingDetail />} /></Routes></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByText('Họp giao ban').length).toBeGreaterThan(0));
    expect((await screen.findAllByText('Người Dự')).length).toBeGreaterThan(0);
};
afterEach(() => localStorage.clear());

test('quản trị nghiệp vụ không có quyền sửa người dự ⇒ không hiện nút thêm, xóa', async () => {
    await open({ id: 'admin', roles: [{ roleCode: 'BUSINESS_ADMIN' }], permissions: ['meeting.read.all', 'meeting.cancel.any', 'meeting.update.own'] });
    expect(screen.queryByRole('button', { name: 'Nội bộ' })).not.toBeInTheDocument();
    expect(screen.queryByTitle('Xóa người tham dự')).not.toBeInTheDocument();
});

test('người tạo cuộc họp có đủ quyền ⇒ hiện nút thêm, xóa', async () => {
    await open({ id: 'chu', roles: [{ roleCode: 'EMPLOYEE' }], permissions: ['meeting.participant.add.internal', 'meeting.participant.remove'] });
    expect(screen.getByRole('button', { name: 'Nội bộ' })).toBeInTheDocument();
    expect(screen.getByTitle('Xóa người tham dự')).toBeInTheDocument();
});
