import { render, screen } from '@testing-library/react';
import StatisticCard from './StatisticCard';

test('thẻ chỉ hiện ô chờ ở lần tải đầu; tải lại thì giữ số cũ (làm mờ), không nhấp nháy', () => {
    const { rerender } = render(<StatisticCard label="Tổng" value={undefined} loading />);
    expect(screen.getByLabelText('Đang tải')).toBeInTheDocument();
    rerender(<StatisticCard label="Tổng" value={30} loading={false} />);
    expect(screen.getByText('30')).toBeInTheDocument();
    rerender(<StatisticCard label="Tổng" value={30} loading />);
    expect(screen.queryByLabelText('Đang tải')).not.toBeInTheDocument();
    expect(screen.getByText('30')).toHaveClass('camai-stat-value-refreshing');
    rerender(<StatisticCard label="Tổng" value={24} loading={false} />);
    expect(screen.getByText('24')).not.toHaveClass('camai-stat-value-refreshing');
});
