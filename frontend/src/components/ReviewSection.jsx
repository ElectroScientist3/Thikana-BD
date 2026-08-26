import { useEffect, useState } from 'react';
import { API_BASE } from '../config/api';
import toast from 'react-hot-toast';

const getStoredUserId = () => {
  try {
    const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
    return storedUser.id || storedUser._id || null;
  } catch {
    return null;
  }
};

function ReviewSection({ propertyId, initialReviews = [], onReviewsChange }) {
  const [reviews, setReviews] = useState(initialReviews);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const currentUserId = getStoredUserId();

  const fetchReviews = async () => {
    if (!propertyId) return;

    try {
      const response = await fetch(`${API_BASE}/api/feedback/review/${propertyId}`);
      const data = await response.json();
      const nextReviews = data.reviews || [];
      setReviews(nextReviews);
      onReviewsChange?.(nextReviews);
    } catch (error) {
      console.error('Failed to fetch reviews:', error);
    }
  };

  useEffect(() => {
    if (initialReviews && initialReviews.length) {
      setReviews(initialReviews);
    }
    fetchReviews();
  }, [propertyId, initialReviews]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const token = localStorage.getItem('token');

    if (!token) {
      setMessage('Please log in to submit a review.');
      toast.error('Please log in to submit a review.');
      return;
    }

    if (currentUserId && reviews.some((review) => String(review.userId?._id || review.userId) === String(currentUserId))) {
      setMessage('You already reviewed this property.');
      toast.error('You already reviewed this property.');
      return;
    }

    try {
      setLoading(true);
      const response = await fetch(`${API_BASE}/api/feedback/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ propertyId, rating, comment }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || 'Failed to submit review');

      setMessage('Review submitted successfully.');
      toast.success('⭐ Review submitted!');
      setComment('');
      setRating(5);
      await fetchReviews();
    } catch (error) {
      const errorMessage = error.message || 'Unable to submit review.';
      setMessage(errorMessage);
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const average = reviews.length
    ? (reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / reviews.length).toFixed(1)
    : '0.0';

  return (
    <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-lg font-semibold text-slate-900">Reviews</h3>
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
          {average} / 5
        </span>
      </div>

      {!currentUserId || !reviews.some((review) => String(review.userId?._id || review.userId) === String(currentUserId)) ? <form onSubmit={handleSubmit} className="space-y-3 mb-5">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Rating</label>
          <select
            value={rating}
            onChange={(e) => setRating(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          >
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value} value={value}>{value} Star{value > 1 ? 's' : ''}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Comment</label>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows="3"
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
            placeholder="Share your experience with this property..."
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {loading ? 'Submitting...' : 'Submit Review'}
        </button>

        {message && <p className="text-sm text-slate-600">{message}</p>}
      </form> : <p className="mb-5 rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-600">You already reviewed this property.</p>}

      <div className="space-y-3">
        {reviews.length === 0 ? (
          <p className="text-sm text-slate-500">No reviews yet. Be the first to share feedback.</p>
        ) : (
          reviews.map((review) => (
            <div key={review._id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="font-medium text-slate-800">
                  {review.userId?.name || 'Anonymous User'}
                </div>
                <div className="text-xs font-semibold text-amber-700">
                  {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
                </div>
              </div>
              <p className="mt-2 text-sm text-slate-600">{review.comment || 'No comment provided.'}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default ReviewSection;
