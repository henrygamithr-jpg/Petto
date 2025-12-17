/// <reference path="signup_login.html" />
// Assuming firebase_auth.js is in the same directory based on your HTML structure
import { logIn } from "./firebase_auth.js"; 

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const emailInput = document.getElementById('login_email');
    const passwordInput = document.getElementById('login_password');
    const messageDiv = document.getElementById('login-message');
    const signInButton = document.getElementById('signin-button-submit');

    if (loginForm) {
        loginForm.addEventListener('submit', async (event) => {
            event.preventDefault(); // Stop the page from reloading

            // Clear previous messages
            messageDiv.textContent = '';
            messageDiv.className = '';
            
            const email = emailInput.value;
            const password = passwordInput.value;
            
            // Start loading spinner
            handleLoading(signInButton, true);

            try {
                await logIn(email, password);

            } catch (error) {
                console.error("Login attempt failed in login.js:", error);
                
                // --- Robust Error Handling ---
                let userFriendlyMessage = "An unknown error occurred.";

                if (error.code) {
                    // Handle specific Firebase Auth error codes (e.g., from signInWithEmailAndPassword)
                    switch (error.code) {
                        case 'auth/user-not-found':
                        case 'auth/wrong-password':
                        case 'auth/invalid-credential':
                            userFriendlyMessage = "Invalid email or password.";
                            break;
                        case 'auth/invalid-email':
                            userFriendlyMessage = "The email address is not valid.";
                            break;
                        default:
                            userFriendlyMessage = "Login failed. Please check your credentials.";
                            break;
                    }
                } else if (error.message) {
                    // Handle custom errors thrown from firebase_auth.js (e.g., "User profile not found.")
                    userFriendlyMessage = error.message;
                }
                
                // Display the error message to the user
                messageDiv.textContent = userFriendlyMessage;
                messageDiv.className = 'error';
            } finally {
                // Stop loading spinner regardless of outcome
                handleLoading(signInButton, false);
            }
        });
    }
});
