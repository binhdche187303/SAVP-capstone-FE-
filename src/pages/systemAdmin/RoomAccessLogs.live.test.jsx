import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RoomAccessLogs from './RoomAccessLogs';
import { getRooms, getRoomAccessLog, getRoomBookings } from '../../service/sysAdminServices';
import { downloadReport } from '../../utils/exportExcel';
jest.mock('../../service/sysAdminServices', () => ({ getRooms: jest.fn(), getRoomAccessLog: jest.fn(), getRoomBookings: jest.fn(), getUserById: jest.fn() }));
jest.mock('../../utils/exportExcel', () => ({ ...jest.requireActual('../../utils/exportExcel'), downloadReport: jest.fn() }));
jest.mock('../../components/report/ExportMenu', () => ({ onExport, disabled }) => <button disabled={disabled} onClick={() => onExport('xlsx')}>Xuất thử</button>);
const room = { id: '11111111-1111-4111-8111-111111111111', roomName: 'Phòng thật' };
const view = () => render(<MemoryRouter initialEntries={['/system-admin/room-access-logs']}><RoomAccessLogs /></MemoryRouter>);
beforeEach(() => {
    jest.clearAllMocks();
    getRooms.mockResolvedValue({ success: true, data: [room] });
    getRoomBookings.mockResolvedValue({ success: true, data: [] });
    getRoomAccessLog.mockResolvedValue({ success: true, data: { events: [], pagination: { total: 0 } } });
});
test('an empty camera response never becomes fabricated classes, meetings or students', async () => {
    view();
    expect(await screen.findByText('Không có dữ liệu nhật ký')).toBeInTheDocument();
    expect(screen.queryByText('Bùi Văn Long')).not.toBeInTheDocument();
    expect(screen.queryByText('IT Weekly Sync')).not.toBeInTheDocument();
    expect(screen.queryByText(/Lớp WEB101|Trí tuệ nhân tạo ứng dụng/)).not.toBeInTheDocument();
});
test('shows actual events returned by the camera endpoint', async () => {
    getRoomAccessLog.mockResolvedValue({ success: true, data: { events: [{ id: 'actual-event', roomId: room.id, roomName: room.roomName, fullName: 'Người từ camera thật', eventTime: new Date().toISOString(), direction: 'enter', status: 'matched' }], pagination: { total: 1 } } });
    view();
    expect(await screen.findByText('Người từ camera thật')).toBeInTheDocument();
    expect(screen.queryByText('IT Weekly Sync')).not.toBeInTheDocument();
});
test('a connection failure is shown instead of replacing the response with demo events', async () => {
    getRoomAccessLog.mockResolvedValue({ success: false, message: 'Chưa kết nối camera' });
    view();
    expect(await screen.findByText('Chưa kết nối camera')).toBeInTheDocument();
    expect(screen.queryByText('Bùi Văn Long')).not.toBeInTheDocument();
});
test('cột camera chỉ ghi vị trí (Thang máy), không ghi tên thiết bị cầu nối', async () => {
    getRoomAccessLog.mockResolvedValue({ success: true, data: { events: [{ id: 'bridge-event', roomId: room.id, roomName: room.roomName, fullName: 'Người qua thang máy', eventTime: new Date().toISOString(), direction: 'seen', status: 'matched', deviceName: 'HGVision Camera API Bridge', deviceCode: 'IVSS-BRIDGE', zoneName: 'Thang máy' }], pagination: { total: 1 } } });
    view();
    expect(await screen.findByText('Người qua thang máy')).toBeInTheDocument();
    expect(screen.getByText('Thang máy')).toBeInTheDocument();
    expect(screen.queryByText('HGVision Camera API Bridge')).not.toBeInTheDocument();
});

const event = (id, over = {}) => ({ id, roomId: room.id, roomName: room.roomName, fullName: `Người ${id}`, eventTime: new Date().toISOString(), direction: 'enter', matchState: 'matched', ...over });
const reply = (events, over = {}) => ({ success: true, data: {
    events, totalEvents: 35000, statusCounts: { matched: 30000, unmatched: 3000, stranger: 2000 },
    facets: { direction: { '': 35000, enter: 21000, leave: 14000 }, status: { '': 35000, matched: 30000, unmatched: 3000, stranger: 2000 } },
    filteredEvents: 35000, multiPersonGroups: 120, hasSimilarity: false,
    pagination: { page: 1, limit: 10, total: 34000, totalPages: 3400 }, ...over,
} });
const paramsOf = (call) => call[2];

test('ngày có 35.000 lượt: chỉ xin đúng một trang, số liệu lấy từ máy chủ', async () => {
    getRoomAccessLog.mockResolvedValue(reply([event('a')]));
    view();
    expect(await screen.findByText('Người a')).toBeInTheDocument();
    expect(getRoomAccessLog.mock.calls.map(paramsOf)).toEqual([expect.objectContaining({ page: 1, limit: 10, grouped: true, sortOrder: 'desc' })]);
    expect(screen.getByRole('button', { name: /Tổng lượt ra\/vào/ })).toHaveTextContent('35.000');
    expect(screen.getByRole('button', { name: /Lượt hợp lệ/ })).toHaveTextContent('30.000');
    expect(screen.getByRole('button', { name: /Chưa khớp bối cảnh/ })).toHaveTextContent('3.000');
    expect(screen.getByText(/35\.000 lượt nhật ký · 120 nhóm nhiều người/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Tất cả hướng'));
    expect(await screen.findByText('Vào cửa (21.000)')).toBeInTheDocument();
    expect(screen.getByText('Thấy (0)')).toBeInTheDocument();
});

test('bấm thẻ, đổi thứ tự, lật trang đều do máy chủ lọc', async () => {
    getRoomAccessLog.mockResolvedValue(reply([event('a')]));
    view();
    await screen.findByText('Người a');
    fireEvent.click(screen.getByRole('button', { name: '2', exact: true }));
    await waitFor(() => expect(getRoomAccessLog.mock.calls.map(paramsOf)).toContainEqual(expect.objectContaining({ page: 2 })));
    fireEvent.click(screen.getByRole('button', { name: /Lượt hợp lệ/ }));
    await waitFor(() => expect(getRoomAccessLog.mock.calls.map(paramsOf)).toContainEqual(expect.objectContaining({ page: 1, status: 'matched' })));
    fireEvent.click(screen.getByRole('button', { name: /Mới nhất trước/ }));
    await waitFor(() => expect(getRoomAccessLog.mock.calls.map(paramsOf)).toContainEqual(expect.objectContaining({ sortOrder: 'asc', status: 'matched' })));
});

test('trang đang xem không còn (dữ liệu ít đi) thì về trang cuối', async () => {
    getRoomAccessLog.mockResolvedValue(reply([event('a')]));
    view();
    await screen.findByText('Người a');
    getRoomAccessLog.mockImplementation(async (_room, _date, { page }) => reply(page > 1 ? [] : [event('b')], { pagination: { total: 3, totalPages: 1 }, filteredEvents: 3 }));
    fireEvent.click(screen.getByRole('button', { name: '2', exact: true }));
    expect(await screen.findByText('Người b')).toBeInTheDocument();
});

test('tự làm mới: không chồng lượt, lỗi thì giữ dữ liệu cũ; ngày cũ thì không tự làm mới', async () => {
    jest.useFakeTimers();
    try {
        getRoomAccessLog.mockResolvedValue(reply([event('a')]));
        view();
        await act(async () => {});
        await act(async () => {});
        expect(screen.getByText('Người a')).toBeInTheDocument();
        let fail;
        getRoomAccessLog.mockClear();
        getRoomAccessLog.mockImplementation(() => new Promise((_, reject) => { fail = reject; }));
        await act(async () => { jest.advanceTimersByTime(3000); });
        await act(async () => { jest.advanceTimersByTime(20000); });
        expect(getRoomAccessLog).toHaveBeenCalledTimes(1);
        await act(async () => { fail(new Error('mất mạng')); });
        expect(screen.getByText('Người a')).toBeInTheDocument();
        expect(screen.queryByText('mất mạng')).not.toBeInTheDocument();
        getRoomAccessLog.mockResolvedValue(reply([event('cũ')]));
        fireEvent.change(screen.getByDisplayValue(/^\d{2}\/\d{2}\/\d{4}$/), { target: { value: '05/01/2026' } });
        await act(async () => {});
        expect(getRoomAccessLog).toHaveBeenLastCalledWith('', '2026-01-05', expect.anything(), undefined);
        getRoomAccessLog.mockClear();
        await act(async () => { jest.advanceTimersByTime(20000); });
        expect(getRoomAccessLog).not.toHaveBeenCalled();
    } finally { jest.useRealTimers(); }
});

test('xuất báo cáo tải đủ mọi lượt đang lọc, theo thứ tự thời gian', async () => {
    getRoomAccessLog.mockImplementation(async (_room, _date, { page, limit }) => (limit === 1000
        ? reply([event(`x${page}`)], { pagination: { total: 3, totalPages: 3 } })
        : reply([event('a')])));
    view();
    await screen.findByText('Người a');
    fireEvent.click(screen.getByText('Xuất thử'));
    await waitFor(() => expect(downloadReport).toHaveBeenCalledTimes(1));
    const exportCalls = getRoomAccessLog.mock.calls.map(paramsOf).filter((p) => p.limit === 1000);
    expect(exportCalls.map((p) => p.page)).toEqual([1, 2, 3]);
    expect(exportCalls.every((p) => p.sortOrder === 'asc' && !p.grouped)).toBe(true);
    expect(downloadReport.mock.calls[0][0].sheets[1].rows.map((x) => x.id)).toEqual(['x1', 'x2', 'x3']);
});

test('xuất báo cáo thiếu một phần thì báo lỗi, không ra tệp thiếu', async () => {
    getRoomAccessLog.mockImplementation(async (_room, _date, { page, limit }) => (limit !== 1000 ? reply([event('a')])
        : page === 2 ? { success: false } : reply([event(`x${page}`)], { pagination: { total: 3, totalPages: 3 } })));
    view();
    await screen.findByText('Người a');
    await act(async () => { fireEvent.click(screen.getByText('Xuất thử')); });
    expect(downloadReport).not.toHaveBeenCalled();
});
