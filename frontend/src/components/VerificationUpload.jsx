import { useState } from 'react';
import { API_BASE } from '../config/api';

function VerificationUpload({ propertyId, onUploaded }) {
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');

  const handleFileChange = (event) => {
    setSelectedFiles(Array.from(event.target.files || []));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!propertyId || selectedFiles.length === 0) {
      setMessage('Please select at least one document to upload.');
      return;
    }

    const token = localStorage.getItem('token');
    const formData = new FormData();
    selectedFiles.forEach((file) => formData.append('documents', file));

    try {
      setUploading(true);
      setMessage('');

      const response = await fetch(`${API_BASE}/api/verification/upload/${propertyId}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.msg || 'Upload failed');
      }

      setMessage('Verification documents uploaded successfully.');
      setSelectedFiles([]);
      if (onUploaded) onUploaded(data.listing);
    } catch (error) {
      setMessage(error.message || 'Something went wrong while uploading.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Upload verification docs</label>
        <input
          type="file"
          multiple
          accept=".pdf,image/png,image/jpeg"
          onChange={handleFileChange}
          className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-600 file:px-3 file:py-2 file:text-white"
        />
      </div>

      <button
        type="submit"
        disabled={uploading || selectedFiles.length === 0}
        className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        {uploading ? 'Uploading...' : 'Submit Verification'}
      </button>

      {message && <p className="text-xs text-slate-600">{message}</p>}
    </form>
  );
}

export default VerificationUpload;
