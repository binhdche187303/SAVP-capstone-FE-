import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import FaceEnrollmentPanel from './FaceEnrollmentPanel';
import { getBiometricStatus, submitBiometricScan } from '../../service/avatarService';

jest.mock('../../service/avatarService', () => ({ getBiometricStatus: jest.fn(), submitBiometricScan: jest.fn() }));
jest.mock('./faceScan/FaceScanner', () => ({
    __esModule: true,
    default: ({ poses, onComplete }) => <button onClick={() => onComplete(Object.fromEntries(poses.map(pose => [pose, { blob: new Blob([pose]) }])))}>Hoàn tất bộ quét</button>,
}));

beforeEach(() => {
    getBiometricStatus.mockResolvedValue({ success: true, data: { biometricReviewStatus: 'not_uploaded' } });
    submitBiometricScan.mockResolvedValue({ success: true });
});

const scan = async () => {
    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu quét khuôn mặt' }));
    fireEvent.click(await screen.findByText('Hoàn tất bộ quét'));
};

test('normal FaceID enrollment still sends five photos to the authenticated API', async () => {
    render(<FaceEnrollmentPanel phoneFallback={false} />);
    await scan();
    await waitFor(() => expect(submitBiometricScan).toHaveBeenCalledWith(expect.any(Array), true));
    expect(submitBiometricScan.mock.calls[0][0].map(sample => sample.pose)).toEqual(['front', 'left', 'right', 'up', 'down']);
    expect(getBiometricStatus).toHaveBeenCalled();
});

test('visitor mode uses the same consent and scanner without calling authenticated APIs', async () => {
    const onCapture = jest.fn();
    render(<FaceEnrollmentPanel onCapture={onCapture} phoneFallback={false} />);
    await scan();
    await waitFor(() => expect(onCapture).toHaveBeenCalledWith(expect.any(Array), true));
    expect(onCapture.mock.calls[0][0]).toHaveLength(5);
    expect(submitBiometricScan).not.toHaveBeenCalled();
    expect(getBiometricStatus).not.toHaveBeenCalled();
});
