const pool = require("./Backend/db");
const axios = require("axios");
require('dotenv').config();

async function get_Count(){
    const request = 'SELECT COUNT(*) FROM equities';

    const response = await pool.query(request);

    return parseInt(response.rows[0].count);
}

async function create_table(){
    const query = `
        INSERT INTO equities (symbol,company_name) 
        VALUES ($1,$2) , ($3,$4);
    `;
    const values = ['AAPL','APPLE INC', 'TSLA','TESLA INC'];

    await pool.query(query,values);
}

async function fetch_price(symbol){
    try{
        const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${symbol}&apikey=${process.env.API_KEY}`;
        console.log("Calling URL:", url);
        const response = await axios.get(url);

        const price = response.data["Global Quote"]["05. price"];

        return parseFloat(price);
    }
    catch(err){
        console.error("API Fetch Error for", symbol, ":", err.message);
        return null;
    }

}

async function update_price(symbol){
    try{
        const current_price = await fetch_price(symbol);
        if(current_price !== null){
            const query = `UPDATE equities SET price = $1 WHERE symbol = $2`
            await pool.query(query, [current_price,symbol]);
            return current_price;
        }
        return null;

    }
    catch(err){
        console.error("Price Update Error for", symbol, ":", err.message);
        return null;
    }
}


module.exports = {get_Count,create_table,fetch_price,update_price};