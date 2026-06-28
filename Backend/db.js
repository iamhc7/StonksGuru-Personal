const { Pool } = require('pg'); // Import the driver.
require('dotenv').config();

const pool = new Pool({
    connectionString: "postgresql://postgres.xeyidxkedltwnrqcadsq:orbitalstonksguru26@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres"
});


module.exports = pool;