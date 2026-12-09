import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import GlobalSearchBar from './GlobalSearchBar';
import { globalSearch } from '../../service/searchService';

jest.mock('../../service/searchService', () => ({ globalSearch: jest.fn() }));
jest.mock('../../hooks/useKeepInViewport', () => () => {});

const response = (name) => ({ success: true, data: { zone: { items: [{ id: name, name }] } } });
const type = async (value) => {
    fireEvent.change(screen.getByRole('textbox'), { target: { value } });
    await act(async () => { jest.advanceTimersByTime(300); });
};

beforeEach(() => { jest.useFakeTimers(); globalSearch.mockReset(); });
afterEach(() => { jest.useRealTimers(); });

test('kết quả cũ không ghi đè kết quả của từ khóa mới', async () => {
    let finishOld;
    globalSearch.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
        .mockResolvedValueOnce(response('Khu vực mới'));
    render(<MemoryRouter><GlobalSearchBar basePath="/system-admin" /></MemoryRouter>);
    await type('cu');
    await type('moi');
    expect(screen.getByText('Khu vực mới')).toBeInTheDocument();
    await act(async () => { finishOld(response('Khu vực cũ')); });
    expect(screen.queryByText('Khu vực cũ')).not.toBeInTheDocument();
    expect(screen.getByText('Khu vực mới')).toBeInTheDocument();
});

test('xóa tìm kiếm hủy cả lịch gọi và kết quả đang chờ', async () => {
    let finish;
    globalSearch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<MemoryRouter><GlobalSearchBar basePath="/system-admin" /></MemoryRouter>);
    await type('cu');
    fireEvent.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    await act(async () => { finish(response('Khu vực cũ')); });
    expect(screen.queryByText('Khu vực cũ')).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'moi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    await act(async () => { jest.advanceTimersByTime(300); });
    expect(globalSearch).toHaveBeenCalledTimes(1);
});
