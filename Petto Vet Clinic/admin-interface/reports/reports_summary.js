// Import Firebase services from the config file and SDK
import { db, auth, fetchUserData  } from '../../../SIGNUP_LOGIN/firebase_config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";
import { onSnapshot, collection, query, where, Timestamp, orderBy, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";
// Notification variables
const notificationBadge = document.getElementById('notificationBadge');
const notificationDropdown = document.getElementById('notificationDropdown');
let notificationListener = null;

// --- NOTIFICATION UTILITY FUNCTIONS ---
const formatTimestamp = (firestoreTimestamp) => {
    if (!firestoreTimestamp || typeof firestoreTimestamp.toDate !== 'function') return 'Unknown Time';
    return firestoreTimestamp.toDate().toLocaleString(undefined, {
        year: 'numeric', month: 'short', day: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true
    });
};
function renderNotifications(notifications) {
    notificationDropdown.innerHTML = `<div class="notification-item-header" style="padding: 10px 15px; font-weight: bold; color: white; border-bottom: 1px solid rgba(255, 255, 255, 0.4);">Notifications</div>`;
    const unreadCount = notifications.filter(n => !n.read).length;

    if (notifications.length === 0) {
        notificationDropdown.insertAdjacentHTML('beforeend', `<div class="notification-item-empty">No new notifications.</div>`);
    } else {
        notifications.forEach(notif => {
            const isRead = notif.read;
            const item = document.createElement('div');
            item.classList.add('notification-item');
            if (!isRead) item.classList.add('unread'); else item.classList.add('read');

            // Add special classes for different notification types
            if (notif.type === 'PRODUCT_EXPIRING') item.classList.add('expiring');
            if (notif.type === 'LOW_STOCK') item.classList.add('low-stock');
            if (notif.type === 'PRODUCT_EXPIRED') item.classList.add('expired');

            const timestampColor = isRead ? '#666' : '#0077b6';
            item.innerHTML = `
                        <div style="font-weight: ${isRead ? 'normal' : 'bold'};">${notif.message}</div>
                        <div style="font-size: 0.75rem; color: ${timestampColor}; margin-top: 3px;">${formatTimestamp(notif.timestamp)}</div>
                    `;

            item.addEventListener('click', async () => {
                if (!isRead) {
                    await updateDoc(doc(db, "Notifications", notif.id), { read: true });
                }
                if (notif.link) {
                    window.location.href = notif.link;
                }
            });
            notificationDropdown.appendChild(item);
        });
    }

    if (unreadCount > 0) {
        notificationBadge.textContent = unreadCount;
        notificationBadge.style.display = 'block';
    } else {
        notificationBadge.style.display = 'none';
    }
}

const initializePage = async (user) => {
    const userNameDisplay = document.getElementById('userNameDisplay');
    const moduleDisplayLink = document.getElementById('moduleDisplayLink');
    const moduleModal = document.getElementById('moduleModal');
    const moduleModalCloseBtn = document.getElementById('moduleModalCloseBtn');
    const logoLink = document.getElementById('logoLink');
    const logoutLink = document.getElementById('logoutLink');

    // Fetch and display user data
    const userData = await fetchUserData(user.uid);
    if (userData && userNameDisplay) {
        userNameDisplay.textContent = userData.fullname || 'Staff User';
    }

    // Role-based module visibility
    const staffModules = document.querySelectorAll('.staff-module');
    const adminModules = document.querySelectorAll('.admin-module');
    if (userData && (userData.role === 'admin' || userData.role === 'staff')) {

        // --- NOTIFICATION LISTENER ---
        if (notificationListener) notificationListener(); // Detach any existing listener

        // Set up a real-time listener for notifications targeted at staff/admin
        const q = query(
            collection(db, "Notifications"),
            where("recipientRole", "in", ["admin", "staff"]),
            orderBy("timestamp", "desc")
        );

        notificationListener = onSnapshot(q, (snapshot) => {
            const notifications = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            renderNotifications(notifications); // This function is already defined in the file
        }, (error) => console.error("Notification listener failed:", error));


        if (moduleDisplayLink) moduleDisplayLink.style.display = 'block';
        if (userData.role === 'admin') {
            adminModules.forEach(btn => btn.style.display = 'block');
            staffModules.forEach(btn => btn.style.display = 'block');
            if (logoLink) logoLink.href = '../admin-dashboard/adminDash.html';
        } else { // staff
            staffModules.forEach(btn => btn.style.display = 'block');
            adminModules.forEach(btn => btn.style.display = 'none');
            if (logoLink) logoLink.href = '../../staff-dashboard/staffDash.html';
        }
    } else {
        if (moduleDisplayLink) moduleDisplayLink.style.display = 'none';
    }

    // Modal event listeners
    function showModal(modal) { if (modal) { modal.classList.remove('hidden'); setTimeout(() => modal.classList.add('show'), 10); } }
    function hideModal(modal) { if (modal) { modal.classList.remove('show'); setTimeout(() => modal.classList.add('hidden'), 300); } }
    if (moduleDisplayLink) moduleDisplayLink.addEventListener('click', (e) => { e.preventDefault(); showModal(moduleModal); });
    if (moduleModalCloseBtn) moduleModalCloseBtn.addEventListener('click', () => hideModal(moduleModal));
    if (moduleModal) moduleModal.addEventListener('click', (e) => { if (e.target === moduleModal) hideModal(moduleModal); });

    // --- NOTIFICATION DROPDOWN LOGIC ---
    const notificationContainer = document.getElementById('notificationContainer');
    if (notificationContainer) {
        notificationContainer.addEventListener('click', (event) => {
            event.stopPropagation();
            const isVisible = notificationDropdown.style.display === 'block';
            notificationDropdown.style.display = isVisible ? 'none' : 'block';
        });
    }
    // Close the dropdown if the user clicks outside of it
    window.addEventListener('click', (event) => {
        if (notificationDropdown.style.display === 'block' && !notificationContainer.contains(event.target)) {
            notificationDropdown.style.display = 'none';
        }
    });

    // Logout listener
    logoutLink.addEventListener('click', async (e) => {
            e.preventDefault();
            if (confirm('Are you sure you want to log out?')) {
                if (notificationListener) notificationListener(); // Detach listener on logout
                await signOut(auth);
                // The onAuthStateChanged listener will automatically handle the redirect to the login page.
            }
        });
    if (logoutLink) logoutLink.addEventListener('click', (e) => {
        e.preventDefault();
        signOut(auth).then(() => window.location.href = '../../SIGNUP_LOGIN/signup_login.html');
    });
};

onAuthStateChanged(auth, (user) => {
    if (user) {
        initializePage(user);
    } else {
        window.location.href = '../../../SIGNUP_LOGIN/login.html';
    }
});
const loadingIndicator = document.getElementById('loadingIndicator'); // Global loading indicator
let isSummaryDataLoaded = false; // Flag to prevent re-loading summary data
let lowStockProducts = []; // To store low stock product data for the printable report
let allProducts = []; // To store all product data for the printable report
let totalPetsData = []; // To store all pets for the printable report
let newClientsData = []; // To store new clients for the printable report
let feedbackData = []; // To store feedback data for the printable report


/**
 * Updates a dashboard card with a value or an error message.
 * @param {string} elementId - The ID of the element to update.
 * @param {string | number} value - The value to display.
 * @param {string | null} error - An error message, if any.
 */
function updateCard(elementId, value, error = null) {
    const element = document.getElementById(elementId);
    if (!element) return;

    if (error) {
        element.textContent = 'Error';
        console.error(`Error updating ${elementId}:`, error);
    } else {
        element.textContent = value;
    }
}

/**
 * Manages the visibility of the main loading spinner.
 * @param {boolean} show - Whether to show or hide the spinner.
 */
function toggleLoadingSpinner(show) {
    if (loadingIndicator) {
        loadingIndicator.style.display = show ? 'inline-block' : 'none';
    }
}

// --- Authentication & Initialization Logic ---

onAuthStateChanged(auth, (user) => {
    if (user) {
        // User is signed in, proceed to fetch dashboard data
        console.log("Authenticated user found. Initializing reports dashboard...");
        // Load the summary data
        startSummaryListeners();
    } else {
        // No user is signed in. Redirect to login.
        console.warn("User is not authenticated. Redirecting to login page.");
        // This prevents unauthorized access to the reports.
        window.location.href = '../../SIGNUP_LOGIN/login.html';
    }
});

// --- NEW: Filter Event Listener ---
document.getElementById('timePeriodFilter').addEventListener('change', (event) => {
    const selectedPeriod = event.target.value;
    // Re-run the summary listeners with the new time period
    startSummaryListeners(selectedPeriod);
});

/**
 * Converts an array of objects to a CSV string and triggers a download.
 * @param {string} filename - The desired filename for the CSV file.
 * @param {Array<object>} rows - The array of data objects to export.
 */
function exportToCsv(filename, rows) {
    if (!rows || !rows.length) {
        alert("No data to export.");
        return;
    }

    const separator = ',';
    const keys = Object.keys(rows[0]);
    const csvContent =
        keys.join(separator) +
        '\n' +
        rows.map(row => {
            return keys.map(k => {
                let cell = row[k] === null || row[k] === undefined ? '' : row[k];
                cell = cell instanceof Date ?
                    cell.toLocaleString() :
                    cell.toString().replace(/"/g, '""');
                if (cell.search(/("|,|\n)/g) >= 0) {
                    cell = `"${cell}"`;
                }
                return cell;
            }).join(separator);
        }).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

/**
 * A generic function to render data in a modal table and attach a search filter.
 * @param {object} config - Configuration object.
 * @param {Array} config.data - The full dataset for the report.
 * @param {HTMLElement} config.listBody - The tbody element to render into.
 * @param {HTMLInputElement} config.filterInput - The search input element for the modal.
 * @param {(item: object, isPageBreak: boolean) => string} config.renderRow - A callback that takes a data item and returns an HTML string for a table row.
 * @param {Function} config.filterPredicate - A callback that takes a data item and a search term, and returns true if it matches.
 * @param {Function} config.getExportData - A callback that takes a data item and returns a simplified object for CSV export.
 * @param {HTMLSelectElement} [config.ratingFilter] - Optional: The rating filter select element.
 * @param {string} config.noDataMessage - Message to show when the dataset is empty.
 * @returns {Function} A function that returns the currently filtered data for export.
 */
function setupFilterableReport(config) {
    const { data, listBody, filterInput, renderRow, filterPredicate, getExportData, ratingFilter, noDataMessage } = config;
    let currentFilteredData = []; // This will hold the data currently displayed after filtering and pagination

    const render = () => { // This is the primary declaration of render
        const filterTerm = filterInput.value;
        const ratingValue = ratingFilter ? ratingFilter.value : '';

        listBody.innerHTML = '';
        const normalizedFilter = filterTerm.toLowerCase();
        currentFilteredData = normalizedFilter ? data.filter(item => filterPredicate(item, normalizedFilter)) : data;

        // Further filter by rating if the rating filter is provided and has a value
        if (ratingFilter && ratingValue) {
            currentFilteredData = currentFilteredData.filter(item => item.rating === parseInt(ratingValue));
        }

        if (currentFilteredData.length > 0) {
            const ITEMS_PER_PAGE = 20;
            currentFilteredData.forEach((item, index) => {
                const isPageBreak = (index + 1) % ITEMS_PER_PAGE === 0 && (index + 1) < currentFilteredData.length;
                listBody.insertAdjacentHTML('beforeend', renderRow(item, isPageBreak));
            });
        } else {
            const colSpan = listBody.previousElementSibling?.getElementsByTagName('th').length || 1;
            listBody.innerHTML = `<tr><td colspan="${colSpan}" style="text-align: center;">${noDataMessage}</td></tr>`;
        }
    };

    filterInput.value = ''; // Clear filter on modal open
    if (ratingFilter) ratingFilter.value = ''; // Clear rating filter on open

    filterInput.oninput = () => render();
    if (ratingFilter) {
        ratingFilter.onchange = () => render();
    }

    render(); // Initial render
    return {
        getExportableData: () => currentFilteredData.map(getExportData),
        render: render // Expose the render function
    };
}

/**
 * Adds click event listeners to table headers to enable sorting.
 * @param {HTMLElement} modal - The modal element containing the table.
 * @param {Array} data - The data array to be sorted.
 * @param {Function} renderFn - The function to call to re-render the table.
 */
function addSortableHeaders(modal, data, renderFn) {
    const headers = modal.querySelectorAll('th[data-sort]');
    let sortState = { key: null, direction: 'asc' };

    headers.forEach(header => {
        header.addEventListener('click', () => {
            const sortKey = header.getAttribute('data-sort');

            // Toggle direction if the same header is clicked again
            if (sortState.key === sortKey) {
                sortState.direction = sortState.direction === 'asc' ? 'desc' : 'asc';
            } else {
                sortState.key = sortKey;
                sortState.direction = 'asc';
            }

            // Perform the sort
            data.sort((a, b) => {
                // FIX: Access nested properties for sorting (e.g., 'pet.name')
                const getNestedValue = (obj, key) => key.split('.').reduce((o, i) => (o ? o[i] : undefined), obj);
                
                let valA = getNestedValue(a, sortKey) || '';
                let valB = getNestedValue(b, sortKey) || '';

                // Handle date sorting specifically
                if (sortKey === 'appointment.timestamp' && a.appointment?.timestamp && b.appointment?.timestamp) {
                    return sortState.direction === 'asc' ? a.appointment.timestamp.toMillis() - b.appointment.timestamp.toMillis() : b.appointment.timestamp.toMillis() - a.appointment.timestamp.toMillis();
                }

                const comparison = valA.localeCompare(valB, undefined, { sensitivity: 'base', numeric: true });
                return sortState.direction === 'asc' ? comparison : -comparison;
            });

            // Re-render the table with the sorted data
            renderFn();
        });
    });
}

// --- Click Handler for New Clients Card ---
document.getElementById('newClientsCard').addEventListener('click', async () => { // Make the event listener async
    const modal = document.getElementById('newClientsReportModal');
    document.getElementById('newClientsReportDate').textContent = new Date().toLocaleString();
    
    // Ensure data is loaded before proceeding to render the modal
    toggleLoadingSpinner(true); // Show spinner while loading data for the modal
    await calculateNewClients(document.getElementById('timePeriodFilter').value); // Re-fetch and await the data
    toggleLoadingSpinner(false); // Hide spinner

    const reportConfig = {
        data: newClientsData,
        listBody: document.getElementById('printableNewClientsList'),
        filterInput: document.getElementById('newClientsFilter'),
        renderRow: (item, isPageBreak) => {
            // FIX: Use a consistent, unambiguous date format (YYYY-MM-DD) to prevent errors.
            const dateJoined = item.createdAt ? item.createdAt.toDate().toISOString().split('T')[0] : 'N/A';
            return `<tr class="${isPageBreak ? 'print-page-break' : ''}">
                        <td>${dateJoined}</td>
                        <td>${item.fullname || 'N/A'}</td>
                        <td>${item.email || 'N/A'}</td>
                    </tr>`;
        },
        getExportData: item => ({
            DateJoined: item.createdAt ? item.createdAt.toDate().toISOString().split('T')[0] : 'N/A',
            FullName: item.fullname || 'N/A',
            Email: item.email || 'N/A'
        }),
        filterPredicate: (item, term) =>
            (item.fullname?.toLowerCase().includes(term)) ||
            (item.email?.toLowerCase().includes(term)),
        noDataMessage: 'No matching clients found.'
    };

    const clientReportControls = setupFilterableReport(reportConfig);
    // Sorting functionality removed for this report as requested.
    // If you wish to re-enable it, uncomment the line below:
    // addSortableHeaders(modal, newClientsData, clientReportControls.render);
    document.getElementById('exportNewClientsBtn').onclick = () => exportToCsv('new-clients.csv', clientReportControls.getExportableData());
    modal.classList.remove('hidden');
});

// --- Event Listeners for New Modals ---
document.getElementById('closeNewClientsModalBtn').addEventListener('click', () => document.getElementById('newClientsReportModal').classList.add('hidden')); // Keep this
// --- Click Handler for All Inventory Card ---

// --- Click Handler for Total Pets Card ---
document.getElementById('totalPetsCard').addEventListener('click', async () => { // Make the event listener async
    const modal = document.getElementById('totalPetsReportModal');
    document.getElementById('totalPetsReportDate').textContent = new Date().toLocaleString();

    // Ensure data is loaded before proceeding to render the modal
    toggleLoadingSpinner(true); // Show spinner while loading data for the modal
    await calculateTotalPets(); // Re-fetch and await the data
    toggleLoadingSpinner(false); // Hide spinner

    const petReportControls = setupFilterableReport({
        data: totalPetsData,
        listBody: document.getElementById('printableTotalPetsList'),
        filterInput: document.getElementById('totalPetsFilter'),
        renderRow: (item, isPageBreak) => `
            <tr class="${isPageBreak ? 'print-page-break' : ''}">
                <td>${item.ownerName || 'N/A'}</td>
                <td>${item.petName || 'N/A'}</td>
                <td>${item.species || 'N/A'}</td>
                <td>${item.breed || 'N/A'}</td>
            </tr>`,
        getExportData: item => ({
            OwnerName: item.ownerName || 'N/A',
            PetName: item.petName || 'N/A',
            Species: item.species || 'N/A',
            Breed: item.breed || 'N/A'
        }),
        filterPredicate: (item, term) =>
            (item.petName?.toLowerCase().includes(term)) ||
            (item.ownerName?.toLowerCase().includes(term)),
        noDataMessage: 'No matching pets found.'
    });

    document.getElementById('exportTotalPetsBtn').onclick = () => exportToCsv('total-pets.csv', petReportControls.getExportableData());
    modal.classList.remove('hidden');
});

document.getElementById('closeTotalPetsModalBtn').addEventListener('click', () => document.getElementById('totalPetsReportModal').classList.add('hidden'));
// --- Click Handler for Average Rating Card ---
document.getElementById('avgRatingCard').addEventListener('click', async () => { // Make the event listener async
    const modal = document.getElementById('feedbackReportModal');
    document.getElementById('feedbackReportDate').textContent = new Date().toLocaleString();

    // Ensure data is loaded before proceeding to render the modal
    toggleLoadingSpinner(true); // Show spinner while loading data for the modal
    await calculateAverageRating(); // Re-fetch and await the data
    toggleLoadingSpinner(false); // Hide spinner

    const feedbackReportControls = setupFilterableReport({
        data: feedbackData,
        listBody: document.getElementById('printableFeedbackList'),
        filterInput: document.getElementById('feedbackFilter'),
        ratingFilter: document.getElementById('ratingFilter'), // Pass the new rating filter element
        renderRow: (item, isPageBreak) => {
            const date = item.timestamp ? new Date(item.timestamp.toDate()).toLocaleDateString() : 'N/A';
            const rating = item.rating ? `${item.rating.toFixed(1)} / 5.0` : 'N/A';
            return `<tr class="${isPageBreak ? 'print-page-break' : ''}">
                        <td>${date}</td>
                        <td>${rating}</td>
                        <td>${item.message || 'No comment'}</td>
                    </tr>`;
        },
        getExportData: item => ({
            Date: item.timestamp ? new Date(item.timestamp.toDate()).toLocaleDateString() : 'N/A',
            Rating: item.rating ? item.rating.toFixed(1) : 'N/A',
            Comment: item.message || 'No comment'
        }),
        filterPredicate: (item, term) => item.message?.toLowerCase().includes(term),
        noDataMessage: 'No matching feedback found.'
    });

    document.getElementById('exportFeedbackBtn').onclick = () => exportToCsv('feedback-report.csv', feedbackReportControls.getExportableData());
    modal.classList.remove('hidden');
});

// --- Event Listeners for New Modals ---
document.getElementById('allInventoryCard').addEventListener('click', async (e) => { // Make the event listener async
    const modal = document.getElementById('allInventoryReportModal'); // Corrected from e
    document.getElementById('inventoryReportDate').textContent = new Date().toLocaleString();

    // Ensure data is loaded before proceeding to render the modal
    toggleLoadingSpinner(true); // Show spinner while loading data for the modal
    await calculateTotalInventory(); // Re-fetch and await the data
    toggleLoadingSpinner(false); // Hide spinner

    const inventoryReportControls = setupFilterableReport({
        data: allProducts,
        listBody: document.getElementById('printableAllInventoryList'),
        filterInput: document.getElementById('allInventoryFilter'),
        renderRow: (item, isPageBreak) => {
            const formattedPrice = formatCurrency(item.sellingPrice || 0);
            return `<tr class="${isPageBreak ? 'print-page-break' : ''}">
                        <td>${item.name || 'N/A'}</td>
                        <td>${item.category || 'N/A'}</td>
                        <td>${item.quantity || 0}</td>
                        <td>${formattedPrice}</td>
                    </tr>`;
        },
        getExportData: item => ({
            ProductName: item.name || 'N/A',
            Category: item.category || 'N/A',
            Stock: item.quantity || 0,
            SellingPrice: item.sellingPrice || 0
        }),
        filterPredicate: (item, term) => item.name?.toLowerCase().includes(term),
        noDataMessage: 'No matching products found.'
    });

    document.getElementById('exportInventoryReportBtn').onclick = () => exportToCsv('full-inventory.csv', inventoryReportControls.getExportableData());
    modal.classList.remove('hidden');
});
document.getElementById('closeFeedbackModalBtn').addEventListener('click', () => document.getElementById('feedbackReportModal').classList.add('hidden'));

// --- Event Listeners for the All Inventory Printable Modal ---
document.getElementById('closeInventoryModalBtn').addEventListener('click', () => {
    document.getElementById('allInventoryReportModal').classList.add('hidden');
});

// --- Click Handler for Low Stock Card ---
document.getElementById('lowStockCard').addEventListener('click', async () => { // Make the event listener async
    const modal = document.getElementById('printableReportModal');
    document.getElementById('reportDate').textContent = new Date().toLocaleString();

    // Ensure data is loaded before proceeding to render the modal
    toggleLoadingSpinner(true); // Show spinner while loading data for the modal
    await calculateLowStockItems(); // Re-fetch and await the data
    toggleLoadingSpinner(false); // Hide spinner

    const lowStockReportControls = setupFilterableReport({
        data: lowStockProducts,
        listBody: document.getElementById('printableLowStockList'),
        filterInput: document.getElementById('lowStockFilter'),
        renderRow: (item, isPageBreak) => `
            <tr class="${isPageBreak ? 'print-page-break' : ''}">
                <td>${item.name || 'N/A'}</td>
                <td>${item.quantity || 0}</td>
                <td>${item.supplierName || 'N/A'}</td>
            </tr>`,
        getExportData: item => ({
            ProductName: item.name || 'N/A',
            CurrentStock: item.quantity || 0,
            Supplier: item.supplierName || 'N/A'
        }),
        filterPredicate: (item, term) => item.name?.toLowerCase().includes(term),
        noDataMessage: 'No matching low stock items found.'
    });

    document.getElementById('exportLowStockBtn').onclick = () => exportToCsv('low-stock-items.csv', lowStockReportControls.getExportableData());
    modal.classList.remove('hidden');
});

// --- Event Listeners for the Printable Modal ---
document.getElementById('closePrintModalBtn').addEventListener('click', () => {
    document.getElementById('printableReportModal').classList.add('hidden');
});

// --- Helper Functions ---

/**
 * Gets a Firestore Timestamp for X days ago.
 * @param {number} days - Number of days to go back.
 * @returns {Timestamp} The calculated Firestore Timestamp.
 */
function getDateXDaysAgo(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return Timestamp.fromDate(d);
}

/**
 * Formats a number as Philippine Peso (₱).
 * @param {number} amount - The numeric amount.
 * @returns {string} Formatted currency string.
 */
function formatCurrency(amount) {
    if (typeof amount !== 'number' || isNaN(amount)) return '₱0';
    // Use 'en-US' for simple number grouping
    return `₱${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}


// --- Tab-Specific Data Fetching Functions ---

/**
 * Starts all real-time listeners for the Summary Dashboard.
 */
function startSummaryListeners(timePeriod = 'last_30_days') {
    // If it's the initial load, don't re-attach listeners if already loaded.
    // If it's a filter change, isSummaryDataLoaded should be ignored to allow re-fetching.
    if (isSummaryDataLoaded && timePeriod === 'last_30_days' && arguments.length === 0) return;

    toggleLoadingSpinner(true);

    // Update the period text on the cards
    const periodText = {
        'last_7_days': 'LAST 7 DAYS',
        'last_30_days': 'LAST 30 DAYS',
        'this_month': 'THIS MONTH'
    }[timePeriod];

    document.getElementById('newClientsPeriod').textContent = periodText;

    // Using Promise.allSettled to wait for all metrics to load before hiding spinner
    Promise.allSettled([
        // Pass the time period to the relevant functions
        calculateNewClients(timePeriod),
        // These are not time-based, so they don't need the filter
        calculateTotalPets(),
        calculateTotalInventory(),
        calculateAverageRating(),
        calculateLowStockItems()
    ]).finally(() => {
        isSummaryDataLoaded = true;
        toggleLoadingSpinner(false);
    });
}

/**
 * Calculates the total number of registered pets.
 */
function calculateTotalPets() {
    const petsRef = collection(db, 'pets');
   const qAllPets = query(petsRef, orderBy('petName'));

    return new Promise((resolve, reject) => {
        onSnapshot(qAllPets, async (snapshot) => {
           updateCard('totalPets', snapshot.size);

            // Fetch owner names for each pet for the report
            const petPromises = snapshot.docs.map(async (petDoc) => {
                const pet = petDoc.data();
                let ownerName = 'N/A';
                if (pet.ownerId) {
                    const ownerRef = doc(db, 'users', pet.ownerId);
                    const ownerSnap = await getDoc(ownerRef);
                    if (ownerSnap.exists()) {
                        ownerName = ownerSnap.data().fullname || 'N/A';
                    }
                }
                return { ...pet, ownerName };
            });

            totalPetsData = await Promise.all(petPromises);
            // Sort by owner name first, then by pet name (both case-insensitive)
            totalPetsData.sort((a, b) => {
                const ownerCompare = (a.ownerName || '').localeCompare(b.ownerName || '', undefined, { sensitivity: 'base' });
                if (ownerCompare !== 0) {
                    return ownerCompare;
                }
                return (a.petName || '').localeCompare(b.petName || '', undefined, { sensitivity: 'base' });
            });
            resolve();
        }, (error) => {
            console.error("Error fetching total pet count:", error);
            updateCard('totalPets', null, error);
            reject(error);
        });
    });
}

/**
 * Calculates the total number of products in inventory.
 */
function calculateTotalInventory() {
    const productsRef = collection(db, 'products');
    const qAllInventory = query(productsRef, orderBy('name'));

    return new Promise((resolve, reject) => {
        onSnapshot(qAllInventory, (snapshot) => {
            updateCard('allInventory', snapshot.size);

            // Clear and repopulate the global array for the printable report
            allProducts = [];
            snapshot.forEach(doc => {
                allProducts.push(doc.data());
            });
            // Sort the data alphabetically by product name
            allProducts.sort((a, b) => {
                const nameA = a.name?.toLowerCase() || '';
                const nameB = b.name?.toLowerCase() || '';
                if (nameA < nameB) return -1;
                if (nameA > nameB) return 1;
                return 0;
            });
            // Sort the data alphabetically by product name, case-insensitive
            allProducts.sort((a, b) => 
                (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
            );

            resolve();
        }, (error) => {
            console.error("Error fetching total inventory count:", error);
            updateCard('allInventory', null, error);
            reject(error);
        });
    });

}

/**
 * Calculates the number of products with low stock.
 */
function calculateLowStockItems() {
    const LOW_STOCK_THRESHOLD = 20;
    const productsRef = collection(db, 'products');
    // This query requires a single-field index on 'quantity' in Firestore.
    const qLowStock = query(productsRef, where('quantity', '<', LOW_STOCK_THRESHOLD));

    return new Promise((resolve, reject) => {
        onSnapshot(qLowStock, (snapshot) => { 
            // Update the count on the card
            updateCard('lowStockItems', snapshot.size);

            // Clear and repopulate the global array for the printable report
            lowStockProducts = [];
            snapshot.forEach(doc => {
                const product = doc.data();
                lowStockProducts.push(product); // Store full product object
            });
            // Sort the data alphabetically by product name, case-insensitive
            lowStockProducts.sort((a, b) => 
                (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
            );

            resolve();

        }, (error) => {
            console.error("Error fetching low stock items:", error);
            updateCard('lowStockItems', null, error);
            reject(error);
        });
    });
}

/**
 * Calculates and displays new clients acquired in the last 30 days.
 */
function calculateNewClients(timePeriod = 'last_30_days') {
    let startDate;
    if (timePeriod === 'last_7_days') {
        startDate = getDateXDaysAgo(7);
    } else if (timePeriod === 'this_month') {
        const now = new Date();
        startDate = Timestamp.fromDate(new Date(now.getFullYear(), now.getMonth(), 1));
    } else { // Default to last_30_days
        startDate = getDateXDaysAgo(30);
    }

   const usersRef = collection(db, 'users');
    // This query now requires a composite index on ('role', 'createdAt') in Firestore.
    const qNewClients = query(usersRef, 
        where('role', '==', 'patient'),
        where('createdAt', '>=', startDate)
    );

    return new Promise((resolve, reject) => {
        onSnapshot(qNewClients, (snapshot) => {
            updateCard('newClients', snapshot.size);
            // Store data for the modal
            newClientsData = [];
            snapshot.forEach(doc => {
                newClientsData.push(doc.data());
            });
            // Sort the data alphabetically by client's full name
            newClientsData.sort((a, b) => {
                const nameA = a.fullname?.toLowerCase() || '';
                const nameB = b.fullname?.toLowerCase() || '';
                if (nameA < nameB) return -1;
                if (nameA > nameB) return 1;
                return 0;
            });
            // Sort the data alphabetically by client's full name, case-insensitive
            newClientsData.sort((a, b) => 
                (a.fullname || '').localeCompare(b.fullname || '', undefined, { sensitivity: 'base' })
            );
            resolve();
        }, (error) => {
            updateCard('newClients', null, error);
            reject(error);
        });
    });

}

/**
 * Calculates and displays the overall average feedback rating.
 */
function calculateAverageRating() {
    const feedbackRef = collection(db, 'feedback'); 
    // Sort by timestamp descending to show newest feedback first in the modal
    const qFeedback = query(feedbackRef, orderBy('timestamp', 'desc'));

    return new Promise((resolve, reject) => {
        onSnapshot(qFeedback, (snapshot) => {
            let totalRating = 0;
            let count = 0;

            // Clear and repopulate the global array for the printable report
            feedbackData = [];
            snapshot.forEach(doc => {
                const data = doc.data();
                feedbackData.push(data); // Store full feedback object

                if (typeof data.rating === 'number' && data.rating >= 1 && data.rating <= 5) {
                    totalRating += data.rating;
                    count++;
                }
            });

            const avgRating = count > 0 ? (totalRating / count).toFixed(1) : 'N/A';
            const avgRatingElement = document.getElementById('avgRating');

            if (avgRatingElement) {
                avgRatingElement.textContent = count > 0 ? `${avgRating} / 5.0` : 'N/A';
                avgRatingElement.style.color = (avgRating >= 4.0 ? '#28a745' : (avgRating !== 'N/A' ? '#f5b301' : '#777'));
            }
            resolve();
        }, (error) => {
            updateCard('avgRating', null, error);
            reject(error);
        });
    });

}

/**
 * Generates mock appointment data for demonstration purposes.
 */
function generateMockAppointments(count = 50) {
    const services = ["Routine Check-up", "Vaccination", "Grooming", "Emergency Visit", "Dental Cleaning"];
    const statuses = ["Completed", "Canceled", "Scheduled"];
    const petNames = ["Bella", "Max", "Luna", "Charlie", "Lucy", "Cooper", "Daisy", "Rocky", "Zoe", "Buddy", "Coco", "Milo", "Sophie", "Toby", "Chloe", "Apollo", "Nala", "Simba", "Mocha", "Oreo"];
    const clientEmails = ["a@mail.com", "b@mail.com", "c@mail.com", "d@mail.com", "e@mail.com"];
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 90); // Start 90 days ago

    const mockAppointments = [];
    for (let i = 0; i < count; i++) {
        const date = new Date(startDate.getTime() + Math.random() * (Date.now() - startDate.getTime()));
        const amount = Math.round((Math.random() * (3000 - 500) + 500) / 100) * 100;

        mockAppointments.push({
            timestamp: Timestamp.fromDate(date),
            petName: petNames[Math.floor(Math.random() * petNames.length)],
            clientEmail: clientEmails[Math.floor(Math.random() * clientEmails.length)],
            serviceType: services[Math.floor(Math.random() * services.length)],
            status: statuses[Math.floor(Math.random() * statuses.length)],
            amount: amount
        });
    }
    // Sort by date descending
    mockAppointments.sort((a, b) => b.timestamp.toMillis() - a.timestamp.toMillis());
    return mockAppointments;
}


/**
 * Loads and displays detailed appointment data for the Detailed Appointments tab.
 */
function loadDetailedAppointments(filters = {}) {
    // if (isDetailedDataLoaded && !Object.keys(filters).length) return; // Don't re-fetch if no new filters
    toggleLoadingSpinner(true);
    const tableBody = document.getElementById('detailedAppointmentsBody');
    const tableHead = document.getElementById('detailedTableHead');
    const detailedTitle = document.getElementById('detailed-title');
    tableBody.innerHTML = '<tr><td colspan="6" style="text-align: center;">Fetching data...</td></tr>';

    // --- Handle Appointment Data Request (Default) ---
    tableHead.innerHTML = `
        <tr>
            <th>Date</th>
            <th>Pet Name</th>
            <th>Client Email</th>
            <th>Service</th>
            <th>Status</th>
            <th>Amount</th>
        </tr>
    `;

    const appointmentsRef = collection(db, 'appointments');
    let queryConstraints = [];

    // Default to last 90 days if no time period is specified
    let title = "Detailed Appointments (Last 90 Days)";
    let dateFilter = getDateXDaysAgo(90);

    if (filters.timePeriod === 'this_month') {
        const now = new Date();
        dateFilter = Timestamp.fromDate(new Date(now.getFullYear(), now.getMonth(), 1));
        title = "Detailed Appointments (This Month)";
    }
    if (filters.timePeriod === 'last_30_days') {
        dateFilter = getDateXDaysAgo(30);
        title = "Detailed Appointments (Last 30 Days)";
    }

    queryConstraints.push(where('appointment.timestamp', '>=', dateFilter));

    if (filters.status) {
        queryConstraints.push(where('status', '==', filters.status));
        const timeText = filters.timePeriod === 'this_month' ? '(This Month)' : '(Last 30 Days)';
        title = `${filters.status} Appointments ${timeText}`;
    }

    queryConstraints.push(orderBy('appointment.timestamp', 'desc'));

    detailedTitle.textContent = title;
    
    // Query for appointments in the last 90 days, ordered by most recent first.
    // This query requires a composite index in Firestore.
    const qAppointments = query(appointmentsRef, ...queryConstraints);
    
    onSnapshot(qAppointments, (snapshot) => {
        let rowsHtml = '';
        if (snapshot.empty) {
            rowsHtml = '<tr><td colspan="6" style="text-align: center;">No appointments found in the last 90 days.</td></tr>';
        } else {
            snapshot.forEach(doc => {
                const data = doc.data();
                const appt = data.appointment || {};
                const pet = data.pet || {};
                const owner = data.owner || {};

                const date = appt.timestamp ? new Date(appt.timestamp.toDate()).toLocaleDateString() : 'N/A';
                const petName = pet.name || 'N/A';
                const clientEmail = owner.email || 'N/A';
                const service = appt.service || 'Service N/A';
                const status = data.status || 'Pending';
                const formattedAmount = formatCurrency(data.amount || 0);

                rowsHtml += `
                    <tr>
                        <td>${date}</td>
                        <td>${petName}</td>
                        <td>${clientEmail}</td>
                        <td>${service}</td>
                        <td>${status}</td>
                        <td>${formattedAmount}</td>
                    </tr>
                `;
            });
        }
        tableBody.innerHTML = rowsHtml;
        if (!Object.keys(filters).length) {
            isDetailedDataLoaded = true; // Only flag as loaded for the default view
        }
        toggleLoadingSpinner(false);
    }, (error) => {
        console.error("Error fetching detailed appointments:", error);
        tableBody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: red;">Error loading data. Check console.</td></tr>';
        toggleLoadingSpinner(false);
    });
}