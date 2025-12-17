import { db } from "../SIGNUP_LOGIN/firebase_config.js";
import { doc, updateDoc, getDoc, addDoc, collection, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";

/**
 * Handles the client's response (confirm or cancel) to a reschedule request.
 * @param {string} appointmentId - The ID of the *new* (pending) appointment.
 * @param {string} notificationId - The ID of the notification document.
 * @param {string} action - Either 'confirm' or 'cancel'.
 */
export async function handleRescheduleConfirmation(appointmentId, notificationId, action) {
    const newAppointmentRef = doc(db, "appointments", appointmentId);
    const notificationRef = doc(db, "Notifications", notificationId);

    try {
        const newApptSnap = await getDoc(newAppointmentRef);
        if (!newApptSnap.exists()) {
            throw new Error("The appointment to be rescheduled could not be found.");
        }

        const newApptData = newApptSnap.data();
        const oldAppointmentId = newApptData.appointment.rescheduled_from_id;

        if (action === 'confirm') {
            // Client confirms the new time.
            await updateDoc(newAppointmentRef, { "appointment.status": "Confirmed" });
            // Mark the notification as read.
            await updateDoc(notificationRef, { read: true, message: `You confirmed the rescheduled appointment for ${newApptData.appointment.date}.` });

            // Notify admin that the reschedule was accepted.
            await addDoc(collection(db, "Notifications"), {
                recipientRole: "admin",
                message: `Client ${newApptData.clientName} has CONFIRMED the reschedule for ${newApptData.pet.name} to ${newApptData.appointment.date}.`,
                type: "reschedule_confirmed",
                read: false,
                timestamp: serverTimestamp()
            });

        } else if (action === 'cancel') {
            // Client cancels the reschedule, reverting the original appointment.
            await updateDoc(newAppointmentRef, { "appointment.status": "Canceled by Client" });

            if (oldAppointmentId) {
                const oldAppointmentRef = doc(db, "appointments", oldAppointmentId);
                await updateDoc(oldAppointmentRef, { "appointment.status": "Confirmed" }); // Revert to original state
            }
            // Mark the notification as read.
            await updateDoc(notificationRef, { read: true, message: `You declined the reschedule request. Your original appointment is still active.` });
        }

        alert(`The reschedule has been successfully ${action === 'confirm' ? 'confirmed' : 'canceled'}.`);

    } catch (error) {
        console.error("Error handling reschedule confirmation:", error);
        alert("There was an error processing your request. Please try again.");
    }
}