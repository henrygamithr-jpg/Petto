import { auth, db } from "./firebase_config.js";
import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword, 
    signOut,
    onAuthStateChanged,
    // CRITICAL: Import the function to send verification email
    sendEmailVerification 
} from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";
// CRITICAL: Import updateDoc for syncing verification status to Firestore
import { doc, setDoc, getDoc, updateDoc, collection, query, where, getDocs, writeBatch, orderBy, serverTimestamp} from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";

// Helper function to display messages instead of alert()
function displayMessage(type, message) {
    // In a real application, you would render a modal or toast notification here.
    console.log(`[AUTH ${type.toUpperCase()}] ${message}`);
}

/**
 * Fetches all pets registered under a specific user ID.
 * @param {string} userId - The Firebase Auth User ID (ownerId).
 * @returns {Promise<Array<object>>} A promise that resolves to an array of pet data objects.
 */
export async function fetchOwnerPets(userId) {
    if (!userId) {
        console.warn("fetchOwnerPets called without a User ID (userId).");
        return [];
    }
    try {
        const petsRef = collection(db, "pets");
        const q = query(petsRef, where("ownerId", "==", userId));
        const querySnapshot = await getDocs(q);
        
        const pets = [];
        querySnapshot.forEach((doc) => {
            pets.push({ id: doc.id, ...doc.data() });
        });

        console.log(`Fetched ${pets.length} pets for owner ${userId}.`);
        return pets;

    } catch (e) {
        console.error("Error fetching user pets:", e);
        return [];
    }
}

// --- MODIFIED: REUSABLE REGISTRATION FUNCTION ---
/**
 * Creates a new user in Firebase Auth, sends verification email, and sets their data in Firestore.
 * @param {object} userData - Object containing all sign-up data (email, password, fullname, etc.).
 */
export async function registerUser(userData) {
    // MODIFIED: Added 'createdAt' to the destructuring list
    const { email, password, role, fullname, phoneNum, username, createdAt } = userData;

    try {
        // 1. Create user in Firebase Authentication
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        console.log("User successfully created in Firebase Auth. UID:", user.uid);

        // 2. CRITICAL STEP: Send the email verification link
        await sendEmailVerification(user);
        console.log("Email verification link sent to:", user.email);
        
        // 3. Add ALL user data to Firestore
        await setDoc(doc(db, "users", user.uid), {
            email: user.email,
            role: role, // 'patient', 'staff', or 'admin'
            fullname: fullname,
            phoneNum: phoneNum,
            username: username,
            emailVerified: user.emailVerified, // This will be 'false' initially
            // ADDED: Include the serverTimestamp sentinel value here
            createdAt: serverTimestamp()
        });
        console.log("User document successfully created in Firestore with role:", role);

        return { user, role }; // Return success data
    } catch (error) {
        console.error("Registration failed:", error);
        throw error; // Propagate the error for the caller to handle
    }
};

// --- MODIFIED: EXPORTED LOGIN FUNCTION ---
export async function logIn(email, password) {
    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        console.log("User successfully authenticated. UID:", user.uid);

        // *** CRITICAL VERIFICATION CHECK START ***
        
        // 1. Force a fresh check of the user's status 
        await user.reload(); 
        
        // 2. Re-get the user object after reload
        const reloadedUser = auth.currentUser; 

        if (!reloadedUser.emailVerified) {
            // User is authenticated but NOT verified. Log them out and throw an error.
            await signOut(auth); 
            throw new Error("Your email is not verified. Please check your inbox for the verification link to activate your account.");
        }
        
        // *** CRITICAL VERIFICATION CHECK END ***
        
        // If execution reaches here, the user is authenticated AND verified.

        // 🌟 CRITICAL FIX: Update Firestore if the email is now verified
        const userDocRef = doc(db, "users", user.uid);
        
        if (reloadedUser.emailVerified) {
            await updateDoc(userDocRef, {
                emailVerified: true // Set Firestore field to true for synchronization
            });
            console.log("Firestore emailVerified status updated to TRUE.");
        }
        
        // Get the user's role from Firestore
        try {
            const userDocSnap = await getDoc(userDocRef);

            if (userDocSnap.exists()) {
                const userData = userDocSnap.data();
                const userRole = userData.role;

                displayMessage("success", "Logged in successfully.");

                // Redirect based on role
                if (userRole === 'admin') {
                    window.location.href = '../../admin-interface/admin-dashboard/adminDash.html';
                } else if (userRole === 'staff') {
                    window.location.href = '../../admin-interface/staff-dashboard/staffDash.html';
                } else {
                    window.location.href = '../../client-interface/client-dashboard/clientDash.html';
                } 
            } else {
                // If user auth is successful but Firestore profile is missing
                console.error("No user document found for UID:", user.uid);
                signOut(auth); // Force log out the user
                throw new Error("User profile not found.");
            }
        } catch (dbError) {
            console.error("Failed to fetch user document from Firestore:", dbError);
            throw new Error("Error fetching user data. Please check your Firestore rules and database setup.");
        }
    } catch (error) {
        console.error("Login failed:", error);
        throw error; // Propagate the Firebase Auth error (e.g., auth/wrong-password or the new verification error)
    }
};

// --- MODIFIED: EXPORTED LOGOUT FUNCTION ---
export function logOut() {
    signOut(auth)
        .then(() => displayMessage("info", "Logged out successfully."))
        .catch(error => displayMessage("error", "Logout failed: " + error.message));
};

/**
 * Fetches all user documents from the 'users' Firestore collection.
 * @returns {Promise<Array<object>>} A promise that resolves to an array of user data objects.
 */
export async function fetchAllClients() {
    try {
        const q = query(collection(db, "users")); 
        
        const querySnapshot = await getDocs(q);
        
        const clients = [];
        querySnapshot.forEach((doc) => {
            clients.push({ id: doc.id, ...doc.data() });
        });

        console.log(`Fetched ${clients.length} client records from Firestore.`);
        return clients;
    } catch (error) {
        console.error("Error fetching all client records:", error);
        return []; // Return an empty array on failure
    }
}

// Auth State Listener (Stays the same)
onAuthStateChanged(auth, (user) => {
    if (user) {
        console.log("User logged in:", user.email);
    } else {
        console.log("No user logged in");
    }
});