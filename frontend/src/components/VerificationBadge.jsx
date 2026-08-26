function VerificationBadge({ isVerified }) {
  if (!isVerified) return null;

  return (
    <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-semibold text-emerald-700">
      ✅ Verified
    </span>
  );
}

export default VerificationBadge;
