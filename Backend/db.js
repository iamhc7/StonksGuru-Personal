const { Pool } = require('pg'); // Import the driver.
require('dotenv').config();

const pool = new Pool({
    connectionString: process.env.DATABASE_URL
});


module.exports = pool;