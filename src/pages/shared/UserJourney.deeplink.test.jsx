import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import UserJourney from './UserJourney';
import { getUsers, getUserById } from '../../service/businessAdminServices';
import { getUserJourney } from '../../service/campusService';
import JourneyEventViewer from '../../components/journey/JourneyEventViewer';

jest.mock('../../service/businessAdminServices', () => ({ getUsers: jest.fn(), getUserById: jest.fn() }));
jest.mock('../../service/campusService', () => ({
    getUserJourney: jest.fn(async () => ({ success: true, data: { events: [], summary: {} } })),
    getMyUserJourney: jest.fn(async () => ({ success: true, data: { events: [], summary: {} } })),
}));

jest.mock('../../components/journey/JourneyEventViewer', () => jest.fn(() => null));

beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('user', JSON.stringify({ id: 'admin', fullName: 'Quản trị', roles: ['SYSTEM_ADMIN'], permissions: ['zones.gate_log.read', 'hgvision.camera.read'] }));
    // 50 người đầu (A→Z) không có người được mở qua link — DB thật có ~26.000 tài khoản.
    getUsers.mockResolvedValue({ success: true, data: [{ id: 'u-a', fullName: 'A Thị Kim Hoa' }], meta: { total: 25981 } });
    getUserById.mockResolvedValue({ success: true, data: { id: 'u-target', fullName: 'Nguyễn Văn Luân', email: 'luannv@uel.edu.vn' } });
});

test('không mở danh sách khi ô trống; gõ mới tìm và xóa thì đóng gợi ý', async () => {
    render(<MemoryRouter initialEntries={['/system-admin/user-journey']}><UserJourney /></MemoryRouter>);
    const input = screen.getByRole('combobox', { name: 'Tìm người theo tên, email hoặc mã' });
    fireEvent.focus(input);
    expect(screen.queryByText('A Thị Kim Hoa')).not.toBeInTheDocument();
    expect(getUsers).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'Kim' } });
    expect(await screen.findByText('A Thị Kim Hoa')).toBeInTheDocument();
    expect(getUsers).toHaveBeenCalledWith({ search: 'Kim', limit: 30, page: 1 });
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.queryByText('A Thị Kim Hoa')).not.toBeInTheDocument();
});

test('mở hành trình qua ?userId= chọn đúng người đó, không lấy người đầu danh sách', async () => {
    render(<MemoryRouter initialEntries={['/x?userId=u-target']}><UserJourney /></MemoryRouter>);
    await waitFor(() => expect(getUserById).toHaveBeenCalledWith('u-target'));
    expect(await screen.findByDisplayValue('Nguyễn Văn Luân')).toBeInTheDocument();
    expect(getUsers).not.toHaveBeenCalledWith(expect.objectContaining({ id: 'u-target' }));
});

test('lượt quét ở máy điểm danh: hiện tên máy và ảnh, không có nút xem video', async () => {
    const time = new Date(Date.now() - 60000).toISOString();
    getUserJourney.mockResolvedValue({ success: true, data: { events: [{ time, type: 'meeting', source: 'kiosk', direction: 'session', detail: 'x', roomName: 'Phòng họp A107', meetingId: 'm1', meetingTitle: 'Giao ban', sourceEventId: 's1', deviceName: 'Máy A107', eventCount: 1 }] } });
    render(<MemoryRouter initialEntries={['/x?userId=u-target']}><UserJourney /></MemoryRouter>);
    // Trang tải của chính mình trước rồi mới tới người trong link; mỗi lần tải lại thì các dòng gập lại.
    await waitFor(() => {
        const row = screen.getByRole('button', { name: /Máy điểm danh.*Phòng họp A107.*Giao ban.*Máy A107/ });
        if (row.getAttribute('aria-expanded') === 'false') fireEvent.click(row);
        expect(screen.getByText('Điểm danh bằng khuôn mặt tại máy')).toBeInTheDocument();
    });
    expect(screen.getByText('Thiết bị', { selector: 'dt' }).nextSibling).toHaveTextContent('Máy A107');
    expect(screen.queryByRole('button', { name: 'Xem video' })).toBeNull();
    expect(screen.queryByText('Lúc rời')).toBeNull();
});

describe('phiên phòng họp gộp nhiều lượt camera', () => {
    const today = new Date().toISOString().slice(0, 10);
    const meeting = (sightings) => ({
        time: sightings[0].time, endTime: sightings[sightings.length - 1].time, type: 'meeting', direction: 'session', detail: 'Họp',
        roomName: 'Phòng họp A102', meetingId: 'm1', meetingTitle: 'Tuyển dụng', sourceEventId: sightings[0].eventId,
        deviceName: 'T1-5', eventCount: sightings.length, durationMs: 0, sightings,
    });
    const open = async (event, marker) => {
        getUserJourney.mockResolvedValue({ success: true, data: { events: [event] } });
        render(<MemoryRouter initialEntries={['/x?userId=u-target']}><UserJourney /></MemoryRouter>);
        await waitFor(() => {
            const row = screen.getByRole('button', { name: /Phòng họp A102.*Tuyển dụng/ });
            if (row.getAttribute('aria-expanded') === 'false') fireEvent.click(row);
            expect(screen.getAllByText(marker).length).toBeGreaterThan(0);
        });
    };
    const lastViewer = () => JourneyEventViewer.mock.calls[JourneyEventViewer.mock.calls.length - 1][0];

    test('mỗi mốc giờ xem được ảnh, clip và hành trình của chính nó', async () => {
        await open(meeting([
            { eventId: 'luot-34', time: `${today}T07:34:28.000Z` },
            { eventId: 'luot-39', time: `${today}T07:39:58.000Z` },
        ]), '14:39:58');
        expect(screen.getByText('14:34:28')).toBeInTheDocument();
        expect(screen.queryByText('Không có ảnh')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Xem video lúc 14:39:58' }));
        expect(lastViewer()).toMatchObject({ eventId: 'luot-39', initialTab: 'video' });
        expect(lastViewer().subtitle).toContain('14:39:58');
        fireEvent.click(screen.getByRole('button', { name: 'Xem hành trình lúc 14:34:28' }));
        expect(lastViewer()).toMatchObject({ eventId: 'luot-34', initialTab: 'trajectory' });
    });

    test('người không có quyền xem camera: không hiện nút video, hành trình vì bấm vào sẽ bị từ chối', async () => {
        localStorage.setItem('user', JSON.stringify({ id: 'nv', fullName: 'Nhân viên', roles: ['EMPLOYEE'], permissions: ['zones.gate_log.read'] }));
        await open(meeting([
            { eventId: 'luot-34', time: `${today}T07:34:28.000Z` },
            { eventId: 'luot-39', time: `${today}T07:39:58.000Z` },
        ]), '14:39:58');
        expect(screen.queryByRole('button', { name: /Xem video|Xem hành trình/ })).toBeNull();
    });

    test('chỉ có một lượt thì chỉ một ảnh, không có ô "Lúc rời" trống', async () => {
        await open(meeting([{ eventId: 'luot-1', time: `${today}T04:00:10.000Z` }]), 'Ảnh hiện trường');
        expect(screen.queryByText('Lúc rời')).toBeNull();
        expect(screen.getByRole('button', { name: 'Xem video' })).toBeInTheDocument();
    });
});
