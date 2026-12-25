import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MeetingDetail from './MeetingDetail';
import { getMeetingById } from '../../service/employeeServices';
import toast from '../../utils/toast';

jest.mock('../../service/employeeServices');
jest.mock('../../service/managerServices');
jest.mock('../../components/meeting/LiveMeetingActions', () => () => null);
jest.mock('../../components/meeting/MeetingAttendanceBoard', () => () => null);
jest.mock('../../components/meeting/MeetingPrepPanel', () => () => null);

const REASON = 'Bạn không tham gia cuộc họp này.';

beforeEach(() => {
    localStorage.setItem('user', JSON.stringify({ id: 'u1', roles: ['EMPLOYEE'], permissions: [] }));
    window.history.replaceState(null, '', '/employee/meeting/m1');
    jest.spyOn(toast, 'error').mockImplementation(() => {});
    getMeetingById.mockReset().mockRejectedValue({ success: false, status: 403, error: { code: 'FORBIDDEN', message: REASON } });
});
afterEach(() => {
    toast.error.mockRestore();
    window.history.replaceState(null, '', '/');
    localStorage.clear();
});

const open = () => render(
    <MemoryRouter initialEntries={['/employee/meeting/m1']}>
        <Routes>
            <Route path="/employee" element={<p>Trang chủ nhân viên</p>} />
            <Route path="/employee/meeting/:id" element={<MeetingDetail />} />
        </Routes>
    </MemoryRouter>,
);

test('không mở được cuộc họp: báo đúng một lần kèm lý do của máy chủ, trang không bật thêm hộp', async () => {
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent(REASON);
    expect(screen.getAllByText(REASON)).toHaveLength(1);
    expect(toast.error).not.toHaveBeenCalled();
});

test('có nút thử lại và đường về trang chủ', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(getMeetingById).toHaveBeenCalledTimes(2));
    fireEvent.click(await screen.findByRole('link', { name: 'Về trang chủ' }));
    expect(await screen.findByText('Trang chủ nhân viên')).toBeInTheDocument();
});
