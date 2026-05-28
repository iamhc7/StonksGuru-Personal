const express = require('express');
const cors = require('cors');
const pool = require("./db");
const {get_Count,create_table,fetch_price,update_price} = require('../equities_services');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));


const app = express();
app.use(cors());
app.use(express.json());

// Create the connection pool


// A route to test your database connection
app.get("/db-test", async (req, res) => {
    try {
        const result = await pool.query('SELECT NOW()'); // Asks the DB for the current time
        res.json({ message: "Connected to DB!", time: result.rows[0] });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get("/init", async (req,res) => {
    try{
        const count = await get_Count();
        if(count === 0){
            await create_table();
            res.json({"status": `Database initialised`});
        }
        else{
            res.json({"status": `Database has ${count} items`});
        }
    }
    catch(err){
        res.json({"error": err.message});
    }

})

app.listen(3000, () => {
    console.log("Server running on http://localhost:3000");
});



app.get('/test-price/:symbol', async (req, res) => {
    const price = await fetch_price(req.params.symbol);
    res.json({ symbol: req.params.symbol, price: price });
});

app.get('/update/:symbol', async (req,res)=>{
    const updated = await update_price(req.params.symbol);
    res.json({ symbol:  req.params.symbol, price: updated });
})

app.get('/refresh-all', async (req,res)=>{
    const result = await pool.query('SELECT symbol FROM equities');
    const symbols = result.rows; // This is an array of objects: [{symbol: 'AAPL'}, {symbol: 'TSLA'}]
    // 2. Loop through the symbols
    for (const row of symbols) {
        console.log(`Updating ${row.symbol}...`);
        await update_price(row.symbol);
        await sleep(60000 / 5);
    }

    res.json({ message: "Update complete!" });
});

