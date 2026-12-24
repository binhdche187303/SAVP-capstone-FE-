import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ActiveLiveMeetings from './ActiveLiveMeetings';
import { getActiveLiveMeetings } from '../../service/meetingLiveService';

jest.mock('../../service/meetingLiveService', () => ({ getActiveLiveMeetings: jest.fn() }));
jest.mock('../../components/meeting/LiveShareModal', () => (p) => <div data-testid="share" data-meeting={p.meetingId} data-password={String(p.canSharePassword)} />);

const row = (over) => ({ meetingId: 'm1', title: 'Họp giao ban', roomName: 'A107', startTime: '2026-12-23T01:00:00Z', endTime: '2026-12-23T02:00:00Z', hostName: 'Nguyễn An', arrived: 12, total: 15, hasCamera: true, ...over });
const From = () => <p>{`từ ${useLocation().state?.from}`}</p>;
const open = async () => {
    render(<MemoryRouter initialEntries={['/system-admin/live-meetings']}><Routes><Route path="/system-admin/live-meetings" element={<ActiveLiveMeetings />} /><Route path="*" element={<From />} /></Routes></MemoryRouter>);
    await act(async () => {});
};
beforeEach(() => { jest.useFakeTimers(); getActiveLiveMeetings.mockReset().mockResolvedValue({ success: true, data: [row()] }); });
afterEach(() => jest.useRealTimers());

test('hiện cuộc họp đang diễn ra với Xem live và Chia sẻ link', async () => {
    await open();
    expect(screen.getByRole('link', { name: 'Họp giao ban' })).toHaveAttribute('href', '/system-admin/meeting/m1');
    for (const text of ['A107', '08:00 đến 09:00', 'Nguyễn An', '12/15']) expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem live' })).toHaveAttribute('href', '/system-admin/meeting/m1/live');
    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ link' }));
    expect(screen.getByTestId('share')).toHaveAttribute('data-meeting', 'm1');
    expect(screen.getByTestId('share')).toHaveAttribute('data-password', 'true');
});

test('Xem live nhớ trang danh sách để quay lại', async () => {
    await open();
    fireEvent.click(screen.getByRole('link', { name: 'Xem live' }));
    expect(screen.getByText('từ /system-admin/live-meetings')).toBeInTheDocument();
});

test('phòng không có camera: không có nút xem, nói rõ lý do', async () => {
    getActiveLiveMeetings.mockResolvedValue({ success: true, data: [row({ hasCamera: false, roomName: null })] });
    await open();
    expect(screen.queryByRole('link', { name: 'Xem live' })).toBeNull();
    expect(screen.getByText('Chưa gắn phòng có camera')).toBeInTheDocument();
});

test('chủ trì: hiện nguyên tên ghi trên VPĐT, để trống thì ghi Chưa cung cấp', async () => {
    getActiveLiveMeetings.mockResolvedValue({ success: true, data: [row({ hostName: 'Chủ tịch Hội đồng' }), row({ meetingId: 'm2', title: 'Họp B', hostName: null })] });
    await open();
    expect(screen.getByText('Chủ tịch Hội đồng')).toBeInTheDocument();
    expect(screen.getByText('Chưa cung cấp')).toBeInTheDocument();
});

test('không có cuộc họp nào; tự làm mới sau 30 giây', async () => {
    getActiveLiveMeetings.mockResolvedValue({ success: true, data: [] });
    await open();
    expect(screen.getByText('Hiện không có cuộc họp nào đang diễn ra')).toBeInTheDocument();
    getActiveLiveMeetings.mockResolvedValue({ success: true, data: [row()] });
    await act(async () => { jest.advanceTimersByTime(30000); });
    expect(screen.getByText('Họp giao ban')).toBeInTheDocument();
});

test('lỗi tải: báo lỗi, có dữ liệu cũ thì giữ lại', async () => {
    await open();
    getActiveLiveMeetings.mockRejectedValue({ error: { message: 'Lỗi mạng' } });
    await act(async () => { jest.advanceTimersByTime(30000); });
    expect(screen.getByRole('alert')).toHaveTextContent('Lỗi mạng');
    expect(screen.getByText('Họp giao ban')).toBeInTheDocument();
});
