import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '../../i18n';
import LiveMeetingPage from './LiveMeetingPage';
import { getLiveAccess } from '../../service/meetingLiveService';

jest.mock('../../service/meetingLiveService', () => ({ getLiveAccess: jest.fn() }));
jest.mock('../../components/meeting/LiveMeetingView', () => () => <div data-testid="live" />);
jest.mock('../../components/meeting/LiveShareModal', () => ({ meetingId, canSharePassword, readOnly }) => (
    <div role="dialog">{`${meetingId} ${canSharePassword} ${readOnly}`}</div>
));

const open = async (access, entries = ['/employee/meeting/m1/live']) => {
    getLiveAccess.mockResolvedValue({ success: true, data: { state: 'live', cancelled: false, hasCamera: true, canView: true, canShareAccount: true, canSharePassword: false, ...access } });
    render(
        <MemoryRouter initialEntries={entries}>
            <Routes>
                <Route path="/employee/meeting/:id/live" element={<LiveMeetingPage />} />
                <Route path="/employee/meeting/:id" element={<p>trang chi tiết</p>} />
                <Route path="/system-admin/live-meetings" element={<p>danh sách đang họp</p>} />
            </Routes>
        </MemoryRouter>,
    );
    await act(async () => {});
};

test('chủ trì chia sẻ link ngay trong trang live, trang live vẫn mở phía sau', async () => {
    await open();
    expect(screen.queryByText('Xem live')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ link' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('m1 false false');
    expect(screen.getByTestId('live')).toBeInTheDocument();
});

test('Quay lại: về đúng trang đã bấm Xem live', async () => {
    await open({}, ['/system-admin/live-meetings', { pathname: '/employee/meeting/m1/live', state: { from: '/system-admin/live-meetings' } }]);
    expect(screen.queryByText('Chi tiết cuộc họp')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Quay lại' }));
    expect(screen.getByText('danh sách đang họp')).toBeInTheDocument();
});

test('Quay lại khi mở thẳng địa chỉ: về chi tiết cuộc họp', async () => {
    await open();
    fireEvent.click(screen.getByRole('link', { name: 'Quay lại' }));
    expect(screen.getByText('trang chi tiết')).toBeInTheDocument();
});

test('người chỉ được mời xem không có nút chia sẻ', async () => {
    await open({ canShareAccount: false });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Xem live')).toBeNull();
});

test('họp xong thì nút đổi thành "Ai đã xem"', async () => {
    await open({ state: 'ended' });
    expect(screen.queryByText('Xem live')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ai đã xem' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('m1 false true');
});
