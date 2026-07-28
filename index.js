//index.js

const express = require('express');
const app = express();
const port = 3000;
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const session = require('express-session');

app.use(bodyParser.urlencoded({ extended: true }));
app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.static(__dirname + '/public'));

app.use(
  session({
    secret: 'eventmanagersecret',
    resave: false,
    saveUninitialized: true
  })
);

//DB setup
global.db = new sqlite3.Database('./database.db', err => {
  if (err) {
    console.error(err);
    process.exit(1);
  } else {
    console.log('Database connected');
    global.db.run("PRAGMA foreign_keys=ON");

    initializeTables();
  }
});

const fs = require("fs");

//Recreate DB on first run
global.db.get("SELECT name FROM sqlite_master WHERE type='table' AND name='events'", (err, row) => {
  if (!row) {
    const initSql = fs.readFileSync("./db_schema.sql", "utf8");
    global.db.exec(initSql, (err) => {
      if (err) {
        console.error("Failed to initialize database:", err.message);
      } else {
        console.log("✅ Database schema initialized.");
      }
    });
  } else {
    console.log("✔ Tables already exist. Skipping schema init.");
  }
});

function initializeTables() {
  //Create site_settings table
  global.db.run(`
    CREATE TABLE IF NOT EXISTS site_settings (
      id INTEGER PRIMARY KEY,
      site_name TEXT NOT NULL,
      site_description TEXT
    )
  `);

  //Create events table
  global.db.run(`
    CREATE TABLE IF NOT EXISTS events (
      event_id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      event_date TEXT,
      full_price_tickets INTEGER DEFAULT 0,
      full_price_cost REAL DEFAULT 0,
      concession_tickets INTEGER DEFAULT 0,
      concession_cost REAL DEFAULT 0,
      status TEXT DEFAULT 'draft',
      created_date TEXT,
      modified_date TEXT,
      published_date TEXT
    )
  `);

  //Create bookings table
  global.db.run(`
    CREATE TABLE IF NOT EXISTS bookings (
      booking_id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER,
      FOREIGN KEY (event_id) REFERENCES events (event_id)
    )
  `);

  //Insert default site settings if none exist
  global.db.get("SELECT COUNT(*) as count FROM site_settings", (err, row) => {
    if (!err && row.count === 0) {
      global.db.run(`
        INSERT INTO site_settings (id, site_name, site_description) 
        VALUES (1, 'My Event Site', 'Welcome to our event management system')
      `);
    }
  });
}

app.use((req, res, next) => {
  if (!req.session.theme) {
    req.session.theme = 'light-mode';
  }
  res.locals.theme = req.session.theme;
  next();
});

//ROUTES
const mainRoutes = require('./routes/main');
app.use('/', mainRoutes);

const usersRoutes = require('./routes/users');
app.use('/users', usersRoutes);

const organiserRoutes = require('./routes/organiser');
app.use('/organiser', organiserRoutes);

const attendeeRoutes = require('./routes/attendee');
app.use('/attendee', attendeeRoutes);

app.get('/toggle-theme', (req, res) => {
  const current = req.session.theme || 'light-mode';
  req.session.theme = current === 'light-mode' ? 'dark-mode' : 'light-mode';
  res.redirect('back');
});

//SERVER
app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
