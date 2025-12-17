import { db, auth, serverTimestamp } from "../../../SIGNUP_LOGIN/firebase_config.js";
import { collection, query, where, getDocs, doc, updateDoc, getDoc, addDoc } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";
import { generateCalendar } from "./shared_calendar.js"; // Assume this is a required shared function

// =========================================================================
// --- CONSTANTS (SMS & EMAILJS) ---
// =========================================================================
export const SMS_API_KEY = 'g7iByJ1qddKUQUWTf8dacu5tgoeKWv9tuNxhiAjqz1IiPmfn3YupQxC4IU9I58JT';
const smsApiUrl = 'https://sms.skyio.site/api/sms/send';

// EMAILJS CONSTANTS
const EMAILJS_SERVICE_ID = "service_bxa3cjl";
const EMAILJS_TEMPLATE_ID = "template_6y5rdhu";
const EMAILJS_PUBLIC_KEY = "ZCLG0mHWUIHITl0SK"; // 👈 PASTE YOUR PUBLIC KEY HERE
// =========================================================================

// =========================================================================
// --- GLOBAL/TOP-LEVEL VARIABLES ---
// =========================================================================

let dateStr;
let rescheduleState = {
    id: null,
    containerElement: null,
    data: null,
};

// Elements defined later in DOMContentLoaded
let cancellationModal;
let closeBtn;
let sendCancellationBtn;
let rescheduleBtn;
let cancellationReasonTextarea;
let messageBox;
let messageTextEl;
let messageOkBtn;
let customConfirmModal;
let confirmTextEl;
let confirmYesBtn;
let confirmNoBtn;
let rescheduleModal;
let closeRescheduleModalBtn;
let prevMonthBtn;
let nextMonthBtn;
let calendarTitleEl;
let rescheduleCalendarBody;
let currentCalendarDate = new Date();
let appointmentsBody;
let selectedDateTitle;
let tableElement;
let dropdownUserNameEl;
let dropdownLogOutEl;
let isAppointmentToday;


// --- CONSTANTS AND INITIALIZATIONS ---
const displayTimeSlots = {
    "8:00 - 10:00": { start: "08:00", end: "10:00" },
    "10:00 - 12:00": { start: "10:00", end: "12:00" },
    "1:00 - 3:00": { start: "13:00", end: "15:00" },
    "3:00 - 5:00": { start: "15:00", end: "17:00" }
};
const services = ["Check-up", "Vaccination", "Deworming", "Surgery"];

// 💡 FIX: Add the serviceDurations map to correctly calculate appointment end times.
const serviceDurations = {
    "Check-up": 40,
    "Vaccination": 20,
    "Deworming": 20,
    "Surgery": 120,
};
// ----------------------------------------------------------------------------


// =========================================================================
// --- SMS & EMAIL NOTIFICATION FUNCTIONS (UPDATED EMAIL VARIABLE NAME) ---
// =========================================================================

export const sendSmsNotification = async (apiKey, toNumber, messageContent) => {
    // SMS logic remains the same (plain text)
    if (!apiKey.trim() || !toNumber.trim() || !messageContent) {
        console.error("SMS Error: Missing key, number, or message.");
        return false;
    }
    const phoneRegex = /^\+?[\d\s\-\(\)]+$/;
    if (!phoneRegex.test(toNumber)) {
        console.error("SMS Error: Invalid phone number format.");
        return false;
    }

    try {
        const requestBody = { to: toNumber, message: messageContent };
        const response = await fetch(smsApiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + apiKey
            },
            body: JSON.stringify(requestBody)
        });

        const responseData = await response.json();
        if (!response.ok) {
            console.error("SMS API responded with an error:", responseData);
            throw new Error(responseData.message || `HTTP error! status: ${response.status}`);
        }
        console.log("SMS sent successfully!", responseData);
        return true;

    } catch (error) {
        console.error("Error during SMS fetch/send:", error.message);
        return false;
    }
};

// RENAMED 'message' TO 'messageBody' TO CLARIFY IT'S THE HTML BODY
const sendEmailNotification = async (appointmentId, subject, messageBody) => {
    if (!appointmentId || !subject.trim() || !messageBody.trim()) {
        console.error("EmailJS Error: Missing appointmentId, subject, or message body.");
        return false;
    }
    try {
            // 1. Fetch the appointment document to get the owner's details
            const appointmentRef = doc(db, "appointments", appointmentId);
            const apptSnap = await getDoc(appointmentRef);
            if (!apptSnap.exists()) {
                console.error(`EmailJS Error: Appointment document with ID ${appointmentId} not found.`);
                return false;
            }
            const apptData = apptSnap.data();
    
            // 2. Get the owner's ID and then their email address from Firestore
            const ownerId = apptData.ownerId || apptData.owner?.id;
            const clientEmail = await getEmailAddress(apptData, ownerId);
            const clientName = apptData.appointment?.owner?.firstName || "Fur Parent";
    
            if (!clientEmail) {
                console.error(`EmailJS Error: Could not find email for owner ID ${ownerId}.`);
                return false;
            }

    // CRITICAL: templateParams must use 'message_html' which MUST MATCH the placeholder in your EmailJS template.
    const templateParams = {
        to_email: clientEmail,
        subject: subject,
        message_html: messageBody,
        client_name: clientName || "Fur Parent"
    };

        await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, templateParams);
        console.log("Email sent successfully via EmailJS!");
        return true;
    } catch (error) {
        console.error("Error sending email via EmailJS:", error);
        return false;
    }
};

const getPhoneNumber = async (apptData, ownerId) => {
    let phoneNum = apptData.userData?.phoneNum;

    if (!phoneNum && ownerId) {
        const ownerDocRef = doc(db, "users", ownerId);
        const ownerSnap = await getDoc(ownerDocRef);
        if (ownerSnap.exists() && ownerSnap.data().phoneNum) {
            phoneNum = ownerSnap.data().phoneNum;
        }
    }
    return phoneNum || null;
};

const getEmailAddress = async (apptData, ownerId) => {
    let email = apptData.userData?.email;

    if (!email && ownerId) {
        const ownerDocRef = doc(db, "users", ownerId);
        const ownerSnap = await getDoc(ownerDocRef);
        if (ownerSnap.exists() && ownerSnap.data().email) {
            email = ownerSnap.data().email;
        }
    }
    return email || null;
};

// =========================================================================
// --- CORE UI AND MODAL FUNCTIONS (UNCHANGED) ---
// =========================================================================

const showMessageBox = (message) => {
    messageTextEl.textContent = message;
    messageBox.style.display = 'block';
};

const showCustomConfirm = (message) => {
    confirmTextEl.textContent = message;
    customConfirmModal.style.display = 'block';

    return new Promise(resolve => {
        const handleYes = () => {
            confirmYesBtn.removeEventListener('click', handleYes);
            confirmNoBtn.removeEventListener('click', handleNo);
            customConfirmModal.style.display = 'none';
            resolve(true);
        };
        const handleNo = () => {
            confirmYesBtn.removeEventListener('click', handleYes);
            confirmNoBtn.removeEventListener('click', handleNo);
            customConfirmModal.style.display = 'none';
            resolve(false);
        };
        confirmYesBtn.addEventListener('click', handleYes);
        confirmNoBtn.addEventListener('click', handleNo);
    });
};


const openCancellationModal = async (id, containerElement) => {
    try {
        const appointmentRef = doc(db, "appointments", id);
        const apptSnap = await getDoc(appointmentRef);

        if (!apptSnap.exists()) {
            showMessageBox("Error: Could not find appointment details.");
            return;
        }
        rescheduleState.id = id;
        rescheduleState.containerElement = containerElement;
        rescheduleState.data = apptSnap.data();
        cancellationReasonTextarea.value = '';

        if (cancellationModal) {
            cancellationModal.style.display = 'block';
        } else {
            console.error("Cancellation Modal element is null!");
        }

    } catch (e) {
        console.error("Error fetching appointment details for modal:", e);
        showMessageBox("Error fetching appointment details. Please check console.");
    }
};

const closeCancellationModal = () => {
    if (cancellationModal) cancellationModal.style.display = 'none';
    rescheduleState.id = null;
    rescheduleState.containerElement = null;
    rescheduleState.data = null;
};


// =========================================================================
// --- CANCELLATION LOGIC (CUSTOM EMAIL CONTENT) ---
// =========================================================================

const finalizeCancellation = async (appointmentId, reason, containerElement) => {
    let finalMessage = "Cancellation processed and in-app notification sent.";

    try {
        const appointmentRef = doc(db, "appointments", appointmentId);

        await updateDoc(appointmentRef, {
            "appointment.status": 'Canceled',
            "appointment.cancellation_reason": reason
        });

        const apptSnap = await getDoc(appointmentRef);
        const apptData = apptSnap.data();
        const ownerId = apptData.ownerId || apptData.owner?.id;
        const petName = apptData.pet?.name || "the pet";
        const date = apptData.appointment.date;
        const time = apptData.appointment.startTime;
        const ownerName = apptData.owner?.firstName || "Fur Parent";

        const phoneNum = await getPhoneNumber(apptData, ownerId);
        const emailAddress = await getEmailAddress(apptData, ownerId);

        if (ownerId) {
            const notificationMessage = `Your appointment for ${date} at ${time} has been 'Canceled' by the clinic.           Reason: "${reason}"`;
            await addDoc(collection(db, "Notifications"), { recipientId: ownerId, message: notificationMessage, timestamp: serverTimestamp(), read: false, type: 'appointment_cancellation', appointmentId: appointmentId });

            // --- CUSTOM CANCELLATION MESSAGE (EMAIL) ---
            const cancellationMessage = `
                Hello ${ownerName},<br><br>
                We sincerely apologize, but we need to cancel your appointment for ${petName} scheduled for ${date} at ${time}.<br><br>
                Clinic Cancellation Reason: <i>${reason}</i><br><br>
                Please call us to reschedule at your earliest convenience. We appreciate your understanding.<br><br>
                --- Petto Veterinary Clinic.
            `;
            const emailSubject = `❌ CANCELLATION: Appointment Canceled for ${petName} on ${date}`;
            // ------------------------------------------------

            if (phoneNum) {
                // SMS must be plain text
                const smsMessage = `ATTENTION: Your appointment for ${petName} on ${date} at ${time} is CANCELLED. Reason: "${reason}". Please contact us for rebooking. - Petto Veterinary Clinic.`;
                const smsSentSuccess = await sendSmsNotification(SMS_API_KEY, phoneNum, smsMessage);
                finalMessage += smsSentSuccess ? " SMS cancellation notice was successfully sent." : " SMS cancellation notice failed to send (Check console).";
            } else {
                finalMessage += " SMS cancellation notice was not sent: Phone number is missing.";
            }

            if (emailAddress) {
                // PASSES THE HTML CONTENT
                const emailSentSuccess = await sendEmailNotification(appointmentId, emailSubject, cancellationMessage);
                finalMessage += emailSentSuccess ? " Email cancellation notice was successfully sent." : " Email cancellation notice failed to send (Check console).";
            } else {
                finalMessage += " Email cancellation notice was not sent: Email address is missing.";
            }

        } else {
            finalMessage = "Cancellation processed, but could not send notification: Owner ID missing.";
        }

        if (containerElement && containerElement.parentNode) {
            containerElement.remove();
            showMessageBox(finalMessage);
        }
    } catch (e) {
        console.error("Error during final cancellation process:", e);
        showMessageBox("Error canceling appointment. Please check the console for details.");
    } finally {
        closeCancellationModal();
    }
};

const handleSendCancellation = () => {
    if (!rescheduleState.id || !rescheduleState.containerElement) return;
    const reason = cancellationReasonTextarea.value.trim();
    if (reason.length < 5) {
        showMessageBox("Please provide a cancellation reason of at least 5 characters.");
        return;
    }
    finalizeCancellation(rescheduleState.id, reason, rescheduleState.containerElement);
};


// =========================================================================
// --- RESCHEDULE LOGIC (CUSTOM EMAIL CONTENT) ---
// =========================================================================
const handleReschedule = async () => {
    if (!rescheduleState.id || !rescheduleState.data) { showMessageBox("Error: No appointment selected to reschedule."); return; }
    // FIX: Safely access owner info from either top-level or nested structure
    const ownerInfo = rescheduleState.data.owner || rescheduleState.data.appointment?.owner;

    const petName = rescheduleState.data.pet.name;
    const ownerName = ownerInfo ? `${ownerInfo.firstName} ${ownerInfo.lastName}` : 'Unknown Owner';

    const modalTitleEl = document.querySelector('#rescheduleModal .reschedule-modal-content h3');
    if (modalTitleEl) modalTitleEl.textContent = `Reschedule for ${petName} (${ownerName})`;

    if (cancellationModal) cancellationModal.style.display = 'none';
    if (rescheduleModal) rescheduleModal.style.display = 'block';
    updateRescheduleCalendar();
};

function updateRescheduleCalendar() {
    const month = currentCalendarDate.getMonth();
    const year = currentCalendarDate.getFullYear();
    if (calendarTitleEl) calendarTitleEl.textContent = `${new Date(year, month).toLocaleString('default', { month: 'long' })} ${year}`;
    if (rescheduleCalendarBody) generateCalendar(month, year, rescheduleCalendarBody, (date) => handleDateSelection(date));
}

const handleDateSelection = async (newDate) => {
    if (!rescheduleState.id || !rescheduleState.data) { showMessageBox("Error: No appointment selected to reschedule."); return; }
    const oldDate = rescheduleState.data.appointment.date;
    const time = rescheduleState.data.appointment.startTime;
    const servicesToReschedule = rescheduleState.data.appointment.services;
    const petName = rescheduleState.data.pet.name;
    let finalMessage = "Appointment successfully rescheduled. Client must confirm.";

    try {
        // --- Conflict Check ---
        const q = query(collection(db, "appointments"), where("appointment.date", "==", newDate), where("appointment.startTime", "==", time), where("appointment.status", "in", ["Confirmed", "Pending"]));
        const querySnapshot = await getDocs(q);
        let isConflict = false;
        if (!querySnapshot.empty) {
            querySnapshot.forEach(doc => {
                const existingServices = doc.data().appointment.services;
                if (servicesToReschedule.some(service => existingServices.includes(service))) { isConflict = true; }
            });
        }
        if (isConflict) { showMessageBox(`An appointment for the same service and time already exists on ${newDate}. Please choose a different date.`); return; }
        // -----------------------------------

        const confirmation = await showCustomConfirm(`Reschedule appointment for ${petName} at ${time} to the new date ${newDate}?`);
        if (!confirmation) return;

        const newAppointmentData = {
            ...rescheduleState.data,
            appointment: { ...rescheduleState.data.appointment, date: newDate, status: 'Pending Client Confirmation', rescheduled_from: oldDate, }
        };
        const newAppointmentRef = await addDoc(collection(db, "appointments"), newAppointmentData);

        const appointmentRef = doc(db, "appointments", rescheduleState.id);
        await updateDoc(appointmentRef, {
            "appointment.status": 'Rescheduled',
            "appointment.rescheduled_to": newDate,
            "appointment.new_appointment_id": newAppointmentRef.id
        });

        const ownerId = rescheduleState.data.ownerId || rescheduleState.data.owner?.id;
        const ownerName = rescheduleState.data.owner ? `${rescheduleState.data.owner.firstName} ${rescheduleState.data.owner.lastName}` : "Fur Parent";
        if (ownerId) {
            const phoneNum = await getPhoneNumber(rescheduleState.data, ownerId);
            const emailAddress = await getEmailAddress(rescheduleState.data, ownerId);

            const notificationMessage = `Your appointment for ${oldDate} at ${time} has been moved to **${newDate}**. Please confirm or cancel this new schedule.`;
            await addDoc(collection(db, "Notifications"), { recipientId: ownerId, message: notificationMessage, timestamp: serverTimestamp(), read: false, type: 'reschedule_confirmation_required', appointmentId: newAppointmentRef.id });

            // --- CUSTOM RESCHEDULE MESSAGE (EMAIL) ---
            const rescheduleText = `
                Hello ${ownerName},<br><br>
                We have sent a new schedule proposal for ${petName}.<br><br>
                Old Schedule: ${oldDate} @ ${time}<br>
                New Schedule Proposal: ${newDate} @ ${time}<br><br>
                To finalize the reschedule, please open our mobile/web application to CONFIRM or CANCEL this new schedule. *Your action is required to confirm the new booking.<br><br>
                --- Petto Veterinary Clinic.
            `;
            const emailSubject = `🔔 ATTENTION: Appointment Rescheduled for ${petName} on ${newDate}`;
            // ------------------------------------------------

            if (phoneNum) {
                // SMS must be plain text
                const smsMessage = `NOTICE: Your appointment for ${petName} on ${oldDate} at ${time} has been moved to ${newDate}. - Petto Veterinary Clinic.`;
                const smsSentSuccess = await sendSmsNotification(SMS_API_KEY, phoneNum, smsMessage);
                finalMessage += smsSentSuccess ? " SMS notice sent." : " SMS notice failed to send.";
            } else {
                finalMessage += " SMS not sent: Phone number missing.";
            }

            if (emailAddress) {
                // PASSES THE HTML CONTENT
                const emailSentSuccess = await sendEmailNotification(newAppointmentRef.id, emailSubject, rescheduleText);
                finalMessage += emailSentSuccess ? " Email notice sent." : " Email notice failed to send.";
            } else {
                finalMessage += " Email notice not sent: Email address missing.";
            }
        }

        showMessageBox(finalMessage);
        window.location.href = `bookedAppointments.html?date=${newDate}`;

    } catch (e) {
        console.error("Error during reschedule process:", e);
        showMessageBox("Error rescheduling appointment. Please check the console for details.");
    } finally {
        if (rescheduleModal) rescheduleModal.style.display = 'none';
        rescheduleState.id = null;
        rescheduleState.containerElement = null;
        rescheduleState.data = null;
    }
};

// =========================================================================
// --- REMIND LOGIC (CUSTOM EMAIL CONTENT) ---
// =========================================================================

const handleRemind = async (appointmentId) => {
    const confirmation = await showCustomConfirm("Send a reminder notification (Dashboard, SMS) to the patient?");
    if (!confirmation) return;

    let finalMessage = "Reminder sent successfully (In-app).";

    try {
        const appointmentRef = doc(db, "appointments", appointmentId);
        const apptSnap = await getDoc(appointmentRef);
        if (!apptSnap.exists()) { showMessageBox("Error: Appointment not found for reminder."); return; }

        const apptData = apptSnap.data();
        const ownerId = apptData.ownerId || apptData.owner?.id;
        if (!ownerId) { showMessageBox("Error: Could not find patient ID to send reminder."); return; }

        const date = apptData.appointment.date;
        const time = apptData.appointment.startTime;
        const petName = apptData.pet?.name || "your pet";
        const ownerName = apptData.owner?.firstName || "Fur Parent";

        const phoneNum = await getPhoneNumber(apptData, ownerId);
        const emailAddress = await getEmailAddress(apptData, ownerId);

        const notificationMessage = `REMINDER: You have an appointment for ${date} at ${time} coming up soon. Please plan to arrive on time.`;
        await addDoc(collection(db, "Notifications"), { recipientId: ownerId, message: notificationMessage, timestamp: serverTimestamp(), read: false, type: 'appointment_reminder', appointmentId: appointmentId });

        // --- CUSTOM REMINDER MESSAGE (EMAIL) ---
        const reminderText = `
            Hello ${ownerName},<br><br>
            This is a friendly reminder that you have a scheduled appointment for ${petName} on ${date} at ${time}.<br><br>
            Please ensure that:
            <ul>
                <li>You are prepared to arrive 15 minutes before your appointment time.</li>
                <li>You bring any necessary documents (e.g., vaccination records).</li>
            </ul>
            We look forward to seeing you!<br><br>
            --- Petto Veterinary Clinic.
        `;
        const emailSubject = `⏰ REMINDER: Appointment for ${petName} on ${date} is Soon`;
        // ------------------------------------------------

        if (phoneNum) {
            // SMS must be plain text
            const smsMessage = `REMINDER: You have an appointment for ${petName} on ${date} at ${time}. Please plan to arrive on time. - Petto Veterinary Clinic.`;
            const smsSentSuccess = await sendSmsNotification(SMS_API_KEY, phoneNum, smsMessage);

            finalMessage += smsSentSuccess ? " SMS reminder was successfully sent." : " SMS reminder failed to send.";
        } else {
            finalMessage += " SMS reminder was not sent: Phone number missing.";
        }

        if (emailAddress) {
            // PASSES THE HTML CONTENT
            const emailSentSuccess = await sendEmailNotification(appointmentId, emailSubject, reminderText);
            finalMessage += emailSentSuccess ? " Email reminder was successfully sent." : " Email reminder failed to send.";
        } else {
            finalMessage += " Email reminder was not sent: Email address missing.";
        }

        showMessageBox(finalMessage);

    } catch (error) {
        console.error("Error sending reminder notification:", error);
        showMessageBox("Failed to send reminder. Please check the console.");
    }
};

// =========================================================================
// --- CONFIRMATION LOGIC (CUSTOM EMAIL CONTENT) ---
// =========================================================================

const handleConfirmAndDisplay = async (event, appointmentId, statusSpan) => {
    const confirmation = await showCustomConfirm("Do you want to confirm this appointment? A notification (Dashboard, SMS, and Email) will be sent to the patient.");
    if (!confirmation) return;

    let finalMessage = "Appointment confirmed and dashboard notification sent.";

    try {
        const appointmentRef = doc(db, "appointments", appointmentId);
        const apptSnap = await getDoc(appointmentRef);
        if (!apptSnap.exists()) { showMessageBox("Failed to confirm: Appointment data missing."); return; }

        const apptData = apptSnap.data();
        const ownerId = apptData.ownerId || apptData.owner?.id;
        if (!ownerId) { showMessageBox("Confirmation failed: Could not find patient ID."); return; }

        const date = apptData.appointment.date;
        const time = apptData.appointment.startTime;
        const petName = apptData.pet?.name || "your pet";
        const ownerName = apptData.owner?.firstName || "Fur Parent";

        await updateDoc(appointmentRef, { "appointment.status": 'Confirmed' });

        const phoneNum = await getPhoneNumber(apptData, ownerId);
        const emailAddress = await getEmailAddress(apptData, ownerId);

        const notificationMessage = `Your appointment for ${date} at ${time} has been Confirmed! We look forward to seeing you.`;
        await addDoc(collection(db, "Notifications"), { recipientId: ownerId, message: notificationMessage, timestamp: serverTimestamp(), read: false, type: 'appointment_status', appointmentId: appointmentId });

        // --- CUSTOM CONFIRMATION MESSAGE (EMAIL) ---
        const confirmationText = `
            Hello ${ownerName},<br><br>
            We are pleased to confirm your appointment for ${petName} on ${date} at ${time}.<br><br>
            Please note the following:
            <ul>
                <li>We encourage you to arrive 15 minutes before your scheduled time.</li>
                <li>Kindly bring ${petName}'s vaccination record (if available).</li>
            </ul>
            Thank you, and we look forward to your visit!
            <br><br>
            --- Petto Veterinary Clinic.
        `;
        const emailSubject = `✅ CONFIRMATION: Appointment Confirmed for ${petName} on ${date}`;
        // ------------------------------------------------

        if (phoneNum) {
            // SMS must be plain text
            const smsMessage = `CONFIRMED: Your appointment for ${petName} on ${date} at ${time} is confirmed. Kindly arrive 15 mins early. - Petto Veterinary Clinic.`;
            const smsSentSuccess = await sendSmsNotification(SMS_API_KEY, phoneNum, smsMessage);
            finalMessage += smsSentSuccess ? " SMS confirmation was successfully sent." : " SMS confirmation failed to send.";
        } else {
            finalMessage += " SMS confirmation was not sent: Phone number missing.";
        }

        if (emailAddress) {
            // PASSES THE HTML CONTENT
            const emailSentSuccess = await sendEmailNotification(appointmentId, emailSubject, confirmationText);
            finalMessage += emailSentSuccess ? " Email confirmation was successfully sent." : " Email confirmation failed to send.";
        } else {
            finalMessage += " Email confirmation was not sent: Email address missing.";
        }

        showMessageBox(finalMessage);

        event.target.style.display = 'none';
        const confirmedSpan = document.createElement('span');
        confirmedSpan.textContent = 'Confirmed';
        confirmedSpan.classList.add('status', 'confirmed');
        statusSpan.parentNode.replaceChild(confirmedSpan, statusSpan);

    } catch (error) {
        console.error("Error confirming appointment or sending notification:", error);
        showMessageBox("Failed to confirm appointment or send notification. Please try again.");
    }
};

/**
 * Handles status updates and directs 'Canceled' status to the modal.
 */
const handleStatusChange = async (appointmentId, newStatus, containerElement, clickedButton) => {

    if (newStatus === 'Canceled') {
        await openCancellationModal(appointmentId, containerElement);
        return;
    }

    if (newStatus === 'Arrived' && clickedButton && clickedButton.disabled) {
        showMessageBox("The 'Has Arrived' button is only active for today's appointments.");
        return;
    }

    try {
        const updatePayload = { "appointment.status": newStatus };
        if (newStatus === 'Arrived') {
            updatePayload["appointment.arrival_time"] = new Date().toISOString();
        }

        const appointmentRef = doc(db, "appointments", appointmentId);
        await updateDoc(appointmentRef, updatePayload);
        console.log(`Appointment ${appointmentId} status updated to: ${newStatus}`);

        if (newStatus === 'Arrived') {
            if (containerElement && containerElement.parentNode) {
                containerElement.remove();
                showMessageBox(`Appointment marked as ${newStatus}.`);
            }
        }

    } catch (e) {
        console.error("Error updating appointment status:", e);
        showMessageBox("Error updating status. Please try again.");
    }
};


// =========================================================================
// --- RENDERING LOGIC (loadAppointments) ---
// =========================================================================

const loadAppointments = async (date) => {
    console.log("🔍 FIXED loadAppointments running...");

    const displayDate = new Date(date).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    selectedDateTitle.textContent = `Appointments for ${displayDate}`;
    appointmentsBody.innerHTML = '';

    try {
        const q = query(collection(db, "appointments"), where("appointment.date", "==", date));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            appointmentsBody.innerHTML = '<tr><td colspan="5">No appointments booked for this date.</td></tr>';
            if (tableElement) tableElement.style.display = 'none';
            return;
        }

        // 1. Create a flat list of all appointments with necessary data
        const allAppointments = [];

        // Organize appointments
        querySnapshot.forEach((doc) => {
            const appointment = doc.data();
            const appointmentId = doc.id;

            if (appointment.appointment && !["Arrived", "Finished", "Canceled", "Rescheduled"].includes(appointment.appointment.status)) {
                const ownerInfo = appointment.appointment?.owner || appointment.owner;
                const ownerName = ownerInfo ? `${ownerInfo.firstName || ''} ${ownerInfo.lastName || ''}`.trim() : (appointment.clientName || 'Unknown Owner');

                allAppointments.push({
                    id: appointmentId,
                    owner: ownerName,
                    pet: appointment.pet.name,
                    time: appointment.appointment.startTime,
                    status: appointment.appointment.status,
                    allServices: appointment.appointment.services || []
                });
            }
        });

        // 2. Sort all appointments by their start time
        allAppointments.sort((a, b) => a.time.localeCompare(b.time));

        // 3. Render a new row for each appointment
        allAppointments.forEach(appt => {
            const row = document.createElement('tr');

            // --- Time Slot Cell (Now shows specific appointment time) ---
            const timeSlotCell = document.createElement('td');
            const [h, m] = appt.time.split(':').map(Number);
            const startDate = new Date();
            startDate.setHours(h, m, 0, 0);
            const totalDuration = appt.allServices.reduce((sum, s) => sum + (serviceDurations[s] || 0), 0);
            const endDate = new Date(startDate.getTime() + totalDuration * 60000);
            const timeRange = `${startDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })} - ${endDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
            timeSlotCell.textContent = timeRange;
            row.appendChild(timeSlotCell);
            // ---------------------------------------------------------

            // --- NEW: Determine the single column for display ---
            // The appointment will only be shown in the column corresponding to its LAST listed service.
            const displayColumnService = appt.allServices.length > 0 ? appt.allServices[appt.allServices.length - 1] : null;

            // --- Service Cells (One for each service type) ---
            services.forEach(service => {
                const cell = document.createElement('td');
                cell.classList.add('appointment-cell');

                // MODIFIED: Only render the appointment if the current column's service matches the designated display service.
                if (service === displayColumnService) {
                    const mainApptContainer = document.createElement('div');
                    mainApptContainer.classList.add('appointment-item-container');

                    const appointmentDiv = document.createElement('div');
                    appointmentDiv.innerHTML = `
                        <strong>${appt.owner || 'Unknown Owner'} (${appt.pet})</strong><br>
                        <span class="services-list">Services: ${appt.allServices.join(', ')}</span><br>
                        <span class="status ${appt.status.toLowerCase()}">${appt.status}</span><br>
                    `;

                    const statusSpan = appointmentDiv.querySelector('.status');
                    const buttonContainer = document.createElement('div');
                    buttonContainer.classList.add('actions');

                    const confirmButton = document.createElement('button');
                    confirmButton.textContent = 'Confirm';
                    confirmButton.classList.add('btn', 'btn-confirm');
                    if (appt.status === 'Pending') {
                        confirmButton.addEventListener('click', (e) => handleConfirmAndDisplay(e, appt.id, statusSpan));
                    } else {
                        confirmButton.style.display = 'none';
                    }

                    const remindButton = document.createElement('button');
                    remindButton.textContent = 'Remind';
                    remindButton.classList.add('btn', 'btn-remind');
                    remindButton.addEventListener('click', () => handleRemind(appt.id));

                    const arrivedButton = document.createElement('button');
                    arrivedButton.textContent = 'Has Arrived';
                    arrivedButton.classList.add('btn', 'btn-arrived');
                    if (!isAppointmentToday) {
                        arrivedButton.disabled = true;
                        arrivedButton.style.opacity = '0.5';
                    }
                    arrivedButton.addEventListener('click', () => handleStatusChange(appt.id, 'Arrived', mainApptContainer, arrivedButton));

                    const canceledButton = document.createElement('button');
                    canceledButton.textContent = 'Cancel';
                    canceledButton.classList.add('btn', 'btn-cancel');
                    canceledButton.addEventListener('click', () => handleStatusChange(appt.id, 'Canceled', mainApptContainer));

                    buttonContainer.append(confirmButton, remindButton, arrivedButton, canceledButton);
                    mainApptContainer.append(appointmentDiv, buttonContainer);
                    cell.appendChild(mainApptContainer);
                } else {
                    cell.classList.add('empty-slot');
                }
                row.appendChild(cell);
            });

            appointmentsBody.appendChild(row);
        });

        if (tableElement) tableElement.style.display = 'table';

    } catch (err) {
        console.error("Error fetching documents:", err);
        appointmentsBody.innerHTML = '<tr><td colspan="5">Error loading appointments. Please try again.</td></tr>';
    }
};




// =========================================================================
// --- USER AUTHENTICATION AND ROLE CHECK ---
// =========================================================================

async function checkUserRole(user) {
    try {
        const userDocRef = doc(db, "users", user.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
            const role = userDocSnap.data().role;
            if (dropdownUserNameEl) dropdownUserNameEl.textContent = user.email;

            if (role === 'admin' || role === 'staff') {
                if (dateStr) {
                    loadAppointments(dateStr);
                } else {
                    selectedDateTitle.textContent = "Appointments for (Please select a date from the calendar)";
                }
            } else {
                if (selectedDateTitle) selectedDateTitle.textContent = 'Access Denied. You must be staff or admin.';
                if (appointmentsBody) appointmentsBody.innerHTML = '<tr><td colspan="5">Access Denied. Only staff/admin can view scheduled appointments.</td></tr>';
            }
        } else {
            if (selectedDateTitle) selectedDateTitle.textContent = 'Error: User profile not found. Access denied.';
            console.error("User document missing:", user.uid);
        }
    } catch (e) {
        if (selectedDateTitle) selectedDateTitle.textContent = 'Error checking user role. Please try again.';
        console.error("Error in checkUserRole:", e);
    }
}


// =========================================================================
// --- DOM CONTENT LOADED (START OF EXECUTION) ---
// =========================================================================

document.addEventListener('DOMContentLoaded', async () => {

    if (typeof emailjs !== 'undefined') {
        emailjs.init({
            publicKey: EMAILJS_PUBLIC_KEY,
        });
    } else {
        console.error("EmailJS SDK not loaded. Email notifications will fail.");
    }

    // --- Initializations (ELEMENTS) ---
    const params = new URLSearchParams(window.location.search);
    dateStr = params.get('date');

    appointmentsBody = document.getElementById('appointments-body');
    selectedDateTitle = document.getElementById('selected-date');
    tableElement = document.querySelector('table');
    dropdownUserNameEl = document.getElementById('dropdownUserName');
    dropdownLogOutEl = document.getElementById('dropdownLogOut');

    // Initialize ALL modal elements
    cancellationModal = document.getElementById('cancellationModal');
    closeBtn = cancellationModal ? cancellationModal.querySelector('.close-btn') : null;
    sendCancellationBtn = document.getElementById('sendCancellationBtn');
    rescheduleBtn = document.getElementById('rescheduleBtn');
    cancellationReasonTextarea = document.getElementById('cancellationReason');

    rescheduleModal = document.getElementById('rescheduleModal');
    closeRescheduleModalBtn = document.getElementById('closeRescheduleModalBtn');
    prevMonthBtn = document.getElementById('prevMonthBtn');
    nextMonthBtn = document.getElementById('nextMonthBtn');
    calendarTitleEl = document.getElementById('calendar-title');
    rescheduleCalendarBody = document.getElementById('reschedule-calendar-body');

    messageBox = document.getElementById('messageBox');
    messageTextEl = document.getElementById('messageText');
    messageOkBtn = document.getElementById('messageOkBtn');
    customConfirmModal = document.getElementById('customConfirmModal');
    confirmTextEl = document.getElementById('confirmText');
    confirmYesBtn = document.getElementById('confirmYes');
    confirmNoBtn = document.getElementById('confirmNo');

    // --- Attach Modal Event Listeners ---
    if (closeBtn) closeBtn.onclick = closeCancellationModal;

    // Universal Modal Closer (handles clicks outside the modal)
    window.onclick = e => {
        if (e.target === customConfirmModal && customConfirmModal) customConfirmModal.style.display = 'none';
        if (e.target === rescheduleModal && rescheduleModal) rescheduleModal.style.display = 'none';
        if (e.target === cancellationModal && cancellationModal) closeCancellationModal();
        if (e.target === messageBox && messageBox) messageBox.style.display = 'none';
    };

    if (messageOkBtn) { messageOkBtn.onclick = () => { if (messageBox) messageBox.style.display = 'none'; }; }

    // Main action buttons
    if (sendCancellationBtn) sendCancellationBtn.addEventListener('click', handleSendCancellation);
    if (rescheduleBtn) rescheduleBtn.addEventListener('click', handleReschedule);

    // Reschedule calendar controls
    if (closeRescheduleModalBtn) closeRescheduleModalBtn.onclick = () => { if (rescheduleModal) rescheduleModal.style.display = 'none'; };
    if (prevMonthBtn) prevMonthBtn.onclick = () => { currentCalendarDate.setMonth(currentCalendarDate.getMonth() - 1); updateRescheduleCalendar(); };
    if (nextMonthBtn) nextMonthBtn.onclick = () => { currentCalendarDate.setMonth(currentCalendarDate.getMonth() + 1); updateRescheduleCalendar(); };

    // --- Date Check ---
    const currentDate = new Date();
    const todayStr = currentDate.getFullYear() + '-' + String(currentDate.getMonth() + 1).padStart(2, '0') + '-' + String(currentDate.getDate()).padStart(2, '0');
    isAppointmentToday = dateStr === todayStr;

    // --- Authentication Check ---
    onAuthStateChanged(auth, (user) => {
        if (user) {
            checkUserRole(user);
        } else {
            if (selectedDateTitle) selectedDateTitle.textContent = 'You are not logged in. Redirecting...';
            if (appointmentsBody) appointmentsBody.innerHTML = '<tr><td colspan="5">Please log in to view appointments.</td></tr>';
        }
    });

    if (dropdownLogOutEl) {
        dropdownLogOutEl.addEventListener('click', (e) => {
            e.preventDefault();
            if (typeof logOut === 'function') {
                logOut();
            } else {
                showMessageBox('Logout function not found.');
            }
        });
    }
});