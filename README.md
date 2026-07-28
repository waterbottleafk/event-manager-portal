# Event Manager

## Setup Instructions

1. **Install Dependencies**

   npm install
   
2. **Bootstrap the database**
   
   node bootstrap-db.js

   ->reset and seed the database with test data.
   
3. **Start the server**
   
   node index.js
  
4. **Access application**

   http://localhost:3000/
   
---

## Organiser Login

- **Username:** `admin`  
- **Password:** `organiser123`

---

## Additional Libraries Used

| `express`         | Web server framework                         |
| `ejs`             | Server-side HTML templating engine           |
| `sqlite3`         | Lightweight database engine                  |
| `bcrypt`          | Password hashing for organiser login         |
| `pdfkit`          | PDF generation for tickets and manifests     |
| `express-session` | Session management                           |
| `body-parser`     | Parsing form data (included via Express)     |
