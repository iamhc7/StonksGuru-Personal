const pool = require('./db'); 

/**
 * EXECUTE TRADE (CREATE/UPDATE): Simulates buying a stock for portfolio ID 1.
 * Uses atomic SQL transactions to ensure cash deductions and holding updates happen together.
 * @param {string} symbol - The stock ticker ('AAPL').
 * @param {number} quantity - Number of shares to purchase.
 * @param {number} currentPrice - Current market price per share.
 * @returns {Promise<object>} Outcome object indicating success or failure status.
 */
async function buy_stock(symbol, quantity, currentPrice) {
    const totalCost = quantity * currentPrice;
    const portfolioId = 1; // Defaulting to your primary user profile.

    // Get a dedicated client from the pool to run a secure multi-step transaction.
    const client = await pool.connect();

    try {
        // Start SQL Transaction.
        await client.query('BEGIN');
        // Ensure the asset exists in the parent equities table firs
        await pool.query(`
            INSERT INTO equities (symbol, company_name, current_price, last_updated, updated_at)
            VALUES ($1, $2, 0.00, NOW(), NOW())
            ON CONFLICT (symbol) DO NOTHING
        `, [symbol, `${symbol} Corporation`]);

        // 1. READ: Check the user's current cash balance.
        const balanceResult = await client.query(
            'SELECT cash_balance FROM portfolios WHERE id = $1', 
            [portfolioId]
        );
        const cashBalance = parseFloat(balanceResult.rows[0].cash_balance);

        // Safety Guard: Validate funds.
        if (cashBalance < totalCost) {
            throw new Error(`Insufficient funds. Need $${totalCost.toFixed(2)}, have $${cashBalance.toFixed(2)}.`);
        }

        // 2. UPDATE: Deduct the total cost from the user's portfolio cash balance.
        await client.query(
            'UPDATE portfolios SET cash_balance = cash_balance - $1 WHERE id = $2',
            [totalCost, portfolioId]
        );

        // 3. CREATE/UPDATE: Upsert shares into the holdings wallet.
        // If they already own it, it dynamically recalculates their average entry price.
        await client.query(`
            INSERT INTO holdings (portfolio_id, symbol, quantity, average_price)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (portfolio_id, symbol) 
            DO UPDATE SET 
                average_price = ((holdings.average_price * holdings.quantity) + ($4 * $3)) / (holdings.quantity + $3),
                quantity = holdings.quantity + $3
        `, [portfolioId, symbol, quantity, currentPrice]);
        // Update the equity's current_price snapshot so the dashboard reflects real-time value.
        await client.query(`
            UPDATE equities SET current_price = $1, updated_at = NOW() WHERE symbol = $2
        `, [currentPrice, symbol]);

        // 4. CREATE: Log a permanent audit row inside the transactions ledger.
        await client.query(`
            INSERT INTO transactions (portfolio_id, symbol, transaction_type, quantity, price_per_share)
            VALUES ($1, $2, 'BUY', $3, $4)
        `, [portfolioId, symbol, quantity, currentPrice]);

        // Commit all changes to Supabase at once.
        await client.query('COMMIT');

        return {
            success: true,
            message: `Successfully bought ${quantity} shares of ${symbol}!`,
            totalCost: totalCost
        };

    } catch (err) {
        // If any step fails, undo everything instantly so data never corrupts.
        await client.query('ROLLBACK');
        return { success: false, error: err.message };
    } finally {
        client.release();
    }
}

/**
 * EXECUTE TRADE (UPDATE/DELETE): Simulates selling a stock for portfolio ID 1.
 * Safely validates existing asset volume before liquidating and crediting cash.
 * @param {string} symbol - The stock ticker ('TSLA').
 * @param {number} quantityToSell - Number of shares to sell.
 * @param {number} currentPrice - Current market price per share.
 * @returns {Promise<object>} Outcome object indicating success or failure status.
 */
async function sell_stock(symbol, quantityToSell, currentPrice) {
    const totalCredit = quantityToSell * currentPrice;
    const portfolioId = 1; // Default primary portfolio row.

    const client = await pool.connect();

    try {
        // Start SQL Transaction.
        await client.query('BEGIN');

        // 1. READ: Check if the user actually owns this stock and how many shares they have.
        const holdingResult = await client.query(`
            SELECT quantity FROM holdings 
            WHERE portfolio_id = $1 AND symbol = $2
        `, [portfolioId, symbol]);

        // Guard: If they don't own it at all.
        if (holdingResult.rows.length === 0) {
            throw new Error(`You do not own any shares of ${symbol}.`);
        }

        const currentOwnedQuantity = holdingResult.rows[0].quantity;

        // Guard: If they try to sell more than they actually own.
        if (currentOwnedQuantity < quantityToSell) {
            throw new Error(`Insufficient shares. You want to sell ${quantityToSell}, but only own ${currentOwnedQuantity}.`);
        }

        // 2. UPDATE: Add the liquidated funds back into their portfolio wallet row.
        await client.query(`
            UPDATE portfolios 
            SET cash_balance = cash_balance + $1, updated_at = NOW() 
            WHERE id = $2
        `, [totalCredit, portfolioId]);

        // 3. UPDATE/DELETE: Adjust the asset holdings record.
        if (currentOwnedQuantity === quantityToSell) {
            // If they sell everything they own, delete the row entirely to keep their asset screen clean.
            await client.query(`
                DELETE FROM holdings 
                WHERE portfolio_id = $1 AND symbol = $2
            `, [portfolioId, symbol]);
            console.log(`Liquidated 100% of ${symbol}. Row removed from holdings.`);
        } else {
            // If they are only selling a partial amount, reduce the quantity count.
            // Note: We leave the original average_price alone because selling doesn't change what you paid for the remaining shares.
            await client.query(`
                UPDATE holdings 
                SET quantity = quantity - $1 
                WHERE portfolio_id = $2 AND symbol = $3
            `, [quantityToSell, portfolioId, symbol]);
        }
        // Update the equity's current_price snapshot so the dashboard reflects real-time value.
        await client.query(`
            UPDATE equities SET current_price = $1, updated_at = NOW() WHERE symbol = $2
        `, [currentPrice, symbol]);

        // 4. CREATE: Log a permanent audit record inside the transactions ledger.
        await client.query(`
            INSERT INTO transactions (portfolio_id, symbol, transaction_type, quantity, price_per_share)
            VALUES ($1, $2, 'SELL', $3, $4)
        `, [portfolioId, symbol, quantityToSell, currentPrice]);

        // Commit all changes safely together.
        await client.query('COMMIT');

        return {
            success: true,
            message: `Successfully sold ${quantityToSell} shares of ${symbol}!`,
            totalCredit: totalCredit
        };

    } catch (err) {
        // Undo changes if any step hits a guard rail or drops connection.
        await client.query('ROLLBACK');
        return { success: false, error: err.message };
    } finally {
        client.release();
    }
}

module.exports = { buy_stock, sell_stock };