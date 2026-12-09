// Bộ so khớp DOM (toBeInTheDocument, toHaveAttribute…) cho React Testing Library.
import '@testing-library/jest-dom';
import { TextDecoder, TextEncoder } from 'util';

// react-router v7 dùng TextEncoder; jsdom của Jest 27 (react-scripts 5) chưa có sẵn.
if (typeof global.TextEncoder === 'undefined') {
    Object.assign(global, { TextEncoder, TextDecoder });
}

// utils/backendResolver gọi /health của API thật ngay khi được import; test không được gọi ra ngoài.
jest.mock('./utils/backendResolver', () => ({
    backendReady: Promise.resolve(),
    getApiBaseUrl: () => 'http://localhost/api/v1',
    getWsBaseUrl: () => 'http://localhost',
    getDeviceCallbackBaseUrl: () => 'http://localhost/api/v1',
    SAME_ORIGIN_MODE: false,
}));
