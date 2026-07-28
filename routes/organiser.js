//organiser.js

const express = require("express");
const bcrypt = require("bcrypt");
const router = express.Router();
const PDFDocument = require("pdfkit");
const fs = require("fs");

router.get("/download-pdf/:id", (req, res, next) => {
  const eventId = req.params.id;

  const eventQuery = "SELECT * FROM events WHERE event_id = ?";
  const bookingsQuery = `
    SELECT attendee_name, full_price_tickets, concession_tickets
    FROM bookings
    WHERE event_id = ?
  `;

  global.db.get(eventQuery, [eventId], (err, event) => {
    if (err || !event) return next(err || new Error("Event not found"));

    global.db.all(bookingsQuery, [eventId], (err, bookings) => {
      if (err) return next(err);

      // Create PDF
      const doc = new PDFDocument();
      const filename = `attendance-${event.title.replace(/\s+/g, "_")}.pdf`;

      res.setHeader(
        "Content-disposition",
        `attachment; filename="${filename}"`
      );
      res.setHeader("Content-type", "application/pdf");
      doc.pipe(res);

      doc
        .fontSize(20)
        .text(`Attendance Manifest: ${event.title}`, { underline: true });
      doc.moveDown();
      doc.fontSize(12).text(`Date: ${event.event_date}`);
      doc.text(`Description: ${event.description}`);
      doc.moveDown();

      if (bookings.length === 0) {
        doc.text("No attendees yet.");
      } else {
        if (bookings.length === 0) {
          doc.text("No attendees yet.");
        } else {
          const tableTop = doc.y + 10;
          const rowHeight = 20;

          // Define X positions
          const colX = {
            no: 50,
            name: 90,
            full: 250,
            concession: 360,
            cost: 480,
          };

          // Header
          doc.fontSize(12).font("Helvetica-Bold");
          doc.text("No.", colX.no, tableTop);
          doc.text("Attendee Name", colX.name, tableTop);
          doc.text("Full Tickets", colX.full, tableTop);
          doc.text("Concession Tickets", colX.concession, tableTop);
          doc.text("Total Cost", colX.cost, tableTop);
          doc
            .moveTo(colX.no, tableTop + 15)
            .lineTo(550, tableTop + 15)
            .stroke();

          let totalPeople = 0;
          let totalCost = 0;

          // Body
          doc.font("Helvetica");
          bookings.forEach((b, i) => {
            const y = tableTop + 20 + i * rowHeight;
            const full = b.full_price_tickets;
            const concession = b.concession_tickets;
            const cost =
              full * event.full_price_cost + concession * event.concession_cost;

            doc.text(`${i + 1}`, colX.no, y);
            doc.text(b.attendee_name, colX.name, y);
            doc.text(full.toString(), colX.full, y);
            doc.text(concession.toString(), colX.concession, y);
            doc.text(`$${cost.toFixed(2)}`, colX.cost, y);

            totalPeople += full + concession;
            totalCost += cost;
          });

          // Totals
          const summaryY = tableTop + 30 + bookings.length * rowHeight;

          // Draw a yellow highlighter box
          const highlightHeight = 50;
          doc
            .rect(colX.name - 10, summaryY - 5, 300, highlightHeight)
            .fillOpacity(0.4)
            .fill("#fff9a6"); // Light yellow like a highlighter

          // Reset fill for text
          doc.fillOpacity(1).fill("#000");

          // Write text on top of highlight
          doc.font("Helvetica-Bold").text("TOTAL COUNT:", colX.name, summaryY);
          doc
            .font("Helvetica")
            .text(`Attendees: ${totalPeople}`, colX.name, summaryY + 15);
          doc.text(
            `Revenue: $${totalCost.toFixed(2)}`,
            colX.name,
            summaryY + 30
          );
        }
        doc.end();
      }
    });
  });
});

// Login page
router.get("/login", (req, res) => {
  res.render("organiser-login", { error: null });
});

// Handle login form
router.post("/login", (req, res) => {
  const { username, password } = req.body;
  if (username !== "admin") return res.render("organiser-login", { error: "Invalid username or password" });

  const hash = "$2b$10$00vG/mTTmJHgBrhUFwPWnO4HrYmxatQJ3q8yuYZOiP4V8MlRjU5xG";
  bcrypt.compare(password, hash).then(match => {
    if (match) {
      req.session.organiserId = 1;
      res.redirect("/organiser");
    } else {
      res.render("organiser-login", { error: "Invalid username or password" });
    }
  });
});

// Logout
router.get("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/");
  });
});

// Middleware: protect all organiser routes after login
router.use((req, res, next) => {
  if (req.session.organiserId) {
    next();
  } else {
    res.redirect("/organiser/login");
  }
});

/**
 * Display organiser home page with published and draft events
 * Input: None
 * Output: Renders organiser-home.ejs with events and site settings
 */

router.get("/", (req, res, next) => {
  // Get site settings
  const settingsQuery = "SELECT * FROM site_settings WHERE id = 1";

  global.db.get(settingsQuery, (err, settings) => {
    if (err) {
      next(err);
      return;
    }

    // Get published events
    const publishedQuery = `
            SELECT *, 
                   (SELECT COUNT(*) FROM bookings WHERE bookings.event_id = events.event_id) as booking_count
            FROM events 
            WHERE status = 'published' 
            ORDER BY created_date DESC
        `;

    global.db.all(publishedQuery, (err, publishedEvents) => {
      if (err) {
        next(err);
        return;
      }

      // Get draft events
      const draftQuery =
        "SELECT * FROM events WHERE status = 'draft' ORDER BY created_date DESC";

      global.db.all(draftQuery, (err, draftEvents) => {
        if (err) {
          next(err);
          return;
        }

        res.render("organiser-home", {
          settings: settings,
          publishedEvents: publishedEvents,
          draftEvents: draftEvents,
          theme: req.session.theme || "light-mode",
        });
      });
    });
  });
});

/**
 * Display site settings page
 * Input: None
 * Output: Renders site-settings.ejs with current settings
 */
router.get("/settings", (req, res, next) => {
  const query = "SELECT * FROM site_settings WHERE id = 1";

  global.db.get(query, (err, settings) => {
    if (err) {
      next(err);
    } else {
      res.render("site-settings", {
        settings,
        theme: req.session.theme,
      });
    }
  });
});

/**
 * Update site settings
 * Input: site_name, site_description from form
 * Output: Redirects to organiser home
 */
router.post("/settings", (req, res, next) => {
  const { site_name, site_description } = req.body;

  // Validation
  if (!site_name || !site_description) {
    return res.redirect("/organiser/settings?error=All fields required");
  }

  const query =
    "UPDATE site_settings SET site_name = ?, site_description = ? WHERE id = 1";
  const params = [site_name, site_description];

  global.db.run(query, params, (err) => {
    if (err) {
      next(err);
    } else {
      res.redirect("/organiser");
    }
  });
});

/**
 * Create new draft event
 * Input: None
 * Output: Creates new event and redirects to edit page
 */
router.post("/new-event", (req, res, next) => {
  const now = new Date().toISOString();
  const query = `
        INSERT INTO events (title, description, event_date, created_date, modified_date) 
        VALUES ('New Event', '', '', ?, ?)
    `;

  global.db.run(query, [now, now], function (err) {
    if (err) {
      next(err);
    } else {
      res.redirect(`/organiser/edit-event/${this.lastID}`);
    }
  });
});

router.get("/booking/:id", (req, res, next) => {
  const bookingId = req.params.id;

  const bookingQuery = `
  SELECT b.*, 
         e.title, 
         e.description, 
         e.event_date, 
         e.full_price_cost, 
         e.concession_cost
  FROM bookings b
  JOIN events e ON b.event_id = e.event_id
  WHERE b.booking_id = ?
`;

  global.db.get(bookingQuery, [bookingId], (err, row) => {
    if (err || !row) return next(err || new Error("Booking not found"));

    res.render("booking-confirmation", {
      event: {
        title: row.title,
        description: row.description,
        event_date: row.event_date,
        full_price_cost: row.full_price_cost, // <-- required for total calculation
        concession_cost: row.concession_cost,
      },
      attendee: row.attendee_name,
      full: row.full_price_tickets,
      concession: row.concession_tickets,
      theme: req.session.theme || "light-mode",
    });
  });
});

// View bookings for an event
router.get("/attendance/:id", (req, res, next) => {
  const eventId = req.params.id;

  const eventQuery = "SELECT * FROM events WHERE event_id = ?";
  const bookingsQuery = `
    SELECT booking_id, attendee_name, full_price_tickets, concession_tickets
    FROM bookings
    WHERE event_id = ?
  `;

  global.db.get(eventQuery, [eventId], (err, event) => {
    if (err || !event) return next(err || new Error("Event not found"));

    global.db.all(bookingsQuery, [eventId], (err, bookings) => {
      if (err) return next(err);

      res.render("attendance-details", {
        event,
        bookings,
      });
    });
  });
});

router.get("/edit-event/:id", (req, res, next) => {
  const eventId = req.params.id;

  const query = "SELECT * FROM events WHERE event_id = ?";
  global.db.get(query, [eventId], (err, event) => {
    if (err || !event) {
      return next(err || new Error("Event not found"));
    }

    res.render("edit-event", {
      event,
      theme: req.session.theme || "light-mode",
    });
  });
});

/**
 * Update event details
 * Input: Event form data
 * Output: Updates event and redirects to organiser home
 */
router.post("/edit-event/:id", (req, res, next) => {
  const eventId = req.params.id;
  const {
    title,
    description,
    event_date,
    full_price_tickets,
    full_price_cost,
    concession_tickets,
    concession_cost,
  } = req.body;

  const now = new Date().toISOString();
  const query = `
        UPDATE events 
        SET title = ?, description = ?, event_date = ?, 
            full_price_tickets = ?, full_price_cost = ?,
            concession_tickets = ?, concession_cost = ?,
            modified_date = ?
        WHERE event_id = ?
    `;

  const params = [
    title,
    description,
    event_date,
    parseInt(full_price_tickets) || 0,
    parseFloat(full_price_cost) || 0,
    parseInt(concession_tickets) || 0,
    parseFloat(concession_cost) || 0,
    now,
    eventId,
  ];

  global.db.run(query, params, (err) => {
    if (err) {
      next(err);
    } else {
      res.redirect("/organiser");
    }
  });
});

/**
 * Publish a draft event
 * Input: event_id from URL parameter
 * Output: Updates event status to published and redirects
 */
router.post("/publish/:id", (req, res, next) => {
  const eventId = req.params.id;
  const now = new Date().toISOString();
  const query =
    "UPDATE events SET status = 'published', published_date = ? WHERE event_id = ?";

  global.db.run(query, [now, eventId], (err) => {
    if (err) {
      next(err);
    } else {
      res.redirect("/organiser");
    }
  });
});

/**
 * Delete an event
 * Input: event_id from URL parameter
 * Output: Deletes event and redirects to organiser home
 */
router.post("/delete/:id", (req, res, next) => {
  const eventId = req.params.id;
  const query = "DELETE FROM events WHERE event_id = ?";

  global.db.run(query, [eventId], (err) => {
    if (err) {
      next(err);
    } else {
      res.redirect("/organiser");
    }
  });
});

router.get("/test", (req, res) => {
  res.send("✔ test route working");
});

module.exports = router;
