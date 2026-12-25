// Test render thay cho bước kiểm tra tay của các màn Khách nội bộ (S3–S7).
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { resetState } from '../../../mocks/visitorReport/store';
import VisitorManagement from './VisitorManagement';
import VisitorDesk from './VisitorDesk';
import MyVisitors from './MyVisitors';
import VisitorHistory from './VisitorHistory';
import VisitorStats from './VisitorStats';

jest.mock('../../../config/featureFlags', () => ({ VISITOR_MOCK_ENABLED: true, REPORT_MOCK_ENABLED: true, ANY_DEMO_DATA: true }));

jest.mock('recharts', () => ({
    ...jest.requireActual('recharts'),
    ResponsiveContainer: () => <div data-testid="chart" />,
}));

const renderAt = (path, routes) => render(
    <MemoryRouter initialEntries={[path]}>
        <Routes>{routes}</Routes>
    </MemoryRouter>,
);
const cardCount = (name) => Number(screen.getByRole('button', { name }).textContent.replace(/\D/g, ''));
const dataRows = () => screen.getAllByRole('row').slice(1);

beforeEach(() => resetState());

describe('VisitorManagement', () => {
    const route = <Route path="/business-admin/visitors" element={<VisitorManagement />} />;

    test('hiện tối đa 4 card và trạng thái còn lại ở Khác vẫn lọc được', async () => {
        renderAt('/business-admin/visitors', route);
        await screen.findByRole('button', { name: /Chờ duyệt/ });
        expect(document.querySelectorAll('[data-stat-card="standard"]')).toHaveLength(4);
        const otherStatuses = screen.getByRole('group', { name: 'Khác' });
        const rejectedStatus = within(otherStatuses).getByRole('button', { name: /Từ chối/ });
        expect(within(otherStatuses).getByRole('button', { name: /Hết hạn/ })).toBeInTheDocument();
        expect(within(otherStatuses).getByRole('button', { name: /Đã hủy/ })).toBeInTheDocument();
        expect(within(otherStatuses).getByRole('button', { name: /Đã thu hồi/ })).toBeInTheDocument();
        expect(within(otherStatuses).getByRole('button', { name: /Chưa ghi nhận giờ ra/ })).toBeInTheDocument();
        fireEvent.click(rejectedStatus);
        expect(rejectedStatus).toHaveAttribute('aria-pressed', 'true');
        await waitFor(() => {
            expect(dataRows().length).toBeGreaterThan(0);
            expect(dataRows().every((row) => within(row).queryByText('Từ chối'))).toBe(true);
        });
    });

    test('admin có thể mở duyệt nhanh và xử lý lượt khách chờ duyệt', async () => {
        renderAt('/business-admin/visitors', route);
        await waitFor(() => expect(cardCount(/Chờ duyệt/)).toBeGreaterThanOrEqual(3));
        await waitFor(() => expect(dataRows().length).toBeGreaterThan(0));
        expect(screen.getAllByRole('button', { name: 'Duyệt' }).length).toBeGreaterThan(0);
        fireEvent.click(within(dataRows()[0]).getAllByRole('cell')[0]);
        const drawer = await screen.findByRole('dialog', { name: 'Chi tiết lượt khách' });
        expect(await within(drawer).findByText('Quyền ra vào')).toBeInTheDocument();
        expect(within(drawer).getByRole('button', { name: 'Duyệt' })).toBeInTheDocument();
        expect(within(drawer).getByRole('button', { name: 'Từ chối' })).toBeInTheDocument();
    });

    test('ngăn chi tiết: gia hạn lùi giờ bị chặn', async () => {
        renderAt('/business-admin/visitors', route);
        await waitFor(() => expect(cardCount(/Đã duyệt/)).toBeGreaterThan(0));
        fireEvent.click(screen.getByRole('button', { name: /Đã duyệt/ }));
        expect(screen.getByRole('button', { name: /Đã duyệt/ })).toHaveAttribute('aria-pressed', 'true');
        await waitFor(() => expect(within(dataRows()[0]).queryByText('Chờ duyệt')).not.toBeInTheDocument());
        fireEvent.click(within(dataRows()[0]).getAllByRole('cell')[0]);
        const drawer = await screen.findByRole('dialog', { name: 'Chi tiết lượt khách' });
        fireEvent.click(await within(drawer).findByRole('button', { name: 'Gia hạn' }));
        fireEvent.change(within(drawer).getByLabelText('Hiệu lực mới đến'), { target: { value: '2020-01-01T08:00' } });
        fireEvent.click(within(drawer).getByRole('button', { name: 'Xác nhận gia hạn' }));
        expect(await within(drawer).findByRole('alert')).toHaveTextContent('Thời điểm gia hạn phải sau hiệu lực hiện tại');
    });

    test('tìm kiếm không có kết quả hiện trạng thái rỗng', async () => {
        renderAt('/business-admin/visitors', route);
        await waitFor(() => expect(dataRows().length).toBeGreaterThan(0));
        fireEvent.change(screen.getByLabelText('Tìm kiếm'), { target: { value: 'zzz không có ai' } });
        expect(await screen.findByText('Không có lượt khách nào phù hợp')).toBeInTheDocument();
    });
});

describe('VisitorDesk', () => {
    const route = <Route path="/business-admin/visitors/desk" element={<VisitorDesk />} />;
    const kpi = (id) => Number(screen.getByTestId(`desk-kpi-${id}`).textContent);
    const queue = () => screen.getByRole('list', { name: 'Danh sách khách' });
    const openItem = (pattern) => {
        const item = within(queue()).getAllByRole('listitem').find((li) => within(li).queryByText(pattern));
        fireEvent.click(within(item).getByRole('button', { name: 'Chi tiết' }));
    };

    test('bốn card lọc đúng số lượt khách, bỏ lọc và đặt lại phân trang', async () => {
        renderAt('/business-admin/visitors/desk', route);
        await screen.findByText(/Khách ngày .+ \(\d+\)/);
        const listRegion = within(screen.getByRole('region', { name: 'Danh sách khách theo bộ lọc' }));
        for (const [key, name] of [['expected', /^Dự kiến /], ['arrived', 'Đã đến'], ['onSite', 'Đang trong khuôn viên'], ['overstay', 'Quá giờ']]) {
            const card = screen.getByRole('button', { name });
            const total = kpi(key);
            fireEvent.click(card);
            expect(card).toHaveAttribute('aria-pressed', 'true');
            expect(listRegion.getByRole('heading', { level: 3 })).toHaveTextContent(`(${total})`);
            if (total) expect(within(queue()).getAllByRole('listitem')).toHaveLength(Math.min(10, total));
            else expect(listRegion.getByText('Không có lượt khách phù hợp với bộ lọc.')).toBeInTheDocument();
            fireEvent.click(card);
            expect(card).toHaveAttribute('aria-pressed', 'false');
        }
        const expected = screen.getByRole('button', { name: /^Dự kiến / });
        fireEvent.click(expected);
        fireEvent.click(listRegion.getByRole('button', { name: 'Sau', exact: true }));
        expect(listRegion.getByText(new RegExp(`Hiển thị 11–.* / ${kpi('expected')} lượt khách`))).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Đang trong khuôn viên', exact: true }));
        if (kpi('onSite') > 10) expect(listRegion.getByText(new RegExp(`Hiển thị 1–.* / ${kpi('onSite')} lượt khách`))).toBeInTheDocument();
        else expect(listRegion.queryByRole('navigation', { name: 'Phân trang' })).not.toBeInTheDocument();
    });

    test('lọc theo tháng, nhập khoảng tùy chọn và kiểm tra ngày không hợp lệ', async () => {
        renderAt('/business-admin/visitors/desk', route);
        await screen.findByText(/Khách ngày .+ \(\d+\)/);
        const daily = kpi('expected');
        fireEvent.click(screen.getByRole('button', { name: 'Tháng', exact: true }));
        expect(screen.getByLabelText('Từ ngày').value).toMatch(/^01\//);
        await screen.findByText(/Khách từ .+ đến .+ \(\d+\)/);
        await waitFor(() => expect(kpi('expected')).toBeGreaterThanOrEqual(daily));
        fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2020-01-01' } });
        fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2020-01-02' } });
        expect(screen.getByRole('button', { name: 'Tùy chọn', exact: true })).toHaveAttribute('aria-pressed', 'true');
        await waitFor(() => expect(kpi('expected')).toBe(0));
        fireEvent.click(screen.getByRole('button', { name: /^Dự kiến / }));
        expect(screen.getByText('Không có lượt khách phù hợp với bộ lọc.')).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2021-01-01' } });
        expect(await screen.findByText(/ngày bắt đầu không được sau ngày kết thúc/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Hôm nay', exact: true }));
        await waitFor(() => expect(kpi('expected')).toBe(daily));
    });

    test('hiện danh sách khách theo ngày, không có lối mở màn hình cổng', async () => {
        renderAt('/business-admin/visitors/desk', route);
        expect(await screen.findByText(/Khách ngày .+ \(\d+\)/)).toBeInTheDocument();
        expect(kpi('expected')).toBeGreaterThanOrEqual(13);
        expect(within(queue()).getByText('Phải rời khuôn viên')).toBeInTheDocument();
        expect(within(queue()).getAllByText('Quá giờ').length).toBeGreaterThan(0);
        expect(within(queue()).getAllByText(/Chưa có ảnh/).length).toBeGreaterThan(0);
        expect(screen.queryByRole('button', { name: 'Khách đến đúng hẹn' })).not.toBeInTheDocument();
        expect(screen.getByText(/camera tại cổng tự cho vào/)).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /Mở màn hình cổng/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Mô phỏng tại cổng' })).not.toBeInTheDocument();
    });

    test('khách phải rời: xác nhận đã rời thì ra khỏi hàng cần xử lý', async () => {
        renderAt('/business-admin/visitors/desk', route);
        await screen.findByText(/Khách ngày .+ \(\d+\)/);
        const onSite = kpi('onSite');
        openItem('Phải rời khuôn viên');
        const drawer = await screen.findByRole('dialog', { name: 'Chi tiết lượt khách' });
        expect(await within(drawer).findByText(/Khách phải rời khuôn viên/)).toBeInTheDocument();
        expect(within(drawer).getByText('Lần cuối camera thấy')).toBeInTheDocument();
        fireEvent.click(within(drawer).getByRole('button', { name: 'Xác nhận khách đã rời' }));
        expect(await within(drawer).findByText('Bị thu hồi quyền')).toBeInTheDocument();
        await waitFor(() => expect(within(queue()).queryByText('Phải rời khuôn viên')).not.toBeInTheDocument());
        expect(kpi('onSite')).toBe(onSite - 1);
    });

    test('khách quá giờ: đóng lượt thủ công bắt buộc lý do; không tìm thấy thì thành chưa ghi nhận giờ ra', async () => {
        renderAt('/business-admin/visitors/desk', route);
        await screen.findByText(/Khách ngày .+ \(\d+\)/);
        openItem('Quá giờ');
        const drawer = await screen.findByRole('dialog', { name: 'Chi tiết lượt khách' });
        fireEvent.click(await within(drawer).findByRole('button', { name: 'Đóng lượt thủ công' }));
        fireEvent.click(within(drawer).getByRole('button', { name: 'Xác nhận đóng lượt' }));
        expect(await within(drawer).findByRole('alert')).toHaveTextContent('Vui lòng chọn lý do đóng lượt');
        fireEvent.click(within(drawer).getByLabelText('Không tìm thấy khách, báo bảo vệ'));
        fireEvent.click(within(drawer).getByRole('button', { name: 'Xác nhận đóng lượt' }));
        expect(await within(drawer).findByRole('alert')).toHaveTextContent('Vui lòng ghi chú đã tìm khách ở đâu');
        fireEvent.change(within(drawer).getByLabelText('Ghi chú'), { target: { value: 'Đã tìm ở Tòa A1 và nhà xe' } });
        fireEvent.click(within(drawer).getByRole('button', { name: 'Xác nhận đóng lượt' }));
        expect(await within(drawer).findByText('Đã báo bảo vệ')).toBeInTheDocument();
        await waitFor(() => expect(within(drawer).queryByRole('button', { name: 'Xác nhận đóng lượt' })).not.toBeInTheDocument());
    });

    test('khách đã rời nhưng camera không ghi nhận: nhập giờ ra ước tính', async () => {
        renderAt('/business-admin/visitors/desk', route);
        await screen.findByText(/Khách ngày .+ \(\d+\)/);
        openItem('Quá giờ');
        const drawer = await screen.findByRole('dialog', { name: 'Chi tiết lượt khách' });
        fireEvent.click(await within(drawer).findByRole('button', { name: 'Đóng lượt thủ công' }));
        fireEvent.click(within(drawer).getByLabelText('Khách đã rời, camera không ghi nhận'));
        fireEvent.change(within(drawer).getByLabelText('Giờ ra ước tính'), { target: { value: '2020-01-01T08:00' } });
        fireEvent.click(within(drawer).getByRole('button', { name: 'Xác nhận đóng lượt' }));
        expect(await within(drawer).findByRole('alert')).toHaveTextContent('Giờ ra phải sau giờ vào và không ở tương lai');
    });

    test('thẻ mã QR đăng ký: có địa chỉ trang đăng ký và nút in', async () => {
        renderAt('/business-admin/visitors/desk', route);
        await screen.findByText(/Khách ngày .+ \(\d+\)/);
        fireEvent.click(screen.getByRole('button', { name: /Mã QR đăng ký/ }));
        const modal = screen.getByRole('dialog', { name: 'Mã QR đăng ký khách' });
        expect(within(modal).getByText(/\/visitor\/register$/)).toBeInTheDocument();
        expect(within(modal).getByRole('button', { name: /In mã QR/ })).toBeInTheDocument();
    });

    test('đăng ký khách vãng lai mở form có chụp ảnh và ô đồng ý', async () => {
        renderAt('/business-admin/visitors/desk', route);
        await screen.findByText(/Khách ngày .+ \(\d+\)/);
        fireEvent.click(screen.getByRole('button', { name: /Đăng ký khách vãng lai/ }));
        const modal = screen.getByRole('dialog', { name: 'Đăng ký khách vãng lai' });
        expect(within(modal).getByLabelText(/Người cần gặp/)).toBeInTheDocument();
        expect(within(modal).getByText('Tải ảnh lên')).toBeInTheDocument();
        fireEvent.click(within(modal).getByRole('button', { name: 'Đăng ký và cấp quyền' }));
        expect(await within(modal).findByRole('alert')).toHaveTextContent('Vui lòng nhập họ tên khách');
    });
});

describe('MyVisitors', () => {
    const route = <Route path="/employee/my-visitors" element={<MyVisitors />} />;
    const count = (id) => Number(screen.getByTestId(`my-${id}-count`).textContent);

    test('duyệt khách xin gặp mình: chuyển từ cần duyệt sang sắp đến', async () => {
        renderAt('/employee/my-visitors', route);
        const approveButtons = await screen.findAllByRole('button', { name: 'Duyệt' });
        const pending = count('pending');
        const upcoming = count('upcoming');
        expect(pending).toBeGreaterThanOrEqual(2);
        fireEvent.click(approveButtons[0]);
        const drawer = await screen.findByRole('dialog', { name: 'Chi tiết lượt khách' });
        fireEvent.click(await within(drawer).findByRole('button', { name: 'Duyệt' }));
        await waitFor(() => expect(count('pending')).toBe(pending - 1));
        expect(count('upcoming')).toBe(upcoming + 1);
    });

    test('có thông báo cho người được gặp và đánh dấu đã đọc được', async () => {
        renderAt('/employee/my-visitors', route);
        await screen.findAllByRole('button', { name: 'Duyệt' });
        expect(screen.getAllByText(/xin gặp bạn, đang chờ duyệt/).length).toBeGreaterThanOrEqual(2);
        expect(Number(screen.getByTestId('my-unread-count').textContent)).toBeGreaterThanOrEqual(2);
        fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã đọc' }));
        await waitFor(() => expect(Number(screen.getByTestId('my-unread-count').textContent)).toBe(0));
    });

    test('sao chép link đăng ký: link chọn sẵn mình là người cần gặp', async () => {
        renderAt('/employee/my-visitors', route);
        await screen.findAllByRole('button', { name: 'Duyệt' });
        fireEvent.click(screen.getByRole('button', { name: /Sao chép link đăng ký/ }));
        expect(await screen.findByText(/\/visitor\/register\?host=host-me$/)).toBeInTheDocument();
    });

    test('mời khách: không cần chọn người gặp, khách chưa có ảnh', async () => {
        renderAt('/employee/my-visitors', route);
        await screen.findAllByRole('button', { name: 'Duyệt' });
        const upcoming = count('upcoming');
        fireEvent.click(screen.getByRole('button', { name: /Mời khách/ }));
        const modal = screen.getByRole('dialog', { name: 'Mời khách đến làm việc' });
        expect(within(modal).queryByLabelText(/Người cần gặp/)).not.toBeInTheDocument();
        fireEvent.change(within(modal).getByLabelText(/Họ tên khách/), { target: { value: 'Lê Văn Mời' } });
        fireEvent.change(within(modal).getByLabelText(/Số điện thoại/), { target: { value: '0987654321' } });
        fireEvent.change(within(modal).getByLabelText(/Mục đích/), { target: { value: 'Hợp tác doanh nghiệp' } });
        fireEvent.click(within(modal).getByRole('button', { name: 'Gửi lời mời' }));
        expect(await screen.findByText(/Đã mời Lê Văn Mời · VS-\d{6}-\d{4}/)).toBeInTheDocument();
        expect(screen.getByText(/bảo vệ sẽ chụp khi khách đến/)).toBeInTheDocument();
        await waitFor(() => expect(count('upcoming')).toBe(upcoming + 1));
    });
});

describe('VisitorHistory', () => {
    const route = <Route path="/business-admin/visitors/history" element={<VisitorHistory />} />;

    test.each(['system-admin', 'business-admin'])('%s dùng 10 dòng cố định và chuyển trang', async (area) => {
        const path = `/${area}/visitors/history`;
        renderAt(path, <Route path={path} element={<VisitorHistory />} />);
        await screen.findByText(/^Hiển thị \d+–\d+ \/ \d+ lượt khách$/);
        expect(screen.queryByRole('combobox', { name: 'Số dòng/trang' })).not.toBeInTheDocument();
        await screen.findByText(/^Hiển thị 1–10 \/ \d+ lượt khách$/);
        fireEvent.click(screen.getByRole('button', { name: 'Sau', exact: true }));
        await screen.findByText(/^Hiển thị 11–\d+ \/ \d+ lượt khách$/);
        fireEvent.click(screen.getByRole('button', { name: 'Trước', exact: true }));
        await screen.findByText(/^Hiển thị 1–10 \/ \d+ lượt khách$/);
        expect(screen.getByRole('button', { name: 'Trước', exact: true })).toBeDisabled();
    });

    test.each(['system-admin', 'business-admin'])('%s dùng cùng bộ lọc và hộp xuất báo cáo', async (area) => {
        localStorage.setItem('user', JSON.stringify({ permissions: ['report.center.export'] }));
        const path = `/${area}/visitors/history`;
        renderAt(path, <Route path={path} element={<VisitorHistory />} />);
        await screen.findByText(/^Hiển thị \d+–\d+ \/ \d+ lượt khách$/);
        ['Tìm kiếm', 'Đơn vị tiếp', 'Từ ngày', 'Đến ngày'].forEach(label => {
            expect(screen.getByLabelText(label)).toBeInTheDocument();
        });
        expect(screen.queryByRole('button', { name: 'Xuất Excel' })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Xuất báo cáo' }));
        const dialog = await screen.findByRole('dialog', { name: 'Xuất báo cáo' });
        const formats = within(dialog).getByRole('radiogroup', { name: 'Định dạng file' });
        ['Excel', 'PDF', 'Word'].forEach(name => expect(within(formats).getByRole('radio', { name })).toBeInTheDocument());
        expect(within(dialog).getByText('Bản thường', { exact: false })).toBeInTheDocument();
        expect(within(dialog).getByText('Bản quy chuẩn', { exact: false })).toBeInTheDocument();
        localStorage.removeItem('user');
    });

    test('tra theo tên khách và xem các lượt của một khách', async () => {
        renderAt('/business-admin/visitors/history', route);
        expect(await screen.findByText(/^Hiển thị \d+–\d+ \/ \d+ lượt khách$/)).toBeInTheDocument();
        const first = screen.getAllByRole('button', { name: /^Xem các lượt của / })[0];
        const name = first.textContent;
        fireEvent.change(screen.getByLabelText('Tìm kiếm'), { target: { value: name } });
        await waitFor(() => {
            const buttons = screen.getAllByRole('button', { name: /^Xem các lượt của / });
            expect(buttons.every((b) => b.textContent === name)).toBe(true);
        });
        fireEvent.click(screen.getAllByRole('button', { name: /^Xem các lượt của / })[0]);
        const panel = await screen.findByRole('dialog', { name: `Các lượt của ${name}` });
        expect(within(panel).getByText(/Tổng số lượt/)).toBeInTheDocument();
    });

    test('khoảng ngày không có khách hiện trạng thái rỗng', async () => {
        renderAt('/business-admin/visitors/history', route);
        await screen.findByText(/^Hiển thị \d+–\d+ \/ \d+ lượt khách$/);
        fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2020-01-01' } });
        fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2020-01-07' } });
        expect(await screen.findByText('Không có lượt khách nào trong khoảng đã chọn')).toBeInTheDocument();
        expect(screen.queryByText('Hiển thị 0–0 / 0 lượt khách')).not.toBeInTheDocument();
        expect(screen.queryByRole('navigation', { name: 'Phân trang' })).not.toBeInTheDocument();
    });
});

describe('VisitorStats', () => {
    const route = <Route path="/business-admin/visitors/stats" element={<VisitorStats />} />;

    test('hiện 4 KPI chính, KPI còn lại ở hàng Khác, 5 biểu đồ và liên kết sang báo cáo khách', async () => {
        renderAt('/business-admin/visitors/stats', route);
        expect(await screen.findByText('Khách duy nhất')).toBeInTheDocument();
        ['Tổng lượt', 'Lưu trú TB', 'Lượt quá giờ'].forEach((label) => expect(screen.getByText(label)).toBeInTheDocument());
        ['Tổng lượt', 'Khách duy nhất', 'Lưu trú TB', 'Lượt quá giờ'].forEach((label) => {
            expect(screen.getByRole('group', { name: label }).querySelector('svg')).toBeInTheDocument();
        });
        const otherKpis = screen.getByRole('group', { name: 'Khác' });
        expect(within(otherKpis).getByText('Tỷ lệ không đến')).toBeInTheDocument();
        expect(screen.getAllByTestId('chart')).toHaveLength(5);
        expect(screen.getByRole('link', { name: /Mở báo cáo để xuất/ })).toHaveAttribute('href', '/business-admin/reports/visitor');
    });
});
