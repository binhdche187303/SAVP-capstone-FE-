// Phải là import đầu tiên: giữ FileReader gốc trước khi pptxviewjs (nạp qua App → router) ghi đè.
import { restoreNativeFileReader } from './utils/nativeFileReader';
import { applyKioskViewport } from './utils/kioskViewport';
// Khởi tạo song ngữ trước khi render (đọc ngôn ngữ đã chọn).
import './i18n';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap/dist/js/bootstrap.bundle.min.js';
import './index.css';

restoreNativeFileReader();
applyKioskViewport();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);