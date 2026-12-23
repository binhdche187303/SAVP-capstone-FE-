import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MeetingAccessHistory from './MeetingAccessHistory';

jest.mock('../../hooks/useAuthImage', () => (path) => ({ src: path && `blob:${path}`, loading: false, error: null }));

test('quét ở máy điểm danh: hiện tên máy, có ảnh, bấm vào mở to', () => {
    const event = { id: 'e1', source: 'kiosk', direction: 'enter', eventTime: '2026-12-23T12:55:11Z', deviceName: 'Test2', deviceCode: null, snapshotEventId: 's1' };
    render(<MemoryRouter><MeetingAccessHistory variant="table" person={{ userId: 'u1', fullName: 'Nguyễn An', accessEvents: [event] }} /></MemoryRouter>);
    const table = screen.getByRole('table', { name: 'Nhật ký ra/vào · Nguyễn An' });
    expect(within(table).getByText('Test2')).toBeInTheDocument();
    fireEvent.click(within(table).getByRole('button', { name: /Ảnh camera/ }));
    expect(screen.getByAltText('Ảnh đối tượng')).toHaveAttribute('src', 'blob:/ivss/device-events/s1/snapshot');
    expect(screen.getByText('Nguồn').nextSibling).toHaveTextContent('Máy điểm danh');
});
