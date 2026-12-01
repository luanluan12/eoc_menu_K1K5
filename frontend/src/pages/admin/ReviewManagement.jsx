import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Loader2,
  MessageSquare,
  Star,
  Trophy,
  Users,
} from "lucide-react";
import { getReviews } from "../../api/orderApi";

function getCurrentIsoWeek() {
  const today = new Date();
  const date = new Date(
    Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()),
  );
  const dayNumber = date.getUTCDay() || 7;

  date.setUTCDate(date.getUTCDate() + 4 - dayNumber);

  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNumber = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);

  return `${date.getUTCFullYear()}-W${String(weekNumber).padStart(2, "0")}`;
}

function ReviewManagement() {
  const [week, setWeek] = useState(getCurrentIsoWeek);
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);

  const loadReviews = async () => {
    try {
      setLoading(true);

      const res = await getReviews({ week });
      setReviews(res.data.data);
    } catch (err) {
      alert(
        err.response?.data?.message || "Không tải được danh sách đánh giá.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
  }, []);

  const average = useMemo(() => {
    if (!reviews.length) return 0;

    return (
      reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length
    ).toFixed(1);
  }, [reviews]);

  const highest = useMemo(() => {
    if (!reviews.length) return 0;
    return Math.max(...reviews.map((item) => item.rating));
  }, [reviews]);

  const lowest = useMemo(() => {
    if (!reviews.length) return 0;
    return Math.min(...reviews.map((item) => item.rating));
  }, [reviews]);

  const getColor = (rating) => {
    if (rating >= 9) return "bg-orange-100 text-orange-700";
    if (rating >= 7) return "bg-orange-100 text-orange-700";
    if (rating >= 5) return "bg-orange-100 text-orange-700";

    return "bg-red-100 text-red-700";
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col items-center gap-4 px-5 py-6 text-center sm:flex-row sm:px-6 sm:text-left">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-orange-100">
              <Star className="text-orange-600" size={28} />
            </div>

            <div>
              <h1 className="text-3xl font-bold text-slate-900">Reviews</h1>
              <p className="mt-1 text-sm text-slate-500">
                Đánh giá chất lượng bữa ăn
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <label className="mb-2 flex items-center gap-2 text-sm font-semibold">
                <Calendar size={16} />
                Tuần
              </label>

              <input
                type="week"
                value={week}
                onChange={(e) => setWeek(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 sm:w-auto"
              />
            </div>

            <button
              onClick={loadReviews}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-6 py-3 font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
            >
              {loading && <Loader2 className="animate-spin" size={18} />}
              Xem
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Card
            icon={<MessageSquare size={22} />}
            title="Tổng đánh giá"
            value={reviews.length}
          />
          <Card
            icon={<Star size={22} />}
            title="Điểm trung bình"
            value={average}
          />
          <Card icon={<Trophy size={22} />} title="Cao nhất" value={highest} />
          <Card icon={<Users size={22} />} title="Thấp nhất" value={lowest} />
        </div>

        {/* Desktop: bảng hiển thị từ màn hình lg trở lên */}
        <div className="hidden overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:block">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-slate-100">
                <tr>
                  <th className="px-4 py-3 text-left">Ngày</th>
                  <th className="px-4 py-3 text-left">Mã NV</th>
                  <th className="px-4 py-3 text-left">Họ tên</th>
                  <th className="px-4 py-3 text-center">Bếp</th>
                  <th className="px-4 py-3 text-left">Món đã ăn</th>
                  <th className="px-4 py-3 text-center">Điểm</th>
                  <th className="px-4 py-3 text-left">Nhận xét</th>
                  <th className="px-4 py-3 text-center">Ảnh</th>
                </tr>
              </thead>

              <tbody>
                {reviews.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-10 text-center text-slate-400"
                    >
                      Chưa có đánh giá.
                    </td>
                  </tr>
                ) : (
                  reviews.map((item) => (
                    <tr
                      key={`${item.orderId}-${item.date}`}
                      className="border-t"
                    >
                      <td className="px-4 py-3">{item.date}</td>
                      <td className="px-4 py-3">{item.employeeId}</td>
                      <td className="px-4 py-3">{item.name}</td>
                      <td className="px-4 py-3 text-center">{item.kitchen}</td>
                      <td className="min-w-48 px-4 py-3">
                        {item.meals?.length
                          ? item.meals.map((meal) => `${meal.name}${meal.quantity > 1 ? ` ×${meal.quantity}` : ""}`).join(", ")
                          : "-"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`rounded-full px-3 py-1 text-sm font-bold ${getColor(item.rating)}`}
                        >
                          {item.rating}/10
                        </span>
                      </td>
                      <td className="max-w-md break-words px-4 py-3">
                        {item.comment || "-"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {item.image && (
                          <button
                            type="button"
                            onClick={() => setSelectedImage(item.image)}
                            className="font-semibold text-orange-600 underline hover:text-orange-800"
                          >
                            Ảnh
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile / tablet: cards hiển thị dưới lg */}
        <div className="space-y-4 lg:hidden">
          {reviews.length === 0 ? (
            <div className="rounded-2xl bg-white p-6 text-center text-slate-400 shadow-sm">
              Chưa có đánh giá.
            </div>
          ) : (
            reviews.map((item) => (
              <div
                key={`${item.orderId}-${item.date}`}
                className="rounded-2xl bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-bold">{item.name}</h2>
                    <p className="truncate text-sm text-gray-500">
                      {item.employeeId}
                    </p>
                  </div>

                  <span className="shrink-0 rounded-full bg-orange-100 px-3 py-1 text-xs text-orange-700">
                    Bếp {item.kitchen}
                  </span>
                </div>

                <div className="mt-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-gray-500">Ngày</span>
                    <span className="text-right">{item.date}</span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-gray-500">Điểm</span>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${getColor(item.rating)}`}
                    >
                      {item.rating}/10
                    </span>
                  </div>

                  <div>
                    <div className="mb-1 text-gray-500">Món đã ăn</div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      {item.meals?.length
                        ? item.meals.map((meal) => `${meal.name}${meal.quantity > 1 ? ` ×${meal.quantity}` : ""}`).join(", ")
                        : "-"}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 text-gray-500">Nhận xét</div>
                    <div className="break-words rounded-xl bg-slate-50 p-3">
                      {item.comment || "-"}
                    </div>
                  </div>
                  {item.image && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setSelectedImage(item.image)}
                        className="font-semibold text-orange-600 underline"
                      >
                        Ảnh
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      {selectedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setSelectedImage(null)}
        >
          <button
            type="button"
            onClick={() => setSelectedImage(null)}
            className="absolute right-5 top-5 rounded-full bg-white px-3 py-1 text-xl font-bold text-slate-800"
            aria-label="Đóng ảnh"
          >
            ×
          </button>
          <img
            src={selectedImage}
            alt="Ảnh đánh giá"
            onClick={(event) => event.stopPropagation()}
            className="max-h-[90vh] max-w-[95vw] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
}

function Card({ icon, title, value }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-3 text-orange-600">{icon}</div>
      <div className="text-sm text-slate-500">{title}</div>
      <div className="mt-2 text-2xl font-bold sm:text-3xl">{value}</div>
    </div>
  );
}

export default ReviewManagement;
