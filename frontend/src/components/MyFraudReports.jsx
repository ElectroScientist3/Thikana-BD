import { useEffect, useState } from 'react';
import { API_BASE } from '../config/api';

const statusStyles = {
  pending: 'bg-amber-100 text-amber-800',
  reviewed: 'bg-blue-100 text-blue-800',
  resolved: 'bg-emerald-100 text-emerald-800',
};

const statusLabels = {
  pending: '🟡 Pending',
  reviewed: '🔵 Reviewed',
  resolved: '🟢 Resolved',
};

function MyFraudReports() {
  const [reports, setReports] = useState([]);

  useEffect(() => {
    fetch(`${API_BASE}/api/fraud-reports/my`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
    })
      .then((response) => response.json())
      .then((data) => setReports(data.reports || []))
      .catch((error) => console.error('Fraud reports load error:', error));
  }, []);

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="text-lg font-semibold text-slate-900">My Fraud Reports</h3>
      {reports.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">You have not submitted any fraud reports.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {reports.map((report) => (
            <div key={report._id} className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-slate-800">{report.propertyId?.title || 'Property'} </p>
                <p className="text-xs text-slate-500">{report.reason}</p>
              </div>
              <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[report.status] || statusStyles.pending}`}>
                {statusLabels[report.status] || statusLabels.pending}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default MyFraudReports;