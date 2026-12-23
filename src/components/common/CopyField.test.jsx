import { act, fireEvent, render, screen } from '@testing-library/react';
import CopyField from './CopyField';

const tick = (ms) => act(async () => { jest.advanceTimersByTime(ms); });
const button = (name) => screen.getByRole('button', { name });
const press = (name) => act(async () => { fireEvent.click(button(name)); });

beforeEach(() => {
    jest.useFakeTimers();
    Object.assign(navigator, { clipboard: { writeText: jest.fn().mockResolvedValue() } });
});
afterEach(() => jest.useRealTimers());

test('chép xong báo rõ ngay tại nút, 3 giây sau trở lại như cũ', async () => {
    render(<CopyField label="Link" copyLabel="Chép link" value="abc" />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    await press('Chép link');
    expect(button('Chép link')).toHaveTextContent('Đã sao chép');
    expect(button('Chép link')).toHaveClass('bg-emerald-600');
    expect(screen.getByRole('status')).toHaveTextContent('Đã sao chép');
    await tick(3000);
    expect(button('Chép link')).toHaveTextContent(/^\s*Chép$/);
    expect(button('Chép link')).not.toHaveClass('bg-emerald-600');
});

test('bấm lại thì tính lại 3 giây từ lần bấm sau', async () => {
    render(<CopyField label="Link" copyLabel="Chép link" value="abc" />);
    await press('Chép link');
    await tick(2000);
    await press('Chép link');
    await tick(2000);
    expect(button('Chép link')).toHaveTextContent('Đã sao chép');
    await tick(1000);
    expect(button('Chép link')).toHaveTextContent(/^\s*Chép$/);
});
