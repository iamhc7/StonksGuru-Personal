import { useState } from "react";
import "./App.css";

function App() {
  const [symbol, setSymbol] = useState("");
  const [price, setPrice] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [shares, setShares] = useState(0);
  const [cash, setCash] = useState(10000);
  const [avgPrice, setAvgPrice] = useState(0);

  const fetchPrice = async () => {
    setLoading(true);
    setError("");
    setPrice(null);

    try {
      const response = await fetch(
        `http://localhost:3000/test-price/${symbol}`
      );

      if (!response.ok) {
        throw new Error("Stock not found");
      }

      const data = await response.json();

      if (!data.price || isNaN(data.price)) {
        throw new Error("Stock not found");
      }

      setPrice(data.price);
    } catch (err) {
      setError("Stock not found");
    } finally {
      setLoading(false);
    }
  };

  const buyStock = () => {
  if (!price) return;

  if (cash >= price) {
    const totalCost = avgPrice * shares + price;
    const newShares = shares + 1;

    setShares(newShares);
    setCash(cash - price);
    setAvgPrice(totalCost / newShares);
  }
};

  const sellStock = () => {
  if (!price) return;

  if (shares > 0) {
    const newShares = shares - 1;

    setShares(newShares);
    setCash(cash + price);

    if (newShares === 0) {
      setAvgPrice(0);
    }
  }
};

  return (
    <main className="page">
      <section className="card">
        <p className="tagline">Beginner Trading Simulator</p>

        <h1>StonksGuru</h1>

        <p className="subtitle">
          Search a stock and get its latest market price.
        </p>

        <div className="search-box">
          <input
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            placeholder="Enter stock symbol e.g. AAPL"
          />

          <button onClick={fetchPrice}>Search</button>
        </div>

        {loading && <p className="loading">Loading...</p>}

        {error && <p className="error">{error}</p>}

        {price && (
          <>
            <div className="result">
              <p>{symbol}</p>
              <h2>${price}</h2>
            </div>

            <div className="fake-chart">
              <div style={{ height: "35%" }}></div>
              <div style={{ height: "55%" }}></div>
              <div style={{ height: "45%" }}></div>
              <div style={{ height: "75%" }}></div>
              <div style={{ height: "65%" }}></div>
            </div>

            <div className="trade-box">
  <button onClick={buyStock}>Buy</button>
  <button onClick={sellStock}>Sell</button>
  <button onClick={() => {
    setShares(0);
setCash(10000);
setAvgPrice(0);
  }}>
    Reset
  </button>

  <p>Shares: {shares}</p>
<p>Cash: ${cash.toFixed(2)}</p>
<p>Portfolio Value: ${(cash + shares * price).toFixed(2)}</p>
<p>Avg Buy Price: ${avgPrice.toFixed(2)}</p>
<p>Profit/Loss: ${(shares * (price - avgPrice)).toFixed(2)}</p>
</div>
          </>
        )}
      </section>
    </main>
  );
}

export default App;