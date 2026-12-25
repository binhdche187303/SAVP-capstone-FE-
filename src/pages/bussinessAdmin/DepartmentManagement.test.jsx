import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DepartmentManagement from './DepartmentManagement';
import * as svc from '../../service/businessAdminServices';

jest.mock('../../service/businessAdminServices', () => {
    const ok = (data = []) => jest.fn(async () => ({ success: true, data, meta: { total: data.length, totalPages: 1 } }));
    return {
        getDepartments: ok(),
        getDepartmentById: ok(),
        createDepartment: ok(),
        updateDepartment: ok(),
        deactivateDepartment: ok(),
        reactivateDepartment: ok(),
        getUsersForManagement: ok(),
        createUser: ok(),
        updateUser: ok(),
        updateUserRoles: ok(),
        lockUser: ok(),
        unlockUser: ok(),
        deleteUser: ok(),
        getUserAuditLogs: ok(),
        getRoles: ok(),
        getUserById: ok(),
    };
});

const depts = [
    { id: 'd-law', departmentCode: 'LAW', departmentName: 'Khoa Luật', isActive: true, memberCount: 3, staffCount: 1, studentCount: 2 },
    { id: 'd-it', departmentCode: 'IT', departmentName: 'Phòng Công nghệ thông tin', isActive: true, memberCount: 1, staffCount: 1, studentCount: 0, parentDepartmentId: 'd-uel' },
    { id: 'd-uel', departmentCode: 'UEL', departmentName: 'Trường Đại học Kinh tế - Luật', isActive: true, memberCount: 0, staffCount: 0, studentCount: 0, description: null, createdAt: '2026-11-13T04:04:05Z' },
];
const people = {
    'd-law': {
        staff: [{ id: 'u1', fullName: 'Nguyễn Luật Sư', email: 'ls@uel.edu.vn', accountStatus: 'active', roles: ['LECTURER'] }],
        student: [{ id: 's1', fullName: 'Lê Sinh Viên', email: 'sv@st.uel.edu.vn', accountStatus: 'active', roles: ['STUDENT'] }],
    },
    'd-it': {
        staff: [{ id: 'u2', fullName: 'Trần Kỹ Thuật', email: 'kt@uel.edu.vn', accountStatus: 'active', roles: ['EMPLOYEE'] }],
        student: [],
    },
};

beforeEach(() => {
    svc.getDepartments.mockResolvedValue({ success: true, data: depts, meta: { total: 3, totalPages: 1 } });
    svc.getRoles.mockResolvedValue({ success: true, data: [
        { id: 7, roleCode: 'LECTURER', roleName: 'Giảng viên' },
        { id: 3, roleCode: 'EMPLOYEE', roleName: 'Nhân viên' },
    ] });
    svc.getUsersForManagement.mockImplementation(async ({ departmentId, accountType }) => {
        const data = people[departmentId]?.[accountType] || [];
        return { success: true, data, meta: { total: data.length, totalPages: 1 } };
    });
});

test('cột thành viên tách cán bộ và SV', async () => {
    render(<MemoryRouter><DepartmentManagement /></MemoryRouter>);
    expect(await screen.findByRole('button', { name: '1 cán bộ · 2 SV' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 cán bộ' })).toBeInTheDocument();
});

test('số lớn có dấu ngăn hàng nghìn', async () => {
    svc.getDepartments.mockResolvedValue({ success: true, data: [{ ...depts[0], staffCount: 1075, studentCount: 24949 }], meta: { total: 1, totalPages: 1 } });
    render(<MemoryRouter><DepartmentManagement /></MemoryRouter>);
    expect(await screen.findByRole('button', { name: '1.075 cán bộ · 24.949 SV' })).toBeInTheDocument();
});

test('mở phòng ban: mặc định chỉ cán bộ của đúng phòng ban đó, có tab xem SV', async () => {
    render(<MemoryRouter><DepartmentManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: '1 cán bộ · 2 SV' }));
    await screen.findByText('Nguyễn Luật Sư');
    expect(svc.getUsersForManagement).toHaveBeenCalledWith(expect.objectContaining({ departmentId: 'd-law', accountType: 'staff', page: 1 }));
    expect(screen.queryByText('Lê Sinh Viên')).not.toBeInTheDocument();
    const row = screen.getAllByRole('row').find(r => within(r).queryByText('Nguyễn Luật Sư'));
    expect(within(row).getByText('Giảng viên')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sinh viên (2)' }));
    await screen.findByText('Lê Sinh Viên');
    expect(svc.getUsersForManagement).toHaveBeenLastCalledWith(expect.objectContaining({ departmentId: 'd-law', accountType: 'student', page: 1 }));
    await waitFor(() => expect(screen.queryByText('Nguyễn Luật Sư')).not.toBeInTheDocument());
});

test('phòng ban khác hiện danh sách khác', async () => {
    render(<MemoryRouter><DepartmentManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: '1 cán bộ' }));
    await screen.findByText('Trần Kỹ Thuật');
    await waitFor(() => expect(screen.queryByText('Nguyễn Luật Sư')).not.toBeInTheDocument());
});

test('bảng phòng ban: bỏ cột mô tả / ngày tạo, thêm cột trực thuộc', async () => {
    render(<MemoryRouter><DepartmentManagement /></MemoryRouter>);
    await screen.findByText('Phòng Công nghệ thông tin');
    const row = screen.getAllByRole('row').find(r => within(r).queryByText('Phòng Công nghệ thông tin'));
    expect(screen.queryByRole('columnheader', { name: 'Mô tả chi tiết' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Ngày tạo lập' })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Trực thuộc' })).toBeInTheDocument();
    expect(within(row).getByText('Trường Đại học Kinh tế - Luật')).toBeInTheDocument();
    expect(screen.queryByText('Không có mô tả')).not.toBeInTheDocument();
    expect(screen.queryByText('13/11/2026')).not.toBeInTheDocument();
});

test('không tải được hồ sơ nhân viên: báo lỗi + Thử lại, KHÔNG hiện hồ sơ bịa', async () => {
    svc.getUserById
        .mockRejectedValueOnce(new Error('Mất kết nối máy chủ'))
        .mockResolvedValueOnce({ success: true, data: {
            id: 'u1', fullName: 'Nguyễn Luật Sư', email: 'ls@uel.edu.vn', phoneNumber: '0281234567',
            positionTitle: 'Giảng viên chính', accountStatus: 'active', hasFaceProfile: false, roles: [],
        } });
    render(<MemoryRouter><DepartmentManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: '1 cán bộ · 2 SV' }));
    fireEvent.click(await screen.findByText('Nguyễn Luật Sư'));

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Không tải được thông tin nhân viên. Vui lòng thử lại.')).toBeInTheDocument();
    expect(within(alert).getByText('Mất kết nối máy chủ')).toBeInTheDocument();
    expect(within(alert).getByText('ls@uel.edu.vn')).toBeInTheDocument();
    for (const fake of ['0901234567', 'Trần Thị B', 'Nhân viên kĩ thuật']) {
        expect(screen.queryByText(fake)).not.toBeInTheDocument();
    }

    fireEvent.click(within(alert).getByRole('button', { name: /Thử lại/ }));
    expect(await screen.findByText('0281234567')).toBeInTheDocument();
    expect(screen.getByText('Giảng viên chính')).toBeInTheDocument();
    expect(screen.getByText('Chưa đăng ký')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(svc.getUserById).toHaveBeenCalledTimes(2);
});

test('lỗi không rõ lý do: chỉ hiện 1 dòng "Không tải được thông tin nhân viên", không lặp', async () => {
    svc.getUserById.mockResolvedValueOnce({ success: false });
    render(<MemoryRouter><DepartmentManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: '1 cán bộ · 2 SV' }));
    fireEvent.click(await screen.findByText('Nguyễn Luật Sư'));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getAllByText(/Không tải được thông tin nhân viên/)).toHaveLength(1);
    expect(within(alert).getByText('Không tải được thông tin nhân viên. Vui lòng thử lại.')).toBeInTheDocument();
});

test('phòng ban đồng bộ từ UEL: không hiện mã UUID', async () => {
    const uelId = '15ba2683-84e6-4a23-a202-ad7ef3d5f3d6';
    svc.getDepartments.mockResolvedValue({ success: true, data: [
        { id: 'd-uel-it', departmentCode: uelId, departmentName: 'Phòng Công nghệ thông tin', isActive: true, memberCount: 1, staffCount: 1, studentCount: 0 },
    ], meta: { total: 1, totalPages: 1 } });
    svc.getUsersForManagement.mockResolvedValue({ success: true, data: [
        { id: 'u9', fullName: 'Huỳnh Thanh Quảng', email: 'quanght@uel.edu.vn', accountStatus: 'active', roles: [] },
    ], meta: { total: 1, totalPages: 1 } });
    render(<MemoryRouter><DepartmentManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: '1 cán bộ' }));
    expect(await screen.findByText('Huỳnh Thanh Quảng')).toBeInTheDocument();
    expect(screen.queryByText(uelId)).not.toBeInTheDocument();
    expect(screen.queryByText(/Mã đơn vị/)).not.toBeInTheDocument();
});

test('bảng phòng ban dạng cây: bộ môn nằm trong khoa, mở khoa mới thấy; tìm bộ môn hiện kèm cấp trên', async () => {
    svc.getDepartments.mockResolvedValue({ success: true, data: [
        { id: 'uel', departmentCode: 'UEL', departmentName: 'Trường Đại học Kinh tế - Luật', isActive: true, staffCount: 1, studentCount: 0 },
        { id: 'k-ht', departmentCode: 'KHTTT', departmentName: 'Khoa Hệ thống thông tin', isActive: true, staffCount: 57, studentCount: 0, parentDepartmentId: 'uel' },
        { id: 'bm-tmdt', departmentCode: 'BMTMDT', departmentName: 'Bộ môn Thương mại điện tử', isActive: true, staffCount: 6, studentCount: 0, parentDepartmentId: 'k-ht' },
        { id: 'ttnn', departmentCode: 'TTNN', departmentName: 'Trung tâm Ngoại ngữ', isActive: true, staffCount: 2, studentCount: 0 },
    ], meta: { total: 4, totalPages: 1 } });
    render(<MemoryRouter><DepartmentManagement /></MemoryRouter>);

    // Mặc định mở cấp gốc: thấy Khoa, chưa thấy Bộ môn.
    await screen.findByRole('button', { name: 'Mở Khoa Hệ thống thông tin' });
    expect(screen.queryByText('Bộ môn Thương mại điện tử')).not.toBeInTheDocument();
    expect(screen.getByText('Cả đơn vị con: 63 cán bộ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mở Khoa Hệ thống thông tin' }));
    expect(await screen.findByText('Bộ môn Thương mại điện tử')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn Khoa Hệ thống thông tin' }));
    expect(screen.queryByText('Bộ môn Thương mại điện tử')).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Tên hoặc mã phòng ban...'), { target: { value: 'thuong mai' } });
    expect(await screen.findByText('Bộ môn Thương mại điện tử')).toBeInTheDocument();
    expect(screen.getAllByText('Khoa Hệ thống thông tin').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Trường Đại học Kinh tế - Luật').length).toBeGreaterThan(0);
    expect(screen.queryByText('Trung tâm Ngoại ngữ')).not.toBeInTheDocument();
});
