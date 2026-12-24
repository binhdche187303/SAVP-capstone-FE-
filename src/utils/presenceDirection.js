// Hướng của một mốc nhận diện trong cuộc họp. Chỉ 'leave' mới là ra khỏi phòng; camera không cho
// biết vào hay ra (seen / trống) là "Ghi nhận".
const DIRECTIONS = {
    enter: { label: 'Vào phòng', mark: '▲', text: 'text-emerald-700', line: 'bg-emerald-600', dot: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    leave: { label: 'Ra khỏi phòng', mark: '▼', text: 'text-amber-700', line: 'bg-amber-600', dot: 'bg-amber-500', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
    seen: { label: 'Ghi nhận', mark: '●', text: 'text-slate-600', line: 'bg-slate-500', dot: 'bg-slate-400', badge: 'bg-slate-50 text-slate-600 border-slate-200' },
};

export const presenceDirection = (direction) => DIRECTIONS[direction] || DIRECTIONS.seen;
