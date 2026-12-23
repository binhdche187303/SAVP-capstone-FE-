import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LiveMeetingActions from './LiveMeetingActions';
import { getLiveAccess } from '../../service/meetingLiveService';

jest.mock('../../service/meetingLiveService', () => ({ getLiveAccess: jest.fn() }));
jest.mock('./LiveShareModal', () => (p) => <div data-testid="share" data-readonly={String(Boolean(p.readOnly))} data-meeting={p.meetingId} data-password={String(p.canSharePassword)}><button onClick={p.onClose}>dong</button></div>);

const open = async (over) => {
    getLiveAccess.mockResolvedValue({ success: true, data: { state: 'live', hasCamera: true, canView: true, canShareAccount: true, canSharePassword: false, ...over } });
    render(<MemoryRouter initialEntries={['/teacher/meeting/m1']}><Routes><Route path="*" element={<LiveMeetingActions meetingId="m1" />} /></Routes></MemoryRouter>);
    await act(async () => {});
};

test('không có quyền thì không hiện gì', async () => {
    await open({ canView: false, canShareAccount: false, state: null });
    expect(screen.queryByText('Xem live')).toBeNull();
    expect(screen.queryByText('Chia sẻ link')).toBeNull();
});

test('không đọc được quyền thì trang chi tiết vẫn bình thường', async () => {
    getLiveAccess.mockRejectedValue({ status: 500 });
    const { container } = render(<MemoryRouter><LiveMeetingActions meetingId="m1" /></MemoryRouter>);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
});

test('đang họp: Xem live mở trang live trong đúng khu vực đang đứng', async () => {
    await open();
    expect(screen.getByRole('link', { name: 'Xem live' })).toHaveAttribute('href', '/teacher/meeting/m1/live');
});

test.each([
    [{ state: 'upcoming' }, 'Chưa đến giờ họp'],
    [{ state: 'ended' }, 'Cuộc họp đã kết thúc'],
    [{ state: 'ended', cancelled: true }, 'Cuộc họp đã bị hủy'],
    [{ hasCamera: false }, 'Cuộc họp chưa gắn phòng có camera'],
])('Xem live mờ và nói rõ lý do %p', async (over, reason) => {
    await open(over);
    expect(screen.queryByRole('link', { name: 'Xem live' })).toBeNull();
    expect(screen.getByRole('button', { name: /Xem live/ })).toBeDisabled();
    expect(screen.getByText(reason)).toBeInTheDocument();
});

test('Chia sẻ link: có trước giờ họp, ẩn khi đã kết thúc', async () => {
    await open({ state: 'upcoming', canSharePassword: true });
    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ link' }));
    expect(screen.getByTestId('share')).toHaveAttribute('data-password', 'true');
    fireEvent.click(screen.getByText('dong'));
    expect(screen.queryByTestId('share')).toBeNull();
});

test('đã kết thúc: không chia sẻ được nữa nhưng xem lại được ai đã xem', async () => {
    await open({ state: 'ended' });
    expect(screen.queryByRole('button', { name: 'Chia sẻ link' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ai đã xem' }));
    expect(screen.getByTestId('share')).toHaveAttribute('data-readonly', 'true');
});

test('người chỉ được xem thì không có nút chia sẻ hay nhật ký', async () => {
    await open({ state: 'ended', canShareAccount: false });
    expect(screen.queryByRole('button', { name: 'Ai đã xem' })).toBeNull();
});
