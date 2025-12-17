import { auth, logOut, fetchUserData } from "../../SIGNUP_LOGIN/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";

const userNameDisplay = document.getElementById('userNameDisplay');
const logoutLink = document.getElementById('logoutLink');

/**
 * Updates the dashboard UI with the authenticated staff/admin's name.
 * @param {object} user - The Firebase User object.
 */
async function loadUserData(user) {
    if (!user) {
        userNameDisplay.textContent = "Guest";
        return;
    }

    try {
        // Assume fetchUserData can fetch profile for both clients and staff
        const userData = await fetchUserData(user.uid);
        
        let display;

        if (userData && userData.fullname) {
            // Display the user's full name if available (e.g., Jane Doe)
            display = userData.fullname;
        } else {
            // Fallback to the user's email if profile document is missing
            display = user.email || "Staff User";
        }
        
        userNameDisplay.textContent = display;
        console.log("Admin Dashboard loaded for user:", display);
        
    } catch (error) {
        console.error("Error fetching admin profile:", error);
        userNameDisplay.textContent = "Profile Error";
    }
}

// 1. Set up the Auth State Listener
onAuthStateChanged(auth, (user) => {
    if (user) {
        // User is signed in, load their data
        loadUserData(user);
        
        // --- IMPORTANT: ADD ROLE CHECK HERE ---
        // In a real application, you would also check the user's role (admin/staff)
        // using a claim or a profile field (e.g., userData.role) to ensure 
        // a standard client cannot access this Admin/Staff dashboard.
        // Example:
        // if (userData.role !== 'admin' && userData.role !== 'staff') {
        //     window.location.href = '../../unauthorized.html'; 
        // }
        // ------------------------------------
        
    } else {
        // No user is signed in, redirect them to the login page
        console.log("User not authenticated, redirecting to login.");
        window.location.href = '../../login.html'; 
    }
});


// 2. Set up the Logout Handler
if (logoutLink) {
    logoutLink.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
            await logOut();
            // The onAuthStateChanged listener handles the redirect after successful logout
        } catch (error) {
            console.error("Logout error:", error);
            // Use a better UI element than alert in production
            alert("Logout failed. Please try again.");
        }
    });
}