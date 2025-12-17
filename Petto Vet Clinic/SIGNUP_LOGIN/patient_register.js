/// <reference path="signup_login.html" />
// patient_register.js (Finalized for clear verification messaging)
import { registerUser } from "../../SIGNUP_LOGIN/firebase_auth.js";
// 1. IMPORT: Add serverTimestamp for Firestore
import { serverTimestamp, collection, query, where, getDocs } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";
// Import the database instance to perform the check
import { db } from "../../SIGNUP_LOGIN/firebase_config.js";

document.addEventListener('DOMContentLoaded', () => {
    const signupForm = document.getElementById('patient-signup-form');
    const signUpButton = document.getElementById('signup-button-submit');
    const messageDiv = document.getElementById('message');

    if (signupForm) {
        signupForm.addEventListener('submit', async (event) => {
            event.preventDefault(); 
 
            // Collect all form data
            const fullname = document.getElementById('fullname').value;
            const email = document.getElementById('email').value;
            const phoneNum = document.getElementById('phoneNum').value;
            const username = document.getElementById('username').value;
            const password = document.getElementById('password').value;
            const confirmPass = document.getElementById('confirmPass').value;
 
            messageDiv.textContent = '';
            messageDiv.className = '';
 
            // Start loading spinner
            handleLoading(signUpButton, true);

            if (password !== confirmPass) {
                messageDiv.textContent = 'Passwords do not match.';
                messageDiv.className = 'error';
                handleLoading(signUpButton, false); // Stop spinner
                return;
            }
 
            // --- NEW: Validate fullname for special characters ---
            const nameRegex = /^[a-zA-Z\s-]+$/; // Allows letters, spaces, and hyphens
            if (!nameRegex.test(fullname)) {
                messageDiv.textContent = 'Full Name cannot contain special characters or numbers.';
                messageDiv.className = 'error';
                handleLoading(signUpButton, false); // Stop spinner
                return;
            }
            if (!email.toLowerCase().endsWith('@gmail.com')) {
                messageDiv.textContent = 'Registration is restricted to @gmail.com accounts only.';
                messageDiv.className = 'error';
                handleLoading(signUpButton, false); // Stop spinner
                return;
            }
 
            try {
                // --- NEW: Check if email already exists ---
                const emailQuery = query(collection(db, "users"), where("email", "==", email.toLowerCase()));
                const emailSnapshot = await getDocs(emailQuery);

                if (!emailSnapshot.empty) {
                    // Email is already in use in the users collection
                    messageDiv.textContent = 'This email address is already in use.';
                    messageDiv.className = 'error';
                    handleLoading(signUpButton, false);
                    return; // Stop the registration process
                }
                // --- END of email check ---

                // --- NEW: Check if phone number already exists ---
                const usersRef = collection(db, "users");
                const q = query(usersRef, where("phoneNum", "==", phoneNum));
                const querySnapshot = await getDocs(q);
 
                if (!querySnapshot.empty) {
                    // Phone number is already in use
                    messageDiv.textContent = 'This phone number is already associated with another account.';
                    messageDiv.className = 'error';
                    handleLoading(signUpButton, false);
                    return; // Stop the registration process
                }
                // --- END of phone number check ---
 
                const userData = {
                    fullname: fullname,
                    email: email,
                    phoneNum: phoneNum,
                    username: username,
                    password: password,
                    role: 'patient',
                    // 2. FIELD ADDED: Use serverTimestamp to capture creation time
                    createdAt: serverTimestamp()
                };
 
                // This step sends the verification email to the Gmail address
                // Your registerUser function must handle adding this data to Firestore
                await registerUser(userData);
                
                messageDiv.innerHTML = `
                    ✅ Registration Successful! A verification link has been sent to your email. 
                    Please check your inbox and click the link to activate your account.
                `;
                messageDiv.className = 'success';
                signupForm.reset(); // Clear the form
 
            } catch (error) {
                let errorMessage = error.message;
 
                if (error.code && error.code.includes('auth/')) {
                    errorMessage = error.message.replace(/firebase:/i, '').trim();
                }
 
                messageDiv.textContent = `Error: ${errorMessage}.`;
                messageDiv.className = 'error';
                console.error("Client Signup failed:", error);
            } finally {
                // Stop loading spinner regardless of outcome
                handleLoading(signUpButton, false);
            }
        });
    }
});