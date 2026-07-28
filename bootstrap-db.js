//bootstrap-db.js

const fs = require("fs");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const dbPath = path.join(__dirname, "database.db");
const schemaPath = path.join(__dirname, "db_schema.sql");

// Delete old DB if it exists
if (fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath);
  console.log("Deleted old database");
}

// Create and connect to new DB
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) throw err;
  console.log("New database created");
});

// Read and split SQL statements
const schemaSQL = fs.readFileSync(schemaPath, "utf8")
  .split(";")  // split on semicolons
  .map(stmt => stmt.trim())
  .filter(stmt => stmt.length > 0);

// Execute each SQL statement
db.serialize(() => {
  schemaSQL.forEach((stmt) => {
    db.run(stmt, (err) => {
      if (err) {
        console.error("Failed:", stmt);
        console.error(err.message);
      }
    });
  });
});

db.close(() => {
  console.log("DB bootstrapped from schema");
});