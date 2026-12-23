import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ActiveLiveMeetings from './ActiveLiveMeetings';
import { getActiveLiveMeetings } from '../../service/meetingLiveService';

jest.mock('../../service/meetingLiveService', () => ({ getActiveLiveMeetings: jest.fn() }));
jest.mock('../../components/meeting/LiveShareModal', () => (p) => <div data-testid="share" data-meeting={p.meetingId} data-password={String(p.canSharePassword)} />);

const row = (over) => ({ meetingId: 'm1', title: 'Họp giao ban', roomName: 'A107', startTime: '2026-12-23T01:00:00Z', endTime: '2026-12-23T02:00:00Z', hostName: 'Nguyễn An', arrived: 12, total: 15, hasCamera: true, ...over });
const open = async () => {
    render(<MemoryRouter initialEntries={['/business-admin/live-meetings']}><ActiveLiveMeetings /></MemoryRouter>);
    await act(async () => {});
};
beforeEach(() => { jest.useFakeTimers(); getActiveLiveMeetings.mockReset().mockResolvedValue({ success: true, data: [row()] }); });
afterEach(() => jest.useRealTimers());

test('hiện cuộc họp đang diễn ra với Xem live và Chia sẻ link', async () => {
    await open();
    expect(screen.getByRole('link', { name: 'Họp giao ban' })).toHaveAttribute('href', '/business-admin/meeting/m1');
    for (const text of ['A107', '08:00 đến 09:00', 'Nguyễn An', '12/15']) expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem live' })).toHaveAttribute('href', '/business-admin/meeting/m1/live');
    fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ link' }));
    expect(screen.getByTestId('share')).toHaveAttribute('data-meeting', 'm1');
    expect(screen.getByTestId('share')).toHaveAttribute('data-password', 'true');
});

test('phòng không có camera: không có nút xem, nói rõ lý do', async () => {
    getActiveLiveMeetings.mockResolvedValue({ success: true, data: [row({ hasCamera: false, roomName: null })] });
    await open();
    expect(screen.queryByRole('link', { name: 'Xem live' })).toBeNull();
    expect(screen.getByText('Chưa gắn phòng có camera')).toBeInTheDocument();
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
