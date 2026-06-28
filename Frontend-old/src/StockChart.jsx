import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
} from "chart.js";

import { Line } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement
);

function StockChart({ price }) {
  const data = {
    labels: ["Open", "Mid", "Now"],
    datasets: [
      {
        label: "Price",
        data: [price * 0.96, price * 0.98, price],
        borderColor: "#39ff88",
        backgroundColor: "#39ff88",
        tension: 0.4,
      },
    ],
  };

  const options = {
    responsive: true,
  };

  return <Line data={data} options={options} />;
}

export default StockChart;