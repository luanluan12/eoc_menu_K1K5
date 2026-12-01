import { useTranslation } from "react-i18next";

const API_URL = import.meta.env.VITE_API_URL;

function OrderDetailModal({
  open,

  order,

  onClose,
}) {
  const { i18n } = useTranslation();
  if (!open || !order) return null;

  const image = (path) => {
    if (!path) {
      return "https://placehold.co/60x60?text=Food";
    }

    if (path.startsWith("http")) {
      return path;
    }

    return API_URL + path;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-4 sm:rounded-3xl sm:p-8">
        {/* Header */}

        <div className="mb-6 flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">Đơn đặt món</h2>

            <p className="mt-1 text-sm text-gray-500 sm:text-base">
              {order.user?.name} - {order.week}
            </p>
          </div>

          <button
            onClick={onClose}
            className="text-2xl font-bold text-gray-500 hover:text-black"
          >
            ✕
          </button>
        </div>

        {order.days.map((day, index) => (
          <div
            key={index}
            className="mb-5 rounded-2xl border p-4 sm:mb-8 sm:p-6"
          >
            <h3 className="mb-4 text-lg font-bold capitalize sm:text-xl">
              {new Date(day.date).toLocaleDateString(
                "vi-VN",

                {
                  weekday: "long",

                  day: "2-digit",

                  month: "2-digit",
                },
              )}
            </h3>

            {/* Main */}

            {day.mains.length > 0 && (
              <div className="mb-5">
                <div className="mb-3 font-semibold">Món cơm</div>

                {day.mains.map((dish, i) => (
                  <div key={i} className="mb-3 flex items-center gap-3">
                    <img
                      src={image(dish.image)}
                      loading="lazy"
                      decoding="async"
                      className="h-12 w-12 rounded-full object-cover sm:h-14 sm:w-14"
                    />

                    <div className="flex-1 text-sm sm:text-base">
                      {dish.mealPeriod === "breakfast" ? "[Sáng] " : dish.mealPeriod === "lunch" ? "[Trưa] " : dish.mealPeriod === "dinner" ? "[Chiều] " : ""}{dish.category ? `${dish.categoryLabel || ({ rice: "Món cơm", vegetarian: "Món chay", noodles: "Món nước", soup: "Món soup" })[dish.category] || dish.category} · ` : ""}{i18n.language === "en" ? (dish.nameEn || dish.name) : dish.name}
                    </div>

                    <div className="font-semibold">x{dish.quantity}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Drink */}

            {day.drink && (
              <div className="mb-4 flex items-center gap-3">
                <img
                  src={image(day.drink.image)}
                  loading="lazy"
                  decoding="async"
                  className="h-12 w-12 rounded-full object-cover sm:h-14 sm:w-14"
                />

                <div className="text-sm sm:text-base">{day.drink.name}</div>
              </div>
            )}

            {/* Soup */}

            {day.soup && (
              <div className="flex items-center gap-3">
                <img
                  src={image(day.soup.image)}
                  loading="lazy"
                  decoding="async"
                  className="h-12 w-12 rounded-full object-cover sm:h-14 sm:w-14"
                />

                <div className="text-sm sm:text-base">{day.soup.name}</div>
              </div>
            )}
          </div>
        ))}

        <div className="mt-6 flex justify-center sm:justify-end">
          <button
            onClick={onClose}
            className="w-full rounded-xl bg-orange-600 px-8 py-3 font-bold text-white hover:bg-orange-700 sm:w-auto"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

export default OrderDetailModal;
