import { auth, db, storage, fetchUserData } from '../../SIGNUP_LOGIN/firebase_config.js';
import { collection, doc, getDoc, getDocs, query, where, updateDoc } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-storage.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";
// --- 2. State & Constants --
let currentPetId = null;
let PET_DATA = {};
let OWNER_UID = null;
// This will hold the UID of the owner whose records we are viewing
let currentPetRecord = null;
// Global array to hold new, unsaved complaint records (temporary list)
let UNSAVED_COMPLAINTS = [];
// NEW: Global array for unsaved lab results
let UNSAVED_LAB_RESULTS = [];
// NEW: Flag to determine if the current view is for a client viewing their own records.
let isClientView = false;

function alertCustom(message, title = "Notification") {
    console.log(`[${title}]: ${message}`);
    alert(`${title}:\n${message}`);
}

/**
 * Uploads a File object to Cloudinary using unsigned upload preset
 * @param {File} file
 * @returns {Promise<string>} The URL of the uploaded image
 */
async function uploadToCloudinary(file) {
    if (!file) throw new Error("No file provided");

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', 'HazelAure'); // <-- palitan ng preset mo
    formData.append('folder', 'lab_results'); // optional folder

    const cloudName = 'dgxk8thhk'; // palitan ng Cloud name mo

    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/upload`, {
        method: 'POST',
        body: formData
    });

    if (!response.ok) {
        const err = await response.text();
        throw new Error(`Cloudinary upload failed: ${err}`);
    }

    const data = await response.json();
    return data.secure_url; // URL ng uploaded file
}


/**
 * Safely sets the value or text content of a DOM element by its ID.
 * Checks if the element exists before setting the value to prevent errors.
 * @param {string} id - The ID of the DOM element.
 * @param {string} value - The value to set.
 * @param {boolean} isTextContent - If true, sets textContent instead of value.
 */
function setFieldValue(id, value, isTextContent = false) {
    const element = document.getElementById(id);
    if (element) {
        element[isTextContent ? 'textContent' : 'value'] = value;
    }
}
/**
 * Extracts the patientId from the URL query parameters.
 * Assumes the URL format is patientRecord.html?patientId=<ID>
 * @returns {string|null} The patient ID or null if not found.
 */
function getPatientIdFromUrl() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('patientId');
}

/**
 * Extracts the 'apptId' from the URL query parameters.
 * @returns {string | null} The appointment ID or null if not found.
 */
function getApptIdFromUrl() {
    const params = new URLSearchParams(window.location.search);
    return params.get('apptId'); 
}

/**
 * Fetches the appointment document and returns the associated Owner UID.
 * @param {string} apptId - The Firestore document ID for the appointment.
 * @returns {string | null} The Owner's UID or null if not found.
 */
async function fetchOwnerUIDFromAppointment(apptId) {
    try {
        const docRef = doc(db, "appointments", apptId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            const appointmentData = docSnap.data();
            return appointmentData.owner?.uid || appointmentData.ownerId || null;
        }
        return null;
    } catch (error) {
        console.error("Error fetching owner UID from appointment:", error);
        return null;
    }
}


// --- 3. Sidebar/Owner Functions (UNCHANGED) ---

function loadOwnerSidebar(userData) {
    if (!userData) return;
    const name = userData.fullname || `${userData.firstName || ''} ${userData.lastName || ''}`.trim() || "User";
    const email = userData.email || "No email available";
    const ownerPhone = userData.phoneNum || "No phone available";

    // This ensures the name at the top of the sidebar is also set.
    document.getElementById('current-owner-name').textContent = name;
    document.getElementById('owner-full-name').textContent = name;
    document.getElementById('owner-email').textContent = email;
    document.getElementById('owner-phone').textContent = ownerPhone;
}

function renderPetList(pets) {
    const listContainer = document.getElementById('pet-list');
    listContainer.innerHTML = '';
    const petIds = Object.keys(pets);
    if (petIds.length === 0) {
        listContainer.innerHTML = '<li id="no-pets-message" class="no-pets-message">No pets registered yet.</li>';
        return;
    }

    petIds.forEach(id => {
        const pet = pets[id];
        const item = document.createElement('li');
        item.className = 'sidebar-pet-item';
        item.setAttribute('data-pet-id', id);

        item.innerHTML = `
            <div class="pet-item-content">
                <span class="pet-name">${pet.petName || 'Untitled Pet'}</span>
                <span class="pet-species">${pet.species || 'Unknown'} / ${pet.breed || 'Mixed'}</span>
            </div>
        `;
        item.onclick = () => selectPet(id);
        listContainer.appendChild(item);
    });
}

async function selectPet(petId) {
    currentPetId = petId;
    currentPetRecord = PET_DATA[petId];

    document.querySelectorAll('.sidebar-pet-item').forEach(item => item.classList.remove('active'));
    document.querySelector(`.sidebar-pet-item[data-pet-id="${petId}"]`)?.classList.add('active');
    
    // Load synchronous data for all tabs first
    loadTabData(petId, 'profile');
    loadTabData(petId, 'medical');
    loadTabData(petId, 'vaccine'); 
    loadTabData(petId, 'lab');
    
    // Asynchronously load history data
    await loadHistoryTab(petId);

    document.getElementById('current-pet-name').textContent = currentPetRecord.petName || 'Untitled Pet';
    document.getElementById('pet-image-placeholder').textContent = currentPetRecord.petName ? currentPetRecord.petName[0].toUpperCase() : 'P';

    // Set Profile as the active tab initially
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    document.getElementById('profile').classList.add('active');
    // Reset and activate the correct tab button
    document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
    document.getElementById('tab-profile-btn').classList.add('active');
}

/**
 * @NEW: Resets a specific tab to its default read-only state.
 * This is a centralized function to avoid code duplication.
 * @param {string} tabId - The ID of the tab to reset ('profile', 'medical', etc.).
 */
function resetTabUI(tabId) {
    const tabElement = document.getElementById(tabId);
    if (!tabElement) return;

    const formId = tabId === 'vaccine' ? 'vaccination-card' : `${tabId}-form`;

    if (tabId === 'medical' || tabId === 'lab') {
        // Reset temporary arrays
        if (tabId === 'medical') UNSAVED_COMPLAINTS = [];
        if (tabId === 'lab') UNSAVED_LAB_RESULTS = [];

        // Hide the new record form and button group
        const newRecordForm = document.getElementById(tabId === 'medical' ? 'new-complaint-record' : 'new-lab-record');
        if (newRecordForm) newRecordForm.style.display = 'none';
        
        const buttonGroup = tabElement.querySelector('.button-group');
        if (buttonGroup) buttonGroup.style.display = 'none';

        // Add read-only class
        tabElement.classList.add('read-only');

    } else if (tabId !== 'history') {
        // For Profile and Vaccine tabs, use the standard toggle function
        toggleEditMode(formId, tabId, false);
    }

    // For all tabs except history, ensure the tab content has the 'read-only' class
    if (tabId !== 'history') tabElement.classList.add('read-only');
}

// --- 4. Data Fetching (UNCHANGED) ---
async function fetchAllPets(uid) {
    if (!uid) return {};
    try {
        const petsColRef = collection(db, "pets");
        const q = query(petsColRef, where("ownerId", "==", uid));
        const querySnapshot = await getDocs(q);

        const pets = {};
        querySnapshot.forEach(doc => {
            // Note: The pet document ID is the petId
            pets[doc.id] = { id: doc.id, ...doc.data() }; 
        });
        return pets;
    } catch (error) {
        console.error("Error fetching all pets:", error);
        alertCustom("Failed to load pet data. Please check console for details.", "Data Error");
        return {};
    }
}


// --- NEW COMPLAINT RECORD FUNCTIONS (UNCHANGED) ---

// Helper function to reset the new record input fields
function clearNewComplaintInputs() {
    // Set default date to today for convenience
    document.getElementById('new-complaint-date').value = new Date().toISOString().slice(0, 10);
    document.getElementById('new-complaint-input').value = '';
    document.getElementById('new-treatment-input').value = '';
}

/**
 * Renders the complaint and diagnosis records into the historical records container.
 * This is the core function for displaying the scrollable list.
 */
function renderComplaintRecords() {
    const listContainer = document.getElementById('complaints-list-container');
    listContainer.innerHTML = '';
    // Combine existing records from Firestore (if they exist) with temporary unsaved records
    const historicalRecords = currentPetRecord?.records?.complaints || [];
    const allRecords = [...historicalRecords, ...UNSAVED_COMPLAINTS];

    if (allRecords.length === 0) {
        listContainer.innerHTML = '<p class="no-records-message">No complaints or diagnoses recorded yet.</p>';
        return;
    }

    // Sort records by date in descending order (newest first)
    allRecords.sort((a, b) => new Date(b.date) - new Date(a.date));
    allRecords.forEach((record, index) => {
        // If the record is unsaved, its index in the `allRecords` array might not match its index in `UNSAVED_COMPLAINTS`.
        // We find its actual index in the temporary array to pass to the delete function.
        const unsavedIndex = record.isUnsaved ? UNSAVED_COMPLAINTS.findIndex(item => item === record) : -1;
        const item = document.createElement('div');
        item.className = 'complaint-record-item';

        const dateDisplay = new Date(record.date).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        }).replace(/\//g, '/'); // Format to DD/MM/YYYY

        item.innerHTML = `
            <div class="record-date">${dateDisplay}</div>
            <div class="record-content-container">
                <div class="record-detail">
                    <span class="record-label">Complaints/Diagnosis:</span>
                    <p class="record-text">${record.complaint || 'N/A'}</p>
                </div>
                <div class="record-detail">
                    <span class="record-label">Treatment/Remarks:</span>
                    <p class="record-text">${record.treatment || 'N/A'}</p>
                </div>
                ${record.isUnsaved ? 
                `
                    <button type="button" class="btn btn-red remove-dose-btn mt-2"
                            onclick="deleteNewComplaintRecord(${unsavedIndex})">
                        <i class="fas fa-trash-alt"></i> Remove (Unsaved)
                    </button>` : ''}
            </div>
        `;
    listContainer.appendChild(item);
    });
}


/**
 * TEMPORARILY adds a new record to the UNSAVED_COMPLAINTS list and re-renders.
 */
function addNewComplaintRecord() {
    const medicalTab = document.getElementById('medical');
    if (!medicalTab || medicalTab.classList.contains('read-only')) {
        return; // Should only be callable in edit mode
    }

    const date = document.getElementById('new-complaint-date').value;
    const complaint = document.getElementById('new-complaint-input').value.trim();
    const treatment = document.getElementById('new-treatment-input').value.trim();

    if (!date || !complaint) {
        alertCustom("Date and Complaint/Diagnosis are required to add a record.", "Input Error");
        return;
    }

    const newRecord = {
        date: date,
        complaint: complaint,
        treatment: treatment,
        isUnsaved: true // Flag to identify records added in the current session
    };
    UNSAVED_COMPLAINTS.push(newRecord);
    renderComplaintRecords(); // Re-render the list including the new record
    clearNewComplaintInputs(); // Clear the input fields
}

/**
 * Deletes a temporary (unsaved) complaint record from the list.
 * @param {number} index - The index of the record in the UNSAVED_COMPLAINTS array.
 */
function deleteNewComplaintRecord(index) {
    if (index > -1 && index < UNSAVED_COMPLAINTS.length) {
        UNSAVED_COMPLAINTS.splice(index, 1); // Remove the item at the specified index
        renderComplaintRecords(); // Re-render the list to reflect the change
    }
}

/**
 * Deletes a vaccination row (dose) from the table, whether loaded or temporary.
 * @param {string} rowId - The DOM ID of the row element to delete.
 */
function deleteVaccinationRow(rowId) {
    document.getElementById(rowId)?.remove();
    // Check if the table is now empty and re-add the "No records" row if necessary
    const tableBody = document.getElementById('vaccine-dose-list');
    if (tableBody && tableBody.querySelectorAll('tr').length === 0) {
        tableBody.innerHTML = '<tr id="noRecordsRow"><td colspan="7" class="no-records">No records.</td></tr>';
    }
}

/**
 * Adds a new, empty, editable row to the Vaccination Card table.
 */
function addVaccinationRow() {
    const tableBody = document.getElementById('vaccine-dose-list');
    const noRecordsRow = document.getElementById('noRecordsRow');
    if (noRecordsRow) {
        noRecordsRow.remove();
    }

    // Today's date in YYYY-MM-DD format for date constraints
    const today = new Date().toISOString().slice(0, 10);
    const newRow = document.createElement('tr');
    // Assign a temporary ID, as the row will be re-rendered upon save
    const tempId = `tempVaccineRow_${Date.now()}`;
    newRow.id = tempId;

    newRow.innerHTML = `
        <td><input type="text" class="form-input" placeholder="e.g., Canine Distemper"></td>
        <td><input type="date" class="form-input" max="${today}"></td>
        <td><input type="text" class="form-input" placeholder="e.g., Nobivac"></td>
        <td><input type="text" class="form-input" placeholder="e.g., 1st Dose"></td>
        <td><input type="date" class="form-input" min="${today}"></td>
        <td><input type="text" class="form-input" placeholder="e.g., Dr. Smith"></td>
        <td>
            <button type="button" class="btn btn-red remove-dose-btn" onclick="deleteVaccinationRow('${tempId}')">
                <i class="fas fa-trash-alt"></i>
            </button>
        </td>
    `;
    tableBody.appendChild(newRow);
}

// --- NEW LAB RECORD FUNCTIONS ---

function clearNewLabInputs() {
    document.getElementById('new-lab-date').value = new Date().toISOString().slice(0, 10);
    document.getElementById('new-lab-test-name').value = '';
    document.getElementById('new-lab-results').value = '';
    document.getElementById('new-lab-photo').value = ''; // Clear the file input
}

function renderLabRecords() {
    const listContainer = document.getElementById('lab-records-list-container');
    listContainer.innerHTML = '';
    const historicalRecords = currentPetRecord?.records?.labResults || [];
    const allRecords = [...historicalRecords, ...UNSAVED_LAB_RESULTS];

    if (allRecords.length === 0) {
        listContainer.innerHTML = '<p class="no-records-message">No lab results recorded yet.</p>';
        return;
    }

    allRecords.sort((a, b) => new Date(b.date) - new Date(a.date));

    allRecords.forEach((record, index) => {
        const unsavedIndex = record.isUnsaved ? UNSAVED_LAB_RESULTS.findIndex(item => item === record) : -1;
        const item = document.createElement('div');
        item.className = 'complaint-record-item'; // Reusing style

        const dateDisplay = new Date(record.date).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '/');

        item.innerHTML = `
            <div class="record-date">${dateDisplay}</div>
            <div class="record-content-container">
                <div class="record-detail">
                    <span class="record-label">Test Name:</span>
                    <p class="record-text">${record.testName || 'N/A'}</p>
                </div>
                <div class="record-detail">
                    <span class="record-label">Results / Summary:</span>
                    <p class="record-text">${record.results || 'N/A'}</p>
                </div>
                <div class="record-detail">
                    ${record.photoURL ? `<span class="record-label">Attachment:</span><a href="${record.photoURL}" target="_blank" class="record-attachment-link">View Photo</a>` : ''}
                    ${record.isUnsaved && record.photoFile ? `
                        <span class="record-label">Attachment:</span>
                        <p class="record-text"><em>${record.photoFile.name} (to be uploaded)</em></p>` : ''}
                </div>
                ${record.isUnsaved ?
                `<button type="button" class="btn btn-red remove-dose-btn mt-2"
                         onclick="deleteNewLabRecord(${unsavedIndex})">
                    <i class="fas fa-trash-alt"></i> Remove (Unsaved)
                </button>` : ''}
            </div>`;
        listContainer.appendChild(item);
    });
}

function addNewLabRecord() {
    const date = document.getElementById('new-lab-date').value;
    const testName = document.getElementById('new-lab-test-name').value.trim();
    const results = document.getElementById('new-lab-results').value.trim();
    const photoInput = document.getElementById('new-lab-photo');
    const photoFile = photoInput.files[0];

    if (!date || !testName) {
        alertCustom("Date and Test Name are required to add a lab record.", "Input Error");
        return;
    }

    UNSAVED_LAB_RESULTS.push({ date, testName, results, photoFile, isUnsaved: true });
    renderLabRecords();
    clearNewLabInputs();
}

/**
 * Deletes a temporary (unsaved) lab record from the list.
 * @param {number} index - The index of the record in the UNSAVED_LAB_RESULTS array.
 */
function deleteNewLabRecord(index) {
    if (index > -1 && index < UNSAVED_LAB_RESULTS.length) {
        UNSAVED_LAB_RESULTS.splice(index, 1);
        renderLabRecords(); // Re-render the list
    }
}

// --- DYNAMIC HISTORY LOGGING AND RENDERING (MODIFIED) ---

/**
 * @NEW: Helper function to create a new history log entry and persist it to Firestore.
 * This function also updates the local PET_DATA state.
 * @param {string} module - The module where the change occurred (Profile, Medical, Vaccine, Lab).
 * @param {string} description - A summary of the change.
 */
async function logHistoryEntry(module, description) {
    if (!currentPetId || description.trim() === '') return;

    const newEntry = {
        date: new Date().toISOString().slice(0, 10), // Today's date (YYYY-MM-DD)
        module: module,
        // Use pre-wrap in CSS to keep the line breaks in the description
        description: description, 
        // user: auth.currentUser.email || 'System' // Include user email in a real app
    };

    // 1. Get the existing history array from the local state
    const currentHistory = currentPetRecord?.records?.history || [];
    
    // Create the new combined array (newest entry at the start for immediate display)
    const updatedHistory = [newEntry, ...currentHistory];

    const petDocRef = doc(db, "pets", currentPetId);

    try {
        // 2. Update Firestore with the new history array
        await updateDoc(petDocRef, {
            'records.history': updatedHistory,
        });

        // 3. Update local state
        PET_DATA[currentPetId].records = {
            ...(PET_DATA[currentPetId].records || {}),
            history: updatedHistory,
        };
        currentPetRecord = PET_DATA[currentPetId];

        console.log(`[History] Logged change for ${module}: ${description.split('\n')[0]}`);
    } catch (error) {
        console.error("Error logging history entry:", error);
    }
}


/**
 * @MODIFIED: Fetches the chronological history log from the local PET_DATA state.
 * @param {string} petId - The ID of the pet whose history to fetch.
 * @returns {Promise<Array<Object>>} A promise that resolves with history records.
 */
async function fetchPetHistoryLog(petId) {
    console.log(`[History] Fetching history log for Pet ID: ${petId}...`);
    // Retrieve the history array directly from the locally stored pet data
    const petData = PET_DATA[petId];
    // Return the history array, or an empty array if it doesn't exist
    // Simulating delay for async effect
    await new Promise(resolve => setTimeout(resolve, 300));
    return petData?.records?.history || []; 
}

/**
 * @MODIFIED: Renders the chronological history log into the History tab container.
 */
function renderHistoryLog(historyRecords) {
    const container = document.getElementById('history-log-container');
    // Select the informational paragraph above the container
    const placeholderMessage = container.previousElementSibling; 

    if (!container) return;

    // Clear previous content
    container.innerHTML = '';

    if (!historyRecords || historyRecords.length === 0) {
        container.innerHTML = '<p class="no-records-message">No history records found for this pet.</p>';
        if (placeholderMessage) {
            placeholderMessage.style.display = 'block'; // Show the instruction/placeholder
        }
        return;
    }
    
    // Hide the "Feature Coming Soon" note when real data is displayed
    if (placeholderMessage) {
        placeholderMessage.style.display = 'none';
    }
    
    // History entries are already stored in reverse chronological order (newest first)
    const sortedRecords = historyRecords; 

    sortedRecords.forEach(record => {
        // Create the main item wrapper
        const item = document.createElement('div');
        item.classList.add('complaint-record-item'); // Reusing the style class for list items

        // 1. Date Column
        const dateElement = document.createElement('div');
        dateElement.classList.add('record-date');
        // Format the date nicely (e.g., 'Oct 28, 2025')
        const formattedDate = new Date(record.date).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
        dateElement.textContent = formattedDate;
        item.appendChild(dateElement);

        // 2. Content Container (Module & Description)
        const contentContainer = document.createElement('div');
        contentContainer.classList.add('record-content-container');

        // Module Label
        const moduleLabel = document.createElement('span');
        moduleLabel.classList.add('record-label');
        moduleLabel.textContent = `Module: ${record.module}`;
        contentContainer.appendChild(moduleLabel);

        // Description Text
        const descriptionText = document.createElement('p'); // Using <p> for block content
        descriptionText.classList.add('record-text');
        // Set innerHTML to handle bolding (**) and line breaks (\n) from the logging function
       descriptionText.innerHTML = record.description
    .replace(/\n/g, '<br>')                     // Keep line breaks
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') // Bold formatting
    .replace(/(https?:\/\/[^\s]+)/g, function(url) {
        // Check if URL is an image (simple check for common image extensions)
        if (url.match(/\.(jpeg|jpg|gif|png|webp)$/i)) {
            return `<a href="${url}" target="_blank"><img src="${url}" style="max-width:200px; display:block; margin-top:5px;"></a>`;
        } else {
            return `<a href="${url}" target="_blank">${url}</a>`;
        }
    });
        
        contentContainer.appendChild(descriptionText);

        item.appendChild(contentContainer);
        container.appendChild(item);
    });
}

/**
 * @MODIFIED: Asynchronously loads and renders the data for the History tab.
 * @param {string} petId - The ID of the currently selected pet.
 */
async function loadHistoryTab(petId) {
    const container = document.getElementById('history-log-container');
    if (!container) return;
    
    // 1. Clear current content and show loading state
    container.innerHTML = '<p class="no-records-message">Loading history...</p>';

    // 2. Fetch data (now from local state)
    const historyRecords = await fetchPetHistoryLog(petId);

    // 3. Render data
    renderHistoryLog(historyRecords);
}

// --- 5. Data Loading & Display (Tab Specific) (UNCHANGED) ---

function loadTabData(petId, tabId) {
    const petData = PET_DATA[petId];
    if (!petData) return;

    const data = petData;

    // PROFILE TAB
    if (tabId === 'profile') {
        document.getElementById('pet-name').value = data.petName || '';
        document.getElementById('species').value = data.species || 'Dog';
        document.getElementById('breed').value = data.breed || '';
        document.getElementById('birthdate').value = data.birthdate || '';
        document.getElementById('gender').value = data.gender || 'Male';
        document.getElementById('age').value = data.age || '';
        document.getElementById('weight').value = data.weight || '';
        // Disable future dates for the birthdate field
        const today = new Date().toISOString().slice(0, 10);
        const birthdateInput = document.getElementById('birthdate');
        if (birthdateInput) {
            birthdateInput.setAttribute('max', today);
        }
    }

    // MEDICAL HISTORY (Complaint/Diagnosis) TAB
    else if (tabId === 'medical') {
        resetTabUI('medical');
        clearNewComplaintInputs();
        renderComplaintRecords();
    }

    // VACCINATION CARD TAB
    else if (tabId === 'vaccine') {
        const vaccineDoses = data.records?.vaccineDoses || [];
        const today = new Date().toISOString().slice(0, 10); // Today's date for date constraints
        const tableBody = document.getElementById('vaccine-dose-list');
        tableBody.innerHTML = ''; // Clear existing rows

        if (vaccineDoses.length === 0) {
             tableBody.innerHTML = '<tr id="noRecordsRow"><td colspan="7" class="no-records">No records.</td></tr>';
        } else {
            vaccineDoses.forEach((dose, index) => {
                const rowId = `loadedVaccineRow_${index}`; 
                const newRow = document.createElement('tr');
                newRow.id = rowId;
                
                // Fields are set to readonly and disabled by default (for read-only mode)
                newRow.innerHTML = `
                    <td><input type="text" class="form-input" value="${dose.vaccine || ''}" placeholder="e.g., Canine Distemper" readonly disabled></td>
                    <td><input type="date" class="form-input" value="${dose.dateGiven || ''}" max="${today}" readonly disabled></td>
                    <td><input type="text" class="form-input" value="${dose.product || ''}" placeholder="e.g., Nobivac" readonly disabled></td>
                    <td><input type="text" class="form-input" value="${dose.dose || ''}" placeholder="e.g., 1st Dose" readonly disabled></td>
                    <td><input type="date" class="form-input" value="${dose.nextDue || ''}" min="${today}" readonly disabled></td>
                    <td><input type="text" class="form-input" value="${dose.veterinarian || ''}" placeholder="e.g., Dr. Smith" readonly disabled></td>
                    <td>
                        <button type="button" class="btn btn-red remove-dose-btn" style="display:none;" onclick="deleteVaccinationRow('${rowId}')">
                            <i class="fas fa-trash-alt"></i>
                        </button>
                    </td>
                `;
                tableBody.appendChild(newRow);
            });
        }
    }

    // LAB RESULTS TAB
    else if (tabId === 'lab') {
        resetTabUI('lab');
        clearNewLabInputs();
        renderLabRecords();
    }
}


// --- 6. Data Saving (Form Submission Handlers) (MODIFIED FOR DETAILED LOGGING) ---

/**
 * Saves Profile data to Firestore.
 */
async function saveProfileData() {
    if (!currentPetId) {
        alertCustom("Please select a pet before saving.", "Error");
        return false;
    }

    const form = document.getElementById('profile-form');
    const newProfileData = {
        petName: form['pet-name'].value.trim(),
        species: form.species.value,
        breed: form.breed.value.trim(),
        birthdate: form.birthdate.value || null,
        gender: form.gender.value,

        age: parseFloat(form.age.value) || null,
        height: parseFloat(form.height.value) || null,
        weight: parseFloat(form.weight.value) || null,
    };
    
    // --- New: Capture old data and detect changes for logging ---
    const oldProfileData = PET_DATA[currentPetId];
    let changes = [];
    const changeMap = {
        'petName': 'Name', 'species': 'Species', 'breed': 'Breed', 
        'birthdate': 'Birthdate', 'gender': 'Gender', 'age': 'Age',
        'height': 'Height', 'weight': 'Weight'
    };
    
    for (const key in newProfileData) {
        // Use trimmed string for comparison, treat null/empty string as 'N/A' for display
        const oldValue = oldProfileData[key] !== undefined && oldProfileData[key] !== null ? String(oldProfileData[key]).trim() : '';
        const newValue = newProfileData[key] !== undefined && newProfileData[key] !== null ? String(newProfileData[key]).trim() : '';

        // Compare values
        if (oldValue !== newValue) {
            changes.push(`**${changeMap[key] || key}** changed from **${oldValue || 'N/A'}** to **${newValue || 'N/A'}**`);
        }
    }
    // ----------------------------------------------------------------------
    
    const petDocRef = doc(db, "pets", currentPetId);
    try {
        await updateDoc(petDocRef, newProfileData);
        // Update local state
        PET_DATA[currentPetId] = { ...PET_DATA[currentPetId], ...newProfileData };
        currentPetRecord = PET_DATA[currentPetId];
        renderPetList(PET_DATA);
        loadTabData(currentPetId, 'profile');
        
        // --- HISTORY LOGGING ---
        if (changes.length > 0) {
            await logHistoryEntry('Profile', 'Updated the following fields: \n' + changes.join('\n'));
        } else {
            // Log if no changes, but a save was attempted
            await logHistoryEntry('Profile', 'Attempted to save, but no significant changes were detected.');
        }
        // -----------------------

        alertCustom("Pet profile updated successfully!", "Success");
        return true;
    } catch (error) {
        console.error("Error saving profile data:", error);
        alertCustom("Failed to save pet profile. Check the console for details.", "Error");
        return false;
    }
}

/**
 * Saves ALL Complaint Records (existing + new temporary ones) to Firestore.
 */
async function saveMedicalRecords() {
    if (!currentPetId) {
        alertCustom("Please select a pet before saving.", "Error");
        return false;
    }
    
    // 1. Get existing records (saved in Firestore)
    const historicalRecords = currentPetRecord?.records?.complaints || [];

    // 2. Combine with new, unsaved records
    const recordsToSave = [...historicalRecords, ...UNSAVED_COMPLAINTS];
    
    // 3. Prepare description for logging
    const newCount = UNSAVED_COMPLAINTS.length;
    let description;
    
    if (newCount > 0) {
        description = `Saved **${newCount}** new Complaint/Diagnosis record${newCount !== 1 ? 's' : ''}.`;
        const newRecordDetails = UNSAVED_COMPLAINTS.map(record => 
            `\nDate: **${record.date}**\nDiagnosis: *${record.complaint}*\nTreatment: *${record.treatment || 'N/A'}*`
        ).join('\n---\n');
        description += ` Details:\n${newRecordDetails}`;
    } else {
        description = "Medical records updated, but no new Complaint/Diagnosis records were added in this session.";
    }

    // ----------------------------------------------------------------------
    
    // 4. Clean the records for saving (remove 'isUnsaved' flag)
    const finalComplaintRecords = recordsToSave.map(record => {
        const { isUnsaved, ...cleanRecord } = record;
        return cleanRecord;
    });
    const newRecordsData = {
        'records.complaints': finalComplaintRecords,
    };
    const petDocRef = doc(db, "pets", currentPetId);
    try {
        await updateDoc(petDocRef, newRecordsData);
        // Update local state and reset temporary list
        PET_DATA[currentPetId].records = { 
            ...(PET_DATA[currentPetId].records || {}), 
            complaints: finalComplaintRecords 
        };
        UNSAVED_COMPLAINTS = [];
        
        loadTabData(currentPetId, 'medical');
        
        // --- HISTORY LOGGING ---
        await logHistoryEntry('Complaints/Diagnosis', description);
        // -----------------------
        
        alertCustom("Complaint records updated successfully!", "Success");
        return true;
    } catch (error) {
        console.error("Error saving complaint records:", error);
        alertCustom("Failed to save complaint records. Check the console for details.", "Error");
        return false;
    }
}

/**
 * Saves Vaccination Card data (an array of records) to Firestore.
 */
async function saveVaccineData() {
    if (!currentPetId) {
        alertCustom("Please select a pet before saving.", "Error");
        return false;
    }

    const tableBody = document.getElementById('vaccine-dose-list');
    // Select all rows that are NOT the 'No records' placeholder
    const rows = tableBody.querySelectorAll('tr:not(#noRecordsRow)');
    const vaccineDoses = [];

    rows.forEach(row => {
        // The last cell contains the delete button, so we skip it to get only data inputs
        const inputs = row.querySelectorAll('td:not(:last-child) .form-input');
        
        if (inputs.length === 6) { 
            vaccineDoses.push({
                vaccine: inputs[0].value.trim() || null,
                dateGiven: inputs[1].value || null,
                product: inputs[2].value.trim() || null,
                dose: inputs[3].value.trim() || null,
                nextDue: inputs[4].value || null,
                veterinarian: inputs[5].value.trim() || null,
            });
        }
    });
    
    // --- Prepare description for logging ---
    let description;
    
    if (vaccineDoses.length > 0) {
        const lastDose = vaccineDoses[vaccineDoses.length - 1];
        description = `Vaccination Card updated to **${vaccineDoses.length}** total doses.`;
        description += `\nLast Dose: **${lastDose.vaccine}** (${lastDose.dose || 'N/A'})\nDate Given: ${lastDose.dateGiven || 'N/A'}\nNext Due: ${lastDose.nextDue || 'N/A'}`;
    } else {
        description = "Vaccination Card cleared/saved with no recorded doses.";
    }
    // ----------------------------------------------------------------------
    
    const newVaccineData = {
        'records.vaccineDoses': vaccineDoses,
    };
    const petDocRef = doc(db, "pets", currentPetId);
    try {
        // Save the entire array of doses
        await updateDoc(petDocRef, newVaccineData);
        // Update local state and reload the tab to reflect read-only mode
        PET_DATA[currentPetId].records = { 
            ...(PET_DATA[currentPetId].records || {}),
            vaccineDoses: vaccineDoses
        };
        loadTabData(currentPetId, 'vaccine');
        
        // --- HISTORY LOGGING ---
        await logHistoryEntry('Vaccine', description);
        // -----------------------

        alertCustom("Vaccination card updated successfully!", "Success");
        return true;
    } catch (error) {
        console.error("Error saving vaccination data:", error);
        alertCustom("Failed to save vaccination card. Check the console for details.", "Error");
        return false;
    }
}

/**
 * Saves Lab Results data to Firestore.
*/
async function saveLabData() {
    if (!currentPetId) {
        alertCustom("Please select a pet before saving.", "Error");
        return false;
    }

    // --- New: Handle file uploads first ---
   // --- New: Handle file uploads with Cloudinary ---
for (const record of UNSAVED_LAB_RESULTS) {
    if (record.photoFile) {
        try {
            const downloadURL = await uploadToCloudinary(record.photoFile); // call your Cloudinary helper
            record.photoURL = downloadURL; // add the Cloudinary URL to the record
            console.log("File uploaded to Cloudinary:", downloadURL);
        } catch (uploadError) {
            console.error("Error uploading lab result photo:", uploadError);
            alertCustom("A file failed to upload. Please try again.", "Upload Error");
            return false; // stop saving if upload fails
        }
    }
}

    // ------------------------------------

    const historicalRecords = currentPetRecord?.records?.labResults || [];
    const recordsToSave = [...historicalRecords, ...UNSAVED_LAB_RESULTS];
    const newCount = UNSAVED_LAB_RESULTS.length;
    let description;
    

   if (newCount > 0) {
    description = `Saved **${newCount}** new Lab Result record${newCount !== 1 ? 's' : ''}.`;
    const newRecordDetails = UNSAVED_LAB_RESULTS.map(record =>
        `\nDate: **${record.date}**\nTest: *${record.testName}*\nResults: *${record.results || 'N/A'}*\nPhoto: ${record.photoURL || 'N/A'}`
    ).join('\n---\n');
    description += ` Details: \n${newRecordDetails}`;
    } else {
        description = "Lab Results updated, but no new records were added in this session.";
    }

    const finalLabRecords = recordsToSave.map(record => {
        const { isUnsaved, photoFile, ...cleanRecord } = record; // Remove temporary flags/files
        return cleanRecord;
    });
    const newLabData = { 'records.labResults': finalLabRecords };
    const petDocRef = doc(db, "pets", currentPetId);

    try {
        await updateDoc(petDocRef, newLabData);

        if (!PET_DATA[currentPetId].records) {
            PET_DATA[currentPetId].records = {};
        }
        PET_DATA[currentPetId].records.labResults = finalLabRecords;
        UNSAVED_LAB_RESULTS = [];

        loadTabData(currentPetId, 'lab');
        
        // --- HISTORY LOGGING ---
        await logHistoryEntry('Lab', description);
        // -----------------------

        alertCustom("Lab results updated successfully!", "Success");
        return true;
    } catch (error) {
        console.error("Error saving lab data:", error);
        alertCustom("Failed to save lab results. Check the console for details.", "Error");
        return false;
    }
}


// --- 7. Edit Mode Toggle (UNCHANGED) ---
function toggleEditMode(formId, tabId, enable) {
    const formElement = document.getElementById(formId);
    if (!formElement) return;
    const formContainer = formElement.closest('.tab-content');

    if (enable) {
        formContainer.classList.remove('read-only');
        formContainer.classList.add('editable');
    } else {
        formContainer.classList.remove('editable');
        formContainer.classList.add('read-only');
    }

    // 🚫 Skip input toggling for LAB TAB (custom logic already handles it)
    if (tabId === 'lab') return;

    const inputs = formElement.querySelectorAll('.form-input, .form-select, textarea');
    inputs.forEach(input => {
        if (input.id === 'age' || input.id === 'species') {
            input.disabled = true;
            return;
        }
        const isSelect = input.tagName === 'SELECT';
        input.readOnly = isSelect ? false : !enable;
        input.disabled = !enable;
    });
    if (tabId === 'vaccine') {
        const addDoseBtn = document.getElementById('add-dose-btn');
        if (addDoseBtn) {
            addDoseBtn.style.display = enable ? 'block' : 'none';
        }
        document.querySelectorAll('#vaccine-dose-list .remove-dose-btn').forEach(btn => {
            btn.style.display = enable ? 'inline-block' : 'none';
        });
    }
}

// --- 8. Event Listeners (MODIFIED for history tab) ---
document.addEventListener('DOMContentLoaded', () => {

    document.querySelectorAll('.tab-button').forEach(button => {
        button.addEventListener('click', async () => { // Made listener async for history tab
            const targetId = button.getAttribute('data-tab');
            if (currentPetId) {
                document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');

                document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
                document.getElementById(targetId).classList.add('active');

                // For all tabs, reload data and set to read-only
                loadTabData(currentPetId, targetId);

                if (targetId === 'history') {
                    // Load data asynchronously only when the history tab is clicked
                    await loadHistoryTab(currentPetId);
                    return; 
                }

                const formId = targetId === 'vaccine' ? 'vaccination-card' : `${targetId}-form`;
                // Only toggleEditMode for tabs using the standard model
                if (targetId !== 'medical') {
                     toggleEditMode(formId, targetId, false);
                }
            } else {
                alertCustom("Please select a pet first.", "Info");
            }
        });
    });
    const tabConfigs = [
        { id: 'profile', formId: 'profile-form', saveFn: saveProfileData },
        // UPDATED: 'medical' now uses saveMedicalRecords and the save button ID
        { id: 'medical', formId: 'medical-form', saveBtnId: 'medical-save-btn', saveFn: saveMedicalRecords }, 
        { id: 'lab', formId: 'lab-form', saveBtnId: 'lab-save-btn', saveFn: saveLabData },
        { id: 'vaccine', formId: 'vaccination-card', saveBtnId: 'vaccine-save-btn', saveFn: saveVaccineData }
    ];
    tabConfigs.forEach(config => {
        const tabElement = document.getElementById(config.id);
        if (!tabElement) return;

        // --- Custom Edit/Cancel Logic for Medical Tab ---
        if (config.id === 'medical') {
            const buttonGroup = tabElement.querySelector('.button-group');

            // EDIT BUTTON
            tabElement.querySelector('.edit-button')?.addEventListener('click', () => {
                if (!currentPetId) {
                    alertCustom("Please select a pet before editing.", "Error");
                    return;
                }
                // Show the new record input and save buttons
                document.getElementById('new-complaint-record').style.display = 'flex';
                buttonGroup.style.display = 'flex';
                // Only enable the form inputs for the *new* record
                clearNewComplaintInputs();
                document.getElementById('new-complaint-date').disabled = false;
                document.getElementById('new-complaint-input').disabled = false;
                document.getElementById('new-treatment-input').disabled = false;
                tabElement.classList.remove('read-only');
            });
            // CANCEL BUTTON
            tabElement.querySelector('.cancel-button')?.addEventListener('click', () => {
                loadTabData(currentPetId, config.id);
            });
        }
        // --- NEW: Custom Edit/Cancel Logic for Lab Tab ---
        else if (config.id === 'lab') {
            const buttonGroup = tabElement.querySelector('.button-group');

            tabElement.querySelector('.edit-button')?.addEventListener('click', () => {
                if (!currentPetId) {
                    alertCustom("Please select a pet before editing.", "Error");
                    return;
                }
                document.getElementById('new-lab-record').style.display = 'flex';
                buttonGroup.style.display = 'flex';
                clearNewLabInputs();
                document.getElementById('new-lab-date').disabled = false;
                document.getElementById('new-lab-test-name').disabled = false;
                document.getElementById('new-lab-results').disabled = false;
                document.getElementById('new-lab-photo').disabled = false;
                tabElement.classList.remove('read-only');
            });

            tabElement.querySelector('.cancel-button')?.addEventListener('click', () => {
                loadTabData(currentPetId, config.id);
            });
        }
        // --- Standard Edit/Cancel Logic for Other Tabs (Including Lab/Vaccine/Profile) ---
        else {
            tabElement.querySelector('.edit-button')?.addEventListener('click', () => {
                if (!currentPetId) {
                    alertCustom("Please select a pet before editing.", "Error");
                    return;
                }
                toggleEditMode(config.formId, config.id, true);
            });
            tabElement.querySelector('.cancel-button')?.addEventListener('click', () => {
                loadTabData(currentPetId, config.id);
                toggleEditMode(config.formId, config.id, false);
            });
        }
        
        // --- Save Logic (Applies to all tabs) ---
        const saveElement = config.saveBtnId ? document.getElementById(config.saveBtnId) : document.getElementById(config.formId);

        if (saveElement) {
         
            const listener = async (e) => {
                e.preventDefault();
                const success = await config.saveFn();
                if (success) {
                    // Special toggle logic for medical tab after successful save
                    if (config.id === 'medical' || config.id === 'lab') {
                        resetTabUI(config.id);
                    } else {
                        toggleEditMode(config.formId, config.id, false);
                    }
                    
                    // --- HISTORY: Refresh the history tab after any successful save ---
                    await loadHistoryTab(currentPetId);
                }
            };
            if (config.saveBtnId) {
                saveElement.addEventListener('click', listener);
            } else {
                saveElement.addEventListener('submit', listener);
            }
        }
    });

    // --- Set the minimum date for the Complaints/Diagnosis calendar to today ---
    const today = new Date().toISOString().slice(0, 10);
    const complaintDateInput = document.getElementById('new-complaint-date');
    if (complaintDateInput) {
        // Set the min attribute to today's date to disable past dates
        complaintDateInput.setAttribute('min', today);
    }
    // -----------------------------------------------------------------------------------

    // Add the new functions to the global scope since they are called from the HTML `onclick`
    window.addNewComplaintRecord = addNewComplaintRecord;
    window.deleteNewComplaintRecord = deleteNewComplaintRecord;
    // NEW: Add lab functions to global scope
    window.addNewLabRecord = addNewLabRecord;
    window.deleteNewLabRecord = deleteNewLabRecord;

    window.addVaccinationRow = addVaccinationRow;
    window.deleteVaccinationRow = deleteVaccinationRow;
 
    /**
     * @NEW: Calculates the age in years based on the birthdate input
     * and updates the 'age' field.
     */
    function calculateAge() {
        const birthdateInput = document.getElementById('birthdate');
        const ageInput = document.getElementById('age');
        if (!birthdateInput || !ageInput) return;

        const birthdateValue = birthdateInput.value;
        if (!birthdateValue) {
            ageInput.value = '';
            return;
        }

        const birthDate = new Date(birthdateValue);
        const today = new Date();
        let age = today.getFullYear() - birthDate.getFullYear();
        const monthDifference = today.getMonth() - birthDate.getMonth();

        if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < birthDate.getDate())) {
            age--;
        }
        ageInput.value = age;
    }

    // Make calculateAge globally available for the onchange attribute in the HTML
    window.calculateAge = calculateAge;

    // ------------------------------------------------------------------
    // --- 9. Initialization (UNCHANGED) ---
    // ------------------------------------------------------------------
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            console.log("No user logged in. Redirecting to login/signup.");
            return;
        }
        
        // Determine the owner UID to view
        const patientIdFromUrl = getPatientIdFromUrl();
        const apptId = getApptIdFromUrl();
        let ownerIdToView = null;

        if (patientIdFromUrl) { // Admin/Staff is viewing a specific patient
            ownerIdToView = patientIdFromUrl;
        } else if (apptId) { // Admin/Staff is viewing from an appointment link
            ownerIdToView = await fetchOwnerUIDFromAppointment(apptId);
        } else {
            // This is a client viewing their own records
            ownerIdToView = user.uid;
            isClientView = true;
        }
        
        OWNER_UID = ownerIdToView;
        
        try {
            const userData = await fetchUserData(OWNER_UID);
            loadOwnerSidebar(userData);

            const pets = await fetchAllPets(OWNER_UID);
            PET_DATA = pets;
            renderPetList(PET_DATA);

            const petIds = Object.keys(pets);
            if (petIds.length > 0) {
                selectPet(petIds[0]);

                // NEW: If it's a client view, hide all edit buttons after data is loaded.
                if (isClientView) {
                    document.querySelectorAll('.edit-button').forEach(button => {
                        button.style.display = 'none';
                    });
                }
            } else {
                const petRecordContainer = document.getElementById('pet-record-container');
                if (petRecordContainer) {
                    petRecordContainer.innerHTML = '<h3 style="text-align:center; color:#555; padding: 20px;">This patient has no registered pets.</h3>';
                    petRecordContainer.style.display = 'block';
                }
            }
        } catch (e) {
            console.error("Failed to load records:", e);
            const petRecordContainer = document.getElementById('pet-record-container');
            if (petRecordContainer) {
                 petRecordContainer.innerHTML = '<h3 style="text-align:center; color:red; padding: 20px;">Error loading patient records.</h3>';
            }
        }
    });
});