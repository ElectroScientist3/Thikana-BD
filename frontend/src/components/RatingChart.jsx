import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from 'chart.js';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend);

function RatingChart({ reviews = [] }) {
  const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  reviews.forEach((review) => {
    const rating = Number(review.rating);
    if (rating >= 1 && rating <= 5) {
      breakdown[rating] += 1;
    }
  });

  const data = {
    labels: ['5 stars', '4 stars', '3 stars', '2 stars', '1 star'],
    datasets: [
      {
        label: 'Ratings',
        data: [breakdown[5], breakdown[4], breakdown[3], breakdown[2], breakdown[1]],
        backgroundColor: ['#22c55e', '#34d399', '#facc15', '#f59e0b', '#ef4444'],
        borderRadius: 8,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { enabled: true },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { precision: 0 },
      },
    },
  };

  return (
    <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-3 text-lg font-semibold text-slate-900">Rating Breakdown</h3>
      <div className="h-52">
        <Bar data={data} options={options} />
      </div>
    </div>
  );
}

export default RatingChart;
