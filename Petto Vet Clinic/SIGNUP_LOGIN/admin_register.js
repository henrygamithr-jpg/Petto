// admin_register.js
// Uses the same registerUser function from firebase_auth.js
import { registerUser } from "./firebase_auth.js"; 

document.addEventListener('DOMContentLoaded', () => {
    // Note: This uses the new form ID: id="staff-signup-form"
    const signupForm = document.getElementById('staff-signup-form');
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
            // CRITICAL: Get the selected role
            const role = document.getElementById('role').value;
            
            messageDiv.textContent = `Processing ${role} signup...`;
            messageDiv.style.color = 'gray';

            if (password !== confirmPass) {
                messageDiv.textContent = 'Error: Passwords do not match.';
                messageDiv.style.color = 'red';
                return;
            }
            
            // IMPORTANT: No @gmail.com restriction for staff/admin emails

            const userData = {
                fullname: fullname,
                email: email,
                phoneNum: phoneNum,
                username: username,
                password: password,
                // Assign the selected role (staff or admin)
                role: role 
            };

            try {
                // Call the unified registration function (sends verification email)
                const result = await registerUser(userData);
                
                messageDiv.innerHTML = `
                    ✅ ${result.role.toUpperCase()} Registration Successful!
                    Action Required:A verification link has been sent to ${result.user.email}. 
                    Please check your inbox and click the link to activate your account.
                `;
                messageDiv.style.color = 'blue';
                signupForm.reset(); 
                
            } catch (error) {
                let errorMessage = error.message;

                if (error.code && error.code.includes('auth/')) {
                    errorMessage = error.message.replace(/firebase:/i, '').trim();
                }

                messageDiv.textContent = `Error: ${errorMessage}`;
                messageDiv.style.color = 'red';
                console.error("Staff/Admin Signup failed:", error);
            }
        });
    }
});