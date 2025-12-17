// firebase_appointments.js (Modified for Top-Level 'appointments' Collection and Same-Day Time Constraint)

// --- Imports for Firestore and Auth ---
import { db, auth, fetchUserData } from "../../SIGNUP_LOGIN/firebase_config.js";
import { collection, addDoc, serverTimestamp, query, where, getDocs } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";

// --- DOM Elements ---
const form = document.getElementById('appointment-form');
const timeContainer = document.getElementById('time-container');
const serviceOptions = document.getElementById('service-options');
const dateInput = document.getElementById('date');
const submitButton = document.querySelector('.submit-button');

// Input Fields for Pre-filling (Owner Info)
const firstNameInput = document.getElementById('firstName');
const lastNameInput = document.getElementById('lastName');
const emailInput = document.getElementById('email');
const phoneInput = document.getElementById('phone');

// Container for dynamic pet selection
const petSelectionContainer = document.getElementById('pet-selection-container');

// --- Configuration ---
const serviceDurations = {
    "Check-up": 40,
    "Vaccination": 20,
    "Deworming": 20,
    "Surgery": 120,
};

const clinicStartHour = 8;
const clinicEndHour = 17; // 5 PM
const BOOKING_BUFFER_MINUTES = 30; // Time buffer required for same-day bookings

const today = new Date();
const todayDateString = today.toISOString().split('T')[0];
dateInput.setAttribute('min', todayDateString);

// ====================================================================
// AUTHENTICATION AND PRE-FILL LOGIC (Unchanged)
// ====================================================================

function splitFullName(fullname) {
    if (!fullname) return { first: '', last: '' };
    const parts = fullname.trim().split(/\s+/);
    const last = parts.pop() || '';
    const first = parts.join(' ');
    return { first, last };
}

async function preFillUserData(user) {
    if (!user) {
        console.warn("No authenticated user found. Cannot pre-fill form.");
        return;
    }

    try {
        const userData = await fetchUserData(user.uid);
        
        let firstName = '';
        let lastName = '';
        let phoneNumber = userData?.phoneNumber || userData?.phone || userData?.phoneNum || '';

        if (userData?.fullname) {
            const nameParts = splitFullName(userData.fullname);
            firstName = nameParts.first;
            lastName = nameParts.last;
        }
        
        if (firstNameInput && firstName) {
            firstNameInput.value = firstName;
            firstNameInput.readOnly = true;
        }
        if (lastNameInput && lastName) {
            lastNameInput.value = lastName;
            lastNameInput.readOnly = true;
        }

        if (emailInput && user.email) {
            emailInput.value = user.email;
            emailInput.readOnly = true;
        }

        if (phoneInput && phoneNumber) {
            phoneInput.value = phoneNumber;
            phoneInput.readOnly = true;
        }

    } catch (error) {
        console.error("Error fetching user data for pre-fill:", error);
    }
}

// ====================================================================
// PET FETCHING AND RENDERING LOGIC (Unchanged)
// ====================================================================

async function fetchAndRenderUserPets(userId) {
    if (!petSelectionContainer) {
        console.error("Pet selection container not found. Cannot render pet list.");
        return;
    }
    
    petSelectionContainer.innerHTML = '<p class="text-loading">Loading your pets...</p>';
    
    try {
        const petsRef = collection(db, "pets");
        const q = query(petsRef, where("ownerId", "==", userId));
        const querySnapshot = await getDocs(q);
        
        const pets = [];
        querySnapshot.forEach((doc) => {
            pets.push({ id: doc.id, ...doc.data() });
        });
        
        if (pets.length === 0) {
            petSelectionContainer.innerHTML = `
                <p>It looks like you haven't registered any pets yet! Please use the button below to register a new one.</p>
            `;
            checkFormValidityAndToggleSubmit();
            return;
        }

        let selectHtml = `<label for="petId" style="font-weight: bold; margin-bottom: 6px;">Select Your Pet</label>
            <select id="petId" name="petId" required
                    class="select-input">
                <option value="">-- Select a Pet --</option>`;
                
        pets.forEach(pet => {
            const petDataString = btoa(JSON.stringify({ petName: pet.petName, species: pet.species, breed: pet.breed }));
            
            selectHtml += `<option value="${pet.id}" data-pet-data="${petDataString}">
                ${pet.petName} (${pet.species}${pet.breed ? ', ' + pet.breed : ''})
            </option>`;
        });
        
        selectHtml += `</select>`;
            
        petSelectionContainer.innerHTML = selectHtml;
        
        document.getElementById('petId').addEventListener('change', checkFormValidityAndToggleSubmit);

        checkFormValidityAndToggleSubmit();

    } catch (e) {
        console.error("Error fetching user pets:", e);
        petSelectionContainer.innerHTML = `<p class="error-message">Error loading pet list. Please try again.</p>`;
        checkFormValidityAndToggleSubmit();
    }
}


onAuthStateChanged(auth, (user) => {
    if (user) {
        preFillUserData(user);
        fetchAndRenderUserPets(user.uid);
    } else {
        console.log("User not authenticated.");
    }
});

// ====================================================================
// FORM VALIDATION AND BUTTON TOGGLE LOGIC (Unchanged)
// ====================================================================

function checkFormValidityAndToggleSubmit() {
    const petSelect = document.getElementById('petId');
    const date = dateInput.value;
    const servicesChecked = Array.from(serviceOptions.querySelectorAll('input[type="checkbox"]:checked')).length > 0;
    const timeSelect = document.getElementById('time-select');
    let timeSelected = false;

    if (timeSelect) {
        timeSelected = !!timeSelect.value;
    }

    const isFormValid = !!petSelect?.value && !!date && servicesChecked && timeSelected;

    if (isFormValid) {
        submitButton.removeAttribute('disabled');
    } else {
        submitButton.setAttribute('disabled', 'disabled');
    }
}

// ====================================================================
// APPOINTMENT READING LOGIC (Unchanged)
// ====================================================================

const getBookedAppointments = async (date) => {
    if (!date) return [];
    try {
        const appointmentsRef = collection(db, "appointments");
        
        const q = query(appointmentsRef, where("appointment.date", "==", date));
        
        const querySnapshot = await getDocs(q);
        const appointments = [];
        querySnapshot.forEach((doc) => {
            const data = doc.data().appointment;
            
            // 💡 FIX: Check for the nested 'appointment' object and its 'services' array. The 'data' variable already refers to doc.data().appointment. We also ensure 'data' and 'data.services' exist before proceeding.
            if (
                data &&
                (data.status === "Pending" || data.status === "Confirmed") &&
                Array.isArray(data.services)
            ) {
                const duration = data.services.reduce((total, service) => total + (serviceDurations[service] || 0), 0);
                
                const timeString = data.startTime;
                let [hours, minutes] = timeString.split(':');
                const startTimeObj = new Date(date);
                startTimeObj.setHours(parseInt(hours), parseInt(minutes), 0, 0);

                const endTimeObj = new Date(startTimeObj.getTime() + duration * 60000);
                const formattedEndTime = `${String(endTimeObj.getHours()).padStart(2, '0')}:${String(endTimeObj.getMinutes()).padStart(2, '0')}`;

                appointments.push({
                    startTime: timeString,
                    endTime: formattedEndTime,
                });
            }
        });
        return appointments;
    } catch (e) {
        console.error("Error fetching booked appointments:", e);
        return [];
    }
};

// ====================================================================
// TIME SLOT CALCULATION LOGIC (FINAL MODIFIED)
// ====================================================================

const updateAvailableTimes = async () => {
    const selectedServices = Array.from(serviceOptions.querySelectorAll('input[type="checkbox"]:checked'))
        .map(cb => cb.value);
    const appointmentDate = dateInput.value;

    // 🏆 FIXED: Replaced timeContainer.innerHTML = ''; 
    // The conditional check below now handles both clearing and setting the initial prompt message.
    
    if (selectedServices.length === 0 || !appointmentDate) {
        // Use textContent to safely and concisely clear the previous content AND set the prompt.
        timeContainer.textContent = 'Please select a date and one or more services to view available times.';
        checkFormValidityAndToggleSubmit();
        return;
    }

    // --- CRITICAL FIX: Parse selected date as local midnight time ---
    const dateParts = appointmentDate.split('-');
    // Month in JS Date is 0-indexed (10 for November, so 9 for October (10-1))
    const selectedDateObj = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]); 
    
    const normalizedToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    
    if (selectedDateObj < normalizedToday) {
        timeContainer.innerHTML = `<p class="error-message">You cannot book an appointment for a past date. Please select a future date.</p>`;
        checkFormValidityAndToggleSubmit();
        return;
    }

    const requiredDuration = selectedServices.reduce((total, service) => total + (serviceDurations[service] || 0), 0);
    if (requiredDuration === 0) {
        timeContainer.innerHTML = `<p class="time-prompt">Please select valid services.</p>`;
        checkFormValidityAndToggleSubmit();
        return;
    }

    const bookedAppointments = await getBookedAppointments(appointmentDate);
    const availableTimes = [];
    
    let startTime = new Date(appointmentDate);
    startTime.setHours(clinicStartHour, 0, 0, 0);

    // --- SAME-DAY TIME CONSTRAINT LOGIC ---
    const isToday = selectedDateObj.getTime() === normalizedToday.getTime();
    let actualStartTime = new Date(startTime.getTime()); // Initialize with clinic start time (8:00 AM)

    if (isToday) {
        const now = new Date();
        now.setMinutes(now.getMinutes() + BOOKING_BUFFER_MINUTES); // Add buffer

        // Round up to the next 15-minute interval
        let currentMinutes = now.getMinutes();
        const remainder = currentMinutes % 15;
        if (remainder !== 0) {
            now.setMinutes(currentMinutes + (15 - remainder));
        }

        const clinicCloseTime = new Date(selectedDateObj.getFullYear(), selectedDateObj.getMonth(), selectedDateObj.getDate(), clinicEndHour, 0);

        // 1. CRITICAL CHECK: If current time + buffer is past clinic closing time, show error and exit.
        if (now.getTime() >= clinicCloseTime.getTime()) {
             timeContainer.innerHTML = `<p class="time-prompt">The clinic is closed for today. Please select an appointment date for a future day.</p>`;
             checkFormValidityAndToggleSubmit();
             return;
        }

        // 2. Determine the actual start time for the loop
        if (now.getHours() > clinicStartHour || (now.getHours() === clinicStartHour && now.getMinutes() > 0)) {
             // Create a new date object for comparison on the selected day
             const bufferTimeOnSelectedDay = new Date(selectedDateObj.getFullYear(), selectedDateObj.getMonth(), selectedDateObj.getDate(), now.getHours(), now.getMinutes());
             actualStartTime = bufferTimeOnSelectedDay;
        }
    }
    
    // Set the loop's start point to the calculated time 
    startTime = new Date(actualStartTime.getTime());
    // --- END SAME-DAY TIME CONSTRAINT LOGIC ---


    while (startTime.getHours() < clinicEndHour || (startTime.getHours() === clinicEndHour && startTime.getMinutes() === 0)) {
        
        // Skip lunch break 12:00-1:00
        if (startTime.getHours() === 12) {
            startTime.setHours(13, 0, 0, 0);
            continue;
        }

        const endTime = new Date(startTime.getTime() + requiredDuration * 60000);
        
        // Check if appointment ends after closing time
        if (endTime.getHours() > clinicEndHour || (endTime.getHours() === clinicEndHour && endTime.getMinutes() > 0)) {
            break;
        }

        // Lunch hour collision check
        const lunchStart = new Date(appointmentDate);
        lunchStart.setHours(12, 0, 0, 0);
        const lunchEnd = new Date(appointmentDate);
        lunchEnd.setHours(13, 0, 0, 0);

        if ((startTime < lunchEnd && endTime > lunchStart)) {
            startTime = new Date(lunchEnd.getTime());
            continue;
        }

        // Check for collision with existing booked appointments
        let isAvailable = true;
        for (const bookedSlot of bookedAppointments) {
            const bookedStart = new Date(`${appointmentDate}T${bookedSlot.startTime}:00`);
            const bookedEnd = new Date(`${appointmentDate}T${bookedSlot.endTime}:00`);
            
            if ((startTime < bookedEnd && endTime > bookedStart)) {
                isAvailable = false;
                break;
            }
        }

        if (isAvailable) {
            const startLabel = startTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
            const endLabel = endTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
            availableTimes.push({
                label: `${startLabel} - ${endLabel}`,
                value: startTime.toTimeString().slice(0, 5)
            });
        }
        
        // Increment slot by 15 minutes
        startTime = new Date(startTime.getTime() + 15 * 60000);
    }

    if (availableTimes.length > 0) {
        let html = `<label for="time-select" style="font-weight: bold;">Available Appointment Times:</label>
                    <select id="time-select" name="time-select" required onchange="window.checkFormValidityAndToggleSubmit()">
                        <option value="">Select Time</option>
                        ${availableTimes.map(time => `<option value="${time.value}">${time.label}</option>`).join('')}
                    </select>`;
        timeContainer.innerHTML = html;
        document.getElementById('time-select').addEventListener('change', checkFormValidityAndToggleSubmit);
    } else {
        timeContainer.innerHTML = `<p class="time-prompt">No available times for the selected services and date. Please try another date or different services.</p>`;
    }

    checkFormValidityAndToggleSubmit();
};


serviceOptions.addEventListener('change', updateAvailableTimes);
dateInput.addEventListener('change', updateAvailableTimes);

window.checkFormValidityAndToggleSubmit = checkFormValidityAndToggleSubmit;

window.addEventListener('load', () => {
    updateAvailableTimes();
    checkFormValidityAndToggleSubmit();
});


// ====================================================================
// APPOINTMENT SUBMISSION LOGIC (Unchanged)
// ====================================================================

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    if (submitButton.hasAttribute('disabled')) {
        showCustomAlert("Please fill out all required fields (Pet, Date, Services, and Time Slot).", "Error");
        return;
    }

    const user = auth.currentUser;
    if (!user) {
        showCustomAlert("You must be logged in to book an appointment.", "Error");
        return;
    }

    const firstName = document.getElementById('firstName').value;
    const lastName = document.getElementById('lastName').value;
    const email = document.getElementById('email').value;
    const phone = document.getElementById('phone').value;
    
    const petSelect = document.getElementById('petId');
    let petName, species, breed, petId;
    
    if (petSelect && petSelect.value) {
        petId = petSelect.value;
        const selectedOption = petSelect.options[petSelect.selectedIndex];
        
        const petDataString = selectedOption.getAttribute('data-pet-data');
        const petData = JSON.parse(atob(petDataString));
        
        petName = petData.petName;
        species = petData.species;
        breed = petData.breed;

    } else {
        showCustomAlert("Please select a registered pet or register a new one to proceed with booking.", "Error");
        return;
    }
    
    const medicalHistory = document.getElementById('medicalHistory').value;
    const date = dateInput.value;

    // Use the same reliable date parsing logic as in updateAvailableTimes
    const dateParts = date.split('-');
    const selectedDateObj = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);

    const normalizedToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    if (selectedDateObj < normalizedToday) {
        showCustomAlert("You cannot book an appointment for a past date.", "Error");
        return;
    }

    const services = Array.from(document.querySelectorAll('input[name="service"]:checked')).map(cb => cb.value);
    const selectedTime = document.getElementById('time-select') ? document.getElementById('time-select').value : null;

    if (services.length === 0 || !selectedTime) {
        showCustomAlert("Please select at least one service and an available time slot.", "Error");
        return;
    }
    
    submitButton.setAttribute('disabled', 'disabled');
    submitButton.textContent = 'Booking...';

    try {
        // --- NOTIFICATION LOGIC ---
        // This function will be called upon successful booking to create a notification for the admin/staff.
        const createAdminNotification = async (clientName, petName, appointmentDate) => {
            try {
                await addDoc(collection(db, "Notifications"), {
                    message: `New appointment booked for ${petName} (Owner: ${clientName}) on ${appointmentDate}.`,
                    recipientRole: "admin", // Targets all admins/staff
                    type: "new_appointment",
                    read: false,
                    timestamp: serverTimestamp()
                });
                console.log("Admin notification created successfully.");
            } catch (error) {
                console.error("Error creating admin notification:", error);
                // This error should be logged but not block the user's success message.
            }
        };

        const userId = user.uid;
        
        const appointmentsRef = collection(db, "appointments");

        const docRef = await addDoc(appointmentsRef, {
            ownerId: userId,
            clientName: `${firstName} ${lastName}`, // Maintain top-level name for easy reference
            pet: {
                id: petId,
                name: petName,
                species: species,
                breed: breed
            },
            // CORRECTED: Nested owner object inside appointment to match staff booking format
            appointment: {
                owner: {
                    firstName: firstName,
                    lastName: lastName,
                    email: email,
                    phone: phone
                },
                date: date,
                services: services,
                startTime: selectedTime,
                reason: medicalHistory, // Use 'reason' to be consistent with staff booking
                status: "Pending"
            },
            createdAt: serverTimestamp()
        });
        
        // --- TRIGGER NOTIFICATION ---
        // After successfully booking, create the notification for the admin dashboard.
        await createAdminNotification(`${firstName} ${lastName}`, petName, date);
        console.log("Appointment booked with ID: ", docRef.id);
        showCustomAlert("Appointment booked successfully!", "Success");
        
        form.reset();
        timeContainer.innerHTML = `<p class="time-prompt">Please select a date and one or more services to view available times.</p>`;
        // Re-run the main initialization to clear the form state and reload pet list
        onAuthStateChanged(auth, (user) => { if (user) fetchAndRenderUserPets(user.uid); });

    } catch (e) {
        console.error("Error adding document: ", e);
        showCustomAlert(`Error booking appointment: ${e.message.includes('permission') ? 'Permission Denied' : 'Network/Database Issue'}`, "Error");
    } finally {
        submitButton.textContent = 'Book Appointment';
        checkFormValidityAndToggleSubmit();
    }
});


function showCustomAlert(message, type) {
    console.log(`${type}: ${message}`);
    const originalText = 'Book Appointment';
    const originalDisabled = submitButton.hasAttribute('disabled');
    
    submitButton.textContent = `${type}: ${message}`;
    
    if(type === 'Error') {
        submitButton.style.backgroundColor = 'red';
    } else if(type === 'Success') {
        submitButton.style.backgroundColor = 'green';
    }
    submitButton.removeAttribute('disabled');
    
    setTimeout(() => {
        submitButton.textContent = originalText;
        submitButton.style.backgroundColor = '#567ef7';
        if (originalDisabled) {
            submitButton.setAttribute('disabled', 'disabled');
        }
    }, 4000);
}