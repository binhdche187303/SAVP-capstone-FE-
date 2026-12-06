import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Safe3DView from './Safe3DView';

let context;
beforeEach(() => { context = jest.spyOn(HTMLCanvasElement.prototype, 'getContext'); });
afterEach(() => jest.restoreAllMocks());
const mount = (children = <div>Mô hình 3D</div>, role = 'system-admin') => render(
  <MemoryRouter initialEntries={[`/${role}/camera-map-3d`]}><Safe3DView>{children}</Safe3DView></MemoryRouter>,
);

test.each(['system-admin', 'business-admin'])('WebGL không khả dụng: có lối sang 2D đúng role %s', async role => {
  context.mockReturnValue(null);
  mount(undefined, role);
  expect(await screen.findByText('Không thể hiển thị sơ đồ 3D trên trình duyệt này')).toBeInTheDocument();
  expect(screen.queryByText('Mô hình 3D')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Xem sơ đồ 2D' })).toHaveAttribute('href', `/${role}/camera-layout`);
});

test('kiểm tra context ném lỗi vẫn hiện hướng dẫn', async () => {
  context.mockImplementation(() => { throw Error('GPU unavailable'); });
  mount();
  expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
});

test('thông báo dùng modal chung, đóng modal vẫn có thể thử lại hoặc xem 2D', async () => {
  context.mockReturnValue(null);
  mount();
  expect(await screen.findByRole('dialog', { name: 'Không thể hiển thị sơ đồ 3D trên trình duyệt này' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Xem sơ đồ 2D' })).toBeInTheDocument();
});

test('thử lại kiểm tra WebGL và dựng lại mô hình khi đã dùng được', async () => {
  context.mockReturnValue(null);
  mount();
  context.mockReturnValue({ getExtension: () => null });
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByText('Mô hình 3D')).toBeInTheDocument();
});

test('context kiểm tra thành công nhưng renderer vẫn lỗi: bắt lỗi trong vùng 3D', async () => {
  context.mockReturnValue({ getExtension: () => null });
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const BrokenRenderer = () => { throw Error('THREE.WebGLRenderer: Error creating WebGL context.'); };
  mount(<BrokenRenderer />);
  expect(await screen.findByText('Không thể hiển thị sơ đồ 3D trên trình duyệt này')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
});
