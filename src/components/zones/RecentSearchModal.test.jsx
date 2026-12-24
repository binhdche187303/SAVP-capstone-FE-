import { fireEvent, render, screen } from '@testing-library/react';
import RecentSearchModal from './RecentSearchModal';

const event = { id: 'e1', eventTime: '2026-12-24T08:00:00.000Z', cameraName: 'T1-3' };

test('mục Tùy chỉnh chỉ liệt kê camera của khu vực đang xem, Camera hiện tại vẫn dùng được', () => {
    render(<RecentSearchModal isOpen event={event} cameras={['Gate2-1', 'T1-3', 'T1-4']} zoneCameras={['T1-4']} onClose={() => {}} onApply={() => {}} />);
    expect(screen.getByRole('button', { name: /Camera hiện tại \(T1-3\)/ })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Tùy chỉnh' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(screen.getByLabelText('T1-3')).toBeChecked();
    expect(screen.getByLabelText('T1-4')).toBeInTheDocument();
    expect(screen.queryByLabelText('Gate2-1')).not.toBeInTheDocument();
});

test('không truyền khu vực thì liệt kê đủ camera', () => {
    render(<RecentSearchModal isOpen event={event} cameras={['Gate2-1', 'T1-3', 'T1-4']} onClose={() => {}} onApply={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tùy chỉnh' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
});
