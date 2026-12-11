import { useState } from 'react';
import { adminRegisterVehicle } from '../../service/anprService';
import { getUsers } from '../../service/employeeServices';
import UserSearchPicker from '../common/UserSearchPicker';
import toast from '../../utils/toast';

export default function VehicleRegistrationForm({ onSuccess, onCancel }) {
    const [selectedUser, setSelectedUser] = useState(null);
    const [ownerPickerVersion, setOwnerPickerVersion] = useState(0);
    const [ownerType, setOwnerType] = useState('personal');
    const [includeStudents, setIncludeStudents] = useState(false);
    const [regPlate, setRegPlate] = useState('');
    const [regType, setRegType] = useState('car');
    const [regNote, setRegNote] = useState('');
    const [regSubmitting, setRegSubmitting] = useState(false);

    const handleRegisterVehicle = async (e) => {
        e.preventDefault();
        if (regSubmitting) return;
        if (ownerType === 'personal' && !selectedUser?.id) {
            toast.error('Vui lòng tìm kiếm và chọn chủ xe trong danh sách.');
            return;
        }
        const trimmedPlate = regPlate.trim();
        const trimmedNote = regNote.trim();
        if (!trimmedPlate) {
            toast.error('Vui lòng nhập biển số xe.');
            return;
        }
        setRegSubmitting(true);
        try {
            await adminRegisterVehicle({
                user_id: ownerType === 'personal' ? selectedUser?.id : undefined,
                owner_type: ownerType,
                plate_raw: trimmedPlate,
                vehicle_type: regType,
                note: trimmedNote || undefined
            });
            toast.success('Đăng ký phương tiện thành công!');
            setRegPlate('');
            setRegNote('');
            setSelectedUser(null);
            setOwnerPickerVersion(version => version + 1);
            onSuccess?.();
        } catch (err) {
            if (!err?.error) toast.error('Lỗi đăng ký xe: ' + (err?.message || 'Thất bại'));
        } finally {
            setRegSubmitting(false);
        }
    };
    return <>
        <form onSubmit={handleRegisterVehicle} className="space-y-5">
            <div>
                <label htmlFor="vehicle-owner-type" className="block text-sm font-bold text-midnight-indigo mb-1.5">Chủ sở hữu *</label>
                <select id="vehicle-owner-type" value={ownerType} onChange={(e) => { setOwnerType(e.target.value); setSelectedUser(null); }} className="w-full bg-white px-4 py-2.5 rounded-xl border border-platinum-tint text-sm outline-none">
                    <option value="personal">Cá nhân</option>
                    <option value="school">Nhà trường</option>
                </select>
            </div>
            {ownerType === 'school' ? (
                <div>
                    <label htmlFor="school-vehicle-owner" className="block text-sm font-bold text-midnight-indigo mb-1.5">Tên chủ sở hữu</label>
                    <input id="school-vehicle-owner" readOnly value="Trường Đại học Kinh tế – Luật" className="w-full bg-white px-4 py-2.5 rounded-xl border border-platinum-tint text-sm" />
                </div>
            ) : <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-sm font-bold text-midnight-indigo">Chọn chủ xe *</label>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-blue cursor-pointer">
                        <input
                            type="checkbox"
                            checked={includeStudents}
                            onChange={(e) => { setIncludeStudents(e.target.checked); setSelectedUser(null); }}
                            className="rounded border-platinum-tint text-action-blue focus:ring-action-blue"
                        />
                        Bao gồm sinh viên
                    </label>
                </div>
                <UserSearchPicker
                    key={`${includeStudents}-${ownerPickerVersion}`}
                    value={selectedUser}
                    onChange={setSelectedUser}
                    searchUsers={getUsers}
                    staffOnly={!includeStudents}
                    placeholder="Gõ tên, email hoặc mã nhân viên..."
                />
            </div>}

            <div>
                <label className="block text-sm font-bold text-midnight-indigo mb-1.5">Biển số xe *</label>
                <input
                    type="text"
                    required
                    maxLength={20}
                    value={regPlate}
                    onChange={(e) => setRegPlate(e.target.value.toUpperCase())}
                    placeholder="VD: 30A-123.45"
                    className="w-full px-4 py-2.5 rounded-xl border border-platinum-tint focus:border-action-blue focus:ring-1 focus:ring-action-blue text-sm font-mono outline-none"
                />
            </div>

            <div>
                <label className="block text-sm font-bold text-midnight-indigo mb-1.5">Loại phương tiện *</label>
                <div className="grid grid-cols-2 gap-3">
                    <label className={`flex items-center justify-center gap-2 p-3 rounded-xl border cursor-pointer transition-all ${regType === 'car' ? 'border-action-blue bg-blue-50 text-action-blue font-bold shadow-sm' : 'border-platinum-tint text-slate-blue hover:bg-cloud-mist'}`}>
                        <input type="radio" name="admin-reg-vtype" value="car" checked={regType === 'car'} onChange={() => setRegType('car')} className="hidden" />
                        <span>🚗 Ô tô</span>
                    </label>
                    <label className={`flex items-center justify-center gap-2 p-3 rounded-xl border cursor-pointer transition-all ${regType === 'motorbike' ? 'border-action-blue bg-blue-50 text-action-blue font-bold shadow-sm' : 'border-platinum-tint text-slate-blue hover:bg-cloud-mist'}`}>
                        <input type="radio" name="admin-reg-vtype" value="motorbike" checked={regType === 'motorbike'} onChange={() => setRegType('motorbike')} className="hidden" />
                        <span>🏍 Xe máy</span>
                    </label>
                </div>
            </div>

            <div>
                <label className="block text-sm font-bold text-midnight-indigo mb-1.5">Ghi chú (Tùy chọn)</label>
                <input
                    type="text"
                    maxLength={255}
                    value={regNote}
                    onChange={(e) => setRegNote(e.target.value)}
                    placeholder="Ghi chú thêm..."
                    className="w-full px-4 py-2.5 rounded-xl border border-platinum-tint focus:border-action-blue focus:ring-1 focus:ring-action-blue text-sm outline-none"
                />
            </div>

            <div className="pt-4 flex flex-wrap justify-end gap-2">
                {onCancel && <button type="button" onClick={onCancel} disabled={regSubmitting}
                    className="px-4 py-2.5 rounded-xl border border-platinum-tint bg-white text-sm font-semibold text-midnight-indigo hover:bg-cloud-mist disabled:opacity-50">Hủy</button>}
                <button
                    type="submit"
                    disabled={regSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-action-blue hover:bg-glacier-blue text-white font-bold shadow-sm transition-colors text-sm disabled:opacity-50"
                >
                    {regSubmitting ? 'Đang xử lý…' : 'Xác nhận Đăng ký'}
                </button>
            </div>
        </form>
    </>;
}
