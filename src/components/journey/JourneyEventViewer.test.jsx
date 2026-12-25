import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import JourneyEventViewer from './JourneyEventViewer';
import TrajectoryPlayerModule, { pointAt, referenceFrame } from './TrajectoryPlayer';
import { getHgEventMedia, getHgEventTrajectory } from '../../service/hgvisionService';

jest.mock('../../service/hgvisionService', () => ({
    getHgEventMedia: jest.fn(),
    getHgEventTrajectory: jest.fn(),
    hgPlaybackPlaylistUrl: jest.fn(() => 'http://be/playlist.m3u8'),
    downloadHgPlayback: jest.fn(),
}));
jest.mock('../../hooks/useAuthImage', () => () => ({ src: 'blob:photo', loading: false, error: null }));
jest.mock('../camera/HlsPlayer', () => (props) => <div data-testid="hls" data-src={props.src} />);

const media = { eventId: 'e1', cameraName: 'T1-5', eventTime: '2026-12-18T08:00:30Z', firstSeenAt: '2026-12-18T08:00:28Z', lastSeenAt: '2026-12-18T08:00:41Z' };
const traj = {
    objectId: 'o1', objectType: 'pedestrian', cameraName: 'T1-5', frame: { width: 1920, height: 1080 },
    points: [{ t: 1000, x: 10, y: 20, w: 10, h: 30 }, { t: 2000, x: 50, y: 60, w: 10, h: 30 }],
    lines: [{ name: 'Cửa', x1: 0, y1: 500, x2: 1900, y2: 500, normalX: 0, normalY: 1 }],
};

describe('JourneyEventViewer', () => {
    beforeEach(() => {
        localStorage.setItem('user', JSON.stringify({ permissions: ['hgvision.camera.read'] }));
        getHgEventMedia.mockResolvedValue({ success: true, data: media });
        getHgEventTrajectory.mockResolvedValue({ success: true, data: traj });
    });
    afterEach(() => { jest.clearAllMocks(); localStorage.clear(); });

    it('không có quyền xem camera: chỉ xem ảnh, không gọi máy chủ để rồi bị từ chối', () => {
        localStorage.setItem('user', JSON.stringify({ permissions: [] }));
        render(<JourneyEventViewer eventId="e1" onClose={jest.fn()} />);
        expect(screen.getByAltText('Ảnh hiện trường')).toBeInTheDocument();
        expect(screen.queryByRole('tab')).not.toBeInTheDocument();
        expect(getHgEventMedia).not.toHaveBeenCalled();
    });

    it('mở tab Ảnh, chuyển sang Xem video và Hành trình', async () => {
        render(<JourneyEventViewer eventId="e1" title="Tòa A – Tầng 1" onClose={jest.fn()} />);
        expect(screen.getByAltText('Ảnh hiện trường')).toHaveAttribute('src', 'blob:photo');

        const videoTab = await screen.findByRole('tab', { name: /Xem video/ });
        await screen.findByText((_, el) => el?.getAttribute?.('role') === 'tab' && !el.disabled && /Xem video/.test(el.textContent));
        fireEvent.click(videoTab);
        expect(screen.getByTestId('hls')).toBeInTheDocument();
        expect(screen.getByText(/Tải MP4/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('tab', { name: /Hành trình/ }));
        expect(await screen.findByText(/2 điểm hành trình/)).toBeInTheDocument();
        expect(getHgEventTrajectory).toHaveBeenCalledWith('e1');
        expect(screen.getByText('Người đi bộ')).toBeInTheDocument();
        expect(screen.getByText('Vạch đếm')).toBeInTheDocument();
    });

    it('không có camera → chỉ còn tab Ảnh, khoá Video/Hành trình', async () => {
        getHgEventMedia.mockRejectedValue({ error: { message: 'Forbidden' } });
        render(<JourneyEventViewer eventId="e1" initialTab="video" onClose={jest.fn()} />);
        expect(await screen.findByText('Forbidden')).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: /Xem video/ })).toBeDisabled();
        expect(screen.getByRole('tab', { name: /Ảnh/ })).not.toBeDisabled();
    });

    it('báo lỗi khi HGVision không có hành trình', async () => {
        getHgEventTrajectory.mockRejectedValue({ error: { message: 'Không tìm thấy đối tượng tương ứng trên HGVision.' } });
        render(<JourneyEventViewer eventId="e1" initialTab="trajectory" onClose={jest.fn()} />);
        expect(await screen.findByText(/Không tìm thấy đối tượng/)).toBeInTheDocument();
    });

    it('Esc đóng cửa sổ', () => {
        const onClose = jest.fn();
        render(<JourneyEventViewer eventId="e1" onClose={onClose} />);
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalled();
    });
});

describe('TrajectoryPlayer helpers', () => {
    it('pointAt lấy điểm cuối đã đi qua', () => {
        expect(pointAt(traj.points, 500)).toBe(traj.points[0]);
        expect(pointAt(traj.points, 1500)).toBe(traj.points[0]);
        expect(pointAt(traj.points, 2500)).toBe(traj.points[1]);
    });
    it('referenceFrame ưu tiên frame HGVision, không có thì suy từ toạ độ', () => {
        expect(referenceFrame(traj)).toEqual({ width: 1920, height: 1080 });
        expect(referenceFrame({ points: [{ x: 1500, y: 600, w: 50, h: 50 }] })).toEqual({ width: 1920, height: 1080 });
        expect(referenceFrame({ points: [{ x: 100, y: 100 }] })).toEqual({ width: 1280, height: 720 });
        expect(TrajectoryPlayerModule).toBeTruthy();
    });
});
