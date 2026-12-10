jest.mock('../../config/featureFlags', () => ({ VISITOR_MOCK_ENABLED: true, REPORT_MOCK_ENABLED: true, ANY_DEMO_DATA: true }));

// Test render thay cho bước kiểm tra tay của các trang công khai (S1, S2).
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { resetState } from '../../mocks/visitorReport/store';
import VisitorRegister from './VisitorRegister';
import VisitorStatus from './VisitorStatus';
import VisitorGate from './VisitorGate';
import * as visitorService from '../../service/visitorService';

jest.mock('../../components/biometric/faceScan/FaceScanner', () => ({
    __esModule: true,
    default: ({ onComplete, onCancel }) => <div>
        <button onClick={() => onComplete(Object.fromEntries(['front', 'left', 'right', 'up', 'down'].map(pose => [pose, { blob: new Blob(['face'], { type: 'image/jpeg' }) }])))}>Hoàn tất quét 5 góc</button>
        <button onClick={onCancel}>Hủy quét</button>
    </div>,
}));

const renderAt = (path, routes) => render(
    <MemoryRouter initialEntries={[path]}>
        <Routes>{routes}</Routes>
    </MemoryRouter>,
);
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const next = () => fireEvent.click(screen.getByText('Tiếp tục'));

beforeEach(() => resetState());

describe('VisitorRegister', () => {
    const route = <Route path="/visitor/register" element={<VisitorRegister />} />;

    test('có nút quay lại trang đăng nhập', () => {
        renderAt('/visitor/register', route);
        // Link trên cùng + nút dưới form ở bước đầu — cả hai về trang đăng nhập.
        const links = screen.getAllByRole('link', { name: 'Quay lại đăng nhập' });
        expect(links).toHaveLength(2);
        links.forEach((link) => expect(link).toHaveAttribute('href', '/login'));
    });

    test('sang bước sau: nút dưới form thành "Quay lại" bước trước', () => {
        renderAt('/visitor/register', route);
        type(/Họ tên/, 'Trần Thị Demo');
        type(/Số điện thoại/, '0912345678');
        type(/Email/, 'demo@example.com');
        next();
        expect(screen.getAllByRole('link', { name: 'Quay lại đăng nhập' })).toHaveLength(1);
        fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
        expect(screen.getByLabelText(/Họ tên/)).toHaveValue('Trần Thị Demo');
    });

    test('bấm Tiếp tục khi trống: báo lỗi mọi ô bắt buộc cùng lúc, ngay dưới từng ô', () => {
        renderAt('/visitor/register', route);
        next();
        expect(screen.getByText('Vui lòng nhập họ tên khách')).toBeInTheDocument();
        expect(screen.getByText('Vui lòng nhập số điện thoại')).toBeInTheDocument();
        expect(screen.getByText('Vui lòng nhập email để nhận kết quả duyệt')).toBeInTheDocument();
        expect(screen.getByLabelText(/Số điện thoại/)).toHaveAttribute('aria-invalid', 'true');
        expect(screen.getByLabelText(/Email/)).toBeInTheDocument(); // vẫn ở bước 1, chưa sang bước sau
    });

    test('báo lỗi ngay khi rời ô, không cần bấm Tiếp tục; sửa đúng thì lỗi mất', () => {
        renderAt('/visitor/register', route);
        type(/Số điện thoại/, 'đâ');
        expect(screen.queryByText(/Số điện thoại không hợp lệ/)).not.toBeInTheDocument(); // đang gõ: chưa làm phiền
        fireEvent.blur(screen.getByLabelText(/Số điện thoại/));
        expect(screen.getByText(/Số điện thoại không hợp lệ/)).toBeInTheDocument();
        type(/Email/, 'ádad');
        fireEvent.blur(screen.getByLabelText(/Email/));
        // Cả hai lỗi cùng hiện — không phải sửa xong ô này mới biết ô kia sai.
        expect(screen.getByText(/Số điện thoại không hợp lệ/)).toBeInTheDocument();
        expect(screen.getByText(/Email không đúng định dạng/)).toBeInTheDocument();
        type(/Số điện thoại/, '0912345678');
        expect(screen.queryByText(/Số điện thoại không hợp lệ/)).not.toBeInTheDocument();
        expect(screen.getByLabelText(/Số điện thoại/)).toHaveAttribute('aria-invalid', 'false');
    });

    test('link mời có ?host=: người cần gặp được chọn sẵn', async () => {
        renderAt('/visitor/register?host=host-me', route);
        type(/Họ tên/, 'Trần Thị Demo');
        type(/Số điện thoại/, '0912345678');
        type(/Email/, 'demo@example.com');
        next();
        expect(await screen.findByText('Tài khoản đang đăng nhập')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Chọn người khác' })).toBeInTheDocument();
    });

    test('đi hết 4 bước, quét đủ 5 góc rồi nhận mã lượt và QR', async () => {
        renderAt('/visitor/register', route);
        type(/Họ tên/, 'Trần Thị Demo');
        type(/Số điện thoại/, '0912345678');
        type(/Email/, 'demo@example.com');
        next();

        next();
        expect(screen.getByText('Vui lòng chọn người cần gặp')).toBeInTheDocument();
        expect(screen.getByText('Vui lòng chọn mục đích')).toBeInTheDocument();
        fireEvent.focus(screen.getByLabelText(/Người cần gặp/));
        type(/Người cần gặp/, 'Tài khoản');
        fireEvent.click(await screen.findByText('Tài khoản đang đăng nhập'));
        type(/Mục đích/, 'Làm việc với đơn vị');
        next();

        next();
        expect(screen.getByRole('alert')).toHaveTextContent('Cần đồng ý xử lý dữ liệu sinh trắc để tiếp tục');
        expect(screen.queryByText('Tải ảnh lên')).not.toBeInTheDocument();
        expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
        fireEvent.click(screen.getByText('Bắt đầu quét khuôn mặt'));
        await screen.findByRole('checkbox');
        expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bắt đầu quét khuôn mặt', exact: true })).toBeDisabled();
        fireEvent.click(screen.getByLabelText(/Tôi đã đọc/));
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bắt đầu quét khuôn mặt', exact: true }));
        fireEvent.click(await screen.findByText('Hoàn tất quét 5 góc'));
        expect(await screen.findByAltText('Ảnh khuôn mặt đã chụp')).toBeInTheDocument();
        next();

        expect(screen.getByText('Trần Thị Demo')).toBeInTheDocument();
        fireEvent.click(screen.getByText('Gửi đăng ký'));
        const code = await screen.findByText(/^VS-\d{6}-\d{4}$/);
        expect(screen.getByText('Chờ duyệt')).toBeInTheDocument();
        expect(screen.getByText(/demo@example.com/)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Tra cứu trạng thái' })).toHaveAttribute('href', `/visitor/status/${code.textContent}`);
    });

    test('khách quay lại xác thực qua Zalo OA rồi mới tiếp tục đăng ký', async () => {
        const existing = await visitorService.createPublicRegistration({
            visitor: { fullName: 'Khách Đã Đăng Ký', idNumber: '001099000333', phone: '0912345678', email: 'returning@example.com', organization: 'Công ty Demo', plateNumber: '', photo: 'data:image/png;base64,AAAA' },
            hostId: 'host-me',
            purpose: 'Làm việc với đơn vị',
            companions: 0,
            scheduledFrom: new Date(Date.now() + 3600000).toISOString(),
            scheduledTo: new Date(Date.now() + 3 * 3600000).toISOString(),
            consent: true,
        });

        renderAt('/visitor/register', route);
        fireEvent.click(screen.getByRole('tab', { name: 'Khách đã đăng ký' }));
        fireEvent.change(screen.getByLabelText(/Số điện thoại hoặc email/), { target: { value: existing.data.visitor.phone } });
        fireEvent.click(screen.getByRole('button', { name: 'Gửi xác thực qua Zalo OA' }));
        expect(await screen.findByText(/Mã xác thực đã được gửi qua Zalo OA/)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText(/Mã xác thực Zalo OA/), { target: { value: '123456' } });
        fireEvent.click(screen.getByRole('button', { name: 'Xác thực và tiếp tục' }));
        expect(await screen.findByText('Chuyến thăm')).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Khách đã đăng ký' })).toHaveAttribute('aria-selected', 'true');
    });
});

describe('VisitorStatus', () => {
    const routes = (
        <>
            <Route path="/visitor/status" element={<VisitorStatus />} />
            <Route path="/visitor/status/:code" element={<VisitorStatus />} />
        </>
    );
    const register = async () => {
        const res = await visitorService.createPublicRegistration({
            visitor: { fullName: 'Phạm Thị Tra Cứu', idNumber: '001099000222', phone: '0911222333', email: 'tracuu@example.com', organization: 'Công ty CP MISA', plateNumber: '', photo: 'data:image/png;base64,AAAA' },
            hostId: 'host-me',
            purpose: 'Làm việc với đơn vị',
            companions: 0,
            scheduledFrom: new Date(Date.now() + 3600000).toISOString(),
            scheduledTo: new Date(Date.now() + 3 * 3600000).toISOString(),
            consent: true,
        });
        return res.data;
    };

    test('có nút quay lại trang đăng nhập', () => {
        renderAt('/visitor/status', routes);
        expect(screen.getByRole('link', { name: 'Quay lại đăng nhập' })).toHaveAttribute('href', '/login');
    });

    test('đang chờ duyệt: hiện trạng thái, không lộ dữ liệu cá nhân', async () => {
        const visit = await register();
        renderAt(`/visitor/status/${visit.code}`, routes);
        expect(await screen.findByText('Phạm Thị Tra Cứu')).toBeInTheDocument();
        expect(screen.getAllByText('Chờ duyệt').length).toBeGreaterThan(0);
        expect(screen.queryByText(/0911222333/)).not.toBeInTheDocument();
        expect(screen.queryByText(/tracuu@example.com/)).not.toBeInTheDocument();
        expect(screen.queryByText(/001099000222/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Hiệu lực từ/)).not.toBeInTheDocument();
    });

    test('đã duyệt: hiện khung giờ và khu vực được cấp', async () => {
        const visit = await register();
        await visitorService.approveVisit(visit.id, {});
        renderAt(`/visitor/status/${visit.code}`, routes);
        expect(await screen.findByText(/Hiệu lực từ/)).toBeInTheDocument();
        expect(screen.getByText('Cổng chính')).toBeInTheDocument();
    });

    test('bị từ chối: hiện lý do', async () => {
        const visit = await register();
        await visitorService.rejectVisit(visit.id, { reason: 'Trùng lịch công tác' });
        renderAt(`/visitor/status/${visit.code}`, routes);
        expect(await screen.findByText(/Trùng lịch công tác/)).toBeInTheDocument();
    });

    test('mã sai: trang không tìm thấy có nút đăng ký mới', async () => {
        renderAt('/visitor/status/VS-000000-0000', routes);
        expect(await screen.findByText('Không tìm thấy lượt đăng ký với mã này')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Đăng ký mới' })).toHaveAttribute('href', '/visitor/register');
    });

    test('nhập mã rồi tra cứu', async () => {
        const visit = await register();
        renderAt('/visitor/status', routes);
        fireEvent.change(screen.getByLabelText('Mã lượt khách'), { target: { value: visit.code.toLowerCase() } });
        fireEvent.click(screen.getByRole('button', { name: 'Tra cứu' }));
        expect(await screen.findByText('Phạm Thị Tra Cứu')).toBeInTheDocument();
    });
});

describe('VisitorGate (màn hình cổng mô phỏng)', () => {
    const route = <Route path="/visitor/gate" element={<VisitorGate />} />;
    const HOUR = 3600000;
    const approvedVisit = async () => {
        const res = await visitorService.createVisit({
            channel: 'walk_in',
            visitor: { fullName: 'Vũ Văn Cổng', idNumber: '', phone: '0933444555', email: '', organization: 'Viettel Solutions', plateNumber: '', photo: 'data:image/png;base64,AAAA' },
            hostId: 'host-me',
            purpose: 'Làm việc với đơn vị',
            companions: 0,
            scheduledFrom: new Date(Date.now() + HOUR).toISOString(),
            scheduledTo: new Date(Date.now() + 3 * HOUR).toISOString(),
            consent: true,
        });
        return res.data;
    };
    const scan = () => fireEvent.click(screen.getByRole('button', { name: 'Quét khuôn mặt' }));

    test('mã trên URL được điền sẵn; khách hợp lệ được cho vào và báo người được gặp', async () => {
        const visit = await approvedVisit();
        renderAt(`/visitor/gate?code=${visit.code}`, route);
        expect(screen.getByLabelText('Mã lượt khách')).toHaveValue(visit.code);
        expect(screen.getByText(/so khớp khuôn mặt là giả lập/)).toBeInTheDocument();
        scan();
        expect(await screen.findByText('Cho phép vào')).toBeInTheDocument();
        expect(screen.getByText(/Vũ Văn Cổng/)).toBeInTheDocument();
        expect(screen.getByText(/Đã báo Tài khoản đang đăng nhập/)).toBeInTheDocument();
    });

    test('đến ngoài khung giờ: từ chối kèm lý do', async () => {
        const visit = await approvedVisit();
        renderAt(`/visitor/gate?code=${visit.code}`, route);
        fireEvent.change(screen.getByLabelText('Tình huống'), { target: { value: 'outside_window' } });
        scan();
        expect(await screen.findByText('Từ chối')).toBeInTheDocument();
        expect(screen.getByText('Ngoài khung giờ được cấp')).toBeInTheDocument();
    });

    test('độ khớp thấp: mời đến chốt bảo vệ', async () => {
        const visit = await approvedVisit();
        renderAt(`/visitor/gate?code=${visit.code}`, route);
        fireEvent.change(screen.getByLabelText('Tình huống'), { target: { value: 'low_score' } });
        scan();
        expect(await screen.findByText('Vui lòng đến chốt bảo vệ')).toBeInTheDocument();
        expect(screen.getByText('71%')).toBeInTheDocument();
    });

    test('chiều ra: ghi nhận khách ra, kể cả khi đã bị thu hồi quyền', async () => {
        const visit = await approvedVisit();
        await visitorService.verifyFaceAtGate(visit.id, { zoneId: 'zone-gate-main', scenario: 'normal' });
        await visitorService.revokeVisit(visit.id, { reason: 'Vi phạm nội quy' });
        renderAt(`/visitor/gate?code=${visit.code}`, route);
        scan();
        expect(await screen.findByText('Quyền ra vào đã bị thu hồi')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Chiều ra' }));
        scan();
        expect(await screen.findByText('Đã ghi nhận khách ra')).toBeInTheDocument();
    });

    test('mã sai hoặc bỏ trống: báo lỗi rõ ràng', async () => {
        renderAt('/visitor/gate', route);
        scan();
        expect(await screen.findByText('Vui lòng nhập hoặc quét mã lượt khách')).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText('Mã lượt khách'), { target: { value: 'VS-000000-0000' } });
        scan();
        expect(await screen.findByText('Không tìm thấy lượt khách với mã này')).toBeInTheDocument();
    });

    test('có lối đăng ký cho khách chưa đăng ký', () => {
        renderAt('/visitor/gate', route);
        expect(screen.getByText(/Chưa đăng ký\?/)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Đăng ký tại đây/ })).toHaveAttribute('href', '/visitor/register');
    });
});
