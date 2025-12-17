// feedback_dashboard.js

// Import necessary items from your config
import { db, fetchUserData } from "../../SIGNUP_LOGIN/firebase_config.js";

// Import Firestore functions needed for real-time query
import { 
    collection, 
    query, 
    orderBy, 
    onSnapshot 
} from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";


// --- DOM Elements ---
const feedbacksSection = document.querySelector('.feedbacks');

// --- PAGINATION ELEMENTS (NEW) ---
const feedbackPaginationContainer = document.getElementById('feedbackPaginationContainer');
const feedbacksPerPageEl = document.getElementById('feedbacksPerPage');
const feedbackPrevPageBtn = document.getElementById('feedbackPrevPageBtn');
const feedbackNextPageBtn = document.getElementById('feedbackNextPageBtn');
const feedbackPageInfoEl = document.getElementById('feedbackPageInfo');


// --- PAGINATION STATE (NEW) ---
let allFeedbacks = []; // Stores ALL data fetched by onSnapshot
let currentPage = 1;
// Initialize to a default value, will be set on DOMContentLoaded
let itemsPerPage = 10; 


// --- Helper Functions ---

/**
 * Converts a numeric rating into star characters.
 * @param {number} rating - The star rating (1-5).
 * @returns {string} HTML string of stars.
 */
function getStarHtml(rating) {
    const filledStar = '★';
    const emptyStar = '☆';
    // Use the defined span structure for styling
    const filledStars = `${filledStar.repeat(rating)}`;
    const emptyStars = emptyStar.repeat(5 - rating);
    return `<div class="star-rating-display"><span>${filledStars}</span>${emptyStars}</div>`;
}

/**
 * Converts a Firebase Timestamp object to a readable date/time string.
 * @param {object} timestamp - The Firebase Timestamp object.
 * @returns {string} Formatted date and time.
 */
function formatDate(timestamp) {
    if (timestamp && timestamp.toDate) {
        const date = timestamp.toDate();
        // Updated formatting for consistency
        const options = { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
        return date.toLocaleString(undefined, options);
    }
    return 'N/A';
}

/**
 * Creates the HTML markup for a single feedback item.
 * @param {object} feedback - The combined feedback object.
 * @returns {string} The HTML string for the feedback card.
 */
function createFeedbackHtml(feedback) {
    const starHtml = getStarHtml(feedback.rating);
    const dateStr = formatDate(feedback.timestamp);
    const userName = feedback.userName || (feedback.userId ? `Client ID: ${feedback.userId.substring(0, 8)}...` : 'Anonymous');

    return `
        <div class="feedback-box">
            <div>
               <strong>${userName}</strong> 
                <span style="float:right; font-size: 0.8em; color: #777;">
                    ${dateStr}
                </span>
            </div>
            ${starHtml}
            <p>${feedback.message || 'No message provided.'}</p>
        </div>
    `;
}

/**
 * Renders the current slice of feedbacks to the DOM and updates pagination controls.
 * (REPLACES the old renderFeedbacks function)
 */
function renderFeedbacksPage() {
    const totalItems = allFeedbacks.length;
    const totalPages = Math.ceil(totalItems / itemsPerPage);

    // Ensure current page is valid
    if (currentPage > totalPages && totalPages > 0) {
        currentPage = totalPages;
    } else if (totalPages === 0) {
        currentPage = 1;
    }

    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const pageSlice = allFeedbacks.slice(startIndex, endIndex);

    // 1. Clear previous content (Keep only the h2 title)
    const h2Title = feedbacksSection.querySelector('h2');
    feedbacksSection.innerHTML = '';
    if (h2Title) {
        feedbacksSection.appendChild(h2Title);
    } else {
        feedbacksSection.innerHTML = '<h2>CLIENT FEEDBACKS</h2>'; // Fallback
    }

    if (totalItems === 0) {
        feedbacksSection.innerHTML += '<p style="text-align:center; color:#555; padding: 20px;">No feedback has been submitted yet.</p>';
        if (feedbackPaginationContainer) feedbackPaginationContainer.style.display = 'none';
        return;
    }

    // 2. Render the current page slice
    pageSlice.forEach(feedback => {
        feedbacksSection.innerHTML += createFeedbackHtml(feedback);
    });

    // 3. Update pagination controls
    if (feedbackPaginationContainer) {
        const startItem = totalItems > 0 ? startIndex + 1 : 0;
        const endItem = Math.min(endIndex, totalItems);
        
        feedbackPageInfoEl.textContent = `Showing ${startItem} to ${endItem} of ${totalItems}`;
        
        feedbackPrevPageBtn.disabled = currentPage === 1;
        feedbackNextPageBtn.disabled = currentPage === totalPages || totalPages === 0;

        // Apply visual feedback for disabled buttons
        feedbackPrevPageBtn.style.opacity = feedbackPrevPageBtn.disabled ? '0.5' : '1';
        feedbackNextPageBtn.style.opacity = feedbackNextPageBtn.disabled ? '0.5' : '1';

        // Only show pagination if there is more than one page
        feedbackPaginationContainer.style.display = totalPages > 1 ? 'flex' : 'none';
    }
}

/**
 * Handles navigation for pagination.
 * @param {string} direction - 'prev' or 'next'.
 */
function navigatePage(direction) {
    const totalPages = Math.ceil(allFeedbacks.length / itemsPerPage);
    if (direction === 'prev' && currentPage > 1) {
        currentPage--;
    } else if (direction === 'next' && currentPage < totalPages) {
        currentPage++;
    }
    renderFeedbacksPage();
}


/**
 * Starts the real-time listener for the 'feedback' collection.
 */
function startFeedbackListener() {
    console.log("Starting real-time feedback listener...");

    const q = query(collection(db, "feedback"), orderBy("timestamp", "desc"));
    
    // Set up the real-time listener
    onSnapshot(q, async (querySnapshot) => {
        const rawFeedbacks = [];
        const userPromises = [];
        const userIds = new Set();
        
        // 1. Collect all feedback data and unique user IDs
        querySnapshot.forEach((doc) => {
            const data = { id: doc.id, ...doc.data() };
            rawFeedbacks.push(data);

            if (data.userId && !userIds.has(data.userId)) {
                userIds.add(data.userId);
                userPromises.push(fetchUserData(data.userId));
            }
        });

        // 2. Resolve all user data promises (fetches full name)
        const userResults = await Promise.all(userPromises);
        
        // 3. Map UIDs to their full names for display
        const userDataMap = {};
        userResults.forEach(user => {
            if (user && user.id && user.fullname) {
                userDataMap[user.id] = user.fullname;
            }
        });
        
        // 4. Combine feedback data with user names and store in global array
        allFeedbacks = rawFeedbacks.map(feedback => {
            const userName = feedback.userId ? userDataMap[feedback.userId] : undefined;
            return {
                ...feedback,
                userName: userName || null 
            };
        });

        // 5. Render the first page of the new data set
        // Reset to page 1 to show the latest changes immediately
        currentPage = 1; 
        renderFeedbacksPage(); 

    }, (error) => {
        console.error("Error listening to feedbacks:", error);
        // Display error message in the card
        feedbacksSection.innerHTML = "<h2>CLIENT FEEDBACKS</h2><p style='text-align:center; color:red;'>Error loading feedbacks. Check console.</p>";
    });
}


// --- EVENT LISTENERS (NEW LOCATION FOR PAGINATION LISTENERS) ---
document.addEventListener('DOMContentLoaded', () => {
    // 1. Start the real-time listener
    startFeedbackListener(); 
    
    // 2. Initialize itemsPerPage from the dropdown or default
    // Check if the element exists (it should, after adding the HTML)
    itemsPerPage = parseInt(feedbacksPerPageEl?.value) || 10; 

    // 3. Attach pagination events (check if elements exist first)
    if (feedbacksPerPageEl) {
        feedbacksPerPageEl.addEventListener('change', () => {
            itemsPerPage = parseInt(feedbacksPerPageEl.value);
            currentPage = 1; 
            renderFeedbacksPage();
        });
    }

    if (feedbackPrevPageBtn) {
        feedbackPrevPageBtn.addEventListener('click', () => navigatePage('prev'));
    }

    if (feedbackNextPageBtn) {
        feedbackNextPageBtn.addEventListener('click', () => navigatePage('next'));
    }
});