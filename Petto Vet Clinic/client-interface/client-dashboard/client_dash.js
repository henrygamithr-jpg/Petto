// Import necessary Firebase functions.
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";
import { collection, query, where, onSnapshot, orderBy, doc, updateDoc, Timestamp } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";
import { auth, db, fetchUserData } from "../../SIGNUP_LOGIN/firebase_config.js";

// NOTE: Since client_dashJSSSS.txt is likely the main file, the import for 
// handleRescheduleConfirmation is *not* included here, as that function 
// is assumed to be defined elsewhere (e.g., in client-notifications.js).
// However, I will keep the call to the function and assume it will be 
// defined in a separate module as originally implied by the header file's logic.

// --- DOM Elements ---
const notificationDropdown = document.getElementById('notificationDropdown');
const notificationBadge = document.getElementById('notificationBadge');
const userNameDisplay = document.getElementById('userNameDisplay');
const logoutLink = document.getElementById('logoutLink');
const emptyNotificationMessage = document.getElementById('emptyNotificationMessage');

let notificationListener = null; // To hold the unsubscribe function

/**
 * Formats a Firebase Timestamp to a readable string.
 * @param {Timestamp} firestoreTimestamp 
 * @returns {string} 
 */
const formatTimestamp = (firestoreTimestamp) => {
    if (firestoreTimestamp && typeof firestoreTimestamp.toDate === 'function') {
        return firestoreTimestamp.toDate().toLocaleString(undefined, {
            year: 'numeric', month: 'short', day: 'numeric',
            hour: '2-digit', minute: '2-digit', hour12: true
        });
    }
    return 'Unknown Time';
};

/**
 * Renders the notifications in the dropdown and updates the badge count.
 * @param {Array<Object>} notifications - Array of notification objects.
 */
function renderNotifications(notifications) {
    if (!notificationDropdown || !notificationBadge) return;
    // Clear previous notifications, but keep the header
    const header = notificationDropdown.querySelector('.notification-item-header');
    notificationDropdown.innerHTML = '';
    if (header) notificationDropdown.appendChild(header);

    if (notifications.length === 0) {
        if (emptyNotificationMessage) {
            emptyNotificationMessage.style.display = 'block';
            notificationDropdown.appendChild(emptyNotificationMessage);
        }
    } else {
        if (emptyNotificationMessage) {
            emptyNotificationMessage.style.display = 'none';
        }

        notifications.forEach(notif => {
            const item = document.createElement('a');
            item.href = "../userInfo.html#booking-history"; // Default link
            item.classList.add('notification-item');
            item.dataset.id = notif.id; // Store the doc ID

            if (!notif.read) {
                item.classList.add('unread');
            }

            // Build the inner HTML with message and timestamp
            const timestampColor = notif.read ? '#666' : '#0077b6';
            item.innerHTML = `
                <div style="font-weight: ${notif.read ? 'normal' : 'bold'}; font-size: 0.95rem;">
                    ${notif.message}
                </div>
                <div style="font-size: 0.75rem; color: ${timestampColor}; margin-top: 3px;">
                    ${formatTimestamp(notif.timestamp)}
                </div>
            `;

            // Add Confirm/Cancel buttons for reschedule requests
            if (notif.type === 'reschedule_confirmation_required' && !notif.read) {
                item.dataset.appointmentId = notif.appointmentId;
                const actionsContainer = document.createElement('div');
                actionsContainer.className = 'notification-actions';
                actionsContainer.style.marginTop = '8px';
                actionsContainer.innerHTML = `
                    <button class="btn btn-confirm" data-action="confirm">Confirm</button>
                    <button class="btn btn-cancel" data-action="cancel">Cancel</button>
                `;
                item.appendChild(actionsContainer);
            }

            // Add click listener to mark as read and navigate
            item.addEventListener('click', async (e) => {
                e.preventDefault();
                // Stop if a button inside the notification was clicked
                if (e.target.closest('.notification-actions')) {
                    return;
                }

                const notifId = e.currentTarget.dataset.id;
                const notifRef = doc(db, "Notifications", notifId);
                try {
                    await updateDoc(notifRef, { read: true });
                    console.log(`Notification ${notifId} marked as read.`);
                } catch (error) {
                    console.error("Error marking notification as read:", error);
                }

                // Navigate after marking as read
                window.location.href = e.currentTarget.href;
            });
            notificationDropdown.appendChild(item);
        });
    }

    // --- CRITICAL FIX: Calculate unread count from the filtered list ---
    // This ensures only notifications with `read: false` are counted for the badge.
    const unreadCount = notifications.filter(n => !n.read).length;
    // Update the badge
    if (unreadCount > 0) {
        notificationBadge.textContent = unreadCount;
        notificationBadge.style.display = 'block';
    } else {
        notificationBadge.style.display = 'none';
    }
}

// NOTE: The main logic for onAuthStateChanged and event listeners from 
// headerJSSSSS.txt is now placed here, effectively replacing the previous 
// implementation and the call to initializeHeader().

onAuthStateChanged(auth, async (user) => {
    if (user) {
        // User is logged in, fetch their data
        const userData = await fetchUserData(user.uid);
        if (userNameDisplay) {
            userNameDisplay.textContent = userData?.fullname || user.email;
        }

        // Detach any previous listener
        if (notificationListener) notificationListener();

        // Set up real-time notification listener
        const q = query(
            collection(db, "Notifications"), // Correct collection name
            where("recipientId", "==", user.uid),
            orderBy("timestamp", "desc")
        );

        notificationListener = onSnapshot(q, (snapshot) => {
            const notifications = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                timestamp: doc.data().timestamp || new Timestamp(0, 0) // Ensure timestamp exists
            }));
            renderNotifications(notifications);
        }, (error) => {
            console.error("Real-time Notification Listener failed:", error);
            if (notificationDropdown && error.code === 'failed-precondition') {
                notificationDropdown.innerHTML = `<div class="notification-item-empty">Error: Missing database index.
Notifications cannot be loaded.</div>`;
            }
        });
    } else {
        // No user is logged in, redirect
        window.location.href = '../../SIGNUP_LOGIN/login_signup.html';
    }
});

// Event delegation for notification actions (confirm/cancel)
document.addEventListener('DOMContentLoaded', () => {
    if (notificationDropdown) {
        notificationDropdown.addEventListener('click', (e) => {
            const target = e.target;
            const action = target.dataset.action;

            if (action === 'confirm' || action === 'cancel') {
                e.preventDefault();
                e.stopPropagation(); // Prevent the parent 'a' tag's click event

                const notificationItem = target.closest('.notification-item');
                const notificationId = notificationItem.dataset.id;
                const appointmentId = notificationItem.dataset.appointmentId;

                // Call the handler function. This function must be globally available
                // or imported separately if it lives in client-notifications.js.
                // Assuming `handleRescheduleConfirmation` is either in this file 
                // or globally available for this script's context.
                if (typeof handleRescheduleConfirmation === 'function') {
                    handleRescheduleConfirmation(appointmentId, notificationId, action);
                } else {
                    // The original file only logged a message here: 
                    // console.log(`Action: ${action}, Notif ID: ${notificationId}, Appt ID: ${appointmentId}`);
                    console.error("Missing handleRescheduleConfirmation function or failed to process action. Action:", action); 
                    alert("Could not process the action due to a missing handler function.");
                }
            }
        });
    }

    // --- Logout Functionality ---
    if (logoutLink) {
        logoutLink.addEventListener('click', (e) => {
            e.preventDefault();
            signOut(auth).then(() => {
                console.log('User signed out successfully.');
                // The onAuthStateChanged listener will handle the redirect.
            }).catch((error) => {
                console.error('Sign out error:', error);
                alert('Failed to sign out. Please try again.');
            });
        });
    }
});