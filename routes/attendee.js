/**
 * attendee.js
 * Routes for attendee functionality
 */

const express = require("express");
const router = express.Router();
const PDFDocument = require('pdfkit');

/**
 * Display attendee home page with events
 */
router.get("/", (req, res, next) => {
  const settingsQuery = "SELECT * FROM site_settings WHERE id = 1";

  global.db.get(settingsQuery, (err, settings) => {
    if (err) return next(err);

    const eventsQuery = `
      SELECT *,
        (full_price_tickets - IFNULL((SELECT SUM(full_price_tickets) FROM bookings WHERE bookings.event_id = events.event_id), 0)) AS full_remaining,
        (concession_tickets - IFNULL((SELECT SUM(concession_tickets) FROM bookings WHERE bookings.event_id = events.event_id), 0)) AS concession_remaining
      FROM events 
      WHERE status = 'published' 
      ORDER BY event_date
    `;

    global.db.all(eventsQuery, (err, events) => {
      if (err) return next(err);

      res.render("attendee-homepg.ejs", {
        settings: settings || { site_name: "Event Site", site_description: "Welcome" },
        events: events || []
      });
    });
  });
});

/**
 * Display individual event details
 */
router.get("/event/:id", (req, res, next) => {
  const eventId = req.params.id;

  const eventQuery = `
    SELECT *, 
      (full_price_tickets - COALESCE((SELECT SUM(full_price_tickets) FROM bookings WHERE event_id = ?), 0)) AS full_remaining,
      (concession_tickets - COALESCE((SELECT SUM(concession_tickets) FROM bookings WHERE event_id = ?), 0)) AS concession_remaining
    FROM events
    WHERE event_id = ? AND status = 'published'
  `;

  global.db.get(eventQuery, [eventId, eventId, eventId], (err, event) => {
    if (err) return next(err);
    if (!event) return res.status(404).send("Event not found");

    res.render("attendee-event.ejs", {
      event,
      query: req.query
    });
  });
});

/**
 * Handle booking form submission
 */
router.post("/book-event/:id", (req, res, next) => {
  const eventId = req.params.id;
  const { attendee_name, full_price_tickets, concession_tickets } = req.body;

  const fullTickets = parseInt(full_price_tickets) || 0;
  const concessionTickets = parseInt(concession_tickets) || 0;

  if (fullTickets === 0 && concessionTickets === 0) {
    return res.redirect(`/attendee/event/${eventId}?error=Please select at least one ticket`);
  }

  const availabilityQuery = `
    SELECT 
      (full_price_tickets - IFNULL((SELECT SUM(full_price_tickets) FROM bookings WHERE event_id = ?), 0)) AS full_remaining,
      (concession_tickets - IFNULL((SELECT SUM(concession_tickets) FROM bookings WHERE event_id = ?), 0)) AS concession_remaining
    FROM events
    WHERE event_id = ?
  `;

  global.db.get(availabilityQuery, [eventId, eventId, eventId], (err, availability) => {
    if (err) return next(err);
    if (!availability) return res.status(404).send("Event not found");

    if (fullTickets > availability.full_remaining || concessionTickets > availability.concession_remaining) {
      return res.redirect(`/attendee/event/${eventId}?error=Not enough tickets remaining`);
    }

    const bookingQuery = `
      INSERT INTO bookings (event_id, attendee_name, full_price_tickets, concession_tickets)
      VALUES (?, ?, ?, ?)
    `;

    global.db.run(bookingQuery, [eventId, attendee_name, fullTickets, concessionTickets], function(err) {
      if (err) return next(err);

      res.redirect(`/attendee/booking-success/${eventId}?attendee=${encodeURIComponent(attendee_name)}&full=${fullTickets}&concession=${concessionTickets}`);
    });
  });
});

/**
 * Booking success page
 */
router.get("/booking-success/:id", (req, res, next) => {
  const eventId = req.params.id;
  const { attendee, full, concession } = req.query;

  const query = `
    SELECT title, description, event_date, full_price_cost, concession_cost
    FROM events WHERE event_id = ?
  `;

  global.db.get(query, [eventId], (err, event) => {
    if (err || !event) return next(err || new Error("Event not found"));

    res.render("booking-success", {
      event: { ...event, event_id: eventId },
      attendee,
      full: parseInt(full) || 0,
      concession: parseInt(concession) || 0,
      theme: req.session.theme
    });
  });
});

/**
 * Generate PDF ticket
 */
router.get("/download-ticket/:id", (req, res, next) => {
  const eventId = req.params.id;
  const { attendee, full, concession } = req.query;

  const query = `
    SELECT title, description, event_date, full_price_cost, concession_cost
    FROM events WHERE event_id = ?
  `;

  global.db.get(query, [eventId], (err, event) => {
    if (err || !event) return next(err || new Error("Event not found"));

    const fullQty = parseInt(full) || 0;
    const concessionQty = parseInt(concession) || 0;
    const total = (event.full_price_cost * fullQty) + (event.concession_cost * concessionQty);

    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const filename = `ticket-${event.title.replace(/\s+/g, '_')}.pdf`;

    res.setHeader('Content-disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-type', 'application/pdf');
    doc.pipe(res);

    doc.rect(40, 100, 520, 300).fill('#f2f2f2');
    doc.fillColor('#000');
    doc.fontSize(8).text('| | | | | | | | | | | | |', 50, 110, { lineGap: 4 });
    doc.fontSize(28).font('Helvetica-Bold').text('TICKET', 0, 130, { align: 'center' });

    doc.moveDown(0.5);
    doc.fontSize(14).text(`Event: ${event.title}`, { align: 'center' });
    doc.text(`Date: ${event.event_date}`, { align: 'center' });

    doc.moveDown(1);
    doc.fontSize(10).fillColor('#444').text(`Description: ${event.description}`, 80);
    doc.fillColor('#000');

    const dividerY = doc.y + 10;
    doc.moveTo(80, dividerY).lineTo(520, dividerY).dash(5, { space: 3 }).stroke().undash();

    const infoY = dividerY + 20;
    doc.fontSize(12).text(`Name: ${attendee}`, 80, infoY);
    doc.text(`Full Price Tickets: ${fullQty}`, 80, infoY + 20);
    doc.text(`Concession Tickets: ${concessionQty}`, 80, infoY + 40);
    doc.fontSize(14).font('Helvetica-Bold').fillColor('#333')
      .text(`Total Paid: $${total.toFixed(2)}`, 80, infoY + 70);

    doc.fontSize(8).fillColor('#000').text('| | | | | | | | | | | | |', 480, 110, { lineGap: 4 });

    doc.fontSize(11).fillColor('#555').font('Helvetica-Oblique')
      .text('Thank you for your booking!', 0, infoY + 95, { align: 'center' });

    doc.end();
  });
});

module.exports = router;
