import { act, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { createDomTranslator, createTranslator } from './domTranslator';

const translator = createTranslator({
    statics: { 'Hiện diện hiện tại': 'Current presence', 'Tổng': 'Total', 'Tìm kiếm theo tên': 'Search by name', 'Phòng': 'Room' },
    templates: [['Hiển thị {0}–{1} / {2} {3}', 'Showing {0}–{1} / {2} {3}'], ['Toàn khuôn viên: {0} người', 'Whole campus: {0} people']],
});

test('dịch chữ tĩnh, chữ ghép số, mẫu có chỗ chèn và placeholder; giữ nguyên câu không có trong từ điển', () => {
    expect(translator.translate('  Tổng ')).toBe('  Total ');
    expect(translator.translate('Hiển thị 1–2 / 2 Phòng')).toBe('Showing 1–2 / 2 Room');
    expect(translator.translate('Viện Quốc tế UEL')).toBeNull();
    expect(translator.translate('Hello')).toBeNull();
});

test('dịch đường dẫn "Tòa › Tầng › Khu vực" theo từng đoạn', () => {
    const t = createTranslator({ statics: { 'Tầng': 'Floor', 'Phòng': 'Room' } });
    expect(t.translate('A1 › Tầng 2 › Phòng 101')).toBe('A1 › Floor 2 › Room 101');
    expect(t.translate('A1 › Tầng 2 › Kho lưu trữ')).toBe('A1 › Floor 2 › Kho lưu trữ');
});

const Page = () => {
    const [n, setN] = useState(0);
    return (
        <div>
            <h2>Hiện diện hiện tại</h2>
            <span data-testid="count">{`Toàn khuôn viên: ${n} người`}</span>
            <input placeholder="Tìm kiếm theo tên" />
            <p translate="no">Tổng</p>
            <button onClick={() => setN((x) => x + 1)}>+</button>
        </div>
    );
};

test('bật EN dịch cả trang và các lần React vẽ lại; tắt thì trả lại tiếng Việt', async () => {
    render(<Page />);
    const dom = createDomTranslator(translator, document.body);
    act(() => dom.start());
    expect(screen.getByText('Current presence')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search by name')).toBeInTheDocument();
    expect(screen.getByText('Tổng')).toBeInTheDocument(); // vùng translate="no" giữ nguyên

    await act(async () => { screen.getByText('+').click(); });
    expect(screen.getByTestId('count')).toHaveTextContent('Whole campus: 1 people');

    act(() => dom.stop());
    expect(screen.getByText('Hiện diện hiện tại')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Tìm kiếm theo tên')).toBeInTheDocument();
    expect(screen.getByTestId('count')).toHaveTextContent('Toàn khuôn viên: 1 người');
    dom.stop();
});

test('chữ dính số trong một node được tách để dịch; mẫu ngắn không nuốt nhầm câu dài; chữ không dấu vẫn dịch', () => {
    const t = createTranslator({
        statics: { 'Nhân sự': 'Staff', 'Sau': 'Next' },
        templates: [['{0} phút', '{0} minutes']],
    });
    expect(t.translate('Nhân sự (1077)')).toBe('Staff (1077)');
    expect(t.translate('5 phút')).toBe('5 minutes');
    expect(t.translate('tự làm mới mỗi phút')).toBeNull();
    expect(t.translate('Sau')).toBe('Next');
    expect(t.translate('Camera')).toBeNull();
});

test('ngày dạng chữ vi-VN được đổi sang tiếng Anh', () => {
    const t = createTranslator({ statics: {}, templates: [] });
    expect(t.translate('Thứ Hai, 8 tháng 12, 2026')).toBe('Monday, 8 December, 2026');
    expect(t.translate('Chủ Nhật lúc 09:30')).toBe('Sunday at 09:30');
});
