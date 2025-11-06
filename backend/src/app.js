const express = require('express');
const path = require('path');
const logRoutes = require('./routes');

const app = express();

// Serve static frontend
app.use(express.static(path.join(__dirname, '../public')));

// Log routes
app.use('/', logRoutes);

module.exports = app;
