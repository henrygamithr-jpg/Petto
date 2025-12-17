// Import Firebase SDK (Updated to use a consistent version and only import necessary functions)

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";

// IMPORTANT FIX: Import doc and getDoc for reading individual documents
import { getFirestore, serverTimestamp, doc, getDoc} from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";

// NEW: Import Storage functions
import { getStorage } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-storage.js";


// Your Firebase config (using the latest provided keys)
const firebaseConfig = {
    apiKey: "AIzaSyDDWmnb-bW-M2a1G6zjA_XTFWYpy3YwdzM",
    authDomain: "database-6d203.firebaseapp.com",
    projectId: "database-6d203",
    // NOTE: This bucket name is important for Storage
    storageBucket: "database-6d203.firebasestorage.app", 
    messagingSenderId: "955018201924",
    appId: "1:955018201924:web:8eec44d3e4e3754cbba511",
    measurementId: "G-RMFCNK29RR"
};

export const appId = firebaseConfig.appId;


// Initialize Firebase
const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
// NEW: Initialize and export Storage
export const storage = getStorage(app); 

// Export serverTimestamp for use in other files
export { serverTimestamp };


/**
 * Retrieves a user's profile document from the 'users' collection in Firestore.
 * This function is now exported, resolving the SyntaxError.
 * @param {string} uid - The Firebase User's Unique ID.
 * @returns {Promise<object | null>} The user data object or null if not found.
 */
export async function fetchUserData(uid) {
    if (!uid) return null;
    try {
        const docRef = doc(db, "users", uid);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            // CRITICAL FIX: Include the document ID (which is the UID) in the returned data.
            return { id: docSnap.id, ...docSnap.data() }; 
        } else {
            console.log("No user profile found for UID:", uid);
            return null;
        }
    } catch (error) {
        console.error("Error fetching user document:", error);
        return null;
    }
}