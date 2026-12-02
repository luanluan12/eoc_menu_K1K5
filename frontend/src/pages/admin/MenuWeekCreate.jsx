import { useEffect, useState } from "react";

import { useNavigate } from "react-router-dom";

import { toast } from "react-toastify";

import WeekMenuEditor from "../../components/WeekMenuEditor";

import {

    createMenu,
    getMenus

} from "../../api/menuApi";

function MenuWeekCreate() {

    const navigate = useNavigate();

    const [loading, setLoading] = useState(false);
    const [historyMenus, setHistoryMenus] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(true);

    useEffect(() => {
        const loadHistoryMenus = async () => {
            try {
                const res = await getMenus();
                setHistoryMenus(res.data.data ?? res.data ?? []);
            } catch (err) {
                toast.error(err.response?.data?.message || "Không tải được menu các tuần trước.");
            } finally {
                setHistoryLoading(false);
            }
        };

        loadHistoryMenus();
    }, []);

    const handleSave = async (formData) => {
        const payloads = Array.isArray(formData) ? formData : [formData];
        const savedTypes = [];
        try {
            setLoading(true);
            for (const payload of payloads) {
                await createMenu(payload);
                savedTypes.push(payload.get("guestType") === "expert" ? "Chuyên gia" : "Nhân viên");
            }
            toast.success(payloads.length > 1
                ? `Đã lưu menu Nhân viên và Chuyên gia cho tuần ${payloads[0].get("week")}.`
                : "Tạo Menu tuần thành công.");
            navigate("/admin/menu");
        } catch (err) {
            console.error(err);
            const message = err.response?.data?.message || "Tạo Menu thất bại.";
            toast.error(savedTypes.length
                ? `Đã lưu menu ${savedTypes.join(" và ")}, nhưng menu còn lại lỗi: ${message}`
                : message);
        } finally {
            setLoading(false);
        }
    };

    return (

        <div className="p-6">

            <div className="mb-6 flex items-center justify-between">

            </div>

            <WeekMenuEditor
                loading={loading}
                historyMenus={historyMenus}
                historyLoading={historyLoading}
                onSave={handleSave}

            />

        </div>

    );

}

export default MenuWeekCreate;
