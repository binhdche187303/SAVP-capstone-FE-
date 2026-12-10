import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import VisitorFaceScan from './VisitorFaceScan';
import { readFaceImage } from './FaceCapture';

beforeEach(() => readFaceImage.mockImplementation(blob => Promise.resolve(`data:image/jpeg;base64,${blob.size}`)));

jest.mock('qrcode.react', () => ({ QRCodeSVG: ({ value }) => <svg data-testid="phone-qr" data-url={value} /> }));
jest.mock('./FaceCapture', () => ({ readFaceImage: jest.fn() }));
jest.mock('../biometric/faceScan/FaceScanner', () => ({
    __esModule: true,
    default: ({ poses, onComplete, onCancel }) => <div>
        <button onClick={() => onComplete(Object.fromEntries(poses.map(pose => [pose, { blob: new Blob([pose]) }])))}>Quét đủ</button>
        <button onClick={() => onComplete({ front: { blob: new Blob(['front']) } })}>Quét thiếu</button>
        <button onClick={onCancel}>Hủy quét</button>
    </div>,
}));

const openAndStart = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu quét khuôn mặt' }));
    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bắt đầu quét khuôn mặt', exact: true }));
    await screen.findByText('Quét đủ');
};

test('opens consent modal and only scans after accepting terms inside it', async () => {
    const onChange = jest.fn();
    render(<VisitorFaceScan value={null} onChange={onChange} />);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu quét khuôn mặt' }));
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Đăng ký FaceID cho khách');
    await screen.findByRole('checkbox');
    expect(screen.queryByRole('heading', { name: 'Đăng ký FaceID', exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText('Để tôi thực hiện sau')).not.toBeInTheDocument();
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: '← Quay lại' })).toBeInTheDocument();
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bắt đầu quét khuôn mặt', exact: true })).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bắt đầu quét khuôn mặt', exact: true }));
    fireEvent.click(await screen.findByText('Quét đủ'));
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(
        'data:image/jpeg;base64,5',
        ['front', 'left', 'right', 'up', 'down'].map(pose => ({ pose, photo: `data:image/jpeg;base64,${pose.length}` })),
        true,
    ));
    expect(readFaceImage).toHaveBeenCalledTimes(5);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('incomplete scan cannot produce a registration photo', async () => {
    const onChange = jest.fn();
    render(<VisitorFaceScan value={null} onChange={onChange} />);
    await openAndStart();
    fireEvent.click(screen.getByText('Quét thiếu'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Vui lòng quét lại đủ 5 góc');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(null, [], false);
});

test('closing the modal cancels scanning and requires new consent when reopened', async () => {
    render(<VisitorFaceScan value={null} onChange={jest.fn()} />);
    await openAndStart();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('Quét đủ')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).not.toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu quét khuôn mặt' }));
    expect(await screen.findByRole('checkbox')).not.toBeChecked();
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bắt đầu quét khuôn mặt', exact: true })).toBeDisabled();
});


test('uses the shared production FaceID login QR even when opened on localhost', async () => {
    const previous = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { enumerateDevices: jest.fn().mockResolvedValue([{ kind: 'videoinput' }]) } });
    try {
        render(<VisitorFaceScan value={null} onChange={jest.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu quét khuôn mặt' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Máy không có webcam? Dùng điện thoại' }));
        expect(await screen.findByTestId('phone-qr')).toHaveAttribute('data-url', 'https://checkin.uel.edu.vn/login?next=face');
        expect(screen.getByText(/Ảnh quét trên điện thoại không tự chuyển về form đăng ký khách trên máy tính/)).toBeInTheDocument();
    } finally {
        Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: previous });
    }
});
