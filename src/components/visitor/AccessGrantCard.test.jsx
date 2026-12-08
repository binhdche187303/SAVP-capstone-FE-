import { render, screen } from '@testing-library/react';
import AccessGrantCard from './AccessGrantCard';

const zones = [
    { id: 'g1', name: 'Cổng chính', type: 'gate', visitorPolicy: 'open', hasCamera: true },
    { id: 'g2', name: 'Cổng phụ', type: 'gate', visitorPolicy: 'open', hasCamera: true },
    { id: 'r1', name: 'Phòng IT', type: 'room', visitorPolicy: 'grantable', hasCamera: true },
    { id: 'r2', name: 'Thang máy', type: 'room', visitorPolicy: 'grantable', hasCamera: true },
    { id: 'r3', name: 'Phòng máy chủ', type: 'room', visitorPolicy: 'restricted', hasCamera: true },
];

test('ô chọn khu ghi rõ: tổng số khu, bao nhiêu mặc định, bao nhiêu do người mời chọn', () => {
    render(<AccessGrantCard editable zones={zones} access={{ zoneIds: ['g1', 'g2', 'r1'] }} onChange={() => {}} />);
    expect(screen.getByText('Đã chọn 3/5 khu vực · 2 mặc định + 1 bạn chọn')).toBeInTheDocument();
    expect(screen.getByText(/luôn được cấp, không bỏ được/)).toBeInTheDocument();
});

test('chỉ khu mặc định: không ghi "+ 0 bạn chọn"', () => {
    render(<AccessGrantCard editable zones={zones} access={{ zoneIds: ['g1', 'g2'] }} onChange={() => {}} />);
    expect(screen.getByText('Đã chọn 2/5 khu vực · 2 mặc định')).toBeInTheDocument();
});
