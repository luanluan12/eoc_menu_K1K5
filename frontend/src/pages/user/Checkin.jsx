import { useEffect, useRef, useState } from "react";
import Webcam from "react-webcam";
import jsQR from "jsqr";
import { Camera } from "lucide-react";
import { toast } from "react-toastify";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { checkIn } from "../../api/checkinApi";

function Checkin() {
  const webcamRef = useRef(null);

  const canvasRef = useRef(null);

  const intervalRef = useRef(null);
  const scanInProgressRef = useRef(false);

  const [success, setSuccess] = useState(false);
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [checkinData, setCheckinData] = useState(null);

  useEffect(() => {
    intervalRef.current = setInterval(
      scanFrame,

      300,
    );

    return () => {
      clearInterval(intervalRef.current);
    };
  }, []);

  const scanFrame = async () => {
    if (scanInProgressRef.current || success) return;

    const webcam = webcamRef.current;

    if (!webcam?.video) return;

    const video = webcam.video;

    if (video.readyState !== 4) return;

    const canvas = canvasRef.current;

    const ctx = canvas.getContext("2d");

    canvas.width = video.videoWidth;

    canvas.height = video.videoHeight;

    ctx.drawImage(
      video,

      0,

      0,

      canvas.width,

      canvas.height,
    );

    const imageData = ctx.getImageData(
      0,

      0,

      canvas.width,

      canvas.height,
    );

    const qr = jsQR(
      imageData.data,

      imageData.width,

      imageData.height,
    );

    if (!qr) return;

    clearInterval(intervalRef.current);
    scanInProgressRef.current = true;

    try {
      let token = "";

      try {
        token = JSON.parse(qr.data).token;
      } catch {
        token = qr.data;
      }

      const res = await checkIn({
        token,
      });

      setCheckinData(res.data.data);

      toast.success(res.data.message);

      setSuccess(true);
    } catch (err) {
      const message = err.response?.data?.message || t("checkin_failed");
      toast.error(message);
      navigate(-1);
    }
  };

  return (
    <div className="mx-auto max-w-xl p-6">
      <div className="mb-6 flex items-center gap-3">
        <Camera className="text-orange-500" />

        <h1 className="text-2xl font-bold">{t("checkin_title")}</h1>
      </div>

      {success ? (
        <div className="mx-auto mt-6 max-w-lg rounded-[36px] bg-white px-8 py-12 text-center shadow-2xl">
          <div className="mx-auto flex h-32 w-32 items-center justify-center rounded-full bg-orange-500">
            <Check size={72} strokeWidth={3.5} className="text-white" />
          </div>

          <div className="mt-8 rounded-2xl bg-gray-50 p-6 text-left">
            <div className="mb-3">
              <span className="font-semibold">{t("meal_date")}:</span>{" "}
              {new Date(checkinData.date).toLocaleDateString()}
            </div>

            <div className="mb-4">
              <span className="font-semibold">{t("received_time")}:</span>{" "}
              {new Date(checkinData.receivedAt).toLocaleString()}
            </div>

            <div className="mb-4">
              <span className="font-semibold">{t("meal_period")}:</span>{" "}
              {checkinData.mealPeriod === "breakfast"
                ? i18n.language === "en" ? "Breakfast" : "Buổi sáng"
                : checkinData.mealPeriod === "lunch"
                  ? t("meal_lunch")
                  : t("meal_dinner")}
            </div>

            <div className="font-semibold mb-2">{t("meal_list")}</div>

            <ul className="space-y-2">
              {checkinData.mains.map((m, i) => (
                <li key={i}>
                  {m.mealPeriod === "breakfast" ? (i18n.language === "en" ? "[Breakfast] " : "[Sáng] ") : m.mealPeriod === "lunch" ? "[Trưa] " : m.mealPeriod === "dinner" ? "[Chiều] " : ""}{i18n.language === "en" ? (m.nameEn || m.name) : m.name}
                  {m.quantity > 1 && ` x${m.quantity}`}
                </li>
              ))}

              {checkinData.drink && <li>{checkinData.drink.name}</li>}

              {checkinData.soup && <li>{checkinData.soup.name}</li>}
            </ul>
          </div>

          <p className="mt-5 text-2xl text-gray-500">
            {t("checkin_saveScreen")}
          </p>

          <button
            onClick={() => {
              navigate("/history");
            }}
            className="
                mt-12
                h-16
                w-full
                rounded-full
                bg-orange-500
                text-3xl
                font-bold
                text-white
                transition
                hover:bg-orange-600
            "
          >
            {t("close")}
          </button>
        </div>
      ) : (
        <>
          <Webcam
            ref={webcamRef}
            audio={false}
            mirrored={false}
            screenshotFormat="image/jpeg"
            videoConstraints={{
              facingMode: {
                ideal: "environment",
              },
            }}
            className="aspect-square w-full rounded-3xl bg-black object-cover"
          />

          <canvas ref={canvasRef} hidden />

          <p className="mt-5 text-center text-gray-500">
            {t("checkin_instruction")}
          </p>
        </>
      )}
    </div>
  );
}

export default Checkin;
