
"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { KeyboardEvent } from "react";
import {
  Html5Qrcode,
  Html5QrcodeSupportedFormats,
} from "html5-qrcode";
import {
  Camera,
  CameraOff,
  ScanLine,
  Keyboard,
  X,
} from "lucide-react";

interface UniversalScannerProps {
  onScan: (value: string) => void | boolean | string | Promise<void | boolean | string>;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  requireConfirmation?: boolean;
  scanProfile?: "general" | "imei";
  iconOnlyCameraButton?: boolean;
  hideHeader?: boolean;
}

const IMEI_FORMATS = [
  // IMEI labels on device boxes commonly use one-dimensional barcodes.
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.ITF,
  // Keep common 2D formats supported as well.
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
  Html5QrcodeSupportedFormats.PDF_417,
];

const FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
  Html5QrcodeSupportedFormats.PDF_417,
  Html5QrcodeSupportedFormats.AZTEC,
];

function isValidImeiCandidate(value: string): boolean {
  if (!/^\d{15}$/.test(value)) return false;
  let sum = 0;
  for (let index = 0; index < value.length; index++) {
    let digit = Number(value[index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

function extractValidImei(rawValue: string): string | null {
  const candidates = rawValue.match(/\d{15}/g) ?? [];
  return candidates.find(isValidImeiCandidate) ?? null;
}

export default function UniversalScanner({
  onScan,
  label = "Universal Scanner",
  placeholder = "Scan atau masukkan IMEI / barcode",
  disabled = false,
  requireConfirmation = false,
  scanProfile = "general",
  iconOnlyCameraButton = false,
  hideHeader = false,
}: UniversalScannerProps) {
  const generatedId = useId();
  const scannerId = `hexa-scanner-${generatedId.replace(/:/g, "")}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastValueRef = useRef("");
  const lastTimeRef = useRef(0);
  const lastInvalidToastRef = useRef(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [manualValue, setManualValue] = useState("");
  const [cameras, setCameras] = useState<
    { id: string; label: string }[]
  >([]);
  const [cameraId, setCameraId] = useState("");
  const [error, setError] = useState("");
  const [scanDiagnostic, setScanDiagnostic] = useState<{
    format: string;
    rawValue: string;
    imei: string | null;
    detectedAt: string;
  } | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const showToast = useCallback((type: "success" | "error", message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => setToast(null), 3000);
  }, []);

  const stageScan = useCallback((rawValue: string) => {
    const value = rawValue.trim();
    if (!value) return;
    const now = Date.now();
    if (value === lastValueRef.current && now - lastTimeRef.current < 1500) return;
    lastValueRef.current = value;
    lastTimeRef.current = now;
    setManualValue(value);
  }, []);

  const emitScan = useCallback(async (rawValue: string) => {
    const value = rawValue.trim();
    if (!value || disabled) return;
    try {
      const result = await onScan(value);
      if (result === false || typeof result === "string") {
        if (requireConfirmation) {
          showToast("error", typeof result === "string" ? result : "IMEI tidak dapat ditambahkan. Periksa validitas IMEI, kemungkinan duplikasi, dan ketersediaan slot varian.");
        }
        return;
      }
      setManualValue("");
      if (requireConfirmation) {
        showToast("success", "IMEI berhasil ditambahkan ke slot varian.");
        const scrollContainer = document.querySelector("main");
        if (scrollContainer instanceof HTMLElement) {
          scrollContainer.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }
    } catch {
      showToast("error", "Gagal memproses IMEI. Silakan coba kembali.");
    }
  }, [disabled, onScan, requireConfirmation, showToast]);

  const stopCamera = useCallback(async () => {
    const scanner = scannerRef.current;

    if (!scanner) {
      setScanning(false);
      return;
    }

    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }

      scanner.clear();
    } catch (err) {
      console.error("Scanner stop error:", err);
    } finally {
      scannerRef.current = null;
      setScanning(false);
      setStarting(false);
    }
  }, []);

  const startCamera = useCallback(async (requestedCameraId?: string, forceRestart = false) => {
    if (disabled || (!forceRestart && (starting || scanning))) return;

    setError("");
    setStarting(true);

    try {
      const availableCameras = await Html5Qrcode.getCameras();

      if (!availableCameras.length) {
        throw new Error(
          "Kamera tidak ditemukan pada perangkat ini."
        );
      }

      setCameras(
        availableCameras.map((camera) => ({
          id: camera.id,
          label:
            camera.label ||
            `Kamera ${camera.id.slice(0, 6)}`,
        }))
      );

      const isMobileDevice =
        typeof navigator !== "undefined" &&
        /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);

      const rearCamera = availableCameras.find((camera) =>
        /back|rear|environment|trás|belakang/i.test(camera.label)
      );
      const preferredCameraId = requestedCameraId ?? cameraId;
      const selectedCamera = preferredCameraId
        ? availableCameras.find((camera) => camera.id === preferredCameraId)
        : rearCamera || availableCameras[0];

      if (preferredCameraId && !selectedCamera) {
        throw new Error("Kamera yang dipilih tidak tersedia. Muat ulang daftar kamera dan coba kembali.");
      }

      const scanner = new Html5Qrcode(scannerId, {
        formatsToSupport: scanProfile === "imei" ? IMEI_FORMATS : FORMATS,
        verbose: false,
      });

      scannerRef.current = scanner;

      const selectedCameraIsRear = selectedCamera
        ? /back|rear|environment|trás|belakang/i.test(selectedCamera.label)
        : false;

      // Use explicit MediaTrackConstraints instead of the library's camera-id
      // shorthand. Some mobile browsers resolve the shorthand to the default
      // (front) camera even when a rear-camera ID was selected.
      // html5-qrcode accepts a camera ID string and internally applies
      // deviceId: { exact: id }. Do not combine an exact deviceId with
      // facingMode: mobile browsers can reject the combined constraints.
      const cameraRequest: string | MediaTrackConstraints = selectedCamera
        ? selectedCamera.id
        : { facingMode: isMobileDevice ? "environment" : "user" };

      // IMPORTANT: html5-qrcode v2.3.8 uses config.videoConstraints instead
      // of cameraIdOrConfig whenever videoConstraints is present. Therefore
      // the selected device ID must also be included in videoConstraints.
      // Otherwise IMEI mode silently falls back to the browser default camera.
      const imeiVideoConstraints: MediaTrackConstraints = {
        ...(selectedCamera
          ? { deviceId: { exact: selectedCamera.id } }
          : { facingMode: { ideal: isMobileDevice ? "environment" : "user" } }),
        width: { ideal: 1280 },
        height: { ideal: 720 },
      };

      await scanner.start(
        cameraRequest,
        {
          fps: scanProfile === "imei" ? 15 : 10,
          ...(scanProfile === "imei"
            ? { videoConstraints: imeiVideoConstraints }
            : { qrbox: { width: 260, height: 150 } }),
          aspectRatio: 1.777778,
        },
        (decodedText, decodedResult) => {
          if (scanProfile === "imei") {
            const formatName =
              decodedResult?.result?.format?.formatName || "Format tidak tersedia";
            const imei = extractValidImei(decodedText);

            // Keep the decoder output separate from business validation so
            // the operator can see whether decoding or IMEI validation failed.
            setScanDiagnostic({
              format: formatName,
              rawValue: decodedText,
              imei,
              detectedAt: new Date().toLocaleTimeString(),
            });

            if (!imei) {
              const now = Date.now();
              if (now - lastInvalidToastRef.current > 2500) {
                lastInvalidToastRef.current = now;
                showToast(
                  "error",
                  "Barcode berhasil dibaca, tetapi hasilnya bukan IMEI 15 digit dengan checksum Luhn valid. Periksa format dan nomor hasil scan."
                );
              }
              return;
            }

            if (requireConfirmation) stageScan(imei);
            else void emitScan(imei);
            return;
          }

          if (requireConfirmation) stageScan(decodedText);
          else void emitScan(decodedText);
        },
        () => {
          // html5-qrcode invokes this for each frame without a match.
          // Do not display per-frame errors; no match is normal while aiming.
        }
      );

      if (selectedCamera?.id) setCameraId(selectedCamera.id);
      setScanning(true);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === "string"
            ? err
            : err && typeof err === "object" && "message" in err
              ? String(err.message)
              : "Tidak dapat mengaktifkan kamera. Periksa izin kamera dan pastikan kamera tidak sedang digunakan aplikasi lain.";

      setError(message);

      const scanner = scannerRef.current;

      if (scanner) {
        try {
          if (scanner.isScanning) {
            await scanner.stop();
          }
          scanner.clear();
        } catch (stopError) {
          console.error(
            "Scanner cleanup error:",
            stopError
          );
        }
      }

      scannerRef.current = null;
      setScanning(false);
    } finally {
      setStarting(false);
    }
  }, [
    cameraId,
    disabled,
    emitScan,
    requireConfirmation,
    scanProfile,
    showToast,
    stageScan,
    scannerId,
    scanning,
    starting,
  ]);

  // Input manual dan USB/Bluetooth keyboard wedge.
  // Enter hanya menjalankan pemindaian, bukan submit form induk.
  const handleManualKeyDown = (
    event: KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();

      if (!disabled) {
        void emitScan(manualValue);
      }
    }
  };

  const handleManualClick = () => {
    if (disabled) return;
    void emitScan(manualValue);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      const scanner = scannerRef.current;

      if (scanner) {
        if (scanner.isScanning) {
          void scanner.stop().catch(console.error);
        }

        try {
          scanner.clear();
        } catch (err) {
          console.error(
            "Scanner cleanup error:",
            err
          );
        }

        scannerRef.current = null;
      }
    };
  }, []);

  return (
    <section className={`relative rounded-xl border border-gray-200 bg-white ${requireConfirmation ? "space-y-2 p-2.5" : "space-y-4 p-4"}`}>
      {toast && (
        <div role="status" aria-live="polite" className={`fixed right-5 top-5 z-[100] max-w-sm rounded-lg border px-4 py-3 text-sm font-semibold shadow-lg ${toast.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}>
          {toast.message}
        </div>
      )}
      {!hideHeader && (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ScanLine className={`${requireConfirmation ? "h-4 w-4" : "h-5 w-5"} text-blue-600`} />
            <h3 className={`${requireConfirmation ? "text-sm" : ""} font-semibold text-gray-900`}>
              {label}
            </h3>
          </div>

          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
              scanning
                ? "bg-green-100 text-green-700"
                : "bg-gray-100 text-gray-600"
            }`}
          >
            {scanning ? "Kamera Aktif" : "Siap Scan"}
          </span>
        </div>
      )}

      <div
        id={scannerId}
        className="min-h-0 overflow-hidden rounded-lg bg-gray-950"
      />

      <div className="flex flex-wrap gap-2">
        {!scanning ? (
          <button
            type="button"
            onClick={() => void startCamera()}
            disabled={disabled || starting}
            aria-label="Aktifkan kamera"
            title="Aktifkan kamera"
            className={`hexa-supplier-primary-action inline-flex items-center justify-center rounded-lg border border-[#071D36] bg-[#071D36] text-xs font-semibold hover:bg-[#0B315B] disabled:cursor-not-allowed ${iconOnlyCameraButton ? "h-8 w-8 p-1.5" : "gap-2 px-3 py-1.5"}`}
          >
            <Camera className="h-4 w-4" />
            {!iconOnlyCameraButton && (starting ? "Mengaktifkan..." : "Aktifkan Kamera")}
          </button>
        ) : (
          <button
            type="button"
            onClick={stopCamera}
            disabled={disabled}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium !text-white hover:bg-red-700 disabled:!text-white disabled:opacity-50"
          >
            <CameraOff className="h-4 w-4" />
            Hentikan Kamera
          </button>
        )}

        {cameras.length > 1 && (
          <select
            value={cameraId}
            onChange={async (event) => {
              const nextCameraId = event.target.value;
              if (!nextCameraId || disabled || starting) return;

              // Explicitly stop the current media stream, then start the exact
              // selected device. Updating state alone does not switch cameras.
              if (scannerRef.current?.isScanning) {
                await stopCamera();
                setCameraId(nextCameraId);
                await startCamera(nextCameraId, true);
              } else {
                setCameraId(nextCameraId);
              }
            }}
            disabled={disabled || starting}
            className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700"
          >
            <option value="">
              "Pilih kamera"
            </option>

            {cameras.map((camera) => (
              <option
                key={camera.id}
                value={camera.id}
              >
                {camera.label}
              </option>
            ))}
          </select>
        )}
      </div>

      {scanProfile === "imei" && scanning && (
        <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-gray-800" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-gray-900">Diagnostik pemindaian IMEI</span>
            <span className="text-gray-500">
              {scanDiagnostic ? scanDiagnostic.detectedAt : "Menunggu barcode"}
            </span>
          </div>
          {scanDiagnostic ? (
            <>
              <div><span className="font-semibold">Format:</span> {scanDiagnostic.format}</div>
              <div>
                <span className="font-semibold">Hasil mentah decoder:</span>
                <code className="mt-1 block break-all rounded bg-white p-2 text-gray-900">{scanDiagnostic.rawValue}</code>
              </div>
              <div className={scanDiagnostic.imei ? "font-semibold text-green-700" : "font-semibold text-red-700"}>
                {scanDiagnostic.imei
                  ? `IMEI valid terdeteksi: ${scanDiagnostic.imei}`
                  : "Decoder membaca barcode, tetapi hasilnya tidak memenuhi format IMEI 15 digit + checksum Luhn."}
              </div>
            </>
          ) : (
            <p>Belum ada barcode yang berhasil didekode. Kamera aktif, tetapi decoder belum menghasilkan teks. Coba arahkan satu barcode 1D tepat di tengah, tegak lurus, dan pastikan fokus tajam.</p>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-start justify-between gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>

          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Tutup pesan error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className={`${requireConfirmation ? "flex flex-wrap items-center gap-2" : "border-t border-gray-100 pt-3"}`}>
        <div className={`${requireConfirmation ? "sr-only" : "mb-2 flex items-center gap-2 text-sm font-medium text-gray-700"}`}>
          <Keyboard className="h-4 w-4" />
          Input Manual / USB / Bluetooth Scanner
        </div>

        {/* Bukan form agar tidak terjadi nested form */}
        <div className={`${requireConfirmation ? "flex min-w-0 flex-1 gap-2" : "flex gap-2"}`}>
          <input
            type="text"
            value={manualValue}
            onChange={(event) =>
              setManualValue(event.target.value)
            }
            onKeyDown={handleManualKeyDown}
            placeholder={placeholder}
            disabled={disabled}
            autoComplete="off"
            className={`min-w-0 flex-1 rounded-lg border border-gray-300 px-3 ${requireConfirmation ? "py-1.5 text-xs" : "py-2 text-sm"} outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100`}
          />

          <button
            type="button"
            onClick={handleManualClick}
            disabled={
              disabled || !manualValue.trim()
            }
            className={`hexa-supplier-primary-action rounded-lg border border-[#071D36] bg-[#071D36] px-3 ${requireConfirmation ? "py-1.5 text-xs" : "py-2 text-sm"} font-semibold hover:bg-[#0B315B] disabled:cursor-not-allowed`}
          >
            Kirim
          </button>
        </div>

        {!requireConfirmation && <p className="mt-2 text-xs text-gray-500">
          Scanner USB/Bluetooth dapat digunakan dengan
          mode keyboard wedge. Tekan Enter setelah kode
          terbaca.
        </p>}
      </div>
    </section>
  );
}
