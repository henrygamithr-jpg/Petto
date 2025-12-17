// adminNotifications.js

// Import Firestore functions and db from firebase_config.js
import { db } from "../../SIGNUP_LOGIN/firebase_config.js";
import { collection, query, onSnapshot, doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";

// --- DOM Elements from adminDash.html ---
const notificationBadge = document.getElementById('notificationBadge');
const notificationDropdown = document.getElementById('notificationDropdown');
const notificationContainer = document.getElementById('notificationContainer');

// Note: The logic for managing static notifications is removed to simplify the real-time goal.
// The badge count will reflect the total number of items in the dropdown (static + new).
let notificationCount = parseInt(notificationBadge.textContent) || 0; 

// --- Helper Functions (Adapted from client_dash.js) ---

/**
 * Formats a JavaScript Date object to a readable string.
 * @param {Date} dateObject 
 * @returns {string} 
 */
const formatTimestamp = (dateObject) => {
    if (dateObject instanceof Date) {
        return dateObject.toLocaleString(undefined, {
            year: 'numeric', month: 'short', day: 'numeric', 
            hour: '2-digit', minute: '2-digit'
        });
    }
    return 'Unknown Time';
};

/**
 * Renders a new appointment notification item to the dropdown.
 * Since Admin watches the 'appointments' collection, the notification is the appointment itself.
 * We treat every new addition as an UNREAD notification.
 * @param {Object} appointmentData - The full appointment document data.
 * @param {string} docId - The Firestore document ID.
 * @param {Date} creationTime - The timestamp of the document's creation.
 */
function renderNewAppointmentNotification(appointmentData, docId, creationTime) {
    
    // --- Data Extraction ---
    const petName = appointmentData.pet?.name || 'Unknown Pet';
    const date = appointmentData.appointment?.date || 'Unknown Date';
    const time = appointmentData.appointment?.startTime || '';
    const ownerFirstName = appointmentData.owner?.firstName || '';
    const ownerLastName = appointmentData.owner?.lastName || 'Client';
    const ownerName = `${ownerFirstName} ${ownerLastName}`.trim();

    const message = `NEW BOOKING: ${petName} (${ownerName}) on ${date} ${time}`;
    const formattedTime = formatTimestamp(creationTime);
    
    // --- UI Rendering ---
    const notificationItem = document.createElement('div');
    notificationItem.classList.add('notification-item', 'unread', 'dynamic-notif');
    
    // The notification object contains the style logic from client_dash.js
    notificationItem.innerHTML = `
        <div style="font-weight: bold; font-size: 0.95rem;">
            ${message}
        </div>
        <div style="font-size: 0.75rem; color: #0077b6; margin-top: 3px;">
            ${formattedTime}
        </div>
    `;

    // 1. Insert the new notification at the top of the dropdown
    const existingItems = notificationDropdown.querySelectorAll('.notification-item');
    if (existingItems.length > 0) {
        notificationDropdown.insertBefore(notificationItem, existingItems[0]);
    } else {
        // Fallback: If no existing static items, append it (or insert before an empty message if present)
        const emptyMessage = notificationDropdown.querySelector('#emptyNotificationMessage');
        if (emptyMessage) {
             notificationDropdown.insertBefore(notificationItem, emptyMessage);
        } else {
             notificationDropdown.appendChild(notificationItem);
        }
    }

    // 2. Update the badge count
    notificationCount++;
    notificationBadge.textContent = notificationCount;
    notificationBadge.style.display = 'block'; 
}

/**
 * Sets up a real-time listener to detect new appointment documents.
 */
function setupNewAppointmentListener() {
    const appointmentsRef = collection(db, "appointments");

    // We order by creation time (desc) to ensure we check the newest first. 
    // This assumes your appointment documents have a 'createdAt' field set by serverTimestamp().
    const q = query(appointmentsRef); 

    // A flag to ensure we ignore all existing appointments when the page loads
    let initialLoad = true;
    let initialDocIds = new Set();

    console.log("Starting appointment listener...");
    
    // Set up the real-time listener
    onSnapshot(q, (snapshot) => {
        
        // 1. Handle Initial Load
        if (initialLoad) {
            // Collect all current document IDs to ignore them
            snapshot.docs.forEach(doc => initialDocIds.add(doc.id));
            initialLoad = false;
            console.log(`Initial load complete. Ignoring ${initialDocIds.size} existing appointments.`);
            return;
        }

        // 2. Process Changes (Only runs for actual real-time updates after initialLoad)
        snapshot.docChanges().forEach((change) => {
            
            // Only interested in true ADDED documents that weren't part of the initial set
            if (change.type === "added" && !initialDocIds.has(change.doc.id)) {
                
                const newAppointment = change.doc.data();
                
                // CRITICAL: Determine the creation time for display. 
                // We use the Firestore Document ID's internal timestamp as a reliable fallback,
                // or if the document has a 'createdAt' field, we use that.
                const creationTime = newAppointment.createdAt && newAppointment.createdAt.toDate ? 
                                     newAppointment.createdAt.toDate() : new Date();

                if (newAppointment.pet?.name && newAppointment.appointment?.date) {
                    renderNewAppointmentNotification(newAppointment, change.doc.id, creationTime);
                }

                // Add to set so we don't process it again if the listener reconnects
                initialDocIds.add(change.doc.id); 
            }
        });
        
    }, (error) => {
        console.error("Error setting up real-time appointments listener:", error);
    });
}

// Initialize the listener when the script loads
setupNewAppointmentListener();

// --- Dropdown Management (UX - Toggles 'show' class and clears 'unread' state) ---

notificationContainer.addEventListener('click', (e) => {
    e.stopPropagation();
    // Toggle dropdown visibility using the 'show' class
    const isVisible = notificationDropdown.classList.contains('show');
    
    if (!isVisible) {
        notificationDropdown.classList.add('show');
    } else {
        // When closing the dropdown, reset the badge and mark items as visually 'read'
        notificationDropdown.classList.remove('show');
        
        // Mark all dynamic notifications as visually 'read'
        const unreadItems = notificationDropdown.querySelectorAll('.dynamic-notif.unread');
        unreadItems.forEach(item => {
            item.classList.remove('unread');
            // Remove bold/blue styling from the message and timestamp
            const messageDiv = item.querySelector('div:first-child');
            if (messageDiv) messageDiv.style.fontWeight = 'normal';
            const timestampDiv = item.querySelector('div:last-child');
            if (timestampDiv) timestampDiv.style.color = '#666'; // Neutral color for read timestamps
        });
        
        // Reset the badge count to the number of *static* unread items, or 0.
        // For simplicity, we just reset it to 0 and hide it, assuming staff address all new items.
        notificationBadge.style.display = 'none'; 
        notificationCount = 0; 
    }
});

// Close the dropdown if the user clicks outside of it
document.addEventListener('click', (e) => {
    if (notificationDropdown.classList.contains('show') && !notificationContainer.contains(e.target) && !e.target.closest('#notificationContainer')) {
        notificationDropdown.classList.remove('show');
    }
});