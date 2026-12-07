import { Component, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useAreaBase from '../../hooks/useAreaBase';
import SimpleModal from '../common/SimpleModal';
import { btnGhost, btnPrimary } from '../common/uiClasses';

export const canRender3D = () => {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2');
    if (!context) return false;
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
};

class RenderBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { /* Giữ lỗi đồ họa trong vùng 3D, không làm sập trang. */ }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function Unavailable3D({ base, onRetry }) {
  const [isOpen, setIsOpen] = useState(true);
  const title = 'Không thể hiển thị sơ đồ 3D trên trình duyệt này';
  const actions = <>
    <button type="button" className={btnGhost} onClick={onRetry}>Thử lại</button>
    <Link className={btnPrimary} to={`${base}/camera-layout`}>Xem sơ đồ 2D</Link>
  </>;
  return <>
    <div role="status" className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center">
      <p className="text-sm text-slate-blue">Sơ đồ 3D hiện không khả dụng.</p>
      {!isOpen && <div className="flex flex-wrap justify-center gap-3">{actions}</div>}
    </div>
    <SimpleModal isOpen={isOpen} title={title} size="sm" onClose={() => setIsOpen(false)} footer={actions}>
      <p className="text-sm text-slate-blue leading-relaxed">Bạn có thể xem sơ đồ 2D hoặc bật tăng tốc đồ họa trong trình duyệt rồi thử lại.</p>
    </SimpleModal>
  </>;
}

export default function Safe3DView({ children }) {
  const base = useAreaBase();
  const [attempt, setAttempt] = useState(0);
  const [supported, setSupported] = useState(null);
  useEffect(() => { setSupported(canRender3D()); }, [attempt]);
  const fallback = <Unavailable3D base={base} onRetry={() => { setSupported(null); setAttempt(value => value + 1); }} />;
  if (supported === null) return <div role="status" className="p-6 text-sm text-slate-blue">Đang chuẩn bị sơ đồ 3D…</div>;
  if (!supported) return fallback;
  return <RenderBoundary key={attempt} fallback={fallback}>{children}</RenderBoundary>;
}
