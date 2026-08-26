import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { API_BASE } from "../config/api";

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
});

function VerifyProperty() {
  const [searchParams] = useSearchParams();
  const propertyId = searchParams.get("propertyId");
  const [documents, setDocuments] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [uploaded, setUploaded] = useState({ documents: 0, photos: 0 });
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState("Select at least 2 documents and 3 property photos.");
  const [verified, setVerified] = useState(false);
  const [propertyTitle, setPropertyTitle] = useState("your property");

  const progress = useMemo(() => (
    Math.min(100,
      (uploaded.documents >= 2 ? 35 : 0) +
      (uploaded.photos >= 3 ? 35 : 0) +
      (phoneVerified ? 30 : 0)
    )
  ), [uploaded, phoneVerified]);

  const completeVerification = async () => {
    const response = await fetch(`${API_BASE}/api/verification/complete/${propertyId}`, {
      method: "POST",
      headers: authHeaders(),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.msg || "Verification is not complete yet.");
    setVerified(true);
    setPropertyTitle(data.listing?.title || propertyTitle);
  };

  const checkTelegramStatus = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/notifications/status`, { headers: authHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || "Unable to check Telegram status.");
      const linked = Boolean(data.linked);
      setPhoneVerified(linked);
      if (linked && progress >= 70) await completeVerification();
    } catch (error) {
      setStatus(error.message);
    }
  };

  useEffect(() => {
    if (!propertyId) return undefined;
    checkTelegramStatus();
    const interval = setInterval(checkTelegramStatus, 5000);
    return () => clearInterval(interval);
  }, [propertyId, progress]);

  const generateTelegramCode = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/notifications/generate-code`, {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || "Unable to generate Telegram code.");
      setCode(data.code);
      toast.success("Telegram verification code generated.");
    } catch (error) {
      toast.error(error.message);
    }
  };

  const uploadFiles = async (event) => {
    event.preventDefault();
    if (documents.length < 2 || photos.length < 3) {
      setStatus("Please select at least 2 documents and 3 property photos.");
      toast.error("Two documents and three photos are required.");
      return;
    }

    setChecking(true);
    setStatus("🔍 Virtually verifying document authenticity...");
    const formData = new FormData();
    documents.forEach((file) => formData.append("documents", file));
    photos.forEach((file) => formData.append("photos", file));

    try {
      const response = await fetch(`${API_BASE}/api/verification/upload/${propertyId}`, {
        method: "POST",
        headers: authHeaders(),
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || "Upload failed.");
      await new Promise((resolve) => setTimeout(resolve, 2500));
      setUploaded({ documents: data.documentCount || documents.length, photos: data.photoCount || photos.length });
      setStatus(phoneVerified ? "All checks passed." : "Documents and photos checked. Verify your phone via Telegram.");
      setDocuments([]);
      setPhotos([]);
      if (data.isVerified) {
        setVerified(true);
        setPropertyTitle(data.listing?.title || propertyTitle);
      }
    } catch (error) {
      setStatus(error.message);
      toast.error(error.message);
    } finally {
      setChecking(false);
    }
  };

  if (verified) {
    return (
      <div className="mx-auto max-w-3xl p-6 sm:p-10">
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-10 text-center shadow-sm">
          <div className="text-5xl">🎉</div>
          <h1 className="mt-4 text-3xl font-bold text-emerald-800">Your property is now VERIFIED!</h1>
          <p className="mt-2 text-emerald-700">{propertyTitle}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="bg-slate-950 px-6 py-7 text-white sm:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-300">Automatic verification</p>
          <h1 className="mt-2 text-3xl font-bold">Verify Property</h1>
          <p className="mt-2 text-sm text-slate-300">No admin approval required.</p>
        </div>
        <div className="space-y-6 p-6 sm:p-8">
          <div>
            <div className="mb-2 flex justify-between text-sm font-semibold text-slate-700"><span>Verification Progress</span><span>{progress}%</span></div>
            <div className="h-3 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${progress}%` }} /></div>
          </div>

          <form onSubmit={uploadFiles} className="grid gap-5 md:grid-cols-2">
            <label className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm font-semibold text-slate-700">
              <span className="block text-lg">Step 1: Documents</span>
              <span className="mt-1 block text-xs font-normal text-slate-500">NID, utility bill, or ownership document. Minimum 2.</span>
              <input type="file" multiple accept=".pdf,image/png,image/jpeg" onChange={(event) => setDocuments(Array.from(event.target.files || []))} className="mt-4 block w-full text-xs" />
              <span className="mt-2 block text-xs text-slate-500">{uploaded.documents || documents.length} document(s)</span>
            </label>
            <label className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm font-semibold text-slate-700">
              <span className="block text-lg">Step 2: Property photos</span>
              <span className="mt-1 block text-xs font-normal text-slate-500">Upload at least 3 clear property photos.</span>
              <input type="file" multiple accept="image/png,image/jpeg" onChange={(event) => setPhotos(Array.from(event.target.files || []))} className="mt-4 block w-full text-xs" />
              <span className="mt-2 block text-xs text-slate-500">{uploaded.photos || photos.length} photo(s)</span>
            </label>
            <button type="submit" disabled={checking || documents.length < 2 || photos.length < 3} className="md:col-span-2 rounded-2xl bg-emerald-600 px-5 py-3 font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300">
              {checking ? "🔍 Virtually checking..." : "Upload Files & Run Virtual Check"}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 p-5">
            <h2 className="text-lg font-bold text-slate-900">Step 3: Mobile verification via Telegram</h2>
            <p className="mt-1 text-sm text-slate-500">Generate a code, then send <strong>/verify CODE</strong> to the Thikana BD bot.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" onClick={generateTelegramCode} className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700">Generate Telegram OTP</button>
              {code && <span className="rounded-xl bg-sky-50 px-4 py-2 text-sm font-bold text-sky-800">Code: {code}</span>}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl bg-slate-50 p-5 text-sm">
            <p className={uploaded.documents >= 2 ? "text-emerald-700" : "text-slate-500"}>{uploaded.documents >= 2 ? "✅" : "○"} Document format valid</p>
            <p className={uploaded.photos >= 3 ? "text-emerald-700" : "text-slate-500"}>{uploaded.photos >= 3 ? "✅" : "○"} Photos verified</p>
            <p className={phoneVerified ? "text-emerald-700" : "text-slate-500"}>{phoneVerified ? "✅" : "○"} Phone verified via Telegram</p>
          </div>
          <p className="text-sm text-slate-600">{checking ? "🔍 Virtually verifying document authenticity..." : status}</p>
        </div>
      </div>
    </div>
  );
}

export default VerifyProperty;
