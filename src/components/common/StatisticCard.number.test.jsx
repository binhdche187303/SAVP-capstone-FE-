import { render, screen } from '@testing-library/react';
import StatisticCard from './StatisticCard';

test('số lớn có dấu ngăn cách hàng nghìn, chữ và số nhỏ giữ nguyên', () => {
    render(<>
        <StatisticCard label="Cảnh báo" value={74936} />
        <StatisticCard label="Khu vực" value="11/13" />
        <StatisticCard label="Offline" value={5} />
    </>);
    expect(screen.getByText('74.936')).toBeInTheDocument();
    expect(screen.getByText('11/13')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
});

test('số lẻ dùng dấu phẩy vì dấu chấm đã ngăn hàng nghìn', () => {
    render(<>
        <StatisticCard label="Tỷ lệ đặt phòng" value="29.5%" />
        <StatisticCard label="Tổng giờ" value="584.5h" />
        <StatisticCard label="Trung bình" value={7.25} />
        <StatisticCard label="Đã ngăn sẵn" value="1.085" />
        <StatisticCard label="Địa chỉ" value="10.0.12.5" />
    </>);
    ['29,5%', '584,5h', '7,25', '1.085', '10.0.12.5'].forEach((text) => expect(screen.getByText(text)).toBeInTheDocument());
});
