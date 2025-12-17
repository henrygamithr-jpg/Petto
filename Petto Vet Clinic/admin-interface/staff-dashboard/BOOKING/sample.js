// Prepare table: tableData[slot][service] = []
const tableData = {};
for (const slotLabel in displayTimeSlots) {
    tableData[slotLabel] = {};
    services.forEach(s => tableData[slotLabel][s] = []);
}

querySnapshot.forEach(doc => {
    const appointment = doc.data();
    const appointmentId = doc.id;
    const petName = appointment.pet.name;

    const ownerInfo = appointment.appointment?.owner || appointment.owner;
    const ownerName = ownerInfo
        ? `${ownerInfo.firstName || ''} ${ownerInfo.lastName || ''}`.trim()
        : (appointment.clientName || 'Unknown Owner');

    const status = appointment.appointment.status;
    const bookedServices = appointment.appointment.services;
    const startTime = appointment.appointment.startTime;

    if (["Arrived", "Finished", "Canceled", "Rescheduled"].includes(status)) return;

    const [hours, minutes] = startTime.split(':');
    const formattedTime = `${hours.padStart(2,'0')}:${minutes}`;

    // Find matching slot
    let foundSlot = null;
    for (const slotLabel in displayTimeSlots) {
        const slot = displayTimeSlots[slotLabel];
        if (formattedTime >= slot.start && formattedTime < slot.end) {
            foundSlot = slotLabel;
            break;
        }
    }
    if (!foundSlot) return;

    // Normalize service names
    let normalizedServices = bookedServices
        .map(dbService => services.find(s => s.toLowerCase() === dbService.toLowerCase()))
        .filter(Boolean);

    if (normalizedServices.length > 1 && normalizedServices.includes("Check-up")) {
        normalizedServices = normalizedServices.filter(s => s !== "Check-up");
    }

    // Determine primary column: first service in normalized list
    const primaryService = normalizedServices[0];

    const ownerData = {
        id: appointmentId,
        owner: ownerName,
        pet: petName,
        time: formattedTime,
        status,
        services: normalizedServices
    };

    // Push appointment ONLY to primary service column
    tableData[foundSlot][primaryService].push(ownerData);
});
