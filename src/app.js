const path = require('path');
const express = require('express');
const cors = require('cors');

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api', require('./routes/puntos'));
app.use('/api', require('./routes/menu'));
app.use('/api', require('./routes/cuentas'));
app.use('/api', require('./routes/facturas'));
app.use('/api', require('./routes/inventario'));
app.use('/api', require('./routes/reportes'));

// Sirve el frontend estático (HTML/CSS/JS sin build)
app.use(express.static(path.join(__dirname, '..', 'public')));

module.exports = app;
