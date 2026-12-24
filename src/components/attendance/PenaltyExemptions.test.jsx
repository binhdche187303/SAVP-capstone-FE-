import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PenaltyExemptions from './PenaltyExemptions';
import { getPenaltyExemptions, updatePenaltyExemptions } from '../../service/businessAdminServices';

jest.mock('../../service/businessAdminServices', () => ({ getPenaltyExemptions: jest.fn(), updatePenaltyExemptions: jest.fn() }));

const ALL = ['LATE', 'LEFT_EARLY', 'ABSENT', 'OTHER'];
const data = () => ({
    titles: [
        { leadershipTitle: 'HIEU_TRUONG', ruleCodes: ALL, members: ['Hoàng Công Gia Khánh'] },
        { leadershipTitle: 'PHO_HIEU_TRUONG', ruleCodes: ALL, members: ['Lê Tuấn Lộc', 'Trần Văn B'] },
    ],
    users: [{ userId: 'u1', fullName: 'Nguyễn A', email: 'a@uel.edu.vn', departmentName: 'Phòng CNTT', ruleCodes: ['LATE'] }],
    staff: [{ id: 'u1', fullName: 'Nguyễn A' }, { id: 'u2', fullName: 'Phạm C', email: 'c@uel.edu.vn', departmentName: 'Khoa Luật' }],
});

beforeEach(() => {
    jest.clearAllMocks();
    getPenaltyExemptions.mockResolvedValue({ success: true, data: data() });
    updatePenaltyExemptions.mockResolvedValue({ success: true, data: data() });
});
const open = async () => {
    render(<MemoryRouter initialEntries={['/system-admin/attendance-config']}><PenaltyExemptions /></MemoryRouter>);
    await screen.findByText('Hiệu trưởng');
};
const box = (who, what) => screen.getByRole('checkbox', { name: `${who}: ${what}` });

test('hiện chức danh kèm tên người và người được miễn riêng, chưa sửa thì không có nút Lưu', async () => {
    await open();
    expect(screen.getByText('Lê Tuấn Lộc, Trần Văn B')).toBeInTheDocument();
    expect(box('Phó Hiệu trưởng', 'Đi trễ')).toBeChecked();
    expect(box('Nguyễn A', 'Đi trễ')).toBeChecked();
    expect(box('Nguyễn A', 'Vắng mặt')).not.toBeChecked();
    expect(screen.queryByRole('button', { name: 'Lưu miễn trừ' })).not.toBeInTheDocument();
});

test('tắt miễn vắng mặt của phó hiệu trưởng rồi lưu; Hủy trả về như cũ', async () => {
    await open();
    fireEvent.click(box('Phó Hiệu trưởng', 'Vắng mặt'));
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(box('Phó Hiệu trưởng', 'Vắng mặt')).toBeChecked();
    fireEvent.click(box('Phó Hiệu trưởng', 'Vắng mặt'));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu miễn trừ' }));
    await waitFor(() => expect(updatePenaltyExemptions).toHaveBeenCalledWith({
        titles: [{ leadershipTitle: 'HIEU_TRUONG', ruleCodes: ALL }, { leadershipTitle: 'PHO_HIEU_TRUONG', ruleCodes: ['LATE', 'LEFT_EARLY', 'OTHER'] }],
        users: [{ userId: 'u1', ruleCodes: ['LATE'] }],
    }));
    expect(await screen.findByText('Đã lưu, điểm các cuộc họp đã qua được tính lại')).toBeInTheDocument();
});

test('thêm người (mặc định miễn hết) và bỏ người cũ', async () => {
    await open();
    fireEvent.focus(screen.getByRole('combobox'));
    expect(screen.queryByRole('option', { name: /Nguyễn A/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: /Phạm C/ }));
    fireEvent.click(within(screen.getByText('Nguyễn A').closest('tr')).getByRole('button', { name: 'Bỏ miễn trừ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu miễn trừ' }));
    await waitFor(() => expect(updatePenaltyExemptions).toHaveBeenCalledWith(expect.objectContaining({ users: [{ userId: 'u2', ruleCodes: ALL }] })));
});

test('lưu lỗi thì báo và giữ phần đang sửa', async () => {
    updatePenaltyExemptions.mockRejectedValue(new Error('Mất kết nối'));
    await open();
    fireEvent.click(box('Hiệu trưởng', 'Đi trễ'));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu miễn trừ' }));
    expect(await screen.findByText('Mất kết nối')).toBeInTheDocument();
    expect(box('Hiệu trưởng', 'Đi trễ')).not.toBeChecked();
});
