import { useEffect, useRef, useState } from 'react';
import { API_BASE } from '../config/api';
import toast from 'react-hot-toast';

const TelegramLink = () => {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [linked, setLinked] = useState(false);
  const [status, setStatus] = useState('Checking Telegram status...');
  const [testing, setTesting] = useState(false);
  const previousLinked = useRef(null);

  const checkStatus = async (showToast = false) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE}/api/notifications/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || 'Failed to fetch Telegram status');

      const isLinked = Boolean(data.linked);
      setLinked(isLinked);
      setStatus(isLinked ? 'Telegram is linked successfully.' : 'Telegram is not linked yet.');
      if (isLinked && previousLinked.current === false) {
        toast.success('🎉 Telegram Verified Successfully!');
      } else if (showToast) {
        toast(isLinked ? 'Telegram is linked successfully.' : 'Telegram is not linked yet.');
      }
      previousLinked.current = isLinked;
    } catch (error) {
      setStatus(error.message || 'Unable to verify Telegram status');
      if (showToast) toast.error(error.message || 'Unable to verify Telegram status');
    }
  };

  useEffect(() => {
    checkStatus();
    const interval = setInterval(() => checkStatus(), 5000);
    return () => clearInterval(interval);
  }, []);

  const generateCode = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE}/api/notifications/generate-code`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || 'Failed to generate Telegram code');

      setCode(data.code);
      setStatus('Code generated. Open Telegram and send /start, then /verify <code>.');
      toast.success('Verification code generated.');
    } catch (error) {
      setStatus(error.message || 'Unable to generate code');
      toast.error(error.message || 'Unable to generate code');
    } finally {
      setLoading(false);
    }
  };

  const unlinkTelegram = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE}/api/notifications/unlink`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || 'Failed to unlink Telegram');
      setLinked(false);
      previousLinked.current = false;
      setStatus('Telegram is not linked yet.');
      toast.success('Telegram alerts unlinked.');
    } catch (error) {
      toast.error(error.message || 'Unable to unlink Telegram');
    }
  };

  const sendTestNotification = async () => {
    try {
      setTesting(true);
      const response = await fetch(`${API_BASE}/api/notifications/test`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || 'Failed to send test notification');
      toast.success('✅ Test notification sent! Check your Telegram.');
    } catch (error) {
      toast.error(error.message || 'Failed to send test notification');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="mt-4 rounded-3xl border border-slate-200 bg-slate-50 p-6 shadow-sm">
      {linked ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="font-bold text-emerald-800">✅ Telegram Verified</p>
          <p className="mt-1 text-sm text-emerald-700">You will receive SMS notifications</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={sendTestNotification} disabled={testing} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
              {testing ? 'Sending...' : 'Send Test Notification'}
            </button>
            <button type="button" onClick={unlinkTelegram} className="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">
              Unlink Telegram
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="font-bold text-amber-800">⚠️ Telegram Not Linked</p>
          <p className="mt-1 text-sm text-amber-700">Link now to receive SMS notifications</p>
          <button type="button" onClick={generateCode} disabled={loading} className="mt-4 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60">
            {loading ? 'Generating...' : '🔗 Link Telegram'}
          </button>
        </div>
      )}

      {code && !linked && <p className="mt-4 text-sm text-slate-700">Verification code: <strong>{code}</strong>. Send <strong>/verify {code}</strong> to the Thikana BD bot.</p>}
      <p className="mt-3 text-xs text-slate-500">{status}</p>
    </div>
  );
};

export default TelegramLink;
