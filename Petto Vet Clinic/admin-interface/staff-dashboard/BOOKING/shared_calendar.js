import { db } from "../../../SIGNUP_LOGIN/firebase_config.js";
import { collection, query, where, getDocs } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";

/**
 * Fetches all non-terminal appointments for a given month to identify booked dates.
 * @param {number} month - The month (0-11).
 * @param {number} year - The year.
 * @returns {Promise<Set<string>>} A Set containing the day part ('DD') of dates with appointments.
 */
const fetchAppointmentsForMonth = async (month, year) => {
    const startDate = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const endDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

    const q = query(collection(db, "appointments"),
        where("appointment.date", ">=", startDate),
        where("appointment.date", "<=", endDate)
    );

    const querySnapshot = await getDocs(q);
    const bookedDates = new Set();
    querySnapshot.forEach((doc) => {
        const data = doc.data().appointment;
        // Filter out appointments that are finished, canceled, or already rescheduled
        if (data && !['Arrived', 'Finished', 'Canceled', 'Rescheduled'].includes(data.status)) {
            bookedDates.add(data.date.slice(8, 10)); // Add just the day part, e.g., '05', '17'
        }
    });
    return bookedDates;
};

/**
 * A shared function to generate a calendar grid within a given tbody element.
 * @param {number} month - The month to display (0-11).
 * @param {number} year - The year to display.
 * @param {HTMLElement} calendarBodyEl - The tbody element to populate.
 * @param {function} onDateClick - A callback function to execute when a date is clicked. It receives the formatted date string 'YYYY-MM-DD'.
 */
export async function generateCalendar(month, year, calendarBodyEl, onDateClick) {
    calendarBodyEl.innerHTML = '<tr><td colspan="7">Loading...</td></tr>';

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const bookedDates = await fetchAppointmentsForMonth(month, year);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let newTbody = '';
    let date = 1;
    for (let i = 0; i < 6; i++) {
        let rowHtml = '<tr>';
        for (let j = 0; j < 7; j++) {
            if (i === 0 && j < firstDay || date > daysInMonth) {
                rowHtml += '<td></td>';
            } else {
                const cellDate = new Date(year, month, date);
                const isPastDate = cellDate < today;
                const formattedDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
                const hasAppointment = bookedDates.has(String(date).padStart(2, '0'));

                rowHtml += `<td class="${isPastDate ? 'past-date' : ''} ${hasAppointment ? 'has-appointment' : ''}">
                    <button data-date="${formattedDate}" ${isPastDate ? 'disabled' : ''}>${date}</button>
                </td>`;
                date++;
            }
        }
        rowHtml += '</tr>';
        newTbody += rowHtml;
        if (date > daysInMonth) break;
    }
    calendarBodyEl.innerHTML = newTbody;

    // Attach a single event listener to the parent tbody
    calendarBodyEl.onclick = (e) => {
        if (e.target.tagName === 'BUTTON' && e.target.dataset.date) {
            onDateClick(e.target.dataset.date);
        }
    };
}