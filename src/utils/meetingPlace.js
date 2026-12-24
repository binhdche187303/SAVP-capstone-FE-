/** Nơi họp: tên phòng, nếu không gắn phòng thì địa điểm ghi trên Văn phòng điện tử (họp ngoài trường). */
export const meetingPlace = (meeting) => meeting?.room?.roomName || meeting?.room?.room_name || meeting?.room?.name
    || meeting?.roomName || meeting?.externalLocation?.trim() || 'Chưa gắn phòng';
