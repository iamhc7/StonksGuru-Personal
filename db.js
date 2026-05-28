const { Pool } = require('pg'); // Import the driver
require('dotenv').config();

const pool = new Pool({
    user: process.env.DB_USER,         // Default user
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,  // The database you just created!
    password: process.env.DB_PASSWORD, // PUT YOUR ACTUAL PASSWORD HERE
    port: 5432,               // Default Postgres port
});

module.exports = pool;