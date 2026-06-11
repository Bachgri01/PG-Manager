const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Basic health check
app.get('/', (req, res) => {
    res.send('pgAdmin Clone API is running');
});

const dbRoutes = require('./routes/dbRoutes');
app.use('/api', dbRoutes);

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});
