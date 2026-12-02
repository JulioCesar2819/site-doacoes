const express = require('express');
const cors = require('cors');
const authRoutes = require('./auth');
const doacoesRoutes = require('./doacoes');

const app = express();

app.use(cors());
app.use(express.json());

app.use('/auth', authRoutes);
app.use('/doacoes', doacoesRoutes);

module.exports = app;