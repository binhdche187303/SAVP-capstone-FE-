import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import HostPicker from './HostPicker';
import { searchHosts } from '../../service/visitorService';

jest.mock('../../service/visitorService', () => ({ searchHosts: jest.fn() }));

test('ranks names first and explains results that match the department', async () => {
    searchHosts.mockResolvedValue({ success: true, data: [
        { id: 'adam', fullName: 'Adam Edward Atter', departmentName: 'Phòng Quy hoạch' },
        { id: 'quynh', fullName: 'Nguyễn Thị Quỳnh', departmentName: 'Đào tạo' },
        { id: 'irrelevant', fullName: 'Nguyễn Văn Nam', departmentName: 'Nhân sự' },
    ] });
    render(<HostPicker value={null} onChange={jest.fn()} />);
    const input = screen.getByPlaceholderText('Gõ tên cán bộ hoặc đơn vị…');
    fireEvent.change(input, { target: { value: 'quy' } });
    await screen.findByText('Nguyễn Thị Quỳnh');
    expect(screen.getAllByRole('button')[0]).toHaveTextContent('Nguyễn Thị Quỳnh');
    expect(screen.getByText('(Khớp đơn vị)')).toBeInTheDocument();
    expect(screen.queryByText('Nguyễn Văn Nam')).not.toBeInTheDocument();
});

test('a slow old search cannot replace the current results', async () => {
    let resolveOld;
    searchHosts.mockImplementation(query => query === 'quy'
        ? new Promise(resolve => { resolveOld = resolve; })
        : Promise.resolve({ success: true, data: [{ id: 'nam', fullName: 'Nguyễn Văn Nam', departmentName: 'Nhân sự' }] }));
    render(<HostPicker value={null} onChange={jest.fn()} />);
    const input = screen.getByPlaceholderText('Gõ tên cán bộ hoặc đơn vị…');
    fireEvent.change(input, { target: { value: 'quy' } });
    await waitFor(() => expect(resolveOld).toEqual(expect.any(Function)));
    fireEvent.change(input, { target: { value: 'nam' } });
    await screen.findByText('Nguyễn Văn Nam');
    resolveOld({ success: true, data: [{ id: 'quynh', fullName: 'Quỳnh', departmentName: 'Đào tạo' }] });
    await waitFor(() => expect(screen.queryByText('Quỳnh')).not.toBeInTheDocument());
    expect(screen.getByText('Nguyễn Văn Nam')).toBeInTheDocument();
});


test('searches from 3 characters, shows a hint below that', async () => {
    searchHosts.mockClear();
    searchHosts.mockResolvedValue({ success: true, data: [
        { id: 'quynh', fullName: 'Quỳnh', departmentName: 'Đào tạo' },
    ] });
    render(<HostPicker value={null} onChange={jest.fn()} />);
    const input = screen.getByPlaceholderText('Gõ tên cán bộ hoặc đơn vị…');
    fireEvent.focus(input);
    expect(searchHosts).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'qu' } });
    expect(screen.getByText('Gõ ít nhất 3 ký tự để tìm')).toBeInTheDocument();
    await new Promise(r => setTimeout(r, 350));
    expect(searchHosts).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'quy' } });
    expect(await screen.findByText('Quỳnh')).toBeInTheDocument();
    expect(searchHosts).toHaveBeenCalledWith('quy');
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.queryByText('Quỳnh')).not.toBeInTheDocument();
});
