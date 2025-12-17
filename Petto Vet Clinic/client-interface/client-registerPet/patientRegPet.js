
// 1. IMPORT NECESSARY FUNCTIONS FROM FIREBASE CONFIG/AUTH FILES
// Assuming "firebase_config.js" is a separate file in the SIGNUP_LOGIN directory
import { db, auth, serverTimestamp, fetchUserData } from "../../SIGNUP_LOGIN/firebase_config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";
import { addDoc, collection } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";

let currentUserUid = null;

// --- Age Calculation Utility (no changes) ---
function calculateAge(birthdateString) {
    // ... existing function ...
    if (!birthdateString) return null;
    const birthDate = new Date(birthdateString);
    const today = new Date();
    
    // Calculate full years
    let years = today.getFullYear() - birthDate.getFullYear();
    let months = today.getMonth() - birthDate.getMonth();
    let days = today.getDate() - birthDate.getDate();
    
    // Adjust year if birth month/day hasn't passed yet
    if (months < 0 || (months === 0 && days < 0)) {
        years--;
        months += 12; // Recalculate months based on the "borrowed" year
    }

    // If only months are left (less than a year old)
    if (years === 0 && months > 0) {
        // Return age in years with one decimal (e.g., 0.5 for 6 months)
        const totalMonths = months + (days / 30.44); // Use average days per month
        return parseFloat((totalMonths / 12).toFixed(1));
    } else if (years > 0) {
        // If over a year, represent as Years.Months (e.g., 1.5)
        const remainingMonthsAsDecimal = parseFloat((months / 12).toFixed(1));
        return years + remainingMonthsAsDecimal;
    } else if (years === 0 && months === 0 && days >= 0) {
        // For very young animals (less than 1 month), display a small decimal
        return parseFloat((days / 365.25).toFixed(2));
    }
    
    return null;
}


// --- Message Display Helper (no changes) ---
function displayFeedback(message, isError = false) {
    // ... existing function ...
    const feedbackDiv = document.getElementById('feedbackMessage');
    if (feedbackDiv) {
        feedbackDiv.textContent = message;
        feedbackDiv.className = isError
            ? 'error-message'
            : 'success-message';
        feedbackDiv.classList.add('px-4', 'py-2', 'rounded'); 
    } else {
        console.log(`[FEEDBACK] ${isError ? 'ERROR' : 'SUCCESS'}: ${message}`);
    }
}

/**
 * Fetches user data and pre-fills the ownerName field, making it read-only. (no changes)
 */
async function preFillOwnerData(userId) {
    // ... existing function ...
    const ownerNameInput = document.getElementById('ownerName');
    if (!ownerNameInput) return;

    // Set temporary loading state
    ownerNameInput.value = 'Loading name...';
    try {
        // Use the imported fetchUserData function
        const userData = await fetchUserData(userId);
        const fullName = userData?.fullname || 'Unknown User';

        // Pre-fill the input field
        ownerNameInput.value = fullName;
        ownerNameInput.readOnly = true;
        // The custom CSS handles the disabled/readonly styling
        ownerNameInput.classList.add('bg-gray-100', 'cursor-not-allowed'); 

    } catch (error) {
        console.error("Error fetching user data for pre-fill:", error);
        ownerNameInput.value = 'Error loading name';
        ownerNameInput.readOnly = true;
    }
}

// --- Main Application Logic ---
document.addEventListener('DOMContentLoaded', async () => {

    // --- DOM ELEMENTS ---
    const form = document.getElementById('registerPetForm');
    const speciesSelect = document.getElementById('species');
    const petIcon = document.getElementById('petIcon');
    const birthdateInput = document.getElementById('birthdate'); 
    const ageInput = document.getElementById('age'); 
    const submitButton = form?.querySelector('button[type="submit"]');
    
    // NEW: Custom Species DOM elements
    const customSpeciesGroup = document.getElementById('customSpeciesGroup');
    const customSpeciesInput = document.getElementById('customSpecies');

    if (!form) {
        console.error("Error: Could not find the 'registerPetForm' element.");
        return;
    }
    
    // Set max attribute to today's date to prevent future dates
    const today = new Date();
    // Format as YYYY-MM-DD which is required by HTML date inputs
    const todayFormatted = today.toISOString().split('T')[0]; 
    if (birthdateInput) {
        birthdateInput.setAttribute('max', todayFormatted);
    }
    
    // --- CONSTANTS ---
    const speciesIcons = {
        Dog: '<i class="fas fa-dog"></i>',
        Cat: '<i class="fas fa-cat"></i>',
        Bird: '<i class="fas fa-dove"></i>',
        Other: '<i class="fas fa-paw"></i>'
    };
    // Define default medical/record structure (no changes)
    const defaultRecords = {
        medical: { 'Allergies': '', 'Chronic Conditions': '', 'Medications': '' },
        vaccination: { 'Rabies': '', 'Distemper': '', 'Parvovirus': '' },
        consultation: { 'Last Visit': '', 'Diagnosis': '', 'Treatment': '' },
        lab: { 'VACCINES': '', 'DEWORMING': '', 'HEARTWORM': '', 'ANTI - RABIES': '' }
    };

    // --- AGE CALCULATION LISTENER (no changes) ---
    birthdateInput.addEventListener('change', (e) => {
        const birthdate = e.target.value;
        const calculatedAge = calculateAge(birthdate);
        
        if (calculatedAge !== null) {
            ageInput.value = calculatedAge;
        } else {
            ageInput.value = '';
        }
    });
    
    // --- AUTHENTICATION CHECK (no changes) ---
    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUserUid = user.uid;
            console.log("User authenticated for pet registration:", currentUserUid);
            preFillOwnerData(user.uid);
            if (submitButton) submitButton.disabled = false;
        } else {
            console.warn("No user authenticated. Pet registration will fail without a valid ownerId.");
            displayFeedback("You must be logged in to register a pet.", true);
            if (submitButton) submitButton.disabled = true;
        }
    });

    // --- ICON & CUSTOM SPECIES LOGIC (MODIFIED) ---
    speciesSelect.addEventListener('change', () => {
        const selected = speciesSelect.value;
        petIcon.innerHTML = speciesIcons[selected] || '';

        // Logic to show/hide and manage the Custom Species input
        if (selected === 'Other') {
            customSpeciesGroup.style.display = 'block';
            customSpeciesInput.setAttribute('required', 'required');
        } else {
            customSpeciesGroup.style.display = 'none';
            customSpeciesInput.removeAttribute('required');
            customSpeciesInput.value = ''; // Clear input when switching away
        }
    });

    // --- FORM SUBMISSION LOGIC (MODIFIED) ---
    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (!currentUserUid) {
            displayFeedback("Error: Cannot register pet. User is not authenticated.", true);
            return;
        }

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = 'Registering...';
        }
        displayFeedback("Registering...", false);

        // Use the calculated age from the input field
        const ageValue = parseFloat(ageInput.value) || null; 
        
        // DETERMINE FINAL SPECIES VALUE
        let finalSpecies = form.species?.value || '';
        if (finalSpecies === 'Other') {
            // If "Other" is selected, use the custom input value instead
            finalSpecies = form.customSpecies?.value.trim() || 'Other';
        }
        
        const petData = {
            ownerId: currentUserUid,
            ownerName: form.ownerName?.value.trim() || '',
            petName: form.petName?.value.trim() || '',
            // MODIFIED: Use the determined finalSpecies
            species: finalSpecies, 
            sex: form.sex?.value || '',
            birthdate: form.birthdate?.value || null, 
            breed: form.breed?.value.trim() || null,
            color: form.color?.value.trim() || null,
            age: ageValue,
            height: parseFloat(form.height?.value) || null,
            weight: parseFloat(form.weight?.value) || null,
            records: defaultRecords,
            createdAt: serverTimestamp() 
        };
        
        // Basic validation for custom species if "Other" is selected
        if (form.species?.value === 'Other' && !petData.species) {
            displayFeedback("Please enter the specific species name.", true);
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = 'Register Pet';
            }
            return;
        }


        const petCollectionRef = collection(db, 'pets');

        try {
            await addDoc(petCollectionRef, petData);
            displayFeedback(`Pet '${petData.petName}' registered successfully! Species: ${petData.species}`, false);
            form.reset();
            petIcon.innerHTML = '';
            ageInput.value = ''; // Clear the calculated age field after reset
            preFillOwnerData(currentUserUid); // Re-load owner name
            
            // NEW: Hide custom species field on successful form reset
            customSpeciesGroup.style.display = 'none';
            customSpeciesInput.removeAttribute('required');
            customSpeciesInput.value = ''; 
            
        } catch (error) {
            console.error("Error adding pet:", error);
            displayFeedback(`Failed to register pet. Error: ${error.message}`, true);
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = 'Register Pet';
            }
        }
    });
});