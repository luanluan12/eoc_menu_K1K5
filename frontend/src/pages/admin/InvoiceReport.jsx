import { useEffect, useState } from "react";

import { toast } from "react-toastify";

import { getInvoiceReport, exportInvoiceReport } from "../../api/reportApi";

function InvoiceReport() {
  const today = new Date();

  const monday = new Date(today);

  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));

  const saturday = new Date(monday);

  saturday.setDate(monday.getDate() + 5);

  const formatInput = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const [from, setFrom] = useState(formatInput(monday));

  const [to, setTo] = useState(formatInput(saturday));

  const [loading, setLoading] = useState(false);

  const [rows, setRows] = useState([]);

  const [summary, setSummary] = useState({});
  const [summaryByGuestType, setSummaryByGuestType] = useState({});
  const [summaryByMealGroup, setSummaryByMealGroup] = useState({});
  const [summaryByPeriod, setSummaryByPeriod] = useState({});

  const totalMeals = Object.values(summary).reduce(
    (total, value) => total + Number(value || 0),
    0,
  );

  // =====================================
  // Load Report
  // =====================================

  const loadReport = async () => {
    try {
      setLoading(true);

      const res = await getInvoiceReport({
        from,

        to,
      });

      setRows(res.data.data.rows);

      setSummary(res.data.data.summary);
      setSummaryByGuestType(res.data.data.summaryByGuestType || {});
      setSummaryByMealGroup(res.data.data.summaryByMealGroup || {});
      setSummaryByPeriod(res.data.data.summaryByPeriod || {});
    } catch (err) {
      toast.error(err.response?.data?.message || "Không tải được báo cáo.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, []);

  // =====================================
  // Export
  // =====================================

  const handleExport = async () => {
    try {
      const res = await exportInvoiceReport({
        from,

        to,
      });

      const url = window.URL.createObjectURL(new Blob([res.data]));

      const link = document.createElement("a");

      link.href = url;

      link.download = `Invoice_Report_${from}_${to}.xlsx`;

      link.click();

      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error("Xuất Excel thất bại.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}

      <div className="rounded-2xl bg-white p-5 shadow">
        <div className="grid gap-4 md:grid-cols-4">
          <div>
            <label className="mb-2 block text-sm font-semibold">Từ ngày</label>

            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-xl border p-3"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">Đến ngày</label>

            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-xl border p-3"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={loadReport}
              disabled={loading}
              className="w-full rounded-xl bg-orange-600 py-3 font-semibold text-white hover:bg-orange-700"
            >
              {loading ? "Đang tải..." : "Xem báo cáo"}
            </button>
          </div>

          <div className="flex items-end">
            <button
              onClick={handleExport}
              className="w-full rounded-xl bg-orange-600 py-3 font-semibold text-white hover:bg-orange-700"
            >
              Xuất Excel
            </button>
          </div>
        </div>
      </div>
      {/* Desktop Table */}

      <div className="hidden overflow-hidden rounded-2xl bg-white shadow lg:block">
        <div className="max-h-[65vh] overflow-auto">
          <table className="min-w-full">
            <thead className="sticky top-0 z-10 bg-orange-500 text-white shadow-sm">
              <tr>
                <th className="px-4 py-3 text-center">Ngày</th>

                <th className="px-4 py-3 text-center">Mã NV</th>

                <th className="px-4 py-3 text-left">Tên nhân viên</th>

                <th className="px-4 py-3 text-left">Email</th>

                <th className="px-4 py-3 text-center">Bếp</th>

                <th className="px-4 py-3 text-center">Loại Guest</th>

                <th className="px-4 py-3 text-center">Công ty</th>

                <th className="px-4 py-3 text-center">Số bữa</th>

                <th className="px-4 py-3 text-left">Món ăn</th>

                <th className="px-4 py-3 text-left">Nhóm món</th>
              </tr>
            </thead>

            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-gray-500">
                    Không có dữ liệu
                  </td>
                </tr>
              ) : (
                rows.map((item, index) => (
                  <tr key={index} className="border-b hover:bg-orange-50">
                    <td className="px-4 py-3 text-center">{item.date}</td>

                    <td className="px-4 py-3 text-center">{item.employeeId}</td>

                    <td className="px-4 py-3">{item.name}</td>

                    <td className="px-4 py-3">{item.email}</td>

                    <td className="px-4 py-3 text-center">{item.kitchen}</td>

                    <td className="px-4 py-3 text-center">{item.guestType === "expert" ? "Chuyên gia" : "Nhân viên"}</td>

                    <td className="px-4 py-3 text-center">
                      <span className="rounded-full bg-orange-100 px-3 py-1 text-sm font-medium text-orange-700">
                        {item.company}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-center font-semibold">{item.mealCount}</td>

                    <td className="px-4 py-3">{item.food}</td>

                    <td className="px-4 py-3">{item.selectionLabel || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card */}

      <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1 lg:hidden">
        {rows.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center shadow">
            Không có dữ liệu
          </div>
        ) : (
          rows.map((item, index) => (
            <div key={index} className="rounded-2xl bg-white p-5 shadow">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-lg font-bold">{item.name}</div>

                <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
                  {item.date}
                </span>
              </div>

              <div className="space-y-2 text-sm">
                <div>
                  <span className="font-semibold">Mã NV:</span>{" "}
                  {item.employeeId}
                </div>

                <div>
                  <span className="font-semibold">Email:</span> {item.email}
                </div>

                <div>
                  <span className="font-semibold">Bếp:</span> {item.kitchen}
                </div>

                <div>
                  <span className="font-semibold">Loại Guest:</span> {item.guestType === "expert" ? "Chuyên gia" : "Nhân viên"}
                </div>

                <div>
                  <span className="font-semibold">Công ty:</span> {item.company}
                </div>

                <div>
                  <span className="font-semibold">Số bữa:</span> {item.mealCount}
                </div>

                <div>
                  <span className="font-semibold">Món ăn:</span> {item.food}
                </div>

                <div>
                  <span className="font-semibold">Nhóm món:</span> {item.selectionLabel || "—"}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
      {/* Summary */}

      <div className="rounded-2xl bg-white p-6 shadow">
        <h2 className="mb-5 text-xl font-bold text-slate-800">
          Thống kê theo công ty
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Object.keys(summary).length === 0 ? (
            <div className="col-span-full rounded-xl border border-dashed border-gray-300 py-10 text-center text-gray-500">
              Chưa có dữ liệu thống kê
            </div>
          ) : (
            Object.entries(summary).map(([company, total]) => (
              <div
                key={company}
                className="rounded-2xl border border-orange-100 bg-orange-50 p-5"
              >
                <div className="text-sm font-medium text-gray-500">Công ty</div>

                <div className="mt-2 text-lg font-bold text-slate-800">
                  {company}
                </div>

                <div className="mt-5 flex items-end justify-between">
                  <span className="text-sm text-gray-500">Tổng suất ăn</span>

                  <span className="text-3xl font-bold text-orange-600">
                    {total}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {Object.keys(summary).length > 0 && (
          <div className="mt-5 flex items-center justify-between rounded-2xl bg-orange-600 px-5 py-4 text-white">
            <span className="text-base font-bold sm:text-lg">
              Tổng cộng các công ty
            </span>
            <span className="text-3xl font-bold">{totalMeals}</span>
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white p-6 shadow">
        <h2 className="mb-5 text-xl font-bold text-slate-800">Thống kê theo loại Guest</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {[["employee", "Nhân viên"], ["expert", "Chuyên gia"]].map(([type, label]) => (
            <div key={type} className="rounded-2xl border border-orange-100 bg-orange-50 p-5">
              <p className="text-sm font-medium text-gray-500">{label}</p>
              <strong className="mt-2 block text-3xl text-orange-600">{summaryByGuestType?.[type] || 0}</strong>
              <span className="text-sm text-gray-500">suất ăn trong kỳ</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-white p-6 shadow">
        <h2 className="mb-5 text-xl font-bold text-slate-800">Thống kê theo nhóm món đã chọn</h2>
        {Object.keys(summaryByMealGroup).length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có dữ liệu thống kê</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(summaryByMealGroup).map(([group, total]) => (
              <div key={group} className="rounded-xl border border-orange-100 bg-orange-50 p-4">
                <p className="font-semibold text-slate-700">{group}</p>
                <strong className="mt-2 block text-2xl text-orange-600">{total}</strong>
                <span className="text-sm text-slate-500">suất ăn</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white p-6 shadow">
        <h2 className="mb-5 text-xl font-bold text-slate-800">Tổng số suất theo buổi</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {[["breakfast", "Buổi sáng"], ["lunch", "Buổi trưa"], ["dinner", "Buổi chiều"]]
            .filter(([period]) => Object.hasOwn(summaryByPeriod, period))
            .map(([period, label]) => (
              <div key={period} className="rounded-xl border border-orange-100 bg-orange-50 p-4">
                <p className="font-semibold text-slate-700">{label}</p>
                <strong className="mt-2 block text-2xl text-orange-600">{summaryByPeriod[period] || 0}</strong>
                <span className="text-sm text-slate-500">suất</span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

export default InvoiceReport;
