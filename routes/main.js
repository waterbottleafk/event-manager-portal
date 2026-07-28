// routes/main.js

const express = require('express');
const router = express.Router();

/**
 * GET /
 * Purpose: Render the main home page
 * Inputs: None
 * Outputs: Renders main-home.ejs
 */
router.get('/', (req, res) => {
  res.render('main-home');
});

module.exports = router;
