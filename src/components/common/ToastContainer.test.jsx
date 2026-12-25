import { act, fireEvent, render, screen } from '@testing-library/react';
import toast from '../../utils/toast';
import ToastContainer from './ToastContainer';

// jsdom không chạy hoạt ảnh nên hộp đã đóng sẽ nằm lại mãi; ở đây chỉ kiểm tra nội dung.
jest.mock('framer-motion', () => ({
    AnimatePresence: ({ children }) => children,
    motion: { div: ({ children, className }) => <div className={className}>{children}</div> },
}));

const MSG = 'Không tìm thấy cuộc họp';
const send = (fn) => act(() => { fn(); });
const pass = (ms) => act(() => { jest.advanceTimersByTime(ms); });

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('lỗi giống hệt nhau đang hiện thì không bật thêm hộp thứ hai', () => {
    render(<ToastContainer />);
    send(() => { toast.error(MSG); toast.error(MSG); });
    expect(screen.getAllByText(MSG)).toHaveLength(1);
    pass(1000);
    send(() => toast.error(MSG));
    expect(screen.getAllByText(MSG)).toHaveLength(1);
});

test('hai lỗi khác nội dung của thao tác vẫn hiện đủ', () => {
    render(<ToastContainer />);
    send(() => { toast.error('Thiếu ngày họp'); toast.error('Thiếu phòng họp'); });
    expect(screen.getByText('Thiếu ngày họp')).toBeInTheDocument();
    expect(screen.getByText('Thiếu phòng họp')).toBeInTheDocument();
});

test('hộp trước đã đóng thì thao tác lại vẫn báo lỗi', () => {
    render(<ToastContainer />);
    send(() => toast.error(MSG));
    pass(4500);
    expect(screen.queryByText(MSG)).toBeNull();
    send(() => toast.error(MSG));
    expect(screen.getAllByText(MSG)).toHaveLength(1);
});

// request() báo mọi lỗi gọi máy chủ qua toast.requestError: chỉ là phương án dự phòng khi trang không tự báo.
describe('lỗi gọi máy chủ', () => {
    test('trang không tự báo thì bật một hộp', () => {
        render(<ToastContainer />);
        send(() => toast.requestError(MSG));
        pass(500);
        expect(screen.getAllByText(MSG)).toHaveLength(1);
    });

    test('trang đã hiện ô lỗi thì không bật hộp, dù là tải dữ liệu hay thao tác', () => {
        const { rerender } = render(<><ToastContainer /></>);
        send(() => { toast.requestError(MSG); toast.requestError(MSG, { load: true }); });
        rerender(<><ToastContainer /><p role="alert">Không tìm thấy thông tin cuộc họp.</p></>);
        pass(500);
        expect(screen.queryByText(MSG)).toBeNull();
    });

    test('trang tự bật hộp riêng thì chỉ còn hộp của trang', () => {
        render(<ToastContainer />);
        send(() => { toast.requestError(MSG); toast.error(`Không kiểm tra được camera Cổng 1. ${MSG}`); });
        pass(500);
        expect(screen.getByText(`Không kiểm tra được camera Cổng 1. ${MSG}`)).toBeInTheDocument();
        expect(screen.queryByText(MSG)).toBeNull();
    });

    test('ô báo lỗi cũ còn trong trang không nuốt lỗi của lần bấm sau', () => {
        render(<><ToastContainer /><p role="alert">Danh sách chưa tải được</p><button type="button">Xem chi tiết</button></>);
        fireEvent.pointerDown(screen.getByText('Xem chi tiết'));
        send(() => toast.requestError(MSG, { load: true }));
        pass(500);
        expect(screen.getByText(MSG)).toBeInTheDocument();
    });

    test('trang báo lỗi trong trang trước, mục khác lỗi sau thì không bật thêm hộp', () => {
        const { rerender } = render(<><ToastContainer /><button type="button">Mở trang</button></>);
        fireEvent.pointerDown(screen.getByText('Mở trang'));
        rerender(<><ToastContainer /><p role="alert">Không tải được dữ liệu hiện diện</p></>);
        send(() => toast.requestError(MSG, { load: true }));
        pass(500);
        expect(screen.queryByText(MSG)).toBeNull();
    });

    test('bấm lưu lần nữa mà trang báo lại đúng câu cũ thì không bật thêm hộp', () => {
        const { rerender } = render(<><ToastContainer /><p role="alert">{MSG}</p><button type="button">Lưu</button></>);
        fireEvent.pointerDown(screen.getByText('Lưu'));
        rerender(<><ToastContainer /><button type="button">Lưu</button></>);
        send(() => toast.requestError(MSG));
        rerender(<><ToastContainer /><p role="alert">{MSG}</p><button type="button">Lưu</button></>);
        pass(500);
        expect(screen.getAllByText(MSG)).toHaveLength(1);
    });

    test('ô báo lỗi nằm ngoài màn hình thì vẫn bật hộp', () => {
        const { rerender } = render(<><ToastContainer /></>);
        send(() => toast.requestError(MSG));
        rerender(<><ToastContainer /><p role="alert" ref={(el) => { if (el) el.getBoundingClientRect = () => ({ top: 5000, bottom: 5040 }); }}>Lỗi ở cuối trang</p></>);
        pass(500);
        expect(screen.getByText(MSG)).toBeInTheDocument();
    });

    test('nhiều mục cùng tải lỗi chỉ báo một hộp dù nội dung khác nhau', () => {
        render(<ToastContainer />);
        send(() => { toast.requestError('Không tải được phòng', { load: true }); toast.requestError('Không tải được khu vực', { load: true }); });
        pass(500);
        send(() => toast.requestError('Không tải được camera', { load: true }));
        pass(500);
        expect(screen.getByText('Không tải được phòng')).toBeInTheDocument();
        expect(screen.queryByText('Không tải được khu vực')).toBeNull();
        expect(screen.queryByText('Không tải được camera')).toBeNull();
    });

    test('nhiều thao tác lỗi với lý do khác nhau thì hiện đủ', () => {
        render(<ToastContainer />);
        send(() => { toast.requestError('Xe A đã có chủ'); toast.requestError('Xe B sai biển số'); });
        pass(500);
        expect(screen.getByText('Xe A đã có chủ')).toBeInTheDocument();
        expect(screen.getByText('Xe B sai biển số')).toBeInTheDocument();
    });

    test('trang tự làm mới lỗi liên tục chỉ báo một lần, người dùng bấm lại mới báo tiếp', () => {
        render(<><ToastContainer /><button type="button">Tải lại</button></>);
        send(() => toast.requestError(MSG, { load: true }));
        pass(500);
        expect(screen.getByText(MSG)).toBeInTheDocument();
        pass(10000);
        send(() => toast.requestError(MSG, { load: true }));
        pass(500);
        expect(screen.queryByText(MSG)).toBeNull();
        fireEvent.pointerDown(screen.getByText('Tải lại'));
        send(() => toast.requestError(MSG, { load: true }));
        pass(500);
        expect(screen.getByText(MSG)).toBeInTheDocument();
    });

    test('bấm đóng hộp không bị tính là thao tác mới', () => {
        render(<ToastContainer />);
        send(() => toast.requestError(MSG, { load: true }));
        pass(500);
        const close = screen.getByRole('button', { name: 'Đóng thông báo' });
        fireEvent.pointerDown(close);
        fireEvent.click(close);
        pass(500);
        send(() => toast.requestError(MSG, { load: true }));
        pass(500);
        expect(screen.queryByText(MSG)).toBeNull();
    });
});
