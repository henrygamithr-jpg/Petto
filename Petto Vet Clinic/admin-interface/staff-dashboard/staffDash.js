import { auth, logOut, fetchUserData } from "../../SIGNUP_LOGIN/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";

const userNameDisplay = document.getElementById('userNameDisplay');
const logoutLink = document.getElementById('logoutLink');

/**
 * Updates the dashboard UI with the authenticated staff member's name.
 * @param {object} user - The Firebase User object.
 */
async function loadUserData(user) {
    if (!user) {
        userNameDisplay.textContent = "Guest";
        return;
    }

    try {
        // Fetch the user's profile data (should include fullname)
        const userData = await fetchUserData(user.uid);
        
        let display;

        if (userData && userData.fullname) {
            // Prioritize displaying the staff member's full name
            display = userData.fullname;
        } else {
            // Fallback to email if full name is missing
            display = user.email || "Staff Member";
        }
        
        userNameDisplay.textContent = display;
        console.log("Staff Dashboard loaded for user:", display);
        
    } catch (error) {
        console.error("Error fetching staff profile:", error);
        userNameDisplay.textContent = "Profile Error";
    }
}

// 1. Set up the Auth State Listener
// This runs on page load and whenever the authentication state changes.
onAuthStateChanged(auth, (user) => {
    if (user) {
        // User is signed in, load their data
        loadUserData(user);
        
        // **IMPORTANT SECURITY STEP**
        // You should implement a role check here (e.g., check if userData.role is 'staff' or 'admin')
        // to prevent regular clients from accessing the staff dashboard.
        
    } else {
        // No user is signed in, redirect them to the login page
        console.log("User not authenticated, redirecting to login.");
        // Ensure this path is correct relative to the HTML file
        window.location.href = '../../login.html'; 
    }
});


// 2. Set up the Logout Handler
if (logoutLink) {
    logoutLink.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
            // logOut is an async function from firebase_config.js
            await logOut();
            // The onAuthStateChanged listener handles the redirect after success
        } catch (error) {
            console.error("Logout error:", error);
            alert("Logout failed. Please try again.");
        }
    });
}