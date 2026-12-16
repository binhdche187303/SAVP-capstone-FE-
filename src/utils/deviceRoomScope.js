// Confirmed room duties from the real camera inventory and hall assignment.
const CONFIRMED_ROOMS = {
    'T1-2': ['A103'],
    'T1-5': ['A102'],
    'T2-1': ['A204BIS'],
    'HT-1': ['HOI-TRUONG-A'],
    'HT-2': ['HOI-TRUONG-A'],
};
const normalize = (value) => String(value || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toUpperCase().replace(/[^A-Z0-9]/g, '');
const roomLabel = (value) => normalize(value).replace(/^PHONGHOP/, '').replace(/^PHONG/, '');

export function getDeviceRoomOptions(device, rooms) {
    if (!device) return [];
    const active = rooms.filter(room => room.isActive !== false && room.is_active !== false);
    // A face server is shared processing infrastructure, not a physical camera.
    if (device.device_type === 'face_server') return active;
    if (!['ip_camera', 'security_camera', 'room_camera'].includes(device.device_type)) return [];
    const confirmed = CONFIRMED_ROOMS[String(device.device_code || '').toUpperCase()];
    if (confirmed) return active.filter(room => confirmed.map(normalize).includes(normalize(room.roomCode)));

    // Use explicit room duties only. A hallway/gate tag or a nearby drawing point
    // is insufficient evidence to attach a camera to a meeting room.
    const tags = Array.isArray(device.metadata_json?.tags) ? device.metadata_json.tags : [];
    const matches = new Set();
    for (const tag of tags) {
        if (!/phòng|phong|hội trường|hoi truong/i.test(String(tag))) continue;
        const label = roomLabel(tag);
        const exact = active.filter(room => roomLabel(room.roomName) === label || normalize(room.roomCode) === label);
        if (exact.length === 1) { matches.add(exact[0]); continue; }
        // A short duty like "Phòng 102" may identify A102 only if unambiguous.
        if (/^\d+$/.test(label)) {
            const numbered = active.filter(room => normalize(room.roomCode).replace(/^[A-Z]+/, '') === label);
            if (numbered.length === 1) matches.add(numbered[0]);
        }
    }
    return active.filter(room => matches.has(room));
}
