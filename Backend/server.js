const express = require("express");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.json());

// Test route
app.get("/hello", (req, res) => {
    res.json([{ id: 1 , message: "Backend is working!" },
              { id: 2, message: "Help me"}
    ]);
});

app.get("/symbol/:id" , (req, res) => {
    const id = req.params.id

    const products = [
              { id: "one", message: "Backend is working!" },
              { id: "two", message: "Help me"}
        ] 
    const requestedProduct = products.find((product) => product.id === id)
    res.json(requestedProduct)
})

app.listen(3000, () => {
    console.log("Server running on http://localhost:3000");
});