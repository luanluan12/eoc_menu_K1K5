import { useState } from "react";
import {
  Download,
  Calendar,
  BarChart3,
  PieChart,
  FileText,
  Loader2,
} from "lucide-react";
import {
  getDailyReport,
  exportDailyReport,
  getLeftoverReport,
  exportLeftoverReport,
} from "../../api/reportApi";
import InvoiceReport from "./InvoiceReport";

function Report() {
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [report, setReport] = useState(null);
  const [leftover, setLeftover] = useState(null);
  const [tab, setTab] = useState("daily");

  const handleLoad = async () => {
    if (!date) return alert("Vui lòng chọn ngày.");

    try {
      setLoading(true);
      const res = await getDailyReport(date);
      setReport(res.data.data);
    } catch (err) {
      alert(err.response?.data?.message || "Không tải được báo cáo.");
    } finally {
      setLoading(false);
    }
  };

  const loadLeftover = async () => {
    if (!date) return alert("Vui lòng chọn ngày.");

    try {
      setLoading(true);
      const res = await getLeftoverReport(date);
      setLeftover(res.data.data);
    } catch (err) {
      alert(err.response?.data?.message || "Không tải được báo cáo món thừa.");
    } finally {
      setLoading(false);
    }
  };

  const downloadFile = (data, filename) => {
    const url = window.URL.createObjectURL(new Blob([data]));
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    window.URL.revokeObjectURL(url);
  };

  const handleExport = async () => {
    if (!date) return alert("Vui lòng chọn ngày.");

    try {
      setExporting(true);
      const res = await exportDailyReport(date);
      downloadFile(res.data, `Food_Report_${date}.xlsx`);
    } catch (err) {
      alert(JSON.stringify(err.response?.data || err.message));
    } finally {
      setExporting(false);
    }
  };

  const handleLeftoverExport = async () => {
    if (!date) return alert("Vui lòng chọn ngày.");

    try {
      setExporting(true);
      const res = await exportLeftoverReport(date);
      downloadFile(res.data, `Leftover_Report_${date}.xlsx`);
    } catch (err) {
      alert(JSON.stringify(err.response?.data || err.message));
    } finally {
      setExporting(false);
    }
  };

  const isDataTab = tab === "daily" || tab === "leftover";

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="px-5 py-6 sm:px-8 sm:py-8">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-orange-100">
                <FileText size={28} className="text-orange-600" />
              </div>

              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
                  Báo cáo
                </h1>

                <p className="mt-1 text-sm text-slate-500">
                  Thống kê suất ăn và báo cáo hóa đơn
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto border-t bg-slate-50">
            <div className="flex min-w-max sm:min-w-0">
              <TabButton
                active={tab === "daily"}
                color="orange"
                onClick={() => setTab("daily")}
              >
                Daily Report
              </TabButton>

              <TabButton
                active={tab === "invoice"}
                color="orange"
                onClick={() => setTab("invoice")}
              >
                Invoice Report
              </TabButton>

              <TabButton
                active={tab === "leftover"}
                color="red"
                onClick={() => setTab("leftover")}
              >
                Leftover Report
              </TabButton>
            </div>
          </div>
        </section>

        {isDataTab && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="w-full lg:max-w-xs">
                <label className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <Calendar size={16} />
                  Chọn ngày
                </label>

                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-orange-500"
                />
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  onClick={tab === "daily" ? handleLoad : loadLeftover}
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-6 py-3 font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
                >
                  {loading ? (
                    <Loader2 className="animate-spin" size={18} />
                  ) : (
                    <Calendar size={18} />
                  )}

                  {loading ? "Đang tải..." : "Xem báo cáo"}
                </button>

                <button
                  onClick={
                    tab === "daily" ? handleExport : handleLeftoverExport
                  }
                  disabled={exporting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-6 py-3 font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
                >
                  {exporting ? (
                    <Loader2 className="animate-spin" size={18} />
                  ) : (
                    <Download size={18} />
                  )}

                  {exporting ? "Đang xuất..." : "Xuất Excel"}
                </button>
              </div>
            </div>
          </section>
        )}

        {tab === "daily" && report && <DailyReport report={report} />}

        {tab === "leftover" && leftover && (
          <LeftoverReport leftover={leftover} />
        )}

        {tab === "invoice" && <InvoiceReport />}
      </div>
    </div>
  );
}

function TabButton({ active, color, onClick, children }) {
  const activeClass = {
    orange: "border-orange-600 bg-white text-orange-600",
    red: "border-red-600 bg-white text-red-600",
  }[color];

  return (
    <button
      onClick={onClick}
      className={`min-w-[135px] flex-1 whitespace-nowrap border-b-4 px-4 py-4 text-sm font-bold transition sm:min-w-0 ${
        active
          ? activeClass
          : "border-transparent text-slate-500 hover:bg-slate-100"
      }`}
    >
      {children}
    </button>
  );
}

function DailyReport({ report }) {
  const periods = report.periods?.length
    ? report.periods
    : [{ id: "lunch", label: "Buổi trưa" }, { id: "dinner", label: "Buổi chiều" }];
  return (
    <div className="space-y-10">
      {periods.map((period) => (
        <DailyPeriodReport key={period.id} report={report} period={period.id} periodLabel={period.label} />
      ))}
    </div>
  );
}

function DailyPeriodReport({ report, period, periodLabel: configuredPeriodLabel }) {
  const headers = report.headers.filter(
    (header) => (header.mealPeriod || "lunch") === period,
  );
  const rows = report.rows.filter((row) =>
    headers.some((header) => Number(row.items[header.key || header.name]) > 0),
  );
  const periodLabel = configuredPeriodLabel || ({ breakfast: "Buổi sáng", lunch: "Buổi trưa", dinner: "Buổi chiều" })[period] || period;
  const guestTypeLabel = (guestType) =>
    guestType === "employee" ? "Nhân viên" : guestType === "expert" ? "Chuyên gia" : "Chưa cập nhật";
  const optionGroups = report.optionGroups?.filter((group) => group.period === period) || [];
  const uniqueOptions = [...new Map(optionGroups.map(({ id, label }) => [id, { id, label }])).values()];
  const guestTypes = [["employee", "Nhân viên"], ["expert", "Chuyên gia"]]
    .filter(([type]) => optionGroups.some((group) => group.guestType === type));
  const totalSelectedParts = report.periodMealTotals?.[period]
    ?? Object.values(report.optionTotals?.[period] || {}).reduce((sum, value) => sum + Number(value || 0), 0);
  const getSelectionLabel = (categories, guestType) => {
    const selected = Array.isArray(categories) ? categories : categories ? [categories] : [];
    const labels = selected.map((category) => {
      const option = optionGroups.find((group) => group.guestType === guestType && group.id === category)
        || uniqueOptions.find((group) => group.id === category);
      return option ? `${option.choiceGroupLabel ? `${option.choiceGroupLabel}: ` : ""}${option.label}` : category;
    });
    return labels.join(" · ") || "Không chọn";
  };

  if (headers.length === 0) {
    return (
      <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-xl font-bold text-slate-900">{periodLabel}</h2>
        <EmptyState text={`Menu không có món cho ${periodLabel.toLowerCase()}.`} />
      </section>
    );
  }

  return (
    <section className="space-y-6 rounded-3xl border border-slate-200 bg-slate-50 p-4 sm:p-6">
      <h2 className="text-xl font-bold text-slate-900">{periodLabel}</h2>
      <div className="space-y-8">
      <section>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-800">Số phần theo nhóm món</h2>
          <p className="mt-1 text-sm text-slate-500">Mỗi người chọn một nhóm món; thống kê tổng số phần theo nhóm cho {periodLabel.toLowerCase()}.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-orange-200 bg-orange-100 p-4">
            <p className="text-sm font-semibold text-orange-800">Tổng số phần</p>
            <strong className="mt-2 block text-2xl text-orange-900">{totalSelectedParts}</strong>
            <span className="text-xs text-orange-800">{periodLabel}</span>
          </div>
          {uniqueOptions.map(({ id, label }) => (
            <div key={id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-sm font-semibold text-slate-500">{label}</p>
              <strong className="mt-2 block text-2xl text-slate-900">{report.optionTotals?.[period]?.[id] || 0}</strong>
              <span className="text-xs text-slate-500">phần</span>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {guestTypes.map(([type, label]) => {
            const options = [...new Map(optionGroups.filter((group) => group.guestType === type).map(({ id, label: optionLabel }) => [id, { id, label: optionLabel }])).values()];
            const totals = report.optionTotalsByGuestType?.[type]?.[period] || {};
            return (
            <div key={type} className="rounded-2xl border border-orange-100 bg-orange-50 p-4">
              <p className="mb-3 font-bold text-slate-800">{label}</p>
              <p className="mb-3 text-sm text-slate-600">
                Tổng suất: <strong className="text-slate-900">{report.periodMealTotalsByGuestType?.[type]?.[period] ?? Object.values(totals).reduce((sum, value) => sum + Number(value || 0), 0)}</strong>
              </p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {options.map(({ id, label: categoryLabel }) => (
                  <div key={id} className="flex justify-between gap-2 text-slate-600">
                    <span>{categoryLabel}</span>
                    <strong className="text-slate-900">{totals[id] || 0}</strong>
                  </div>
                ))}
              </div>
            </div>
          );})}
        </div>
      </section>
      <section>
        <div className="mb-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800">
            <PieChart size={20} className="text-orange-600" />
            Tổng số lượng suất ăn
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Thống kê tổng số lượng từng món trong ngày
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6">
          {headers.map((header) => (
            <div
              key={header.key || header.id}
              className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-1 hover:shadow-lg sm:p-5"
            >
              <p className="truncate text-xs font-semibold uppercase tracking-wide text-slate-400">
                {header.label || header.name}
              </p>

              <div className="mt-4 flex items-end justify-between gap-2">
                <strong className="text-2xl text-slate-900 sm:text-3xl">
                  {report.totals[header.key || header.name] || 0}
                </strong>

                <span className="shrink-0 rounded-full bg-orange-50 px-2 py-1 text-xs font-semibold text-orange-600">
                  suất
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Thống kê theo bếp - Desktop */}
      <section className="hidden overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:block">
        <SectionHeader
          icon={<BarChart3 size={20} className="text-orange-600" />}
          title="Thống kê theo bếp"
          description="Tổng số lượng suất ăn của từng bếp"
          badge={`${report.kitchens.length} bếp`}
          badgeClass="bg-orange-50 text-orange-600"
        />

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse">
            <thead className="bg-slate-100">
              <tr>
                <TableHeader align="center">Bếp</TableHeader>

                {headers.map((header) => (
                  <TableHeader key={header.key || header.id} align="center">
                    {header.label || header.name}
                  </TableHeader>
                ))}

                <TableHeader align="center">Tổng</TableHeader>
              </tr>
            </thead>

            <tbody>
              {report.kitchens.map((kitchen) => (
                <tr
                  key={kitchen.kitchen}
                  className="border-b border-slate-100 transition hover:bg-slate-50"
                >
                  <td className="px-4 py-4 text-center">
                    <KitchenBadge kitchen={kitchen.kitchen} />
                  </td>

                  {headers.map((header) => (
                    <td key={header.key || header.id} className="px-4 py-4 text-center">
                      <CountBadge value={kitchen.items[header.key || header.name] || 0} />
                    </td>
                  ))}

                  <td className="px-4 py-4 text-center">
                    <span className="rounded-lg bg-orange-100 px-3 py-2 font-bold text-orange-700">
                      {kitchen.periodTotals?.[period] ?? kitchen.total}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Thống kê theo bếp - Mobile */}
      <section className="space-y-4 lg:hidden">
        {report.kitchens.map((kitchen) => (
          <div
            key={kitchen.kitchen}
            className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-800">
                  Bếp {kitchen.kitchen}
                </h3>

                <p className="mt-1 text-xs text-slate-500">{periodLabel}</p>
              </div>

              <span className="shrink-0 rounded-full bg-orange-100 px-4 py-2 text-sm font-bold text-orange-700">
                {kitchen.periodTotals?.[period] ?? kitchen.total} suất
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 p-4 sm:p-5">
              {headers.map((header) => (
                <FoodCard
                  key={header.key || header.id}
                  name={header.label || header.name}
                  value={kitchen.items[header.key || header.name] || 0}
                />
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* Danh sách nhân viên - Desktop */}
      <section className="hidden overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:block">
        <SectionHeader
          icon={<BarChart3 size={20} className="text-orange-600" />}
          title="Danh sách nhân viên"
          description="Tên, bếp, loại Guest, công ty và suất ăn từng nhân viên"
          badge={`${rows.length} nhân viên`}
          badgeClass="bg-orange-50 text-orange-700"
        />

        <div className="max-h-[550px] overflow-auto">
          <table className="min-w-full border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-100">
              <tr>
                <TableHeader>Mã NV</TableHeader>
                <TableHeader>Tên nhân viên</TableHeader>
                <TableHeader>Email</TableHeader>
                <TableHeader align="center">Bếp</TableHeader>
                <TableHeader align="center">Loại Guest</TableHeader>
                <TableHeader align="center">Công ty</TableHeader>
                <TableHeader align="center">Nhóm món đã chọn</TableHeader>

                {headers.map((header) => (
                  <TableHeader key={header.key || header.id} align="center">
                    {header.label || header.name}
                  </TableHeader>
                ))}
              </tr>
            </thead>

            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={index}
                  className="border-b border-slate-100 transition hover:bg-slate-50"
                >
                  <td className="px-4 py-3 font-semibold text-slate-800">
                    {row.employeeId}
                  </td>

                  <td className="px-4 py-3 font-medium text-slate-800">{row.name}</td>

                  <td className="px-4 py-3 text-slate-600">{row.email}</td>

                  <td className="px-4 py-3 text-center">
                    <KitchenBadge kitchen={row.kitchen} />
                  </td>

                  <td className="px-4 py-3 text-center">{guestTypeLabel(row.guestType)}</td>

                  <td className="px-4 py-3 text-center">
                    <span className="rounded-full bg-orange-50 px-3 py-1 text-sm font-semibold text-orange-700">
                      {row.company || "Chưa cập nhật"}
                    </span>
                  </td>

                  <td className="px-4 py-3 text-center">
                    <span className="rounded-full bg-orange-100 px-3 py-1 text-sm font-semibold text-orange-800">
                      {getSelectionLabel(row.selections?.[period], row.guestType)}
                    </span>
                  </td>

                  {headers.map((header) => (
                    <td key={header.key || header.id} className="px-4 py-3 text-center">
                      <CountBadge value={row.items[header.key || header.name] || 0} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Danh sách nhân viên - Mobile */}
      <section className="space-y-4 lg:hidden">
        {rows.length === 0 ? (
          <EmptyState text="Chưa có dữ liệu nhân viên." />
        ) : (
          rows.map((row, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-800">{row.name}</h3>

                  <p className="mt-1 text-xs font-medium text-slate-500">Mã NV: {row.employeeId}</p>

                  <p className="mt-1 break-all text-xs text-slate-500">
                    {row.email}
                  </p>
                </div>

                <span className="shrink-0 rounded-full bg-orange-50 px-3 py-1 text-sm font-semibold text-orange-700">
                  {row.company || "Chưa cập nhật"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 border-b border-slate-100 px-5 py-4 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Bếp</p>
                  <KitchenBadge kitchen={row.kitchen} />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Loại Guest</p>
                  <p className="mt-1 font-semibold text-slate-700">{guestTypeLabel(row.guestType)}</p>
                </div>
              </div>

              <div className="border-b border-slate-100 px-5 py-4 text-sm">
                <p className="text-xs text-slate-500">Nhóm món đã chọn · {periodLabel}</p>
                <span className="mt-1 inline-flex rounded-full bg-orange-100 px-3 py-1 font-semibold text-orange-800">
                  {getSelectionLabel(row.selections?.[period], row.guestType)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 p-4 sm:p-5">
                {headers.map((header) => (
                  <FoodCard
                  key={header.key || header.id}
                  name={header.label || header.name}
                  value={row.items[header.key || header.name] || 0}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </section>
      </div>
    </section>
  );
}

function LeftoverReport({ leftover }) {
  const periods = leftover.periods?.length
    ? leftover.periods
    : [{ id: "lunch", label: "Buổi trưa" }, { id: "dinner", label: "Buổi chiều" }];
  return (
    <div className="space-y-10">
      <section className="grid gap-3 sm:grid-cols-2">
        {[["employee", "Nhân viên"], ["expert", "Chuyên gia"]].map(([type, label]) => {
          const summary = leftover.guestTypeSummary?.[type] || {};
          return (
            <div key={type} className="rounded-2xl border border-orange-100 bg-orange-50 p-4">
              <p className="font-bold text-slate-800">{label}</p>
              <p className="mt-1 text-sm text-slate-600">
                Chưa nhận: {summary.users || 0} người · {periods.map(({ id, label }) => `${label}: ${summary[`${id}Users`] || 0}`).join(" · ")}
              </p>
            </div>
          );
        })}
      </section>
      {periods.map(({ id, label }) => (
        <LeftoverPeriodReport key={id} leftover={leftover} period={id} periodLabel={label} />
      ))}
    </div>
  );
}

function LeftoverPeriodReport({ leftover, period, periodLabel: configuredPeriodLabel }) {
  const periodLabel = configuredPeriodLabel || ({ breakfast: "Buổi sáng", lunch: "Buổi trưa", dinner: "Buổi chiều" })[period] || period;
  const guestTypeLabel = (type) => type === "expert" ? "Chuyên gia" : "Nhân viên";
  const periodLeftovers = leftover.leftovers.filter(
    (item) => (item.mealPeriod || "lunch") === period,
  );
  const users = leftover.users.filter(
    (user) => user.foodsByPeriod?.[period]?.length > 0,
  );
  const getType = (type, category) =>
    ({
      rice: "Món cơm",
      vegetarian: "Món chay",
      noodles: "Món nước",
      soup: "Món soup",
    })[category] || ({ main: "Món cơm", drink: "Món nước", soup: "Món soup" })[type] || type;

  return (
    <section className="space-y-6 rounded-3xl border border-slate-200 bg-slate-50 p-4 sm:p-6">
      <h2 className="text-xl font-bold text-slate-900">{periodLabel}</h2>
      <div className="space-y-8">
      <section>
        <h2 className="mb-4 px-1 text-lg font-bold">Thống kê món chưa nhận · {periodLabel}</h2>

        <div className="hidden overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:block">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-slate-100">
                <tr>
                  <TableHeader>Món</TableHeader>
                  <TableHeader align="center">Loại</TableHeader>
                  <TableHeader align="center">Số lượng</TableHeader>
                </tr>
              </thead>

              <tbody>
                {periodLeftovers.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-gray-400">
                      Không có món chưa nhận cho {periodLabel.toLowerCase()}.
                    </td>
                  </tr>
                ) : periodLeftovers.map((item) => (
                  <tr key={item.key || item.name} className="border-b">
                    <td className="px-4 py-3">{item.name}</td>
                    <td className="px-4 py-3 text-center">
                      {item.categoryLabel || getType(item.type, item.category)}
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-red-600">
                      {item.quantity}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-3 lg:hidden">
          {periodLeftovers.length === 0 ? (
            <EmptyState text={`Không có món chưa nhận cho ${periodLabel.toLowerCase()}.`} />
          ) : periodLeftovers.map((item) => (
            <div
              key={item.key || item.name}
              className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-bold text-slate-800">{item.name}</p>
                <p className="mt-1 text-sm text-slate-500">
                  {item.categoryLabel || getType(item.type, item.category)}
                </p>
              </div>

              <span className="shrink-0 rounded-full bg-red-100 px-4 py-2 font-bold text-red-600">
                {item.quantity} suất
              </span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 px-1 text-lg font-bold">Thống kê theo bếp · {periodLabel}</h2>

        <div className="hidden overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:block">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-slate-100">
                <tr>
                  <TableHeader align="center">Bếp</TableHeader>

                  {periodLeftovers.map((item) => (
                    <TableHeader key={item.key || item.name} align="center">
                      {item.name}
                    </TableHeader>
                  ))}
                  <TableHeader align="center">Tổng</TableHeader>
                </tr>
              </thead>

              <tbody>
                {leftover.kitchens.map((kitchen) => (
                  <tr key={kitchen.kitchen} className="border-b">
                    <td className="px-4 py-3 text-center font-bold">
                      {kitchen.kitchen}
                    </td>

                    {periodLeftovers.map((item) => (
                      <td key={item.key || item.name} className="px-4 py-3 text-center">
                        {kitchen.items[item.key || item.name] || 0}
                      </td>
                    ))}

                    <td className="px-4 py-3 text-center">
                      <span className="rounded-lg bg-orange-100 px-3 py-2 font-bold text-orange-700">
                        {kitchen.periodTotals?.[period] ?? kitchen.total}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4 lg:hidden">
          {leftover.kitchens.map((kitchen) => (
            <div
              key={kitchen.kitchen}
              className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h3 className="mb-4 text-lg font-bold text-slate-800">
                Bếp {kitchen.kitchen}
              </h3>
              <div className="mb-4">
                <span className="rounded-full bg-orange-100 px-4 py-2 text-sm font-bold text-orange-700">
                  Tổng: {kitchen.periodTotals?.[period] ?? kitchen.total} suất
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {periodLeftovers.map((item) => (
                  <FoodCard
                    key={item.key || item.name}
                    name={item.name}
                    value={kitchen.items[item.key || item.name] || 0}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 px-1 text-lg font-bold">
          Danh sách nhân viên chưa nhận · {periodLabel}
        </h2>

        <div className="hidden overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:block">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-slate-100">
                <tr>
                  <TableHeader>Mã NV</TableHeader>
                  <TableHeader>Tên</TableHeader>
                  <TableHeader align="center">Bếp</TableHeader>
                  <TableHeader align="center">Loại Guest</TableHeader>
                  <TableHeader align="center">Công ty</TableHeader>
                  <TableHeader>Đã đặt món</TableHeader>
                </tr>
              </thead>

              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-400">
                      Không có nhân viên chưa nhận.
                    </td>
                  </tr>
                ) : (
                  users.map((user, index) => (
                    <tr key={index} className="border-b hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold">
                        {user.employeeId}
                      </td>
                      <td className="px-4 py-3">{user.name}</td>
                      <td className="px-4 py-3 text-center">
                        <KitchenBadge kitchen={user.kitchen} />
                      </td>
                      <td className="px-4 py-3 text-center">{guestTypeLabel(user.guestType)}</td>
                      <td className="px-4 py-3 text-center">{user.company || "Chưa cập nhật"}</td>
                      <td className="px-4 py-3">
                        <div className="mb-2 flex flex-wrap gap-2">
                          {(user.groupsByPeriod?.[period] || []).map((group) => (
                            <span key={group.id} className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-800">{group.label}</span>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {user.foodsByPeriod[period].map((food, foodIndex) => (
                            <FoodTag key={foodIndex} food={food} />
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4 lg:hidden">
          {users.length === 0 ? (
            <EmptyState text="Không có nhân viên chưa nhận." />
          ) : (
            users.map((user, index) => (
              <div
                key={index}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-bold text-slate-800">
                      {user.name}
                    </h3>
                    <p className="truncate text-sm text-slate-500">
                      {user.employeeId}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {guestTypeLabel(user.guestType)} · {user.company || "Chưa cập nhật"}
                    </p>
                  </div>

                  <KitchenBadge kitchen={user.kitchen} />
                </div>

                <div className="mt-4">
                  <p className="mb-2 text-sm text-slate-500">Đã đặt món</p>

                  <div className="mb-2 flex flex-wrap gap-2">
                    {(user.groupsByPeriod?.[period] || []).map((group) => (
                      <span key={group.id} className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-800">{group.label}</span>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {user.foodsByPeriod[period].map((food, foodIndex) => (
                      <FoodTag key={foodIndex} food={food} />
                    ))}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
      </div>
    </section>
  );
}

function SectionHeader({ icon, title, description, badge, badgeClass }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-5 sm:px-6">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800">
          {icon}
          {title}
        </h2>

        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>

      <span
        className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${badgeClass}`}
      >
        {badge}
      </span>
    </div>
  );
}

function TableHeader({ children, align = "left" }) {
  return (
    <th
      className={`whitespace-nowrap px-4 py-3 text-${align} text-xs font-bold uppercase tracking-wider text-slate-600`}
    >
      {children}
    </th>
  );
}

function KitchenBadge({ kitchen }) {
  return (
    <span className="shrink-0 rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
      Bếp {kitchen}
    </span>
  );
}

function CountBadge({ value }) {
  if (!value) return <span className="text-slate-300">—</span>;

  return (
    <span className="inline-flex min-w-[36px] items-center justify-center rounded-lg bg-orange-50 px-2 py-1 text-sm font-semibold text-orange-700">
      {value}
    </span>
  );
}

function FoodCard({ name, value }) {
  return (
    <div className="min-w-0 rounded-2xl bg-slate-50 p-3">
      <p className="truncate text-xs font-medium text-slate-500">{name}</p>

      <div className="mt-2 flex items-center justify-between gap-2">
        <strong className="text-lg text-slate-900 sm:text-xl">{value}</strong>
        <span className="shrink-0 text-xs text-slate-400">suất</span>
      </div>
    </div>
  );
}

function FoodTag({ food }) {
  return (
    <span className="break-words rounded-full bg-orange-100 px-3 py-1 text-sm text-orange-700">
      {food}
    </span>
  );
}

function EmptyState({ text }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-slate-400 shadow-sm">
      {text}
    </div>
  );
}

export default Report;
