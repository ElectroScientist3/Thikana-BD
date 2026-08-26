import { useState } from 'react';
import { API_BASE } from '../config/api';
import toast from 'react-hot-toast';

function ReportModal({ isOpen, onClose, propertyId }) {
  const [reason, setReason] = useState('Fake Listing');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [submittedReportId, setSubmittedReportId] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const token = localStorage.getItem('token');

    if (!token) {
      setMessage('Please log in to report this property.');
      return;
    }

    if (!description.trim()) {
      setMessage('Please describe the issue before submitting your report.');
      return;
    }

    try {
      setSubmitting(true);
      const response = await fetch(`${API_BASE}/api/feedback/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ propertyId, reason, description }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || 'Failed to submit report');

      setMessage('Fraud report submitted successfully.');
      setSubmittedReportId(data.report?._id || 'submitted');
      toast.success('Fraud report submitted!');
      setDescription('');
      setReason('Fake Listing');
    } catch (error) {
      const errorMessage = error.message || 'Failed to submit the report.';
      setMessage(errorMessage);
      toast.error(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">Report Fraud</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-xl text-slate-500 hover:text-slate-700"
          >
            ×
          </button>
        </div>

        {submittedReportId ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
            <div className="text-5xl">✅</div>
            <h4 className="mt-3 text-xl font-bold text-emerald-800">Report Submitted Successfully!</h4>
            <p className="mt-2 text-sm text-emerald-700">Report ID: {submittedReportId}. Our team will review within 24 hours.</p>
            <button type="button" onClick={onClose} className="mt-5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">Close</button>
          </div>
        ) : <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Reason</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            >
              <option value="Fake Listing">Fake Listing</option>
              <option value="Broker Fraud">Broker Fraud</option>
              <option value="Hidden Charges">Hidden Charges</option>
              <option value="Misleading Details">Misleading Details</option>
              <option value="Duplicate Listing">Duplicate Listing</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows="4"
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
              placeholder="Tell us what looks suspicious..."
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>

          {message && <p className="text-sm text-slate-600">{message}</p>}
        </form>}
      </div>
    </div>
  );
}

export default ReportModal;
