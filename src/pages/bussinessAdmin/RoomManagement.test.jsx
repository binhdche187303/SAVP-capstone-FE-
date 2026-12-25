import { changeFilter } from '../../testUtils/filterSelection';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RoomManagement from './RoomManagement';
import { getRooms, getRoomDetail, getRoomFilterOptions, createRoom } from '../../service/businessAdminServices';

jest.mock('../../service/businessAdminServices', () => ({ getRooms: jest.fn(), getRoomDetail: jest.fn(), getRoomFilterOptions: jest.fn(), createRoom: jest.fn() }));

const rooms = [
    { id: 'a1', roomType: 'meeting_room', roomName: 'Phòng A1', roomCode: 'RM-A1', siteName: 'Tòa nhà A', areaName: 'Tầng 1', capacity: 8, currentStatus: 'available' },
    { id: 'a2', roomType: 'training_room', roomName: 'Phòng A2', roomCode: 'RM-A2', siteName: 'Tòa nhà A', areaName: 'Tầng 2', capacity: 20, currentStatus: 'available' },
    { id: 'b1', roomType: 'training_room', roomName: 'Phòng B1', roomCode: 'RM-B1', siteName: 'Tòa nhà B', areaName: 'Tầng 3', capacity: 50, currentStatus: 'available' },
];

test('one location field filters by building or by a specific floor across the whole list', async () => {
    getRoomFilterOptions.mockResolvedValue({ success: true, data: rooms });
    getRooms.mockImplementation(async params => {
        const roomTypes = [].concat(params.roomType || []);
        const data = rooms.filter(room => {
            if (roomTypes.length && !roomTypes.includes(room.roomType)) return false;
            return !params.locations || params.locations.some(raw => {
                const { siteName, areaName } = JSON.parse(raw);
                return (!siteName || room.siteName === siteName) && (!areaName || room.areaName === areaName);
            });
        });
        return { success: true, data, meta: { total: data.length, totalPages: 1 } };
    });
    render(<MemoryRouter initialEntries={['/business-admin/rooms']}><RoomManagement /></MemoryRouter>);
    await screen.findByText('Phòng A1');
    fireEvent.click(screen.getByLabelText('Vị trí'));
    await screen.findByRole('option', { name: 'Tòa nhà A · Tầng 2' });
    fireEvent.keyDown(document, { key: 'Escape' });
    changeFilter(screen.getByLabelText('Vị trí'), { target: { value: JSON.stringify({ siteName: 'Tòa nhà A', areaName: 'Tầng 2' }) } });
    await waitFor(() => expect(getRooms).toHaveBeenCalledWith({ locations: [JSON.stringify({ siteName: 'Tòa nhà A', areaName: 'Tầng 2' })], page: 1, limit: 10 }));
    await screen.findByText('Phòng A2');
    await waitFor(() => expect(screen.queryByText('Phòng A1')).not.toBeInTheDocument());
    changeFilter(screen.getByLabelText('Vị trí'), { target: { value: JSON.stringify({ siteName: 'Tòa nhà A' }) } });
    await screen.findByText('Phòng A1');
    expect(screen.queryByText('Phòng B1')).not.toBeInTheDocument();
    changeFilter(screen.getByLabelText('Loại phòng'), { target: { value: 'training_room' } });
    await waitFor(() => expect(screen.queryByText('Phòng A1')).not.toBeInTheDocument());
    expect(screen.getByText('Phòng A2')).toBeInTheDocument();
    expect(screen.queryByText('Phòng B1')).not.toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').slice(0, 3).map(header => header.textContent))
        .toEqual(['Tên phòng', 'Loại phòng', 'Vị trí']);
    changeFilter(screen.getByLabelText('Vị trí'), { target: { value: '' } });
    await screen.findByText('Phòng B1');
    expect(screen.queryByLabelText('Sức chứa')).not.toBeInTheDocument();
});


describe('xem chi tiết phòng', () => {
    const openDetail = async permissions => {
        localStorage.setItem('user', JSON.stringify({ id: 'u1', permissions }));
        getRoomDetail.mockReset().mockResolvedValue({ success: true, data: { ...rooms[0], isActive: true, administrativeStatus: 'available', upcomingBookings: [] } });
        getRoomFilterOptions.mockResolvedValue({ success: true, data: [] });
        getRooms.mockResolvedValue({ success: true, data: [rooms[0]], meta: { total: 1, totalPages: 1 } });
        render(<MemoryRouter><RoomManagement readOnly /></MemoryRouter>);
        fireEvent.click(await screen.findByTitle('Xem chi tiết'));
        return (await screen.findByText('Thông tin phòng')).closest('.fixed');
    };
    afterEach(() => localStorage.clear());

    test('không có quyền đọc chi tiết: dùng dữ liệu của danh sách, không gọi máy chủ để rồi báo lỗi', async () => {
        const dialog = within(await openDetail(['room.read']));
        expect(getRoomDetail).not.toHaveBeenCalled();
        expect(dialog.getByText('Đang trống')).toBeInTheDocument();
        expect(dialog.queryByText('Tạm dừng')).not.toBeInTheDocument();
        expect(dialog.queryByText('Lịch họp sắp tới')).not.toBeInTheDocument();
        expect(dialog.queryByText('Trạng thái hành chính')).not.toBeInTheDocument();
    });

    test('có quyền: tải chi tiết và lịch họp sắp tới', async () => {
        const dialog = within(await openDetail(['room.detail.read']));
        expect(await dialog.findByText('Đang hoạt động')).toBeInTheDocument();
        expect(getRoomDetail).toHaveBeenCalledWith('a1');
        expect(dialog.getByText('Lịch họp sắp tới')).toBeInTheDocument();
    });
});

test('creates a room without forcing the RM prefix', async () => {
    getRoomFilterOptions.mockResolvedValue({ success: true, data: [] });
    getRooms.mockResolvedValue({ success: true, data: [], meta: { total: 0, totalPages: 1 } });
    createRoom.mockResolvedValue({ success: true });
    render(<MemoryRouter><RoomManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Thêm phòng/ }));
    const code = screen.getByPlaceholderText('Ví dụ: A102, P-ONLINE');
    expect(code).toHaveValue('');
    fireEvent.change(code, { target: { value: 'a102' } });
    expect(code).toHaveValue('A102');
    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Phòng Apollo 101'), { target: { value: 'Phòng A102' } });
    fireEvent.change(screen.getByPlaceholderText('Số người'), { target: { value: '10' } });
    fireEvent.submit(code.closest('form'));
    await waitFor(() => expect(createRoom).toHaveBeenCalledWith(expect.objectContaining({ roomCode: 'A102', roomName: 'Phòng A102', capacity: 10 })));
});

test('merges board_room into meeting_room and omits board_room and open_space options in filter and modal', async () => {
    const mixedRooms = [
        ...rooms,
        { id: 'b301', roomType: 'board_room', roomName: 'Phòng họp Ban Giám đốc B301', roomCode: 'B301', siteName: 'Tòa nhà B', areaName: 'Tầng 3', capacity: 16, currentStatus: 'available' },
    ];
    getRoomFilterOptions.mockResolvedValue({ success: true, data: mixedRooms });
    getRooms.mockImplementation(async params => {
        const roomTypes = [].concat(params.roomType || []);
        const data = mixedRooms.filter(room => !roomTypes.length || roomTypes.includes(room.roomType));
        return { success: true, data, meta: { total: data.length, totalPages: 1 } };
    });

    render(<MemoryRouter initialEntries={['/business-admin/rooms']}><RoomManagement /></MemoryRouter>);
    await screen.findByText('Phòng họp Ban Giám đốc B301');

    // Legacy board_room displays as "Phòng họp"
    const b301Row = screen.getByText('Phòng họp Ban Giám đốc B301').closest('tr');
    expect(b301Row.querySelectorAll('td')[1]).toHaveTextContent(/^Phòng họp$/);

    // Filter dropdown omits "Phòng họp ban" and "Không gian mở", and selecting "Phòng họp" includes board_room
    fireEvent.click(screen.getByLabelText('Loại phòng'));
    expect(screen.queryByRole('option', { name: /Phòng họp ban/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Không gian mở/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: /Phòng họp/ }));
    await waitFor(() => expect(getRooms).toHaveBeenCalledWith(expect.objectContaining({ roomType: ['meeting_room', 'board_room'] })));
    await waitFor(() => expect(screen.queryByText('Phòng A2')).not.toBeInTheDocument());
    expect(screen.getByText('Phòng A1')).toBeInTheDocument();
    expect(screen.getByText('Phòng họp Ban Giám đốc B301')).toBeInTheDocument();

    // Edit modal normalizes board_room -> meeting_room and keeps only Phòng họp / Phòng đào tạo
    fireEvent.click(b301Row.querySelector('button[title="Chỉnh sửa"]'));
    const modalSelect = screen.getByDisplayValue('Phòng họp');
    expect(modalSelect).toHaveValue('meeting_room');
    const optionTexts = [...modalSelect.querySelectorAll('option')].map(o => o.textContent);
    expect(optionTexts).toEqual(['Phòng họp', 'Phòng đào tạo']);
});

test('chi tiết phòng hiện đủ lịch VPĐT (không có mã đặt phòng) và ghi cả hai ngày khi họp nhiều ngày', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u1', permissions: ['room.detail.read'] }));
    const room = rooms[0];
    getRoomFilterOptions.mockResolvedValue({ success: true, data: rooms });
    getRooms.mockResolvedValue({ success: true, data: [room], meta: { total: 1, totalPages: 1 } });
    getRoomDetail.mockResolvedValue({ success: true, data: { ...room, roomId: room.id, administrativeStatus: 'available',
        occupancyStatus: { currentBooking: { bookingId: null, meetingId: 'm0', title: 'Tập huấn', hostName: 'Nguyễn Văn A', reservedStartTime: '2026-12-23T08:00:00+07:00', reservedEndTime: '2026-12-25T17:00:00+07:00' } },
        upcomingBookings: ['m1', 'm2'].map((meetingId, i) => ({ bookingId: null, meetingId, title: `Họp ${i + 1}`, hostName: null, reservedStartTime: `2026-12-2${6 + i}T08:00:00+07:00`, reservedEndTime: `2026-12-2${6 + i}T09:30:00+07:00` })),
    } });
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    render(<MemoryRouter initialEntries={['/business-admin/rooms']}><RoomManagement /></MemoryRouter>);
    const row = (await screen.findByText('Phòng A1')).closest('tr');
    fireEvent.click(row.querySelector('[title="Xem chi tiết"], [aria-label="Xem chi tiết"]') || row);

    expect(await screen.findByText(/Chủ trì: Nguyễn Văn A · 08:00 23\/12 – 17:00 25\/12/)).toBeInTheDocument();
    expect(screen.getByText('08:00 – 09:30 · 26/12/2026')).toBeInTheDocument();
    expect(screen.getByText('08:00 – 09:30 · 27/12/2026')).toBeInTheDocument();
    expect(errors.mock.calls.filter(([msg]) => /same key|unique "key"/.test(String(msg)))).toEqual([]);
    errors.mockRestore();
    localStorage.clear();
});
