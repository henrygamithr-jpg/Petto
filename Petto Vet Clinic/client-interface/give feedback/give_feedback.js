// feedback_logic.js

// Import necessary functions from Firebase SDK and your config
import { auth, db, serverTimestamp } from "../../SIGNUP_LOGIN/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";
// NOTE: We must import collection and addDoc directly from the SDK
// since they are not exported from your original firebase_config.js
import { collection, addDoc } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";


// --- Global State ---
const stars = document.querySelectorAll('.star-rating .star');
const submitButton = document.getElementById('submitFeedbackBtn');
const feedbackInput = document.getElementById('feedbackInput');

let selectedRating = 0;
let currentUserId = null;

// --- Auth State Listener to get Current User ID ---
onAuthStateChanged(auth, (user) => {
    if (user) {
        currentUserId = user.uid;
        console.log("User logged in, UID:", currentUserId);
    } else {
        currentUserId = null;
        console.log("No user logged in. Feedback will be anonymous if submitted.");
    }
});

// --- Star Rating Logic (Kept here for component integrity) ---

function updateStars(rating) {
  stars.forEach(star => {
    const value = parseInt(star.getAttribute('data-value'));
    if (value <= rating) {
      star.textContent = '★';
      star.style.color = '#f5b301'; // dark yellow
    } else {
      star.textContent = '☆';
      star.style.color = '#fffacd'; // light yellow
    }
  });
}

stars.forEach(star => {
  star.addEventListener('click', () => {
    selectedRating = parseInt(star.getAttribute('data-value'));
    updateStars(selectedRating);
  });

  star.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectedRating = parseInt(star.getAttribute('data-value'));
      updateStars(selectedRating);
    }
  });

  star.addEventListener('mouseenter', () => {
    const hoverValue = parseInt(star.getAttribute('data-value'));
    stars.forEach(s => {
      const val = parseInt(s.getAttribute('data-value'));
      s.textContent = val <= hoverValue ? '★' : '☆';
      s.style.color = val <= hoverValue ? '#f5b301' : '#fffacd';
    });
  });
});

document.querySelector('.star-rating').addEventListener('mouseleave', () => {
  updateStars(selectedRating);
});

updateStars(0);


// --- Function to Handle Feedback Submission ---
async function submitFeedback() {
    // Disable button to prevent double submission
    submitButton.disabled = true; 
    submitButton.textContent = 'Submitting...';

    const message = feedbackInput.value.trim();

    if (selectedRating === 0) {
        alert('Please select a star rating before submitting.');
        submitButton.disabled = false;
        submitButton.textContent = 'Submit Feedback';
        return;
    }

    if (!message) {
        alert('Please enter your feedback message.');
        submitButton.disabled = false;
        submitButton.textContent = 'Submit Feedback';
        return;
    }

    const feedbackData = {
        userId: currentUserId, // Logged-in user's UID (or null)
        rating: selectedRating,
        message: message,
        timestamp: serverTimestamp() // Server timestamp for accuracy
    };

    try {
        // Store the data in a new 'feedback' collection
        const docRef = await addDoc(collection(db, "feedback"), feedbackData);
        
        console.log("Feedback submitted with ID: ", docRef.id);
        alert("Thank you for your feedback! Your message has been submitted.");

        // Clear the form after successful submission
        selectedRating = 0;
        updateStars(0);
        feedbackInput.value = '';

    } catch (e) {
        console.error("Error adding feedback document: ", e);
        alert("Error submitting feedback. Please check console for details.");
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Submit Feedback';
    }
}

// --- Event Listener ---
submitButton.addEventListener('click', submitFeedback);